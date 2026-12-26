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

const UMBRAL_UNIDADES = 10;
const PORCENTAJE_DESCUENTO = 10;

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
 * Calcula el descuento de una línea de pedido. Desde 10 unidades (inclusivo)
 * se aplica un 10 % sobre el subtotal; por debajo, no hay descuento. La
 * `cantidad` debe ser un entero, el precio no puede ser negativo y los montos
 * se redondean a dos decimales.
 */
export function calcularDescuento(cantidad: number, precioUnitario: number): Descuento {
  validarCantidad(cantidad);
  validarNumero(precioUnitario, 'precioUnitario');

  const subtotalCrudo = cantidad * precioUnitario;
  const subtotal = redondearMonto(subtotalCrudo);

  const aplicaDescuento = cantidad >= UMBRAL_UNIDADES && precioUnitario > 0;
  if (!aplicaDescuento) {
    return { subtotal, montoDescuento: 0, total: subtotal, porcentaje: 0 };
  }

  const montoDescuento = redondearMonto(subtotalCrudo * (PORCENTAJE_DESCUENTO / 100));
  const total = redondearMonto(subtotal - montoDescuento);
  return { subtotal, montoDescuento, total, porcentaje: PORCENTAJE_DESCUENTO };
}
