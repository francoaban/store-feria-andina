// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { productosCargados } from '../catalogo/catalogoSlice';
import { crearStore } from '../store';

const productosFeria = [
  { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 4 },
  { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 7 },
  { id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800, stock: 12 },
];

let store: ReturnType<typeof crearStore>;

function carrito() {
  return within(screen.getByRole('complementary', { name: 'Tu carrito' }));
}

function totalDelCarrito() {
  return carrito().getByText(/^Total/).parentElement?.textContent?.replace(/ /g, ' ');
}

function clic(nombre: string) {
  fireEvent.click(screen.getByRole('button', { name: nombre }));
}

beforeEach(() => {
  store = crearStore();
  store.dispatch(productosCargados(productosFeria));
  render(
    <Provider store={store}>
      <App />
    </Provider>,
  );
});

afterEach(() => {
  cleanup();
});

describe('interacción con el carrito', () => {
  it('"Agregar al carrito" suma el producto elegido', () => {
    clic('Agregar Olla de barro al carrito');

    expect(store.getState().carrito.lineas).toEqual([
      { productoId: 2, nombre: 'Olla de barro', precio: 12500, cantidad: 1, stockMaximo: 7 },
    ]);
    expect(carrito().getByText('Olla de barro')).toBeTruthy();
    expect(totalDelCarrito()).toContain('$ 12.500,00');
  });

  it('actualiza la insignia del encabezado al agregar', () => {
    clic('Agregar Poncho de llama al carrito');
    clic('Agregar Poncho de llama al carrito');

    expect(screen.getByLabelText('2 artículos').textContent).toBe('2');
  });

  it('impide agregar al carrito más unidades que el stock y actualiza el disponible', () => {
    const boton = screen.getByRole('button', { name: 'Agregar Poncho de llama al carrito' });

    for (let intento = 0; intento < 5; intento += 1) {
      fireEvent.click(boton);
    }

    expect(store.getState().carrito.lineas[0].cantidad).toBe(4);
    expect(screen.getByText('Sin stock')).toBeTruthy();
    expect(boton).toHaveProperty('disabled', true);
  });

  it('"+" aumenta la cantidad de ese producto', () => {
    clic('Agregar Olla de barro al carrito');
    clic('Agregar una unidad de Olla de barro');

    expect(store.getState().carrito.lineas[0].cantidad).toBe(2);
    expect(totalDelCarrito()).toContain('$ 25.000,00');
  });

  it('"−" disminuye la cantidad y quita la línea en la última unidad', () => {
    clic('Agregar Olla de barro al carrito');
    clic('Agregar Olla de barro al carrito');

    clic('Quitar una unidad de Olla de barro');
    expect(store.getState().carrito.lineas[0].cantidad).toBe(1);

    clic('Quitar una unidad de Olla de barro');
    expect(store.getState().carrito.lineas).toEqual([]);
    expect(carrito().getByText(/El carrito está vacío/)).toBeTruthy();
  });

  it('"−" y "+" solo cambian el producto de su línea', () => {
    clic('Agregar Poncho de llama al carrito');
    clic('Agregar Olla de barro al carrito');

    clic('Agregar una unidad de Poncho de llama');

    const cantidades = store.getState().carrito.lineas.map((l) => [l.nombre, l.cantidad]);
    expect(cantidades).toEqual([
      ['Poncho de llama', 2],
      ['Olla de barro', 1],
    ]);
  });

  it('"Quitar" elimina la línea completa', () => {
    clic('Agregar Poncho de llama al carrito');
    clic('Agregar Poncho de llama al carrito');
    clic('Agregar Olla de barro al carrito');

    const lineaPoncho = carrito().getByText('Poncho de llama').closest('li');
    if (!lineaPoncho) throw new Error('No se encontró la línea del poncho');
    fireEvent.click(within(lineaPoncho).getByRole('button', { name: 'Quitar' }));

    expect(store.getState().carrito.lineas.map((l) => l.nombre)).toEqual(['Olla de barro']);
  });

  it('"Vaciar carrito" deja el carrito vacío y oculta el botón', () => {
    clic('Agregar Poncho de llama al carrito');
    clic('Agregar Olla de barro al carrito');

    clic('Vaciar carrito');

    expect(store.getState().carrito.lineas).toEqual([]);
    expect(screen.queryByRole('button', { name: 'Vaciar carrito' })).toBeNull();
    expect(totalDelCarrito()).toContain('$ 0,00');
  });
});
