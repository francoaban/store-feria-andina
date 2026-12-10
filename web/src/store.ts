import { combineReducers, configureStore } from '@reduxjs/toolkit';
import { carritoReducer } from './carrito/carritoSlice';
import { catalogoReducer } from './catalogo/catalogoSlice';

const reductorRaiz = combineReducers({
  catalogo: catalogoReducer,
  carrito: carritoReducer,
});

export type EstadoRaiz = ReturnType<typeof reductorRaiz>;

/** Crea un store nuevo; los tests lo usan para arrancar de un estado conocido. */
export function crearStore(estadoPrevio?: EstadoRaiz) {
  return configureStore({ reducer: reductorRaiz, preloadedState: estadoPrevio });
}

export const store = crearStore();

export type Despacho = typeof store.dispatch;
