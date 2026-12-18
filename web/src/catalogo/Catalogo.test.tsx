// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { productosCargados } from './catalogoSlice';
import { crearStore } from '../store';
import type { Producto } from '../types';
import { Catalogo } from './Catalogo';

const productos: Producto[] = [
  { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 4 },
  { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 7 },
];

function respuesta(cuerpo: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => cuerpo } as unknown as Response;
}

function pagina(items: Producto[], paginaActual = 1, porPagina = 20) {
  return { items, pagina: paginaActual, porPagina, total: items.length };
}

function montar(cooperativaId = 1, store = crearStore()) {
  return render(
    <Provider store={store}>
      <Catalogo cooperativaId={cooperativaId} />
    </Provider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Catalogo', () => {
  it('muestra "Cargando productos…" mientras la respuesta está en vuelo', () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));

    montar();

    expect(screen.getByText('Cargando productos…')).toBeTruthy();
  });

  it('renderiza una TarjetaProducto por producto cuando la carga completa', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(pagina(productos))));

    montar();

    expect((await screen.findAllByRole('article'))).toHaveLength(2);
    expect(screen.getByRole('heading', { level: 3, name: 'Poncho de llama' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'Olla de barro' })).toBeTruthy();
  });

  it('muestra el aviso de catálogo vacío cuando la respuesta trae lista vacía', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(pagina([]))));

    montar();

    expect(await screen.findByText(/no hay productos/i)).toBeTruthy();
  });

  it('muestra el mensaje de error cuando el HTTP falla', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta({}, false, 500)));

    montar();

    expect(await screen.findByText('No pudimos cargar el catálogo.')).toBeTruthy();
  });

  it('dispara la carga al montar usando la cooperativa recibida', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuesta(pagina([])));
    vi.stubGlobal('fetch', fetchMock);

    montar(7);

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/productos?cooperativaId=7&pagina=1&porPagina=20'),
    );
  });

  it('no vuelve a pedir productos si el catálogo ya se cargó', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = crearStore();
    store.dispatch(productosCargados(productos));

    montar(1, store);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('agrega el producto al carrito al hacer clic en "Agregar al carrito"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuesta(pagina(productos))));
    const store = crearStore();

    montar(1, store);
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar Poncho de llama al carrito' }));

    expect(store.getState().carrito.lineas.map((linea) => linea.productoId)).toEqual([1]);
  });
});
