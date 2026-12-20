import { createAsyncThunk, createSelector, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Producto } from '../types';

export type EstadoCarga = 'inicial' | 'cargando' | 'listo' | 'error';

export const PAGINA_POR_DEFECTO = 1;
export const POR_PAGINA_POR_DEFECTO = 20;

interface EstadoCatalogo {
  productos: Producto[];
  estado: EstadoCarga;
  pagina: number;
  porPagina: number;
  total: number;
}

const estadoInicial: EstadoCatalogo = {
  productos: [],
  estado: 'inicial',
  pagina: PAGINA_POR_DEFECTO,
  porPagina: POR_PAGINA_POR_DEFECTO,
  total: 0,
};

export interface ArgsCargarProductos {
  cooperativaId: number;
  pagina?: number;
  porPagina?: number;
}

export interface PaginaProductos {
  items: Producto[];
  pagina: number;
  porPagina: number;
  total: number;
}

interface EstadoCatalogoConCarrito {
  catalogo: { productos: Producto[] };
  carrito: { lineas: Array<{ productoId: number; cantidad: number }> };
}

export const seleccionarProductosDisponibles = createSelector(
  [
    (estado: EstadoCatalogoConCarrito) => estado.catalogo.productos,
    (estado: EstadoCatalogoConCarrito) => estado.carrito.lineas,
  ],
  (productos, lineas) =>
    productos.map((producto) => ({
      ...producto,
      stock: Math.max(
        0,
        producto.stock -
          (lineas.find((linea) => linea.productoId === producto.id)?.cantidad ?? 0),
      ),
    })),
);

function esProducto(valor: unknown): valor is Producto {
  if (typeof valor !== 'object' || valor === null) return false;
  const p = valor as Record<string, unknown>;
  return (
    typeof p.id === 'number' && Number.isInteger(p.id) &&
    typeof p.nombre === 'string' &&
    typeof p.categoria === 'string' &&
    typeof p.precio === 'number' && Number.isFinite(p.precio) &&
    typeof p.stock === 'number' && Number.isInteger(p.stock)
  );
}

function esPaginaProductos(valor: unknown): valor is PaginaProductos {
  if (typeof valor !== 'object' || valor === null) return false;
  const v = valor as Record<string, unknown>;
  return (
    Array.isArray(v.items) &&
    v.items.every(esProducto) &&
    typeof v.pagina === 'number' &&
    typeof v.porPagina === 'number' &&
    typeof v.total === 'number'
  );
}

export const cargarProductos = createAsyncThunk<PaginaProductos, ArgsCargarProductos>(
  'catalogo/cargarProductos',
  async ({ cooperativaId, pagina = PAGINA_POR_DEFECTO, porPagina = POR_PAGINA_POR_DEFECTO }, { rejectWithValue }) => {
    const parametros = new URLSearchParams({
      cooperativaId: String(cooperativaId),
      pagina: String(pagina),
      porPagina: String(porPagina),
    });
    const respuesta = await fetch(`/api/productos?${parametros.toString()}`);
    if (!respuesta.ok) {
      return rejectWithValue(`HTTP ${respuesta.status}`);
    }
    const datos: unknown = await respuesta.json();
    if (!esPaginaProductos(datos)) {
      return rejectWithValue('Respuesta inválida');
    }
    return datos;
  },
);

const catalogoSlice = createSlice({
  name: 'catalogo',
  initialState: estadoInicial,
  reducers: {
    productosCargados(estado, accion: PayloadAction<Producto[]>) {
      estado.productos = accion.payload;
      estado.estado = 'listo';
      estado.pagina = PAGINA_POR_DEFECTO;
      estado.porPagina = accion.payload.length || POR_PAGINA_POR_DEFECTO;
      estado.total = accion.payload.length;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(cargarProductos.pending, (estado) => {
        estado.estado = 'cargando';
      })
      .addCase(cargarProductos.fulfilled, (estado, accion) => {
        estado.productos = accion.payload.items;
        estado.pagina = accion.payload.pagina;
        estado.porPagina = accion.payload.porPagina;
        estado.total = accion.payload.total;
        estado.estado = 'listo';
      })
      .addCase(cargarProductos.rejected, (estado) => {
        estado.productos = [];
        estado.total = 0;
        estado.estado = 'error';
      });
  },
});

export const { productosCargados } = catalogoSlice.actions;
export const catalogoReducer = catalogoSlice.reducer;
