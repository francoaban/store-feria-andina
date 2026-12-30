import assert from 'node:assert/strict';
import { describe, it, type TestContext } from 'node:test';
import type { PoolClient, QueryResult, QueryResultRow } from 'pg';
import { pool } from '../db.ts';
import { crearPedido } from './pedidos.repositorio.ts';
import { SinStock } from './pedidos.dominio.ts';

interface LlamadaQuery {
  sql: string;
  valores: readonly unknown[];
}

interface ClienteFalso {
  client: PoolClient;
  llamadas: LlamadaQuery[];
  liberado: boolean;
}

/** Devuelve un `QueryResult` mínimo con las filas dadas: alcanza para los casts que usa pg. */
function resultado<T extends QueryResultRow>(filas: T[]): QueryResult<T> {
  return { rows: filas, rowCount: filas.length, command: '', oid: 0, fields: [] };
}

/**
 * Cliente falso: `responder` mapea cada SQL (por patrón) a las filas con las
 * que debe contestar. Si una query no tiene respuesta configurada, devuelve
 * filas vacías (apto para BEGIN/COMMIT/UPDATE/INSERT sin RETURNING).
 */
function crearClienteFalso(
  responder: (sql: string) => QueryResultRow[] | undefined = () => undefined,
): ClienteFalso {
  const llamadas: LlamadaQuery[] = [];
  const estado = { liberado: false };

  const client = {
    query: async (sql: string, valores: readonly unknown[] = []) => {
      llamadas.push({ sql, valores });
      return resultado(responder(sql) ?? []);
    },
    release: () => {
      estado.liberado = true;
    },
  } as unknown as PoolClient;

  return {
    client,
    llamadas,
    get liberado() {
      return estado.liberado;
    },
  };
}

function conectar(contexto: TestContext, cliente: PoolClient) {
  contexto.mock.method(pool, 'connect', async () => cliente);
}

describe('crearPedido · camino feliz', () => {
  it('abre transacción, bloquea, descuenta stock, inserta y hace COMMIT', async (contexto) => {
    const falso = crearClienteFalso((sql) => {
      if (sql.includes('FROM productos')) {
        return [{ id: 10, precio: '500.00', stock: 20 }];
      }
      if (sql.startsWith('INSERT INTO pedidos')) {
        return [{ id: 777 }];
      }
      return undefined;
    });
    conectar(contexto, falso.client);

    const pedido = await crearPedido({
      cooperativaId: 1,
      compradorId: 42,
      items: [{ productoId: 10, cantidad: 10 }],
    });

    const sqls = falso.llamadas.map((l) => l.sql.trim().split(/\s+/).slice(0, 2).join(' '));
    assert.deepEqual(sqls, [
      'BEGIN',
      'SELECT id,',          // SELECT ... FOR UPDATE
      'UPDATE productos',
      'INSERT INTO',         // pedidos
      'INSERT INTO',         // pedido_lineas
      'COMMIT',
    ]);

    // Toda consulta que lleve valores los pasa por `valores`, nunca interpolados.
    const conPlaceholders = falso.llamadas.filter((l) => /\$[0-9]+/.test(l.sql));
    assert.ok(conPlaceholders.length >= 4, 'SELECT + UPDATE + 2 INSERT usan placeholders');
    for (const { valores } of conPlaceholders) {
      assert.ok(valores.length > 0, 'cada SQL con $N recibe sus valores enlazados');
    }

    assert.equal(pedido.id, 777);
    assert.equal(pedido.cooperativaId, 1);
    assert.equal(pedido.lineas.length, 1);
    assert.equal(pedido.lineas[0].precioUnitario, 500);
    assert.equal(pedido.lineas[0].total, 4750); // 10 × 500 con 5 % off
    // subtotal 4750 < $50.000 ⇒ envío $5000 ⇒ total 9750.
    assert.equal(pedido.subtotal, 4750);
    assert.equal(pedido.costoEnvio, 5000);
    assert.equal(pedido.total, 9750);

    // El INSERT INTO pedidos persiste total y costo_envio con placeholders.
    const insertPedido = falso.llamadas.find((l) => l.sql.trim().startsWith('INSERT INTO pedidos'));
    assert.ok(insertPedido, 'se emitió el INSERT INTO pedidos');
    assert.deepEqual(insertPedido.valores, [1, 42, 9750, 5000]); // cooperativaId, compradorId, total, costoEnvio

    assert.equal(falso.liberado, true);
  });

  it('consolida líneas repetidas del mismo producto en un solo UPDATE', async (contexto) => {
    const falso = crearClienteFalso((sql) => {
      if (sql.includes('FROM productos')) {
        return [{ id: 10, precio: '100.00', stock: 50 }];
      }
      if (sql.startsWith('INSERT INTO pedidos')) return [{ id: 1 }];
      return undefined;
    });
    conectar(contexto, falso.client);

    const pedido = await crearPedido({
      cooperativaId: 1,
      compradorId: 42,
      items: [
        { productoId: 10, cantidad: 4 },
        { productoId: 10, cantidad: 6 },
      ],
    });

    const updates = falso.llamadas.filter((l) => l.sql.startsWith('UPDATE productos'));
    assert.equal(updates.length, 1, 'un solo UPDATE por producto');
    assert.deepEqual(updates[0].valores, [10, 10, 1]); // cantidad total, productoId, cooperativaId

    // Dos líneas en la respuesta aunque el UPDATE haya sido uno.
    assert.equal(pedido.lineas.length, 2);
    assert.deepEqual(
      pedido.lineas.map((l) => l.cantidad),
      [4, 6],
    );
  });
});

