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

export interface DatosProducto {
  nombre: string;
  categoria: string;
  precio: number;
  stock: number;
}

export async function crearProducto(
  cooperativaId: number,
  datos: DatosProducto,
): Promise<ProductoDto> {
  const { rows } = await pool.query<FilaProducto>(
    `INSERT INTO productos (nombre, categoria, precio, stock, cooperativa_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, nombre, categoria, precio, stock`,
    [datos.nombre, datos.categoria, datos.precio, datos.stock, cooperativaId],
  );
  return aProductoDto(rows[0]);
}

export async function actualizarProducto(
  cooperativaId: number,
  productoId: number,
  datos: DatosProducto,
): Promise<ProductoDto | null> {
  const { rows } = await pool.query<FilaProducto>(
    `UPDATE productos
        SET nombre = $1,
            categoria = $2,
            precio = $3,
            stock = $4
      WHERE id = $5 AND cooperativa_id = $6
      RETURNING id, nombre, categoria, precio, stock`,
    [datos.nombre, datos.categoria, datos.precio, datos.stock, productoId, cooperativaId],
  );
  return rows[0] ? aProductoDto(rows[0]) : null;
}

export async function eliminarProducto(
  cooperativaId: number,
  productoId: number,
): Promise<'eliminado' | 'no_encontrado' | 'en_uso'> {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const producto = await cliente.query<{ id: number }>(
      'SELECT id FROM productos WHERE id = $1 AND cooperativa_id = $2',
      [productoId, cooperativaId],
    );
    if (!producto.rows[0]) {
      await cliente.query('ROLLBACK');
      return 'no_encontrado';
    }
    const uso = await cliente.query<{ existe: number }>(
      'SELECT EXISTS (SELECT 1 FROM pedido_lineas WHERE producto_id = $1)::int AS existe',
      [productoId],
    );
    if (uso.rows[0].existe === 1) {
      await cliente.query('ROLLBACK');
      return 'en_uso';
    }
    await cliente.query(
      'DELETE FROM productos WHERE id = $1 AND cooperativa_id = $2',
      [productoId, cooperativaId],
    );
    await cliente.query('COMMIT');
    return 'eliminado';
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}
