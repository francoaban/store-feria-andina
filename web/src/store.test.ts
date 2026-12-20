import { describe, expect, it } from 'vitest';
import { productoAgregado } from './carrito/carritoSlice';
import { crearStore, type EstadoRaiz } from './store';

describe('crearStore', () => {
  it('arranca con el catálogo vacío en estado inicial y el carrito vacío', () => {
    const estado = crearStore().getState();

    expect(estado.catalogo.productos).toEqual([]);
    expect(estado.catalogo.estado).toBe('inicial');
    expect(estado.carrito.lineas).toEqual([]);
  });

  it('usa el estado previo que recibe', () => {
    const estadoPrevio: EstadoRaiz = {
      catalogo: {
        productos: [{ id: 9, nombre: 'Charango', categoria: 'Música', precio: 90000, stock: 5 }],
        estado: 'listo',
        pagina: 1,
        porPagina: 20,
        total: 1,
      },
      carrito: {
        lineas: [{ productoId: 9, nombre: 'Charango', precio: 90000, cantidad: 2, stockMaximo: 5 }],
      },
    };

    const estado = crearStore(estadoPrevio).getState();

    expect(estado).toEqual(estadoPrevio);
  });

  it('crea stores independientes entre sí', () => {
    const primero = crearStore();
    const segundo = crearStore();

    primero.dispatch(productoAgregado({ id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 5 }));

    expect(primero.getState().carrito.lineas).toHaveLength(1);
    expect(segundo.getState().carrito.lineas).toEqual([]);
  });
});
