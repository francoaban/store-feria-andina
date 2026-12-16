import { describe, expect, it } from 'vitest';
import { productoAgregado } from '../carrito/carritoSlice';
import { renderizarConStore } from '../pruebas/renderizar';
import { crearStore } from '../store';
import { Encabezado } from './Encabezado';

describe('Encabezado', () => {
  it('muestra 0 artículos con el carrito vacío', () => {
    const html = renderizarConStore(<Encabezado />);

    expect(html).toContain('aria-label="0 artículos">0</span>');
  });

  it('suma las cantidades de todas las líneas', () => {
    const store = crearStore();
    store.dispatch(productoAgregado({ id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 5 }));
    store.dispatch(productoAgregado({ id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 5 }));
    store.dispatch(productoAgregado({ id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 5 }));

    expect(renderizarConStore(<Encabezado />, store)).toContain('aria-label="3 artículos">3</span>');
  });

  it('enlaza a los productos y al carrito', () => {
    const html = renderizarConStore(<Encabezado />);

    expect(html).toContain('href="#productos"');
    expect(html).toContain('href="#carrito"');
  });
});
