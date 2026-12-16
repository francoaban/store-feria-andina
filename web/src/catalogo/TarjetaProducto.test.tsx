// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Producto } from '../types';
import { TarjetaProducto } from './TarjetaProducto';
import estilos from './TarjetaProducto.module.css';

const poncho: Producto = { id: 1, nombre: 'Poncho de llama', categoria: 'Textiles', precio: 45000, stock: 4 };

function parrafoDelPrecio() {
  const precio = screen.getByText(/\$\s*45\.000,00/).closest('p');
  if (!precio) throw new Error('No se encontró el párrafo del precio');
  return precio;
}

afterEach(() => {
  cleanup();
});

describe('TarjetaProducto', () => {
  it('muestra el nombre, el precio en pesos y el stock disponible', () => {
    render(<TarjetaProducto producto={poncho} />);

    expect(screen.getByRole('heading', { level: 3, name: 'Poncho de llama' })).toBeTruthy();
    expect(parrafoDelPrecio().textContent).toMatch(/\$\s*45\.000,00/);
    expect(screen.getByText('Stock disponible: 4 unidades')).toBeTruthy();
    expect(parrafoDelPrecio().className).toContain(estilos.precioDestacado);
  });

  it('usa el singular con una sola unidad', () => {
    render(<TarjetaProducto producto={{ ...poncho, stock: 1 }} />);

    expect(screen.getByText('Stock disponible: 1 unidad')).toBeTruthy();
  });

  it('con stock 0 muestra "Sin stock" y el precio sin negrita', () => {
    render(<TarjetaProducto producto={{ ...poncho, stock: 0 }} />);

    expect(screen.getByText('Sin stock')).toBeTruthy();
    expect(screen.queryByText(/Stock disponible/)).toBeNull();
    expect(parrafoDelPrecio().className).not.toContain(estilos.precioDestacado);
  });
});
