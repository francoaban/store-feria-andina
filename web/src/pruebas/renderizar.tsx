import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';
import { crearStore } from '../store';

type StoreTienda = ReturnType<typeof crearStore>;

/** Renderiza un componente con un store propio y devuelve el HTML resultante. */
export function renderizarConStore(componente: ReactElement, store: StoreTienda = crearStore()) {
  return renderToStaticMarkup(<Provider store={store}>{componente}</Provider>);
}
