import { describe, expect, it } from 'vitest';
import type { Producto } from '../types';
import { catalogoReducer, productosCargados } from './catalogoSlice';

describe('catalogoSlice', () => {
  it('arranca sin productos y con estado inicial', () => {
    const estado = catalogoReducer(undefined, { type: '@@INIT' });

    expect(estado.productos).toEqual([]);
    expect(estado.estado).toBe('inicial');
  });

  it('productosCargados reemplaza la lista y marca el estado como listo', () => {
    const nuevos: Producto[] = [
      { id: 7, nombre: 'Quinoa real', categoria: 'Alimentos', precio: 3200, stock: 20 },
    ];

    const estado = catalogoReducer(undefined, productosCargados(nuevos));

    expect(estado.productos).toEqual(nuevos);
    expect(estado.estado).toBe('listo');
  });
});
