import { configureStore } from '@reduxjs/toolkit';
import { catalogoReducer } from './catalogo/catalogoSlice';

export const store = configureStore({
  reducer: {
    catalogo: catalogoReducer,
  },
});

export type EstadoRaiz = ReturnType<typeof store.getState>;
export type Despacho = typeof store.dispatch;
