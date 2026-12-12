import { describe, expect, it } from 'vitest';
import { catalogoReducer, productosCargados } from './catalogoSlice';

describe('catalogoSlice', () => {
  it('arranca con los productos de la feria', () => {
    const estado = catalogoReducer(undefined, { type: 'inicio' });

    expect(estado.productos.map((p) => p.nombre)).toEqual([
      'Poncho de llama',
      'Olla de barro',
      'Dulce de cayote',
    ]);
  });

  it('reemplaza los productos cargados', () => {
    const estado = catalogoReducer(undefined, productosCargados([]));

    expect(estado.productos).toEqual([]);
  });
});
