import { describe, expect, it } from 'vitest';
import { renderizarConStore } from '../pruebas/renderizar';
import { crearStore } from '../store';
import { Carrito } from './Carrito';
import type { UsuarioSesion } from '../autenticacion/InicioSesion';
import { productoAgregado } from './carritoSlice';

const olla = { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 5 };

const compradora: UsuarioSesion = {
  id: 77,
  nombre: 'Compradora de prueba',
  email: 'compradora@test.local',
  rol: 'comprador',
  cooperativaId: null,
};

describe('Carrito', () => {
  it('muestra el mensaje de carrito vacío y total 0', () => {
    const html = renderizarConStore(<Carrito usuario={compradora} cooperativaId={1} />);

    expect(html).toContain('El carrito está vacío');
    expect(html).toContain('Total (0 artículos)');
    expect(html).not.toContain('Vaciar carrito');
  });

  it('lista las líneas con su cantidad, subtotal y total', () => {
    const store = crearStore();
    store.dispatch(productoAgregado(olla));
    store.dispatch(productoAgregado(olla));

    const html = renderizarConStore(<Carrito usuario={compradora} cooperativaId={1} />, store);

    expect(html).toContain('Olla de barro');
    expect(html).toContain('Total (2 artículos)');
    expect(html).toContain('25.000,00');
    expect(html).toContain('Vaciar carrito');
  });

  it('usa el singular con un solo artículo', () => {
    const store = crearStore();
    store.dispatch(productoAgregado(olla));

    expect(
      renderizarConStore(<Carrito usuario={compradora} cooperativaId={1} />, store),
    ).toContain('Total (1 artículo)');
  });

  it('da nombre accesible a los botones de cantidad', () => {
    const store = crearStore();
    store.dispatch(productoAgregado(olla));

    const html = renderizarConStore(<Carrito usuario={compradora} cooperativaId={1} />, store);

    expect(html).toContain('aria-label="Quitar una unidad de Olla de barro"');
    expect(html).toContain('aria-label="Agregar una unidad de Olla de barro"');
  });

  it('sin sesión de comprador avisa y deshabilita confirmar', () => {
    const store = crearStore();
    store.dispatch(productoAgregado(olla));

    const html = renderizarConStore(<Carrito usuario={null} cooperativaId={1} />, store);

    expect(html).toContain('Iniciá sesión como comprador para confirmar tu pedido.');
    expect(html).toMatch(/<button[^>]*class="boton-principal"[^>]*disabled/);
  });

  it('con rol cooperativa también deshabilita confirmar', () => {
    const store = crearStore();
    store.dispatch(productoAgregado(olla));
    const coop: UsuarioSesion = {
      id: 1, nombre: 'Coop A', email: 'a@coop.local', rol: 'cooperativa', cooperativaId: 1,
    };

    const html = renderizarConStore(<Carrito usuario={coop} cooperativaId={1} />, store);

    expect(html).toMatch(/<button[^>]*class="boton-principal"[^>]*disabled/);
  });
});
