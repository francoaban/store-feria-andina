import { describe, expect, it } from 'vitest';
import { calcularTotal } from './calcularTotal';

describe('calcularTotal', () => {
  it('devuelve cero para un carrito vacío', () => {
    expect(calcularTotal([])).toBe(0);
  });

  it('aplica el descuento al precio según la cantidad', () => {
    expect(
      calcularTotal([{ precio: 100, cantidad: 2, descuento: 0.25 }]),
    ).toBe(150);
  });

  it('redondea el total a dos decimales', () => {
    expect(calcularTotal([{ precio: 10.129, cantidad: 1 }])).toBe(10.13);
  });

  it('redondea correctamente decimales afectados por precisión binaria', () => {
    expect(calcularTotal([{ precio: 10.075, cantidad: 1 }])).toBe(10.08);
  });

  it('lanza un error si alguna cantidad es negativa', () => {
    expect(() => calcularTotal([{ precio: 100, cantidad: -1 }])).toThrow(
      'Cantidad inválida',
    );
  });
});
