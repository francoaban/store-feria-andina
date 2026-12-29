UPDATE pedidos
   SET estado = CASE
     WHEN estado IN ('pendiente', 'confirmado') THEN 'recibido'
     WHEN estado = 'enviado' THEN 'preparado'
     ELSE estado
   END
 WHERE estado IN ('pendiente', 'confirmado', 'enviado');

ALTER TABLE pedidos
  DROP CONSTRAINT IF EXISTS pedidos_estado_check,
  ALTER COLUMN estado SET DEFAULT 'recibido',
  ADD CONSTRAINT pedidos_estado_check
    CHECK (estado IN ('recibido', 'preparado', 'entregado', 'cancelado'));

UPDATE historial_estados_pedido
   SET estado_anterior = CASE
     WHEN estado_anterior IN ('pendiente', 'confirmado') THEN 'recibido'
     WHEN estado_anterior = 'enviado' THEN 'preparado'
     ELSE estado_anterior
   END
 WHERE estado_anterior IN ('pendiente', 'confirmado', 'enviado');

UPDATE historial_estados_pedido
   SET estado_nuevo = CASE
     WHEN estado_nuevo IN ('pendiente', 'confirmado') THEN 'recibido'
     WHEN estado_nuevo = 'enviado' THEN 'preparado'
     ELSE estado_nuevo
   END
 WHERE estado_nuevo IN ('pendiente', 'confirmado', 'enviado');

ALTER TABLE historial_estados_pedido
  DROP CONSTRAINT IF EXISTS historial_estados_pedido_estado_nuevo_check,
  ADD CONSTRAINT historial_estados_pedido_estado_anterior_check
    CHECK (estado_anterior IN ('recibido', 'preparado', 'entregado', 'cancelado')),
  ADD CONSTRAINT historial_estados_pedido_estado_nuevo_check
    CHECK (estado_nuevo IN ('recibido', 'preparado', 'entregado', 'cancelado'));
