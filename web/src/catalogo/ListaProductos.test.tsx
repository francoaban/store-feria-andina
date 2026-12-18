import { describe, expect, it } from 'vitest';
import { renderizarConStore } from '../pruebas/renderizar';
import { crearStore } from '../store';
import { productosCargados } from './catalogoSlice';
import { iconoDeCategoria, ListaProductos } from './ListaProductos';

const productosFeria = [
  { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 4 },
  { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 7 },
  { id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800, stock: 12 },
];

function storeConProductos() {
  const store = crearStore();
  store.dispatch(productosCargados(productosFeria));
  return store;
}

describe('ListaProductos', () => {
  it('muestra una tarjeta por producto cargado', () => {
    const html = renderizarConStore(<ListaProductos />, storeConProductos());

    expect(html.match(/<article/g)).toHaveLength(3);
    expect(html).toContain('Poncho de llama');
    expect(html).toContain('Olla de barro');
    expect(html).toContain('Dulce de cayote');
  });

  it('muestra un botón para agregar cada producto', () => {
    const html = renderizarConStore(<ListaProductos />, storeConProductos());

    expect(html).toContain('aria-label="Agregar Poncho de llama al carrito"');
  });

  it('avisa cuando no hay productos', () => {
    expect(renderizarConStore(<ListaProductos />)).toContain('no hay productos');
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
