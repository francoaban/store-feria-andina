import { calcularDescuento, type Descuento } from './descuentos.ts';

/** Item tal como lo recibe la ruta, ya validado. */
export interface ItemPedido {
  productoId: number;
  cantidad: number;
}

export interface LineaPedido extends ItemPedido, Descuento {
  precioUnitario: number;
}

export interface Pedido {
  id: number;
  cooperativaId: number;
  /** Comprador autenticado que originó el pedido. */
  compradorId: number;
  lineas: LineaPedido[];
  /** Suma de los totales por línea, antes del envío. */
  subtotal: number;
  /** Costo del envío aplicado al pedido (0 si llega a envío gratis). */
  costoEnvio: number;
  /** subtotal + costoEnvio, redondeado a dos decimales. */
  total: number;
}

/** El repositorio marca stock insuficiente lanzando este error; la ruta lo mapea a 409. */
export class SinStock extends Error {
  readonly codigo = 'SIN_STOCK';
  readonly productoId: number;
  readonly disponible: number;
  readonly pedido: number;

  constructor(productoId: number, disponible: number, pedido: number) {
    super(
      `Stock insuficiente para el producto ${productoId}: disponible ${disponible}, pedido ${pedido}.`,
    );
    this.name = 'SinStock';
    this.productoId = productoId;
    this.disponible = disponible;
    this.pedido = pedido;
  }
}

export interface DependenciasPedidos {
  crearPedido: (datos: {
    cooperativaId: number;
    compradorId: number;
    items: ItemPedido[];
  }) => Promise<Pedido>;
}

/** Utilidad compartida para armar una línea a partir de un item y el precio del producto. */
export function armarLinea(item: ItemPedido, precioUnitario: number): LineaPedido {
  const descuento = calcularDescuento(item.cantidad, precioUnitario);
  return { ...item, precioUnitario, ...descuento };
}
