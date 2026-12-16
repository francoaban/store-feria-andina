export interface Producto {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  /** Unidades disponibles. 0 significa sin stock. */
  stock: number;
}
