export interface ItemCarrito {
  precio: number;
  cantidad: number;
  /** Proporción entre 0 y 1 (0.2 = 20 % de descuento). */
  descuento?: number;
}

export function calcularTotal(items: ItemCarrito[]): number {
  const total = items.reduce((acumulado, item) => {
    if (item.cantidad < 0) {
      throw new Error('Cantidad inválida');
    }
    const descuento = item.descuento ?? 0;
    if (!Number.isFinite(descuento) || descuento < 0 || descuento > 1) {
      throw new Error('Descuento inválido');
    }
    return acumulado + item.precio * item.cantidad * (1 - descuento);
  }, 0);

  const tolerancia = Number.EPSILON * 100 * Math.max(1, Math.abs(total));
  const absolutoRedondeado =
    Math.round((Math.abs(total) + tolerancia) * 100) / 100;

  return Math.sign(total) * absolutoRedondeado;
}
