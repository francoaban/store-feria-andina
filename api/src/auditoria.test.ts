import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import type { RequestAutenticado, UsuarioSesion } from './autenticacion/autenticacion.dominio.ts';
import { registrarEvento } from './auditoria.ts';
import { conRequestId } from './correlacion.ts';

function poolQueCaptura(fallar = false) {
  const llamadas: Array<{ sql: string; params: unknown[] }> = [];
  const pool = {
    async query(sql: string, params: unknown[]) {
      llamadas.push({ sql, params });
      if (fallar) throw new Error('db down');
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;
  return { pool, llamadas };
}

const compradora: UsuarioSesion = {
  id: 42,
  nombre: 'Compradora',
  email: 'c@example.com',
  rol: 'comprador',
  cooperativaId: null,
};

function pedidoConUsuario(usuario: UsuarioSesion | undefined, ip = '1.2.3.4'): RequestAutenticado {
  return { usuario, ip } as RequestAutenticado;
}

describe('auditoria.registrarEvento', () => {
  it('inserta con los campos del usuario, requestId del contexto e ip del pedido', async () => {
    const { pool, llamadas } = poolQueCaptura();
    await conRequestId('req-1', () =>
      registrarEvento(
        pedidoConUsuario(compradora),
        { accion: 'pedido.crear', entidad: 'pedido', entidadId: 99, detalle: { total: 1000 } },
        { pool },
      ),
    );
    assert.equal(llamadas.length, 1);
    const [usuarioId, email, rol, coopId, accion, entidad, entidadId, requestId, ip, detalle] = llamadas[0].params;
    assert.equal(usuarioId, 42);
    assert.equal(email, 'c@example.com');
    assert.equal(rol, 'comprador');
    assert.equal(coopId, null);
    assert.equal(accion, 'pedido.crear');
    assert.equal(entidad, 'pedido');
    assert.equal(entidadId, '99');
    assert.equal(requestId, 'req-1');
    assert.equal(ip, '1.2.3.4');
    assert.equal(detalle, JSON.stringify({ total: 1000 }));
  });

  it('acepta pedido sin usuario y deja los campos de usuario en null', async () => {
    const { pool, llamadas } = poolQueCaptura();
    await registrarEvento(
      pedidoConUsuario(undefined),
      { accion: 'auth.login.fallo', entidad: 'usuario' },
      { pool },
    );
    const [usuarioId, email, rol, coopId] = llamadas[0].params;
    assert.equal(usuarioId, null);
    assert.equal(email, null);
    assert.equal(rol, null);
    assert.equal(coopId, null);
  });

  it('no propaga errores si la escritura falla (best-effort)', async () => {
    const { pool } = poolQueCaptura(true);
    await assert.doesNotReject(() =>
      registrarEvento(
        pedidoConUsuario(compradora),
        { accion: 'producto.editar', entidad: 'producto', entidadId: 7 },
        { pool },
      ),
    );
  });

  it('normaliza entidadId null/undefined a null en SQL', async () => {
    const { pool, llamadas } = poolQueCaptura();
    await registrarEvento(
      pedidoConUsuario(compradora),
      { accion: 'auth.login.ok', entidad: 'usuario' },
      { pool },
    );
    const [, , , , , , entidadId] = llamadas[0].params;
    assert.equal(entidadId, null);
  });
});
