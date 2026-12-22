CREATE TABLE cooperativas (
  id     SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL UNIQUE
);

INSERT INTO cooperativas (nombre) VALUES
  ('Feria Andina');

CREATE TABLE productos (
  id             SERIAL PRIMARY KEY,
  nombre         TEXT NOT NULL,
  categoria      TEXT NOT NULL,
  precio         NUMERIC(12, 2) NOT NULL CHECK (precio >= 0),
  stock          INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  cooperativa_id INTEGER NOT NULL REFERENCES cooperativas(id)
);

CREATE INDEX productos_cooperativa_id_idx ON productos (cooperativa_id);

INSERT INTO productos (nombre, categoria, precio, stock, cooperativa_id) VALUES
  ('Poncho de llama', 'Textiles', 45000, 4, 1),
  ('Olla de barro', 'Cerámica', 12500, 7, 1),
  ('Dulce de cayote', 'Alimentos', 4800, 12, 1);

CREATE TABLE pedidos (
  id             SERIAL PRIMARY KEY,
  cooperativa_id INTEGER NOT NULL REFERENCES cooperativas(id),
  total          NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX pedidos_cooperativa_id_idx ON pedidos (cooperativa_id);

CREATE TABLE pedido_lineas (
  id              SERIAL PRIMARY KEY,
  pedido_id       INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  producto_id     INTEGER NOT NULL REFERENCES productos(id),
  cantidad        INTEGER NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(12, 2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal        NUMERIC(14, 2) NOT NULL CHECK (subtotal >= 0),
  monto_descuento NUMERIC(14, 2) NOT NULL CHECK (monto_descuento >= 0),
  total           NUMERIC(14, 2) NOT NULL CHECK (total >= 0),
  porcentaje      NUMERIC(5, 2)  NOT NULL CHECK (porcentaje >= 0)
);

CREATE INDEX pedido_lineas_pedido_id_idx ON pedido_lineas (pedido_id);
