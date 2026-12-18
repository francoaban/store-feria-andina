import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearStore } from '../store';
import type { Producto } from '../types';
import { cargarProductos, type PaginaProductos } from './catalogoSlice';

function respuestaFalsa(cuerpo: unknown, ok = true, status = 200): Response {
  return {
    ok,
    status,
    json: async () => cuerpo,
  } as unknown as Response;
}

function paginaFalsa(items: Producto[], pagina = 1, porPagina = 20): PaginaProductos {
  return { items, pagina, porPagina, total: items.length };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('cargarProductos', () => {
  it('llama al endpoint con cooperativaId, pagina y porPagina y guarda los productos recibidos', async () => {
    const productos: Producto[] = [
      { id: 10, nombre: 'Miel de caña', categoria: 'Alimentos', precio: 3500, stock: 8 },
    ];
    const fetchMock = vi.fn().mockResolvedValue(respuestaFalsa(paginaFalsa(productos)));
    vi.stubGlobal('fetch', fetchMock);

    const store = crearStore();
    await store.dispatch(cargarProductos({ cooperativaId: 42 }));

    expect(fetchMock).toHaveBeenCalledWith('/api/productos?cooperativaId=42&pagina=1&porPagina=20');
    expect(store.getState().catalogo.productos).toEqual(productos);
    expect(store.getState().catalogo.total).toBe(1);
    expect(store.getState().catalogo.estado).toBe('listo');
  });

  it('respeta pagina y porPagina cuando se pasan explícitamente', async () => {
    const fetchMock = vi.fn().mockResolvedValue(respuestaFalsa(paginaFalsa([], 3, 5)));
    vi.stubGlobal('fetch', fetchMock);

    const store = crearStore();
    await store.dispatch(cargarProductos({ cooperativaId: 1, pagina: 3, porPagina: 5 }));

    expect(fetchMock).toHaveBeenCalledWith('/api/productos?cooperativaId=1&pagina=3&porPagina=5');
    expect(store.getState().catalogo.pagina).toBe(3);
    expect(store.getState().catalogo.porPagina).toBe(5);
  });

  it('pasa por el estado "cargando" mientras la respuesta está en vuelo', async () => {
    let resolver: (valor: Response) => void = () => {};
    const enVuelo = new Promise<Response>((resolve) => {
      resolver = resolve;
    });
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(enVuelo));

    const store = crearStore();
    const promesa = store.dispatch(cargarProductos({ cooperativaId: 1 }));

    expect(store.getState().catalogo.estado).toBe('cargando');

    resolver(respuestaFalsa(paginaFalsa([])));
    await promesa;

    expect(store.getState().catalogo.estado).toBe('listo');
  });

  it('marca estado "error" y vacía productos si el HTTP no es ok', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaFalsa({}, false, 500)));
    const store = crearStore({
      catalogo: {
        productos: [{ id: 1, nombre: 'Previo', categoria: 'X', precio: 1, stock: 1 }],
        estado: 'listo',
        pagina: 1,
        porPagina: 20,
        total: 1,
      },
      carrito: { lineas: [] },
    });

    await store.dispatch(cargarProductos({ cooperativaId: 1 }));

    expect(store.getState().catalogo.estado).toBe('error');
    expect(store.getState().catalogo.productos).toEqual([]);
    expect(store.getState().catalogo.total).toBe(0);
  });

  it('marca estado "error" si la respuesta no tiene la forma esperada', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaFalsa({ noEsPagina: true })));
    const store = crearStore();

    await store.dispatch(cargarProductos({ cooperativaId: 1 }));

    expect(store.getState().catalogo.estado).toBe('error');
    expect(store.getState().catalogo.productos).toEqual([]);
  });

  it('marca estado "error" si algún item del payload no es un Producto válido', async () => {
    const cuerpo = { items: [null, {}], pagina: 1, porPagina: 20, total: 2 };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(respuestaFalsa(cuerpo)));
    const store = crearStore();

    await store.dispatch(cargarProductos({ cooperativaId: 1 }));

    expect(store.getState().catalogo.estado).toBe('error');
    expect(store.getState().catalogo.productos).toEqual([]);
  });
});
