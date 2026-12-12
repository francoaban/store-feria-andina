import { pool } from '../db.ts';

/** Forma en que la API expone un producto. */
export interface ProductoDto {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
}

/** Fila tal como la devuelve `pg`: NUMERIC llega como string para no perder precisión. */
export interface FilaProducto {
  id: number;
  nombre: string;
  categoria: string;
  precio: string;
}

export function aProductoDto(fila: FilaProducto): ProductoDto {
  const precio = Number(fila.precio);
  if (!Number.isFinite(precio)) {
    throw new Error(`Precio inválido en el producto ${fila.id}: "${fila.precio}"`);
  }
  return { id: fila.id, nombre: fila.nombre, categoria: fila.categoria, precio };
}

export async function listarProductos(): Promise<ProductoDto[]> {
  const { rows } = await pool.query<FilaProducto>(
    'SELECT id, nombre, categoria, precio FROM productos ORDER BY nombre',
  );
  return rows.map(aProductoDto);
}
