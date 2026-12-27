-- Envío por volumen: a partir de $50.000 de subtotal es gratis; el resto paga
-- un costo base. El dominio (api/src/pedidos/envio.ts) es la única autoridad
-- del cálculo; esta columna persiste el valor ya aplicado al pedido.
ALTER TABLE pedidos
  ADD COLUMN costo_envio NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (costo_envio >= 0);
