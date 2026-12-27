import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularDescuento, CantidadNoEntera, redondearMonto } from './descuentos.ts';

/**
 * `node:test` no tiene `it.each`; la emulamos con un `for...of` dentro del
 * `describe`, usando tablas tipadas para que agregar un caso sea agregar
 * una fila. Los casos heterogéneos siguen como `it` individuales porque
 * no caben en una tabla sin columnas basura.
 */

describe('calcularDescuento · escala 0 / 5 / 10 por volumen', () => {
  const casos: Array<{ cantidad: number; porcentaje: 0 | 5 | 10; nota: string }> = [
    { cantidad: 9,   porcentaje: 0,  nota: 'justo debajo del primer umbral' },
    { cantidad: 10,  porcentaje: 5,  nota: 'justo en el umbral de 5 % (inclusivo)' },
    { cantidad: 11,  porcentaje: 5,  nota: 'tramo medio' },
    { cantidad: 49,  porcentaje: 5,  nota: 'justo debajo del salto a 10 %' },
    { cantidad: 50,  porcentaje: 10, nota: 'justo en el umbral de 10 % (inclusivo)' },
    { cantidad: 100, porcentaje: 10, nota: 'arriba del umbral de 10 %' },
  ];

  for (const { cantidad, porcentaje, nota } of casos) {
    it(`con ${cantidad} unidades → porcentaje ${porcentaje} (${nota})`, () => {
      const resultado = calcularDescuento(cantidad, 100);
      assert.equal(resultado.porcentaje, porcentaje);
    });
  }
});

describe('calcularDescuento · forma del resultado', () => {
  // Cada cantidad arranca su propio `it`: un fallo en una no corta las demás
  // y el reporter lista el caso puntual sin tener que leer el mensaje.
  for (const cantidad of [10, 11, 50, 100]) {
    it(`con descuento (cantidad=${cantidad}): subtotal - montoDescuento === total`, () => {
      const r = calcularDescuento(cantidad, 100);
      assert.equal(r.subtotal - r.montoDescuento, r.total);
      assert.ok(r.montoDescuento >= 0, 'montoDescuento no debe ser negativo');
      assert.ok(r.total >= 0, 'total no debe ser negativo');
    });
  }

  it('sin descuento, subtotal === total y montoDescuento === 0', () => {
    const r = calcularDescuento(9, 500);
    assert.equal(r.montoDescuento, 0);
    assert.equal(r.porcentaje, 0);
    assert.equal(r.subtotal, r.total);
  });

});

describe('calcularDescuento · montos decimales', () => {
  const casos: Array<{ cantidad: number; precio: number; esperado: ReturnType<typeof calcularDescuento> }> = [
    // Tramo 5 % (10 ≤ cantidad < 50)
    { cantidad: 10, precio: 100,   esperado: { subtotal: 1000,    montoDescuento: 50,    total: 950,     porcentaje: 5  } },
    { cantidad: 10, precio: 99.99, esperado: { subtotal: 999.9,   montoDescuento: 50,    total: 949.9,   porcentaje: 5  } },
    { cantidad: 13, precio: 99.95, esperado: { subtotal: 1299.35, montoDescuento: 64.97, total: 1234.38, porcentaje: 5  } },
    // Tramo 10 % (cantidad ≥ 50)
    { cantidad: 50, precio: 100,   esperado: { subtotal: 5000,    montoDescuento: 500,   total: 4500,    porcentaje: 10 } },
    { cantidad: 50, precio: 99.99, esperado: { subtotal: 4999.5,  montoDescuento: 499.95, total: 4499.55, porcentaje: 10 } },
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

describe('calcularDescuento · casos borde numéricos', () => {
  it('trata -0 en cantidad como cero (sin descuento, todo en cero)', () => {
    // -0 pasa Number.isInteger y no es negativo (-0 >= 0 es true), por lo que
    // la validación lo acepta; el cálculo debe producir el mismo vacío que 0.
    assert.deepEqual(
      calcularDescuento(-0, 100),
      { subtotal: 0, montoDescuento: 0, total: 0, porcentaje: 0 },
    );
  });

  it('trata -0 en precioUnitario como cero (cantidad ≥ 10 no dispara descuento)', () => {
    assert.deepEqual(
      calcularDescuento(10, -0),
      { subtotal: 0, montoDescuento: 0, total: 0, porcentaje: 0 },
    );
  });

  it('aplica descuento a una cantidad muy grande sin perder la invariante', () => {
    // 1_000_000 unidades a $1234.56 produce montos con 8+ dígitos enteros;
    // la propiedad clave es que subtotal - montoDescuento === total tras el
    // redondeo a dos decimales, no un valor literal.
    const r = calcularDescuento(1_000_000, 1234.56);
    assert.equal(r.porcentaje, 10);
    assert.equal(redondearMonto(r.subtotal - r.montoDescuento), r.total);
    assert.ok(Number.isFinite(r.subtotal));
    assert.ok(Number.isFinite(r.montoDescuento));
    assert.ok(Number.isFinite(r.total));
  });

  it('redondea precios con más de dos decimales en el subtotal y en el descuento', () => {
    // 1 × 1.235 → 1.235 → 1.24 tras redondear el subtotal; sin descuento porque
    // la cantidad está bajo el umbral.
    assert.deepEqual(
      calcularDescuento(1, 1.235),
      { subtotal: 1.24, montoDescuento: 0, total: 1.24, porcentaje: 0 },
    );
  });

  it('redondea precios con más de dos decimales cuando se aplica el 5 %', () => {
    // 10 × 1.2345 = 12.345 → subtotal 12.35; descuento 5 % = 0.61725 → 0.62;
    // total = 12.35 - 0.62 = 11.73.
    const r = calcularDescuento(10, 1.2345);
    assert.equal(r.subtotal, 12.35);
    assert.equal(r.montoDescuento, 0.62);
    assert.equal(r.total, 11.73);
    assert.equal(r.porcentaje, 5);
  });

  it('redondea precios con más de dos decimales cuando se aplica el 10 %', () => {
    // 50 × 1.2345 = 61.725; el redondeo a dos decimales en float cae a 61.72
    // (6172.499... antes de Math.round). Descuento 10 % = 6.1725 → 6.17;
    // total = 61.72 - 6.17 = 55.55.
    const r = calcularDescuento(50, 1.2345);
    assert.equal(r.subtotal, 61.72);
    assert.equal(r.montoDescuento, 6.17);
    assert.equal(r.total, 55.55);
    assert.equal(r.porcentaje, 10);
  });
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
