import { describe, expect, it } from 'vitest';
import { App } from './App';
import { productoAgregado } from './carrito/carritoSlice';
import { renderizarConStore } from './pruebas/renderizar';
import { crearStore } from './store';

describe('App', () => {
  it('arma la página de la tienda: encabezado, portada, productos, carrito y pie', () => {
    const html = renderizarConStore(<App />);

    expect(html).toContain('<header');
    expect(html).toContain('id="inicio"');
    expect(html).toContain('id="productos"');
    expect(html).toContain('id="carrito"');
    expect(html).toContain('<footer');
  });

  it('tiene un único título principal', () => {
    expect(renderizarConStore(<App />).match(/<h1/g)).toHaveLength(1);
  });

  it('muestra el formulario de inicio de sesión', () => {
    const html = renderizarConStore(<App />);

    expect(html).toContain('Iniciar sesión');
    expect(html).toContain('type="email"');
  });

  it('muestra en el encabezado cuántos artículos hay en el carrito', () => {
    const store = crearStore();
    store.dispatch(productoAgregado({ id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800, stock: 5 }));
    store.dispatch(productoAgregado({ id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800, stock: 5 }));

    expect(renderizarConStore(<App />, store)).toContain('aria-label="2 artículos"');
  });
});
