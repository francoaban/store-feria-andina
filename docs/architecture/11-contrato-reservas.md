# Contrato de reservas · Feria Andina

Este documento fija el contrato actual entre pedido, stock y estado, y
sirve de referencia para cualquier feature que hoy quiera "reservar un
producto sin cobrar todavía". Estado del código al cierre del Sprint 3.

## Regla en una línea

**Al crear un pedido, el stock se descuenta inmediatamente en la misma
transacción. No hay reservas temporales ni ventana de expiración.**

Todo lo que sigue deriva de ahí.

## Flujo real (hoy)

`POST /pedidos` corre, en una sola transacción de PostgreSQL:

1. `SELECT ... FOR UPDATE` sobre cada producto involucrado, con los
   `producto_id` **ordenados ascendentemente** (para evitar deadlocks
   cuando dos pedidos concurrentes tocan los mismos productos en
   distinto orden).
2. Valida stock suficiente para **todos** los items; si falla uno, se
   descarta el pedido entero (`SinStock`) y la transacción hace
   rollback. No hay reserva parcial.
3. `UPDATE productos SET stock = stock - $1` por cada producto.
4. `INSERT INTO pedidos` con `estado = 'recibido'` (default).
5. `INSERT INTO pedido_lineas` con precio y descuento vigentes **al
   momento del commit**.
6. `COMMIT`.

Ver [api/src/pedidos/pedidos.repositorio.ts](../../api/src/pedidos/pedidos.repositorio.ts) · función `crearPedido`.

## Ciclo de vida del pedido

Estados válidos (CHECK constraint en `pedidos.estado` y en
`historial_estados_pedido`):

```
recibido  ──►  preparado  ──►  entregado
    │              │
    └──────────────┴─────────►  cancelado
```

Transiciones legales están codificadas en
[api/src/pedidos/pedidos.repositorio.ts](../../api/src/pedidos/pedidos.repositorio.ts)
· función `cambiarEstadoPedido` y sólo la cooperativa dueña del pedido
puede ejecutarlas (`PATCH /pedidos/:id/estado`).

Estados **no existen más** (eliminados en migración 0006): `pendiente`,
`confirmado`, `enviado`. El mapeo histórico fue:
- `pendiente` → `recibido`
- `confirmado` → `recibido`
- `enviado` → `preparado`

## Consecuencias directas del contrato

### 1. No hay "carrito reservado"

El carrito vive **en el cliente** (Redux local). Mientras un comprador
arma su pedido, otro comprador puede agotar el stock: sólo el `POST
/pedidos` ganador obtiene el stock, el otro recibe `409 SIN_STOCK`.

Diseñar el front asumiendo esto: el botón "Confirmar pedido" debe
manejar el error de stock sin culpar al usuario.

### 2. Cancelar un pedido **no** reversa stock automáticamente

Hoy `cambiarEstadoPedido` sólo actualiza `pedidos.estado` y escribe en
`historial_estados_pedido`. Si una cooperativa cancela un pedido ya
creado, el stock queda descontado.

Opciones si en el futuro se decide revertirlo:
- **Automático en la transición `* → cancelado`**: `UPDATE productos
  SET stock = stock + linea.cantidad FROM pedido_lineas WHERE ...`
  dentro de la misma transacción. Ojo con doble cancelación y con
  pedidos antiguos cuyos productos pueden ya no existir.
- **Manual desde el panel admin**: lista la línea y ofrece "reponer
  stock" como acción explícita.
- **Nunca**: la cooperativa repone fuera del sistema. Es la política
  actual por omisión.

### 3. Precio congelado al crear el pedido

`pedido_lineas.precio_unitario`, `monto_descuento`, `total` y
`porcentaje` guardan el valor **vigente al momento del commit**. Cambiar
el precio de un producto después no afecta pedidos ya creados.

## Dead code en el esquema (documentado, no removido)

Estos artefactos de la migración 0004 **siguen existiendo pero nadie los
usa** hoy:

| Artefacto | Estado |
|---|---|
| `pedidos.vence_en` (TIMESTAMPTZ) | siempre `NULL`, no se escribe ni se lee |
| `pedidos_pendientes_vencimiento_idx` | índice parcial `WHERE estado = 'pendiente'` — inalcanzable por el CHECK de 0006 |
| `compras` (tabla completa) | nunca escrita desde el código actual |
| `pedidos.compra_id` | siempre `NULL` |
| `claves_idempotencia_compras` | nunca escrita |
| `token_seguimiento_hash` | nunca generado |

No se borraron porque implementan el flujo de **checkout anónimo con
idempotencia y seguimiento por token cifrado**, que quedó en el
backlog. Si se retoman, hay que alinear los estados de pedido (ver
siguiente sección).

## Si en el futuro se necesitan reservas temporales

Caso que lo justificaría: integrar un gateway de pago (Mercado Pago,
etc.) en el que el pago puede tardar hasta X minutos en confirmarse.

Implementación esperada:

1. **Reintroducir `pendiente`** en el CHECK de `pedidos.estado` y de
   `historial_estados_pedido`. Migración nueva, reversa parcial de
   0006.
2. **Llenar `pedidos.vence_en`** al crear el pedido con `NOW() +
   INTERVAL '15 minutes'` (o el valor que determine el flujo de pago).
3. **Worker / cron** que consulta el índice parcial
   `pedidos_pendientes_vencimiento_idx`:
   ```sql
   SELECT id FROM pedidos
   WHERE estado = 'pendiente' AND vence_en < NOW();
   ```
   y para cada uno, en una transacción: reversa stock (`UPDATE productos
   SET stock = stock + linea.cantidad`) + `UPDATE pedidos SET estado =
   'cancelado'` + insert en `historial_estados_pedido` con `motivo =
   'vencimiento'`.
4. **Webhook de confirmación** que pasa `pendiente → recibido` y anula
   el `vence_en` (`NULL`) para sacarlo del índice parcial.
5. **Idempotencia**: usar `claves_idempotencia_compras` con `AES-GCM`
   cifrado con `TRACKING_TOKEN_KEY` para que reintentos del gateway no
   creen pedidos duplicados.

Diseñar la transacción del paso 3 con `SELECT ... FOR UPDATE SKIP
LOCKED` para que múltiples workers se repartan los pedidos vencidos sin
bloquearse mutuamente.

## Invariantes que debe preservar cualquier cambio

1. **Atomicidad**: `crearPedido` es todo-o-nada. Ningún pedido queda con
   stock descontado y sin `pedidos` insertado, ni al revés.
2. **Determinismo del bloqueo**: los `SELECT ... FOR UPDATE` siguen
   ordenados por `producto_id` ascendente. Cambiar el orden habilita
   deadlocks bajo concurrencia.
3. **Historial completo**: cada transición de estado deja una fila en
   `historial_estados_pedido` (hoy asumido por la función
   `cambiarEstadoPedido`; no hay trigger).
4. **Precio congelado**: nunca recalcular `pedido_lineas` a partir del
   precio actual de productos. Los agregados de `ventas.repositorio.ts`
   leen directo de `pedido_lineas`.
5. **Aislamiento por cooperativa**: cada query de stock / pedido lleva
   `cooperativa_id` en el `WHERE`. Ver
   [10-multitenant-audit.md](./10-multitenant-audit.md).
