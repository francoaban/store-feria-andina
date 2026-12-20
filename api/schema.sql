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
