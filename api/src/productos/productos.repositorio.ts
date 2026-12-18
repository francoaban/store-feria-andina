import { pool } from '../db.ts';

/** Forma en que la API expone un producto. */
export interface ProductoDto {
  id: number;
  nombre: string;
  categoria: string;
  precio: number;
  stock: number;
}

/** Fila tal como la devuelve `pg`: NUMERIC llega como string para no perder precisión. */
export interface FilaProducto {
  id: number;
  nombre: string;
  categoria: string;
  precio: string;
  stock: number;
}

/** Parámetros ya validados por la capa de ruta. */
export interface ConsultaProductos {
  cooperativaId: number;
  pagina: number;
  porPagina: number;
}

/** Respuesta paginada: `items` y metadatos para que el front sepa cuántas páginas hay. */
export interface PaginaProductos {
  items: ProductoDto[];
  pagina: number;
  porPagina: number;
  total: number;
}

export function aProductoDto(fila: FilaProducto): ProductoDto {
  const precio = Number(fila.precio);
  if (!Number.isFinite(precio)) {
    throw new Error(`Precio inválido en el producto ${fila.id}: "${fila.precio}"`);
  }
  return { id: fila.id, nombre: fila.nombre, categoria: fila.categoria, precio, stock: fila.stock };
}

export async function listarProductos(consulta: ConsultaProductos): Promise<PaginaProductos> {
  const { cooperativaId, pagina, porPagina } = consulta;
  const offset = (pagina - 1) * porPagina;

  const [filas, totales] = await Promise.all([
    pool.query<FilaProducto>(
      `SELECT id, nombre, categoria, precio, stock
         FROM productos
        WHERE cooperativa_id = $1
        ORDER BY nombre
        LIMIT $2 OFFSET $3`,
      [cooperativaId, porPagina, offset],
    ),
    pool.query<{ total: string }>(
      'SELECT COUNT(*)::text AS total FROM productos WHERE cooperativa_id = $1',
      [cooperativaId],
    ),
  ]);

  return {
    items: filas.rows.map(aProductoDto),
    pagina,
    porPagina,
    total: Number(totales.rows[0]?.total ?? 0),
  };
}
