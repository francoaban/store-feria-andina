-- Comprador autenticado del pedido.
-- Nullable: los pedidos previos a esta migración se crearon sin sesión y no
-- tienen comprador asociado. A partir de aquí, POST /pedidos exige rol
-- 'comprador' (ver api/src/pedidos/pedidos.rutas.ts) y persiste su usuario_id.
ALTER TABLE pedidos
  ADD COLUMN comprador_id INTEGER REFERENCES usuarios(id) ON DELETE RESTRICT;

CREATE INDEX pedidos_comprador_id_idx ON pedidos (comprador_id);
