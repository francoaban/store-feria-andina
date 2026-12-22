import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularDescuento, CantidadNoEntera, redondearMonto } from './descuentos.ts';

/**
 * `node:test` no tiene `it.each`; la emulamos con un `for...of` dentro del
 * `describe`, usando tablas tipadas para que agregar un caso sea agregar
 * una fila. Los casos heterogéneos siguen como `it` individuales porque
 * no caben en una tabla sin columnas basura.
 */

describe('calcularDescuento · umbral de 10 unidades (inclusivo)', () => {
  const casos: Array<{ cantidad: number; porcentaje: 0 | 10; nota: string }> = [
    { cantidad: 9,      porcentaje: 0,  nota: 'justo debajo del umbral' },
    { cantidad: 10,     porcentaje: 10, nota: 'justo en el umbral (inclusivo)' },
    { cantidad: 11,     porcentaje: 10, nota: 'arriba del umbral' },
  ];

  for (const { cantidad, porcentaje, nota } of casos) {
    it(`con ${cantidad} unidades → porcentaje ${porcentaje} (${nota})`, () => {
      const resultado = calcularDescuento(cantidad, 100);
      assert.equal(resultado.porcentaje, porcentaje);
    });
  }
});

describe('calcularDescuento · forma del resultado', () => {
  it('con descuento, subtotal - montoDescuento === total', () => {
    for (const cantidad of [10, 11, 50, 100]) {
      const r = calcularDescuento(cantidad, 100);
      assert.equal(r.subtotal - r.montoDescuento, r.total, `falló con cantidad=${cantidad}`);
      assert.ok(r.montoDescuento >= 0, `descuento negativo con cantidad=${cantidad}`);
      assert.ok(r.total >= 0, `total negativo con cantidad=${cantidad}`);
    }
  });

  it('sin descuento, subtotal === total y montoDescuento === 0', () => {
    const r = calcularDescuento(9, 500);
    assert.equal(r.montoDescuento, 0);
    assert.equal(r.porcentaje, 0);
    assert.equal(r.subtotal, r.total);
  });

});

describe('calcularDescuento · montos decimales', () => {
  const casos: Array<{ cantidad: number; precio: number; esperado: ReturnType<typeof calcularDescuento> }> = [
    { cantidad: 10, precio: 100, esperado: { subtotal: 1000, montoDescuento: 100, total: 900, porcentaje: 10 } },
    { cantidad: 10, precio: 99.99, esperado: { subtotal: 999.9, montoDescuento: 99.99, total: 899.91, porcentaje: 10 } },
    { cantidad: 13, precio: 99.95, esperado: { subtotal: 1299.35, montoDescuento: 129.94, total: 1169.41, porcentaje: 10 } },
  ];

  for (const { cantidad, precio, esperado } of casos) {
    it(`cantidad=${cantidad} precio=${precio} → ${JSON.stringify(esperado)}`, () => {
      assert.deepEqual(calcularDescuento(cantidad, precio), esperado);
    });
  }
});

describe('calcularDescuento · ceros válidos', () => {
  const vacio = { subtotal: 0, montoDescuento: 0, total: 0, porcentaje: 0 };
  const casos: Array<{ cantidad: number; precio: number; nota: string }> = [
    { cantidad: 0,  precio: 100, nota: 'cantidad 0' },
    { cantidad: 10, precio: 0,   nota: 'precio 0 con cantidad ≥ 10' },
    { cantidad: 0,  precio: 0,   nota: 'ambos en 0' },
  ];

  for (const { cantidad, precio, nota } of casos) {
    it(`${nota} → todo en cero`, () => {
      assert.deepEqual(calcularDescuento(cantidad, precio), vacio);
    });
  }
});

describe('calcularDescuento · entradas inválidas', () => {
  const casos: Array<{ cantidad: unknown; precio: unknown; codigo: string; nombre: string; parametro: string }> = [
    { cantidad: '10',                      precio: 100,                        codigo: 'TIPO_INVALIDO',   nombre: 'TipoInvalido',   parametro: 'cantidad' },
    { cantidad: 10,                        precio: null,                       codigo: 'TIPO_INVALIDO',   nombre: 'TipoInvalido',   parametro: 'precioUnitario' },
    { cantidad: undefined,                 precio: 100,                        codigo: 'TIPO_INVALIDO',   nombre: 'TipoInvalido',   parametro: 'cantidad' },
    { cantidad: 10,                        precio: true,                       codigo: 'TIPO_INVALIDO',   nombre: 'TipoInvalido',   parametro: 'precioUnitario' },
    { cantidad: Number.NaN,                precio: 100,                        codigo: 'NUMERO_NO_FINITO', nombre: 'NumeroNoFinito', parametro: 'cantidad' },
    { cantidad: 10,                        precio: Number.NaN,                 codigo: 'NUMERO_NO_FINITO', nombre: 'NumeroNoFinito', parametro: 'precioUnitario' },
    { cantidad: 10,                        precio: Number.POSITIVE_INFINITY,   codigo: 'NUMERO_NO_FINITO', nombre: 'NumeroNoFinito', parametro: 'precioUnitario' },
    { cantidad: Number.NEGATIVE_INFINITY,  precio: 100,                        codigo: 'NUMERO_NO_FINITO', nombre: 'NumeroNoFinito', parametro: 'cantidad' },
    { cantidad: -1,                        precio: 100,                        codigo: 'VALOR_NEGATIVO',  nombre: 'ValorNegativo',  parametro: 'cantidad' },
    { cantidad: 10,                        precio: -0.01,                      codigo: 'VALOR_NEGATIVO',  nombre: 'ValorNegativo',  parametro: 'precioUnitario' },
  ];

  for (const { cantidad, precio, codigo, nombre, parametro } of casos) {
    const valorMalo = parametro === 'cantidad' ? cantidad : precio;
    it(`${parametro}=${String(valorMalo)} lanza ${nombre}`, () => {
      assert.throws(
        () => calcularDescuento(cantidad as number, precio as number),
        (error: unknown) => {
          assert.ok(error instanceof Error, 'esperaba una instancia de Error');
          assert.equal(error.name, nombre);
          assert.equal((error as Error & { codigo: string }).codigo, codigo);
          assert.match(error.message, new RegExp(parametro));
          return true;
        },
      );
    });
  }

  for (const cantidad of [2.5, 9.99, 10.001]) {
    it(`rechaza la cantidad fraccionaria ${cantidad}`, () => {
      assert.throws(
        () => calcularDescuento(cantidad, 100),
        (error: unknown) => {
          assert.ok(error instanceof CantidadNoEntera);
          assert.equal(error.codigo, 'CANTIDAD_NO_ENTERA');
          assert.match(error.message, /cantidad.*entero/);
          return true;
        },
      );
    });
  }
});

describe('redondearMonto', () => {
  const casos: Array<[monto: number, esperado: number]> = [
    [0,       0],
    [0.4,     0.4],
    [0.5,     0.5],
    [99.99,   99.99],
    [1.005,   1.01],
    [1299.355, 1299.36],
  ];

  for (const [monto, esperado] of casos) {
    it(`redondea ${monto} a dos decimales → ${esperado}`, () => {
      assert.equal(redondearMonto(monto), esperado);
    });
  }
});
