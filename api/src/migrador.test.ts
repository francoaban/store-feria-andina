import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { listarPendientes } from './migrador.ts';

describe('listarPendientes', () => {
  it('mantiene scripts administrativos fuera de las migraciones automáticas', async () => {
    const migraciones = await readdir(new URL('../migrations/', import.meta.url));
    const scripts = await readdir(new URL('../scripts/', import.meta.url));

    assert.equal(migraciones.some((nombre) => nombre.includes('rol_app')), false);
    assert.ok(scripts.includes('crear_rol_app.sql'));
  });

  it('ordena alfabéticamente y descarta las ya aplicadas', () => {
    const pendientes = listarPendientes(
      ['0003_c.sql', '0001_a.sql', '0002_b.sql'],
      new Set(['0001_a.sql']),
    );
    assert.deepEqual(pendientes, ['0002_b.sql', '0003_c.sql']);
  });

  it('ignora archivos que no cumplen el patrón NNNN_nombre.sql', () => {
    const pendientes = listarPendientes(
      [
        'README.md',
        'schema.sql',
        '001_mal.sql',
        '0001_bien.sql',
        'notas.txt',
        '.gitkeep',
        'crear_rol_app.sql',
      ],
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
