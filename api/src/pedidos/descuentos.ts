/** Errores del dominio de descuentos: cada uno identifica una causa distinta. */
export class TipoInvalido extends Error {
  readonly codigo = 'TIPO_INVALIDO';
  constructor(parametro: string) {
    super(`"${parametro}" debe ser number.`);
    this.name = 'TipoInvalido';
  }
}

export class NumeroNoFinito extends Error {
  readonly codigo = 'NUMERO_NO_FINITO';
  constructor(parametro: string) {
    super(`"${parametro}" debe ser un número finito.`);
    this.name = 'NumeroNoFinito';
  }
}

export class ValorNegativo extends Error {
  readonly codigo = 'VALOR_NEGATIVO';
  constructor(parametro: string) {
    super(`"${parametro}" no puede ser negativo.`);
    this.name = 'ValorNegativo';
  }
}

export class CantidadNoEntera extends Error {
  readonly codigo = 'CANTIDAD_NO_ENTERA';
  constructor() {
    super('"cantidad" debe ser un número entero.');
    this.name = 'CantidadNoEntera';
  }
}

export interface Descuento {
  subtotal: number;
  montoDescuento: number;
  total: number;
  porcentaje: number;
}

/**
 * Escala de descuento por volumen (inclusiva en cada umbral):
 *   - cantidad <  10          → 0 %
 *   - 10 ≤ cantidad < 50      → 5 %
 *   - cantidad ≥ 50           → 10 %
 */
const UMBRAL_DESCUENTO_MEDIO = 10;
const UMBRAL_DESCUENTO_ALTO = 50;
const PORCENTAJE_MEDIO = 5;
const PORCENTAJE_ALTO = 10;

export type PorcentajeDescuento = 0 | typeof PORCENTAJE_MEDIO | typeof PORCENTAJE_ALTO;

function porcentajePorCantidad(cantidad: number): PorcentajeDescuento {
  if (cantidad >= UMBRAL_DESCUENTO_ALTO) return PORCENTAJE_ALTO;
  if (cantidad >= UMBRAL_DESCUENTO_MEDIO) return PORCENTAJE_MEDIO;
  return 0;
}

/** Redondea un monto a dos decimales y compensa errores comunes de punto flotante. */
export function redondearMonto(monto: number): number {
  return Math.round((monto + Number.EPSILON) * 100) / 100;
}

function validarNumero(valor: unknown, parametro: string): asserts valor is number {
  if (typeof valor !== 'number') throw new TipoInvalido(parametro);
  if (!Number.isFinite(valor)) throw new NumeroNoFinito(parametro);
  if (valor < 0) throw new ValorNegativo(parametro);
}

function validarCantidad(cantidad: unknown): asserts cantidad is number {
  validarNumero(cantidad, 'cantidad');
  if (!Number.isInteger(cantidad)) throw new CantidadNoEntera();
}

/**
 * Calcula el descuento de una línea de pedido según la escala por volumen:
 * desde 10 unidades aplica 5 %, desde 50 pasa a 10 %. La `cantidad` debe ser
 * un entero, el precio no puede ser negativo y los montos se redondean a dos
 * decimales.
 */
export function calcularDescuento(cantidad: number, precioUnitario: number): Descuento {
  validarCantidad(cantidad);
  validarNumero(precioUnitario, 'precioUnitario');

  const subtotalCrudo = cantidad * precioUnitario;
  const subtotal = redondearMonto(subtotalCrudo);

  const porcentaje = porcentajePorCantidad(cantidad);
  if (porcentaje === 0 || precioUnitario === 0) {
    return { subtotal, montoDescuento: 0, total: subtotal, porcentaje: 0 };
  }

  const montoDescuento = redondearMonto(subtotalCrudo * (porcentaje / 100));
  const total = redondearMonto(subtotal - montoDescuento);
  return { subtotal, montoDescuento, total, porcentaje };
}
