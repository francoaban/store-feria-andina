import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface Producto {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
}

interface EstadoCatalogo {
  productos: Producto[];
}

const estadoInicial: EstadoCatalogo = {
  productos: [
    { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000 },
    { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500 },
    { id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800 },
  ],
};

const catalogoSlice = createSlice({
  name: 'catalogo',
  initialState: estadoInicial,
  reducers: {
    productosCargados(estado, accion: PayloadAction<Producto[]>) {
      estado.productos = accion.payload;
    },
  },
});

export const { productosCargados } = catalogoSlice.actions;
export const catalogoReducer = catalogoSlice.reducer;
