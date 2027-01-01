import type { Pool } from 'pg';
import { pool as poolPorDefecto } from './db.ts';
import { obtenerRequestId } from './correlacion.ts';
import { registrar } from './registro.ts';
import type { RequestAutenticado } from './autenticacion/autenticacion.dominio.ts';

export interface EventoAuditoria {
  accion: string;
  entidad: string;
  entidadId?: string | number | null;
  detalle?: Record<string, unknown>;
}

export interface DependenciasAuditoria {
  pool?: Pool;
}

/**
 * Registra un evento de auditoría en la base. Best-effort: si la escritura
 * falla, deja un log de error pero **no** rompe el pedido del usuario — la
 * auditoría es un efecto secundario, no una precondición del endpoint.
 *
 * La IP se toma de `pedido.ip` (respeta `trust proxy`). El request-id se
 * toma del contexto de correlación para poder cruzar el evento con los
 * logs de ese mismo pedido.
 */
export async function registrarEvento(
  pedido: RequestAutenticado,
  evento: EventoAuditoria,
  dependencias: DependenciasAuditoria = {},
): Promise<void> {
  const pool = dependencias.pool ?? poolPorDefecto;
  const usuario = pedido.usuario;
  const requestId = obtenerRequestId();
  const entidadId = evento.entidadId == null ? null : String(evento.entidadId);

  try {
    await pool.query(
      `INSERT INTO auditoria_eventos
       (usuario_id, usuario_email, rol, cooperativa_id, accion, entidad, entidad_id, request_id, ip, detalle)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        usuario?.id ?? null,
        usuario?.email ?? null,
        usuario?.rol ?? null,
        usuario?.cooperativaId ?? null,
        evento.accion,
        evento.entidad,
        entidadId,
        requestId ?? null,
        pedido.ip ?? null,
        evento.detalle ? JSON.stringify(evento.detalle) : null,
      ],
    );
  } catch (error) {
    registrar('error', 'No se pudo registrar el evento de auditoría', {
      accion: evento.accion,
      entidad: evento.entidad,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