describe('crearPedido · stock insuficiente', () => {
  it('lanza SinStock, hace ROLLBACK y no corre ningún UPDATE/INSERT', async (contexto) => {
    const falso = crearClienteFalso((sql) => {
      if (sql.includes('FROM productos')) {
        return [{ id: 10, precio: '500.00', stock: 3 }];
      }
      return undefined;
    });
    conectar(contexto, falso.client);

    await assert.rejects(
      () => crearPedido({ cooperativaId: 1, compradorId: 42, items: [{ productoId: 10, cantidad: 5 }] }),
      (error: unknown) => {
        assert.ok(error instanceof SinStock);
        assert.equal(error.productoId, 10);
        assert.equal(error.disponible, 3);
        assert.equal(error.pedido, 5);
        return true;
      },
    );

    const sqls = falso.llamadas.map((l) => l.sql.split(/\s+/).slice(0, 2).join(' '));
    assert.ok(sqls.includes('BEGIN'));
    assert.ok(sqls.includes('ROLLBACK'));
    assert.ok(!sqls.includes('COMMIT'));
    assert.equal(
      falso.llamadas.filter((l) => l.sql.startsWith('UPDATE productos') || l.sql.startsWith('INSERT')).length,
      0,
      'nada se modifica cuando falta stock',
    );
    assert.equal(falso.liberado, true, 'siempre se libera la conexión');
  });

  it('también falla con SinStock si el producto no existe en esa cooperativa', async (contexto) => {
    const falso = crearClienteFalso(() => []); // SELECT devuelve 0 filas
    conectar(contexto, falso.client);

    await assert.rejects(
      () => crearPedido({ cooperativaId: 1, compradorId: 42, items: [{ productoId: 999, cantidad: 1 }] }),
      (error: unknown) => {
        assert.ok(error instanceof SinStock);
        assert.equal(error.productoId, 999);
        assert.equal(error.disponible, 0);
        return true;
      },
    );
    assert.equal(falso.liberado, true);
  });
});

describe('crearPedido · errores inesperados', () => {
  it('hace ROLLBACK y libera la conexión si una query falla', async (contexto) => {
    let rollbackLlamado = false;
    let liberado = false;
    const client = {
      query: async (sql: string) => {
        if (sql === 'BEGIN') return resultado([]);
        if (sql === 'ROLLBACK') {
          rollbackLlamado = true;
          return resultado([]);
        }
        throw new Error('falló la base');
      },
      release: () => {
        liberado = true;
      },
    } as unknown as PoolClient;
    conectar(contexto, client);

    await assert.rejects(
      () => crearPedido({ cooperativaId: 1, compradorId: 42, items: [{ productoId: 1, cantidad: 1 }] }),
      /falló la base/,
    );
    assert.equal(rollbackLlamado, true);
    assert.equal(liberado, true);
  });
});
