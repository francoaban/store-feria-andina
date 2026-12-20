import { describe, expect, it } from 'vitest';
import type { Producto } from '../types';
import { crearStore } from '../store';
import {
  cantidadAumentada,
  cantidadDisminuida,
  carritoReducer,
  carritoVaciado,
  productoAgregado,
  productoQuitado,
  seleccionarCantidadArticulos,
  seleccionarTotal,
  type EstadoCarrito,
} from './carritoSlice';

const poncho: Producto = { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 5 };
const olla: Producto = { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 5 };

function carritoCon(...productos: Producto[]): EstadoCarrito {
  return productos.reduce(
    (estado, producto) => carritoReducer(estado, productoAgregado(producto)),
    carritoReducer(undefined, { type: 'inicio' }),
  );
}

describe('carritoSlice', () => {
  it('empieza vacío', () => {
    expect(carritoReducer(undefined, { type: 'inicio' }).lineas).toEqual([]);
  });

  it('agrega un producto nuevo con cantidad 1', () => {
    const estado = carritoCon(poncho);

    expect(estado.lineas).toEqual([
      { productoId: 1, nombre: 'Poncho de llama', precio: 45000, cantidad: 1, stockMaximo: 5 },
    ]);
  });

  it('suma una unidad si el producto ya está en el carrito', () => {
    const estado = carritoCon(poncho, poncho);

    expect(estado.lineas).toHaveLength(1);
    expect(estado.lineas[0].cantidad).toBe(2);
  });

  it('aumenta la cantidad de una línea', () => {
    const estado = carritoReducer(carritoCon(olla), cantidadAumentada(olla.id));

    expect(estado.lineas[0].cantidad).toBe(2);
  });

  it('no permite agregar más unidades que el stock disponible', () => {
    const productoConStockLimitado = { ...poncho, stock: 2 };
    let estado = carritoReducer(undefined, { type: 'inicio' });

    for (let intento = 0; intento < 4; intento += 1) {
      estado = carritoReducer(estado, productoAgregado(productoConStockLimitado));
    }

    expect(estado.lineas[0].cantidad).toBe(2);
    expect(
      carritoReducer(estado, cantidadAumentada(productoConStockLimitado.id)).lineas[0].cantidad,
    ).toBe(2);
  });

  it('no agrega productos sin stock', () => {
    const estado = carritoReducer(undefined, productoAgregado({ ...poncho, stock: 0 }));

    expect(estado.lineas).toEqual([]);
  });

  it('disminuye la cantidad de una línea', () => {
    const estado = carritoReducer(carritoCon(olla, olla), cantidadDisminuida(olla.id));

    expect(estado.lineas[0].cantidad).toBe(1);
  });

  it('quita la línea al disminuir la última unidad', () => {
    const estado = carritoReducer(carritoCon(poncho, olla), cantidadDisminuida(olla.id));

    expect(estado.lineas.map((l) => l.productoId)).toEqual([poncho.id]);
  });

  it('ignora cambios de cantidad sobre productos que no están en el carrito', () => {
    const inicial = carritoCon(poncho);

    expect(carritoReducer(inicial, cantidadAumentada(99))).toEqual(inicial);
    expect(carritoReducer(inicial, cantidadDisminuida(99))).toEqual(inicial);
  });

  it('quita un producto sin importar su cantidad', () => {
    const estado = carritoReducer(carritoCon(poncho, poncho, olla), productoQuitado(poncho.id));

    expect(estado.lineas.map((l) => l.productoId)).toEqual([olla.id]);
  });

  it('ignora quitar un producto que no está en el carrito', () => {
    const inicial = carritoCon(poncho);

    expect(carritoReducer(inicial, productoQuitado(99))).toEqual(inicial);
  });

  it('vacía el carrito', () => {
    expect(carritoReducer(carritoCon(poncho, olla), carritoVaciado()).lineas).toEqual([]);
  });
});

describe('selectores del carrito', () => {
  it('devuelven 0 artículos y total 0 con el carrito vacío', () => {
    const estado = crearStore().getState();

    expect(seleccionarCantidadArticulos(estado)).toBe(0);
    expect(seleccionarTotal(estado)).toBe(0);
  });

  it('cuentan artículos y calculan el total', () => {
    const store = crearStore();
    store.dispatch(productoAgregado(poncho));
    store.dispatch(productoAgregado(olla));
    store.dispatch(productoAgregado(olla));

    expect(seleccionarCantidadArticulos(store.getState())).toBe(3);
    expect(seleccionarTotal(store.getState())).toBe(70000);
  });
});
