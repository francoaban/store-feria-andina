import { describe, expect, it } from 'vitest';
import { catalogoReducer, productosCargados } from './catalogoSlice';

describe('catalogoSlice', () => {
  it('reemplaza los productos cargados', () => {
    const estado = catalogoReducer(undefined, productosCargados([]));

    expect(estado.productos).toEqual([]);
  });
});
