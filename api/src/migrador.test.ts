import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { listarPendientes } from './migrador.ts';

describe('listarPendientes', () => {
  it('ordena alfabéticamente y descarta las ya aplicadas', () => {
    const pendientes = listarPendientes(
      ['0003_c.sql', '0001_a.sql', '0002_b.sql'],
      new Set(['0001_a.sql']),
    );
    assert.deepEqual(pendientes, ['0002_b.sql', '0003_c.sql']);
  });

  it('ignora archivos que no cumplen el patrón NNNN_nombre.sql', () => {
    const pendientes = listarPendientes(
      ['README.md', 'schema.sql', '001_mal.sql', '0001_bien.sql', 'notas.txt', '.gitkeep'],
      new Set(),
    );
    assert.deepEqual(pendientes, ['0001_bien.sql']);
  });

  it('acepta letras y números después del prefijo numérico', () => {
    const pendientes = listarPendientes(
      ['0010_agrega_tabla_pedidos.sql', '0011_INDICE_productos_2.sql'],
      new Set(),
    );
    assert.deepEqual(pendientes, ['0010_agrega_tabla_pedidos.sql', '0011_INDICE_productos_2.sql']);
  });

  it('con todas aplicadas devuelve lista vacía', () => {
    const pendientes = listarPendientes(
      ['0001_a.sql', '0002_b.sql'],
      new Set(['0001_a.sql', '0002_b.sql']),
    );
    assert.deepEqual(pendientes, []);
  });
});
