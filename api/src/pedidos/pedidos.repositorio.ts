import type { PoolClient } from 'pg';
import { pool } from '../db.ts';
import { redondearMonto } from './descuentos.ts';
import { calcularEnvio } from './envio.ts';
import {
  armarLinea,
  SinStock,
  type ItemPedido,
  type LineaPedido,
  type Pedido,
} from './pedidos.dominio.ts';

interface FilaProductoBloqueada {
  id: number;
  precio: string;
  stock: number;
}

/** Suma las cantidades por productoId: la ruta permite repetir un producto en varias líneas. */
function consolidarPorProducto(items: ItemPedido[]): Map<number, number> {
  const consolidado = new Map<number, number>();
  for (const item of items) {
    consolidado.set(item.productoId, (consolidado.get(item.productoId) ?? 0) + item.cantidad);
  }
  return consolidado;
}

async function bloquearProductos(
  cliente: PoolClient,
  cooperativaId: number,
  ids: number[],
): Promise<Map<number, FilaProductoBloqueada>> {
  // SELECT FOR UPDATE con los ids ordenados: bloquea cada fila una sola vez y
  // siempre en el mismo orden, así dos pedidos concurrentes no se deadlockean.
  const { rows } = await cliente.query<FilaProductoBloqueada>(
    `SELECT id, precio, stock
       FROM productos
      WHERE cooperativa_id = $1 AND id = ANY($2::int[])
      ORDER BY id
      FOR UPDATE`,
    [cooperativaId, ids],
  );
  return new Map(rows.map((fila) => [fila.id, fila]));
}

function precioDeFila(fila: FilaProductoBloqueada): number {
  const precio = Number(fila.precio);
  if (!Number.isFinite(precio)) {
    throw new Error(`Precio inválido en el producto ${fila.id}: "${fila.precio}"`);
  }
  return precio;
}

/**
 * Devuelve la fila bloqueada o lanza: la ausencia aquí es un bug interno
 * (la validación previa ya habría rechazado al productoId con `SinStock`).
 * Disfrazarlo de `SinStock` ocultaría el error real detrás de un 409.
 */
function filaBloqueadaDe(
  productos: Map<number, FilaProductoBloqueada>,
  productoId: number,
): FilaProductoBloqueada {
  const fila = productos.get(productoId);
  if (!fila) {
    throw new Error(
      `Invariante violada: el producto ${productoId} no está en el set bloqueado por bloquearProductos.`,
    );
  }
  return fila;
}

/**
 * Crea un pedido en una transacción. Lanza `SinStock` si no alcanza el stock
 * de alguna línea; en ese caso no se descuenta nada ni se persiste el pedido.
 *
 * Todas las consultas van parametrizadas (ver AGENTS.md): los valores viajan
 * como `$N`, nunca interpolados en el SQL.
 */
export async function crearPedido(datos: {
  cooperativaId: number;
  compradorId: number;
  items: ItemPedido[];
}): Promise<Pedido> {
  const { cooperativaId, compradorId, items } = datos;
  const pedidoPorProducto = consolidarPorProducto(items);
  const idsOrdenados = [...pedidoPorProducto.keys()].sort((a, b) => a - b);

  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');

    const productos = await bloquearProductos(cliente, cooperativaId, idsOrdenados);

    // Validar todo antes de mutar: "todo o nada".
    for (const [productoId, cantidadTotal] of pedidoPorProducto) {
      const fila = productos.get(productoId);
      const disponible = fila?.stock ?? 0;
      if (!fila || disponible < cantidadTotal) {
        throw new SinStock(productoId, disponible, cantidadTotal);
      }
    }

    // Deducir stock de cada producto una sola vez (por si vinieron líneas repetidas).
    for (const [productoId, cantidadTotal] of pedidoPorProducto) {
      await cliente.query(
        `UPDATE productos
            SET stock = stock - $1
          WHERE id = $2 AND cooperativa_id = $3`,
        [cantidadTotal, productoId, cooperativaId],
      );
    }

    // Armar las líneas de la respuesta con el precio vigente en la base.
    // En este punto la validación previa garantiza que `productos` tiene fila
    // para cada productoId; si no la tuviera sería un bug interno, no un
    // SinStock, por eso `filaBloqueadaDe` lanza Error en vez de disfrazarlo.
    const lineas: LineaPedido[] = items.map((item) =>
      armarLinea(item, precioDeFila(filaBloqueadaDe(productos, item.productoId))),
    );

    const subtotal = redondearMonto(lineas.reduce((acc, linea) => acc + linea.total, 0));
    const envio = calcularEnvio(subtotal);
    const total = redondearMonto(subtotal + envio.costo);

    const { rows: filasPedido } = await cliente.query<{ id: number }>(
      `INSERT INTO pedidos (cooperativa_id, comprador_id, total, costo_envio)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [cooperativaId, compradorId, total, envio.costo],
    );
    const pedidoId = filasPedido[0].id;

    for (const linea of lineas) {
      await cliente.query(
        `INSERT INTO pedido_lineas
            (pedido_id, producto_id, cantidad, precio_unitario,
             subtotal, monto_descuento, total, porcentaje)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          pedidoId,
          linea.productoId,
          linea.cantidad,
          linea.precioUnitario,
          linea.subtotal,
          linea.montoDescuento,
          linea.total,
          linea.porcentaje,
        ],
      );
    }

    await cliente.query('COMMIT');
    return {
      id: pedidoId,
      cooperativaId,
      compradorId,
      lineas,
      subtotal,
      costoEnvio: envio.costo,
      total,
    };
  } catch (error) {
    // Un ROLLBACK que falle no debe tapar el error real (por ejemplo un `SinStock`).
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}

export type EstadoPedido = 'recibido' | 'preparado' | 'entregado' | 'cancelado';

const TRANSICIONES_PEDIDO: Record<EstadoPedido, EstadoPedido[]> = {
  recibido: ['preparado', 'cancelado'],
  preparado: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
};

export function esTransicionValida(
  estadoActual: EstadoPedido,
  nuevoEstado: EstadoPedido,
): boolean {
  return TRANSICIONES_PEDIDO[estadoActual].includes(nuevoEstado);
}

export async function cambiarEstadoPedido(
  pedidoId: number,
  cooperativaId: number,
  nuevoEstado: EstadoPedido,
): Promise<{ id: number; estado: EstadoPedido }> {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await cliente.query<{ id: number; cooperativa_id: number; estado: EstadoPedido }>(
      `SELECT id, cooperativa_id, estado
         FROM pedidos
        WHERE id = $1
        FOR UPDATE`,
      [pedidoId],
    );
    const pedido = resultado.rows[0];
    if (!pedido) {
      throw new Error('PEDIDO_NO_ENCONTRADO');
    }
    if (pedido.cooperativa_id !== cooperativaId) {
      throw new Error('PEDIDO_DE_OTRA_COOPERATIVA');
    }
    if (!esTransicionValida(pedido.estado, nuevoEstado)) {
      throw new Error('TRANSICION_INVALIDA');
    }

    await cliente.query(
      `UPDATE pedidos SET estado = $1 WHERE id = $2`,
      [nuevoEstado, pedidoId],
    );
    await cliente.query(
      `INSERT INTO historial_estados_pedido
          (pedido_id, estado_anterior, estado_nuevo)
       VALUES ($1, $2, $3)`,
      [pedidoId, pedido.estado, nuevoEstado],
    );
    await cliente.query('COMMIT');
    return { id: pedidoId, estado: nuevoEstado };
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}
