// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Carrito } from './Carrito';
import { productoAgregado } from './carritoSlice';
import { crearStore } from '../store';
import type { UsuarioSesion } from '../autenticacion/InicioSesion';

const olla = { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 5 };
const compradora: UsuarioSesion = {
  id: 77, nombre: 'Compradora', email: 'c@test', rol: 'comprador', cooperativaId: null,
};

function respuestaFalsa(status: number, cuerpo: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => cuerpo,
  } as Response;
}

function montar(usuario: UsuarioSesion | null) {
  const store = crearStore();
  store.dispatch(productoAgregado(olla));
  render(
    <Provider store={store}>
      <Carrito usuario={usuario} cooperativaId={1} />
    </Provider>,
  );
  return store;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Carrito · confirmar pedido', () => {
  it('201 vacía el carrito y muestra el id confirmado', async () => {
    const store = montar(compradora);
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      respuestaFalsa(201, { id: 101, cooperativaId: 1, compradorId: 77 }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));

    await waitFor(() => expect(screen.getByText(/Pedido 101 confirmado/)).toBeTruthy());
    expect(store.getState().carrito.lineas).toEqual([]);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/pedidos');
    expect(init.credentials).toBe('include');
    const body = JSON.parse(init.body as string) as { cooperativaId: number };
    expect(body.cooperativaId).toBe(1);
  });

  it('401 muestra mensaje accionable y no vacía el carrito', async () => {
    const store = montar(compradora);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      respuestaFalsa(401, { error: { codigo: 'NO_AUTENTICADO', mensaje: 'x' } }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));

    await waitFor(() =>
      expect(screen.getByText(/Iniciá sesión como comprador para confirmar el pedido/)).toBeTruthy(),
    );
    expect(store.getState().carrito.lineas.length).toBe(1);
  });

  it('403 también cae en el mensaje de sesión', async () => {
    montar(compradora);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      respuestaFalsa(403, { error: { codigo: 'PERMISOS_INSUFICIENTES', mensaje: 'y' } }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));

    await waitFor(() =>
      expect(screen.getByText(/Iniciá sesión como comprador para confirmar el pedido/)).toBeTruthy(),
    );
  });

  it('409 (SIN_STOCK) pasa el mensaje del backend tal cual', async () => {
    const store = montar(compradora);
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      respuestaFalsa(409, { error: { codigo: 'SIN_STOCK', mensaje: 'Stock insuficiente para el producto 2.' } }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar pedido' }));

    await waitFor(() => expect(screen.getByText(/Stock insuficiente para el producto 2/)).toBeTruthy());
    expect(store.getState().carrito.lineas.length).toBe(1);
  });

  it('sin usuario no permite confirmar (ni siquiera arma el fetch)', () => {
    montar(null);
    const spy = vi.spyOn(globalThis, 'fetch');
    const boton = screen.getByRole('button', { name: 'Confirmar pedido' });
    expect(boton).toHaveProperty('disabled', true);
    fireEvent.click(boton);
    expect(spy).not.toHaveBeenCalled();
  });
});
