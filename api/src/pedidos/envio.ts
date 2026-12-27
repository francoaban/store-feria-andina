import { redondearMonto } from './descuentos.ts';

/**
 * Regla de envío por volumen de compra:
 *   - total de líneas 0           → envío gratis (no se cobra envío por "nada")
 *   - total de líneas ≥ $50.000   → envío gratis
 *   - 0 < total de líneas < $50.000 → costo base fijo
 *
 * El "total de líneas" es la suma de los totales por línea DESPUÉS del
 * descuento por volumen, antes de sumar el envío.
 */
export const UMBRAL_ENVIO_GRATIS = 50000;
export const COSTO_ENVIO_BASE = 5000;

export interface Envio {
  costo: number;
  esGratis: boolean;
  umbralGratis: number;
}

/**
 * Calcula el costo de envío a partir del total de líneas del pedido. El total
 * debe ser un número finito y no negativo; devuelve el costo redondeado a dos
 * decimales y el flag `esGratis` para poder mostrarlo o loguearlo sin recalcular.
 */
export function calcularEnvio(totalLineas: number): Envio {
  if (typeof totalLineas !== 'number' || !Number.isFinite(totalLineas) || totalLineas < 0) {
    throw new RangeError(`"totalLineas" debe ser un número finito no negativo, recibí ${totalLineas}.`);
  }

  if (totalLineas === 0 || totalLineas >= UMBRAL_ENVIO_GRATIS) {
    return { costo: 0, esGratis: true, umbralGratis: UMBRAL_ENVIO_GRATIS };
  }
  return {
    costo: redondearMonto(COSTO_ENVIO_BASE),
    esGratis: false,
    umbralGratis: UMBRAL_ENVIO_GRATIS,
  };
}
