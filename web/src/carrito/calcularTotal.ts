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
    return acumulado + item.precio * item.cantidad * (1 - descuento);
  }, 0);

  return Math.round(total * 100) / 100;
}
