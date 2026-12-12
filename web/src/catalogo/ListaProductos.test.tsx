import { describe, expect, it } from 'vitest';
import { renderizarConStore } from '../pruebas/renderizar';
import { crearStore } from '../store';
import { productosCargados } from './catalogoSlice';
import { iconoDeCategoria, ListaProductos } from './ListaProductos';

describe('ListaProductos', () => {
  it('muestra una tarjeta por producto del catálogo inicial', () => {
    const html = renderizarConStore(<ListaProductos />);

    expect(html.match(/<article/g)).toHaveLength(3);
    expect(html).toContain('Poncho de llama');
    expect(html).toContain('Olla de barro');
    expect(html).toContain('Dulce de cayote');
  });

  it('muestra un botón para agregar cada producto', () => {
    const html = renderizarConStore(<ListaProductos />);

    expect(html).toContain('aria-label="Agregar Poncho de llama al carrito"');
  });

  it('avisa cuando no hay productos', () => {
    const store = crearStore();
    store.dispatch(productosCargados([]));

    expect(renderizarConStore(<ListaProductos />, store)).toContain('no hay productos');
  });
});

describe('iconoDeCategoria', () => {
  it('devuelve el ícono de una categoría conocida', () => {
    expect(iconoDeCategoria('Textiles')).toBe('🧶');
  });

  it('devuelve un ícono genérico para categorías desconocidas', () => {
    expect(iconoDeCategoria('Joyería')).toBe('🛍️');
  });
});
