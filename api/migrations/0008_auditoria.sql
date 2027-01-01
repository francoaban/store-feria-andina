-- Tabla de eventos de auditoría: quién hizo qué, cuándo, desde dónde.
-- Es append-only: el código escribe acá pero nunca actualiza ni borra.
-- El borrado de usuarios deja usuario_id en NULL pero conserva el snapshot
-- (usuario_email, rol, cooperativa_id) para poder reconstruir la acción.

CREATE TABLE auditoria_eventos (
  id BIGSERIAL PRIMARY KEY,
  fecha TIMESTAMPTZ NOT NULL DEFAULT now(),
  usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
  usuario_email TEXT,
  rol TEXT,
  cooperativa_id INTEGER,
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  entidad_id TEXT,
  request_id TEXT,
  ip TEXT,
  detalle JSONB
);

-- Consultas típicas: "qué pasó en los últimos X" y "qué hizo el usuario Y".
CREATE INDEX auditoria_eventos_fecha_idx ON auditoria_eventos (fecha DESC);
CREATE INDEX auditoria_eventos_usuario_idx ON auditoria_eventos (usuario_id, fecha DESC);
CREATE INDEX auditoria_eventos_entidad_idx ON auditoria_eventos (entidad, entidad_id, fecha DESC);
CREATE INDEX auditoria_eventos_cooperativa_idx ON auditoria_eventos (cooperativa_id, fecha DESC);
