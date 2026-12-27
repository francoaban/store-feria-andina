import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularEnvio, COSTO_ENVIO_BASE, UMBRAL_ENVIO_GRATIS } from './envio.ts';

describe('calcularEnvio · umbral de envío gratis (inclusivo)', () => {
  const casos: Array<{ total: number; esperado: ReturnType<typeof calcularEnvio>; nota: string }> = [
    { total: 0,                                esperado: { costo: 0,                esGratis: true,  umbralGratis: UMBRAL_ENVIO_GRATIS }, nota: 'subtotal 0 no paga envío ("nada" no se cobra)' },
    { total: 0.01,                             esperado: { costo: COSTO_ENVIO_BASE, esGratis: false, umbralGratis: UMBRAL_ENVIO_GRATIS }, nota: 'mínimo positivo paga envío' },
    { total: UMBRAL_ENVIO_GRATIS - 0.01,       esperado: { costo: COSTO_ENVIO_BASE, esGratis: false, umbralGratis: UMBRAL_ENVIO_GRATIS }, nota: 'justo debajo del umbral' },
    { total: UMBRAL_ENVIO_GRATIS,              esperado: { costo: 0,                esGratis: true,  umbralGratis: UMBRAL_ENVIO_GRATIS }, nota: 'justo en el umbral (inclusivo)' },
    { total: UMBRAL_ENVIO_GRATIS + 1,          esperado: { costo: 0,                esGratis: true,  umbralGratis: UMBRAL_ENVIO_GRATIS }, nota: 'arriba del umbral' },
  ];

  for (const { total, esperado, nota } of casos) {
    it(`totalLineas=${total} → ${esperado.esGratis ? 'gratis' : `$${esperado.costo}`} (${nota})`, () => {
      assert.deepEqual(calcularEnvio(total), esperado);
    });
  }
});

describe('calcularEnvio · entradas inválidas', () => {
  const casos: Array<{ valor: unknown; nota: string }> = [
    { valor: -0.01,                     nota: 'negativo' },
    { valor: Number.NaN,                nota: 'NaN' },
    { valor: Number.POSITIVE_INFINITY,  nota: 'Infinity' },
    { valor: '50000',                   nota: 'string' },
    { valor: null,                      nota: 'null' },
    { valor: undefined,                 nota: 'undefined' },
  ];

  for (const { valor, nota } of casos) {
    it(`${nota} lanza RangeError`, () => {
      assert.throws(
        () => calcularEnvio(valor as number),
        (error: unknown) => {
          assert.ok(error instanceof RangeError, 'esperaba RangeError');
          assert.match(error.message, /totalLineas/);
          return true;
        },
      );
    });
  }
});
