CREATE TABLE productos (
  id        SERIAL PRIMARY KEY,
  nombre    TEXT NOT NULL,
  categoria TEXT NOT NULL,
  precio    NUMERIC(12, 2) NOT NULL CHECK (precio >= 0)
);

INSERT INTO productos (nombre, categoria, precio) VALUES
  ('Poncho de llama', 'Textiles', 45000),
  ('Olla de barro', 'Cerámica', 12500),
  ('Dulce de cayote', 'Alimentos', 4800);
