CREATE TABLE usuarios (
  id SERIAL PRIMARY KEY,
  cooperativa_id INTEGER REFERENCES cooperativas(id) ON DELETE RESTRICT,
  nombre TEXT NOT NULL CHECK (char_length(nombre) BETWEEN 2 AND 120),
  email TEXT NOT NULL UNIQUE CHECK (char_length(email) BETWEEN 3 AND 254),
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('cooperativa', 'comprador')),
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (rol = 'cooperativa' AND cooperativa_id IS NOT NULL)
    OR
    (rol = 'comprador' AND cooperativa_id IS NULL)
  )
);

CREATE TABLE sesiones (
  id BIGSERIAL PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  vence_en TIMESTAMPTZ NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX sesiones_usuario_id_idx ON sesiones (usuario_id);
CREATE INDEX sesiones_vencimiento_idx ON sesiones (vence_en);
