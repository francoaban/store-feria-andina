// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearStore, type EstadoRaiz } from '../store';
import { Paginador } from './Paginador';

function respuesta(cuerpo: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => cuerpo } as unknown as Response;
}

function estadoCon(pagina: number, porPagina: number, total: number): EstadoRaiz {
  return {
    catalogo: { productos: [], estado: 'listo', pagina, porPagina, total },
    carrito: { lineas: [] },
  };
}

function montar(estadoPrevio: EstadoRaiz) {
  const store = crearStore(estadoPrevio);
  render(
    <Provider store={store}>
      <Paginador cooperativaId={1} />
    </Provider>,
  );
  return store;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Paginador', () => {
  it('no se muestra cuando no hay productos', () => {
    const { container } = render(
      <Provider store={crearStore(estadoCon(1, 8, 0))}>
        <Paginador cooperativaId={1} />
      </Provider>,
    );
    expect(container.firstChild).toBeNull();
  });

  it('muestra "Página X de N" y la cuenta total', () => {
    montar(estadoCon(2, 8, 33));
    expect(screen.getByText(/Página 2 de 5/)).toBeTruthy();
    expect(screen.getByText(/33 productos/)).toBeTruthy();
  });

  it('deshabilita "Anterior" en la primera página', () => {
    montar(estadoCon(1, 8, 33));
    expect(screen.getByRole('button', { name: /Anterior/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Siguiente/ }).hasAttribute('disabled')).toBe(false);
  });

  it('deshabilita "Siguiente" en la última página', () => {
    montar(estadoCon(5, 8, 33));
    expect(screen.getByRole('button', { name: /Siguiente/ }).hasAttribute('disabled')).toBe(true);
  });

  it('al click en "Siguiente" pide la página siguiente al API', () => {
    const fetchMock = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);

    montar(estadoCon(2, 8, 33));
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));

    expect(fetchMock).toHaveBeenCalledWith('/api/productos?cooperativaId=1&pagina=3&porPagina=8');
  });

  it('al click en "Anterior" pide la página previa', () => {
    const fetchMock = vi.fn().mockReturnValue(new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);

    montar(estadoCon(3, 8, 33));
    fireEvent.click(screen.getByRole('button', { name: /Anterior/ }));

    expect(fetchMock).toHaveBeenCalledWith('/api/productos?cooperativaId=1&pagina=2&porPagina=8');
  });
});
