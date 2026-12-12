import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aProductoDto } from './productos.repositorio.ts';

describe('aProductoDto', () => {
  it('convierte el precio NUMERIC (string) en número', () => {
    const dto = aProductoDto({ id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: '45000.00' });

    assert.deepEqual(dto, { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000 });
  });

  it('conserva los centavos', () => {
    assert.equal(aProductoDto({ id: 2, nombre: 'Yerba', categoria: 'Alimentos', precio: '1234.56' }).precio, 1234.56);
  });

  it('rechaza un precio que no es numérico', () => {
    assert.throws(
      () => aProductoDto({ id: 3, nombre: 'Roto', categoria: 'X', precio: 'abc' }),
      /Precio inválido en el producto 3/,
    );
  });
});
