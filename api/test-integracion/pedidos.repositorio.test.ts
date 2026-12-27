import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { migrar } from '../src/migrador.ts';
import { crearPedido } from '../src/pedidos/pedidos.repositorio.ts';
import { SinStock } from '../src/pedidos/pedidos.dominio.ts';

/**
 * Levanta un Postgres real en Docker y corre el repositorio contra él.
 * Se saltan los tests si Docker no está disponible (Testcontainers falla al
 * conectar con el daemon): el suite por defecto no debe requerirlo.
 */

const MIGRATIONS = new URL('../migrations/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');

describe('crearPedido · integración con PostgreSQL real', async () => {
  let contenedor: StartedPostgreSqlContainer | undefined;
  let pool: pg.Pool;

  before(async () => {
    try {
      contenedor = await new PostgreSqlContainer('postgres:16-alpine').start();
    } catch (error) {
      // Docker no disponible: no es un fallo, es un entorno sin la capability.
      console.warn(`[skip] Docker no disponible: ${(error as Error).message}`);
      return;
    }

    process.env.PGHOST = contenedor.getHost();
    process.env.PGPORT = String(contenedor.getPort());
    process.env.PGUSER = contenedor.getUsername();
    process.env.PGPASSWORD = contenedor.getPassword();
    process.env.PGDATABASE = contenedor.getDatabase();

    // El pool de la app lee las PG* al importarse. Como el import de
    // `db.ts` ya ocurrió por `migrador.ts`, lo que aplicamos acá es
    // acoplar el pool recién inicializado con el contenedor levantado.
    const { pool: poolDeLaApp } = await import('../src/db.ts');
    pool = poolDeLaApp;

    await migrar(MIGRATIONS);

    await pool.query(
      `INSERT INTO productos (id, nombre, categoria, precio, stock, cooperativa_id) VALUES
         (101, 'Test Poncho', 'Textiles', 1000, 5,  1),
         (102, 'Test Olla',   'Cerámica', 500,  20, 1)`,
    );
  });

  after(async () => {
    if (!contenedor) return;
    await pool.end();
    await contenedor.stop();
  });

  it('persiste pedido y líneas, y descuenta stock', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const pedido = await crearPedido({
      cooperativaId: 1,
      items: [{ productoId: 102, cantidad: 10 }],
    });

    assert.equal(pedido.cooperativaId, 1);
    assert.equal(pedido.lineas.length, 1);
    // 10 × 500 con 5 % off ⇒ subtotal 4750. Subtotal < $50.000 ⇒ envío $5000 ⇒ total 9750.
    assert.equal(pedido.subtotal, 4750);
    assert.equal(pedido.costoEnvio, 5000);
    assert.equal(pedido.total, 9750);

    const { rows: pedidosEnBase } = await pool.query<{ total: string; costo_envio: string }>(
      'SELECT total, costo_envio FROM pedidos WHERE id = $1',
      [pedido.id],
    );
    assert.equal(pedidosEnBase.length, 1);
    assert.equal(Number(pedidosEnBase[0].total), 9750);
    assert.equal(Number(pedidosEnBase[0].costo_envio), 5000);

    const { rows: lineasEnBase } = await pool.query<{ cantidad: number; total: string }>(
      'SELECT cantidad, total FROM pedido_lineas WHERE pedido_id = $1',
      [pedido.id],
    );
    assert.equal(lineasEnBase.length, 1);
    assert.equal(lineasEnBase[0].cantidad, 10);
    assert.equal(Number(lineasEnBase[0].total), 4750);

    const { rows: stock } = await pool.query<{ stock: number }>(
      'SELECT stock FROM productos WHERE id = $1',
      [102],
    );
    assert.equal(stock[0].stock, 10, 'stock descontado en la base real');
  });

  it('no deja basura cuando falla por SinStock (ROLLBACK efectivo)', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const { rows: antes } = await pool.query<{ total: string }>(
      "SELECT COUNT(*)::text AS total FROM pedidos",
    );
    const totalAntes = Number(antes[0].total);

    await assert.rejects(
      () =>
        crearPedido({
          cooperativaId: 1,
          items: [
            { productoId: 102, cantidad: 2 },  // alcanzaría
            { productoId: 101, cantidad: 99 }, // pero esta no (hay 5)
          ],
        }),
      SinStock,
    );

    const { rows: despues } = await pool.query<{ total: string }>(
      "SELECT COUNT(*)::text AS total FROM pedidos",
    );
    assert.equal(Number(despues[0].total), totalAntes, 'no se creó ningún pedido');

    const { rows: stock } = await pool.query<{ stock: number }>(
      'SELECT stock FROM productos WHERE id IN (101, 102) ORDER BY id',
    );
    assert.equal(stock[0].stock, 5,  'stock de 101 intacto');
    assert.equal(stock[1].stock, 10, 'stock de 102 intacto (ya se habían descontado 10 del test anterior)');
  });

  it('respeta el CHECK de stock no negativo bajo pedidos concurrentes', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    // Dos pedidos en paralelo por el último stock disponible de 101 (hay 5):
    // uno debe ganar (201), el otro debe rebotar con SinStock, nunca ambos.
    const uno = crearPedido({ cooperativaId: 1, items: [{ productoId: 101, cantidad: 5 }] });
    const otro = crearPedido({ cooperativaId: 1, items: [{ productoId: 101, cantidad: 5 }] });

    const resultados = await Promise.allSettled([uno, otro]);
    const exitos = resultados.filter((r) => r.status === 'fulfilled');
    const fallos = resultados.filter((r) => r.status === 'rejected');

    assert.equal(exitos.length, 1, 'un pedido gana');
    assert.equal(fallos.length, 1, 'el otro rebota');
    for (const r of fallos) {
      assert.ok((r as PromiseRejectedResult).reason instanceof SinStock);
    }

    const { rows: stock } = await pool.query<{ stock: number }>(
      'SELECT stock FROM productos WHERE id = $1',
      [101],
    );
    assert.equal(stock[0].stock, 0, 'stock termina en 0, nunca negativo');
  });
});
