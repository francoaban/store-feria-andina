import { describe, expect, it } from 'vitest';
import { calcularTotal } from './calcularTotal';

describe('calcularTotal', () => {
  it('devuelve 0 para un carrito vacío', () => {
    expect(calcularTotal([])).toBe(0);
  });

  it('aplica el descuento de un producto y redondea a 2 decimales', () => {
    expect(calcularTotal([{ precio: 10.99, cantidad: 3, descuento: 0.15 }])).toBe(28.02);
  });

  it('lanza un error si una cantidad es negativa', () => {
    expect(() => calcularTotal([{ precio: 100, cantidad: -1 }])).toThrow('Cantidad inválida');
  });

  it('suma varios productos, con y sin descuento', () => {
    const total = calcularTotal([
      { precio: 45000, cantidad: 1 },
      { precio: 12500, cantidad: 2, descuento: 0.1 },
    ]);

    expect(total).toBe(67500);
  });

  it('trata un descuento de 1 como producto gratis', () => {
    expect(calcularTotal([{ precio: 4800, cantidad: 2, descuento: 1 }])).toBe(0);
  });

  it('acepta cantidad 0 sin sumar nada', () => {
    expect(calcularTotal([{ precio: 4800, cantidad: 0 }])).toBe(0);
  });

  it('lanza el error aunque la cantidad negativa no sea el primer producto', () => {
    const items = [
      { precio: 100, cantidad: 1 },
      { precio: 50, cantidad: -2 },
    ];

    expect(() => calcularTotal(items)).toThrow('Cantidad inválida');
  });

  it('corrige el error de coma flotante al redondear', () => {
    expect(calcularTotal([{ precio: 0.1, cantidad: 3 }])).toBe(0.3);
  });

  it('redondea medios centavos hacia arriba', () => {
    expect(calcularTotal([{ precio: 10.075, cantidad: 1 }])).toBe(10.08);
    expect(calcularTotal([{ precio: 1.005, cantidad: 1 }])).toBe(1.01);
  });

  it('rechaza descuentos fuera del rango 0 a 1', () => {
    expect(() => calcularTotal([{ precio: 100, cantidad: 1, descuento: -0.1 }]))
      .toThrow('Descuento inválido');
    expect(() => calcularTotal([{ precio: 100, cantidad: 1, descuento: 1.1 }]))
      .toThrow('Descuento inválido');
  });
});
