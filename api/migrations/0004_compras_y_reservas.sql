CREATE TABLE compras (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  comprador_nombre       TEXT NOT NULL CHECK (char_length(comprador_nombre) BETWEEN 2 AND 120),
  comprador_email        TEXT NOT NULL CHECK (char_length(comprador_email) <= 254),
  comprador_telefono     TEXT NOT NULL CHECK (char_length(comprador_telefono) BETWEEN 6 AND 30),
  modalidad_entrega      TEXT NOT NULL CHECK (modalidad_entrega IN ('retiro', 'domicilio')),
  calle                  TEXT,
  altura                 TEXT,
  localidad              TEXT,
  provincia              TEXT,
  codigo_postal          TEXT,
  referencias_entrega    TEXT,
  token_seguimiento_hash CHAR(64) NOT NULL UNIQUE,
  creado_en              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (modalidad_entrega = 'retiro' AND calle IS NULL AND altura IS NULL
      AND localidad IS NULL AND provincia IS NULL AND codigo_postal IS NULL)
    OR
    (modalidad_entrega = 'domicilio' AND calle IS NOT NULL AND altura IS NOT NULL
      AND localidad IS NOT NULL AND provincia IS NOT NULL AND codigo_postal IS NOT NULL)
  )
);

ALTER TABLE pedidos
  ADD COLUMN compra_id UUID REFERENCES compras(id) ON DELETE RESTRICT,
  ADD COLUMN estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  ADD COLUMN vence_en TIMESTAMPTZ;

CREATE INDEX pedidos_compra_id_idx ON pedidos (compra_id);
CREATE INDEX pedidos_pendientes_vencimiento_idx ON pedidos (vence_en)
  WHERE estado = 'pendiente' AND vence_en IS NOT NULL;

ALTER TABLE pedido_lineas
  ADD COLUMN nombre_producto TEXT;

CREATE TABLE historial_estados_pedido (
  id              BIGSERIAL PRIMARY KEY,
  pedido_id       INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE RESTRICT,
  estado_anterior TEXT,
  estado_nuevo    TEXT NOT NULL CHECK (estado_nuevo IN ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  motivo          TEXT,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX historial_pedido_fecha_idx ON historial_estados_pedido (pedido_id, creado_en);

CREATE TABLE claves_idempotencia_compras (
  clave              UUID PRIMARY KEY,
  compra_id          UUID NOT NULL UNIQUE REFERENCES compras(id) ON DELETE CASCADE,
  hash_request       CHAR(64) NOT NULL,
  token_cifrado      TEXT NOT NULL,
  token_iv           CHAR(24) NOT NULL,
  token_tag          CHAR(32) NOT NULL,
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX claves_idempotencia_creado_idx ON claves_idempotencia_compras (creado_en);
