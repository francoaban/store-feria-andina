import { pool } from '../db.ts';

export interface VentaPorProducto {
  productoId: number;
  nombre: string;
  cantidad: number;
  total: number;
}

export interface VentaPorMes {
  mes: string;
  cantidad: number;
  total: number;
}

export async function listarVentasPorProducto(cooperativaId: number): Promise<VentaPorProducto[]> {
  const { rows } = await pool.query<{
    producto_id: number;
    nombre: string;
    cantidad: string;
    total: string;
  }>(
    `SELECT pl.producto_id,
            COALESCE(pl.nombre_producto, pr.nombre) AS nombre,
            SUM(pl.cantidad)::text AS cantidad,
            SUM(pl.total)::text AS total
       FROM pedidos p
       JOIN pedido_lineas pl ON pl.pedido_id = p.id
       JOIN productos pr ON pr.id = pl.producto_id
      WHERE p.cooperativa_id = $1
        AND p.estado = 'entregado'
      GROUP BY pl.producto_id, COALESCE(pl.nombre_producto, pr.nombre)
      ORDER BY SUM(pl.total) DESC`,
    [cooperativaId],
  );
  return rows.map((fila) => ({
    productoId: fila.producto_id,
    nombre: fila.nombre,
    cantidad: Number(fila.cantidad),
    total: Number(fila.total),
  }));
}

export async function listarVentasPorMes(cooperativaId: number): Promise<VentaPorMes[]> {
  const { rows } = await pool.query<{
    mes: string;
    cantidad: string;
    total: string;
  }>(
    `SELECT to_char(date_trunc('month', p.creado_en), 'YYYY-MM') AS mes,
            SUM(pl.cantidad)::text AS cantidad,
            SUM(pl.total)::text AS total
       FROM pedidos p
       JOIN pedido_lineas pl ON pl.pedido_id = p.id
      WHERE p.cooperativa_id = $1
        AND p.estado = 'entregado'
      GROUP BY date_trunc('month', p.creado_en)
      ORDER BY date_trunc('month', p.creado_en) DESC`,
    [cooperativaId],
  );
  return rows.map((fila) => ({
    mes: fila.mes,
    cantidad: Number(fila.cantidad),
    total: Number(fila.total),
  }));
}
