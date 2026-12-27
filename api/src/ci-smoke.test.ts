import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularDescuento } from './pedidos/descuentos.ts';

// Test de humo para validar que el pipeline de CI corre los tests de api.
// Verifica la regla de negocio: el descuento del 10 % recién aplica desde
// 10 unidades, así que con 5 unidades no hay descuento.
describe('CI smoke · regla de descuento', () => {
  it('con 5 unidades a $100 no aplica descuento', () => {
    const descuento = calcularDescuento(5, 100);
    assert.equal(descuento.subtotal, 500);
    assert.equal(descuento.montoDescuento, 0);
    assert.equal(descuento.total, 500);
    assert.equal(descuento.porcentaje, 0);
  });
});
