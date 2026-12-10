import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Producto } from '../catalogo/catalogoSlice';
import type { EstadoRaiz } from '../store';
import { calcularTotal, type ItemCarrito } from './calcularTotal';

export interface LineaCarrito extends ItemCarrito {
  productoId: number;
  nombre: string;
}

export interface EstadoCarrito {
  lineas: LineaCarrito[];
}

const estadoInicial: EstadoCarrito = {
  lineas: [],
};

const carritoSlice = createSlice({
  name: 'carrito',
  initialState: estadoInicial,
  reducers: {
    productoAgregado(estado, accion: PayloadAction<Producto>) {
      const producto = accion.payload;
      const linea = estado.lineas.find((l) => l.productoId === producto.id);
      if (linea) {
        linea.cantidad += 1;
      } else {
        estado.lineas.push({
          productoId: producto.id,
          nombre: producto.nombre,
          precio: producto.precio,
          cantidad: 1,
        });
      }
    },
    cantidadAumentada(estado, accion: PayloadAction<number>) {
      const linea = estado.lineas.find((l) => l.productoId === accion.payload);
      if (linea) {
        linea.cantidad += 1;
      }
    },
    cantidadDisminuida(estado, accion: PayloadAction<number>) {
      const linea = estado.lineas.find((l) => l.productoId === accion.payload);
      if (!linea) {
        return;
      }
      if (linea.cantidad > 1) {
        linea.cantidad -= 1;
      } else {
        estado.lineas = estado.lineas.filter((l) => l.productoId !== accion.payload);
      }
    },
    productoQuitado(estado, accion: PayloadAction<number>) {
      estado.lineas = estado.lineas.filter((l) => l.productoId !== accion.payload);
    },
    carritoVaciado(estado) {
      estado.lineas = [];
    },
  },
});

export const {
  productoAgregado,
  cantidadAumentada,
  cantidadDisminuida,
  productoQuitado,
  carritoVaciado,
} = carritoSlice.actions;
export const carritoReducer = carritoSlice.reducer;

export const seleccionarLineas = (estado: EstadoRaiz) => estado.carrito.lineas;

export const seleccionarCantidadArticulos = (estado: EstadoRaiz) =>
  estado.carrito.lineas.reduce((acumulado, linea) => acumulado + linea.cantidad, 0);

export const seleccionarTotal = (estado: EstadoRaiz) => calcularTotal(estado.carrito.lineas);
