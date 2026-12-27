import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularDescuento } from './pedidos/descuentos.ts';

// Test de humo para validar que el pipeline de CI falla cuando corresponde.
// Afirma, a propósito, una regla de negocio incorrecta: el descuento del 10 %
// recién aplica desde 10 unidades, así que con 5 unidades el total debería
// ser 500, no 450. Borrar este archivo antes de mergear.
describe('CI smoke · regla de descuento (falla a propósito)', () => {
  it('con 5 unidades a $100 NO debería aplicar descuento', () => {
    const descuento = calcularDescuento(5, 100);
    assert.equal(descuento.total, 450);
  });
});
