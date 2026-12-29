import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { migrar } from '../src/migrador.ts';
import {
  actualizarProducto,
  crearProducto,
  eliminarProducto,
  listarProductos,
} from '../src/productos/productos.repositorio.ts';
import {
  cambiarEstadoPedido,
  crearPedido,
} from '../src/pedidos/pedidos.repositorio.ts';
import {
  listarVentasPorMes,
  listarVentasPorProducto,
} from '../src/ventas/ventas.repositorio.ts';

/**
 * Prueba que ninguna operación de una cooperativa pueda ver, leer o modificar
 * datos de otra. Levanta un Postgres real porque las guards viven en las
 * cláusulas `WHERE cooperativa_id = $N` del SQL, no en el código TS: sólo la
 * base puede probar que el filtro se aplica tal como está escrito.
 */

const COOP_A = 101;
const COOP_B = 202;
const PROD_A = 9001;
const PROD_B = 9002;

const MIGRATIONS = new URL('../migrations/', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1');

describe('aislamiento multi-tenant · dos cooperativas', async () => {
  let contenedor: StartedPostgreSqlContainer | undefined;
  let pool: pg.Pool;

  before(async () => {
    try {
      contenedor = await new PostgreSqlContainer('postgres:16-alpine')
        .withStartupTimeout(120_000)
        .start();
    } catch (error) {
      const mensaje = (error as Error).message;
      const esFaltaDocker = /container runtime|docker/i.test(mensaje);
      if (!esFaltaDocker || process.env.CI === 'true') throw error;
      console.warn(`[skip] Docker no disponible: ${mensaje}`);
      return;
    }

    process.env.PGHOST = contenedor.getHost();
    process.env.PGPORT = String(contenedor.getPort());
    process.env.PGUSER = contenedor.getUsername();
    process.env.PGPASSWORD = contenedor.getPassword();
    process.env.PGDATABASE = contenedor.getDatabase();

    const { pool: poolDeLaApp } = await import('../src/db.ts');
    pool = poolDeLaApp;

    await migrar(MIGRATIONS);

    await pool.query(
      `INSERT INTO cooperativas (id, nombre) VALUES
         ($1, 'Coop A · auditoría'),
         ($2, 'Coop B · auditoría')`,
      [COOP_A, COOP_B],
    );
  });

  beforeEach(async () => {
    if (!contenedor) return;
    // Orden importa: primero los dependientes, después productos y pedidos.
    await pool.query(
      `TRUNCATE historial_estados_pedido, pedido_lineas, pedidos, productos RESTART IDENTITY CASCADE`,
    );
    await pool.query(
      `INSERT INTO productos (id, nombre, categoria, precio, stock, cooperativa_id) VALUES
         ($1, 'Poncho A',  'Textiles', 1000, 50, $3),
         ($2, 'Olla B',    'Cerámica', 500,  40, $4)`,
      [PROD_A, PROD_B, COOP_A, COOP_B],
    );
  });

  after(async () => {
    if (!contenedor) return;
    await pool.end();
    await contenedor.stop();
  });

  it('listarProductos no cruza entre cooperativas', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const paginaA = await listarProductos({ cooperativaId: COOP_A, pagina: 1, porPagina: 20 });
    assert.equal(paginaA.total, 1);
    assert.deepEqual(paginaA.items.map((p) => p.id), [PROD_A]);

    const paginaB = await listarProductos({ cooperativaId: COOP_B, pagina: 1, porPagina: 20 });
    assert.equal(paginaB.total, 1);
    assert.deepEqual(paginaB.items.map((p) => p.id), [PROD_B]);
  });

  it('crearProducto marca al producto con la cooperativa del creador', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const nuevo = await crearProducto(COOP_A, {
      nombre: 'Textil nuevo', categoria: 'Textiles', precio: 2500, stock: 3,
    });
    const { rows } = await pool.query<{ cooperativa_id: number }>(
      'SELECT cooperativa_id FROM productos WHERE id = $1',
      [nuevo.id],
    );
    assert.equal(rows[0]?.cooperativa_id, COOP_A);
  });

  it('actualizarProducto desde la coop equivocada devuelve null', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const intentoCruzado = await actualizarProducto(COOP_A, PROD_B, {
      nombre: 'Intento invasor', categoria: 'Textiles', precio: 1, stock: 1,
    });
    assert.equal(intentoCruzado, null);

    const { rows } = await pool.query<{ nombre: string; precio: string; stock: number }>(
      'SELECT nombre, precio, stock FROM productos WHERE id = $1',
      [PROD_B],
    );
    assert.equal(rows[0].nombre, 'Olla B');
    assert.equal(Number(rows[0].precio), 500);
    assert.equal(rows[0].stock, 40);
  });

  it('eliminarProducto desde la coop equivocada devuelve no_encontrado', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const resultado = await eliminarProducto(COOP_A, PROD_B);
    assert.equal(resultado, 'no_encontrado');

    const { rows } = await pool.query<{ existe: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM productos WHERE id = $1) AS existe',
      [PROD_B],
    );
    assert.equal(rows[0].existe, true);
  });

  it('cambiarEstadoPedido sobre pedido de otra cooperativa falla con PEDIDO_DE_OTRA_COOPERATIVA', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const pedidoB = await crearPedido({
      cooperativaId: COOP_B,
      items: [{ productoId: PROD_B, cantidad: 2 }],
    });

    await assert.rejects(
      cambiarEstadoPedido(pedidoB.id, COOP_A, 'preparado'),
      (error: Error) => error.message === 'PEDIDO_DE_OTRA_COOPERATIVA',
    );

    const { rows } = await pool.query<{ estado: string }>(
      'SELECT estado FROM pedidos WHERE id = $1',
      [pedidoB.id],
    );
    assert.equal(rows[0].estado, 'recibido');
  });

  it('crearPedido rechaza como SinStock un producto de otra cooperativa', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    // `bloquearProductos` filtra por `cooperativa_id`: pedir el producto de B
    // como coop A es equivalente a que el producto no exista → SinStock.
    await assert.rejects(
      crearPedido({ cooperativaId: COOP_A, items: [{ productoId: PROD_B, cantidad: 1 }] }),
      (error: Error) => error.name === 'SinStock',
    );

    const { rows } = await pool.query<{ stock: number }>(
      'SELECT stock FROM productos WHERE id = $1',
      [PROD_B],
    );
    assert.equal(rows[0].stock, 40);
  });

  it('listarVentasPorProducto sólo expone pedidos entregados de la propia cooperativa', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const pedidoA = await crearPedido({
      cooperativaId: COOP_A,
      items: [{ productoId: PROD_A, cantidad: 2 }],
    });
    const pedidoB = await crearPedido({
      cooperativaId: COOP_B,
      items: [{ productoId: PROD_B, cantidad: 3 }],
    });
    await cambiarEstadoPedido(pedidoA.id, COOP_A, 'preparado');
    await cambiarEstadoPedido(pedidoA.id, COOP_A, 'entregado');
    await cambiarEstadoPedido(pedidoB.id, COOP_B, 'preparado');
    await cambiarEstadoPedido(pedidoB.id, COOP_B, 'entregado');

    const ventasA = await listarVentasPorProducto(COOP_A);
    assert.equal(ventasA.length, 1);
    assert.equal(ventasA[0].productoId, PROD_A);

    const ventasB = await listarVentasPorProducto(COOP_B);
    assert.equal(ventasB.length, 1);
    assert.equal(ventasB[0].productoId, PROD_B);
  });

  it('listarVentasPorMes sólo cuenta ventas entregadas de la propia cooperativa', async (contexto) => {
    if (!contenedor) return contexto.skip('Docker no disponible');

    const pedidoA = await crearPedido({
      cooperativaId: COOP_A,
      items: [{ productoId: PROD_A, cantidad: 1 }],
    });
    const pedidoB = await crearPedido({
      cooperativaId: COOP_B,
      items: [{ productoId: PROD_B, cantidad: 1 }],
    });
    await cambiarEstadoPedido(pedidoA.id, COOP_A, 'preparado');
    await cambiarEstadoPedido(pedidoA.id, COOP_A, 'entregado');
    await cambiarEstadoPedido(pedidoB.id, COOP_B, 'preparado');
    await cambiarEstadoPedido(pedidoB.id, COOP_B, 'entregado');

    const mesesA = await listarVentasPorMes(COOP_A);
    const mesesB = await listarVentasPorMes(COOP_B);

    // Ambas tienen una entrega: cada una ve una sola fila, y la cantidad total
    // coincide con la suya (1), no con la suma cruzada (2).
    assert.equal(mesesA.length, 1);
    assert.equal(mesesA[0].cantidad, 1);
    assert.equal(mesesB.length, 1);
    assert.equal(mesesB[0].cantidad, 1);
  });
});
