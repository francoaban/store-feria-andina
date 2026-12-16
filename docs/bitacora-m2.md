# Bitácora M2 · Diseño de la API de pedidos

## Herramienta usada

- Copilot y Claude Code como apoyo para revisar y documentar el diseño.
- Estado de M2: el diseño de pedidos está aprobado desde el 2026-12-13 y revisado el 2026-12-16; su implementación en la API sigue pendiente.
- El front todavía muestra datos locales y no consume la API. La API no cuenta aún con endpoints de pedidos.

## Cadena de prompts

### Paso 1 · Modelo de datos

- Prompt (literal, few-shot con el estilo del repo):

  > "Sos ingeniero backend de Feria Andina (Node + Express + PostgreSQL, TypeScript estricto, nombres de dominio en español). Proponé el modelo de datos para pedidos que soporte: pedido con varias líneas, copia histórica de nombre/precio/cooperativa por línea, estado con historial y UUID como id. Devolvé (1) un diagrama de entidades, (2) el SQL de migración y (3) una tabla con decisiones y motivo. Ejemplo de estilo: `productos(id SERIAL, nombre TEXT NOT NULL, precio NUMERIC(12,2))` ya existente."

- Qué revisé: los resultados generados y el diseño volcado en [api-pedidos.md](./api-pedidos.md) (§2).
- Qué corregí y por qué:
  - **Nombres de columnas:** la IA proponía `cooperativaId` y `nombreProducto` en SQL; se cambió a `cooperativa_id` y `nombre_producto` para respetar la convención `snake_case` de PostgreSQL ya usada en la tabla `productos`.
  - **Tipos monetarios:** se propuso `FLOAT` para `precio_unitario` y `total`; se corrigió a `NUMERIC(12,2)` con `CHECK (>= 0)` para evitar errores de precisión en centavos (coherente con `productos.precio`).
  - **Copia histórica:** el primer borrador referenciaba `producto_id` sin copiar `nombre_producto` ni `precio_unitario` en la línea; se agregó la copia porque un cambio posterior del producto no debe alterar pedidos pasados.
  - **Historial separado:** la IA quería un único campo `estados TEXT[]` en `pedidos`; se corrigió a una tabla `historial_estados_pedido` con `creado_en` y `motivo`, para poder auditar quién cambió qué y cuándo.
  - **UUID como id:** se descartó `BIGSERIAL` para evitar IDOR (OWASP A01) en la vista pública.
- Entregable aprobado y usado como entrada del Paso 2: §2 del diseño (diagrama, migración y tabla de decisiones).

### Paso 2 · Contrato de endpoints y reglas de negocio

- Prompt: no se conservó el texto literal; se trabajó sobre la propuesta de clase y el diseño registrado en [api-pedidos.md](./api-pedidos.md).
- Qué revisé: alcance, modelo de datos, rutas, validaciones, errores HTTP, seguridad, concurrencia y pruebas propuestas.
- Qué quedó documentado y por qué:
  - El servidor calcula precios y total; el cliente envía identificadores y cantidades.
  - Crear un pedido y descontar stock se realiza en una transacción; las líneas guardan una copia histórica del producto.
  - Un pedido puede incluir productos de varias cooperativas. Se pospone dividirlo en subpedidos hasta que exista una necesidad de gestión de envíos por separado.
  - Se proponen UUID, historial y una máquina de estados explícita; la consulta pública no expone email ni teléfono y las acciones administrativas requieren token.
  - El alcance no incluye pagos, envíos, cuentas, listados paginados ni administración de productos/cooperativas. Las validaciones se plantean sin dependencias nuevas.
- Estado de los cambios en el árbol de trabajo:
  - Se agregó `stock` al tipo y a los datos locales de productos, y se crearon `TarjetaProducto`, sus estilos y pruebas. La tarjeta aún no está integrada en `ListaProductos`.
  - Se movió el tipo `Producto` a `web/src/types.ts` y se actualizaron usos y fixtures; también se actualizaron guías de arquitectura para organizar la API por dominio.
  - `calcularTotal` usa actualmente `Math.round(total * 100) / 100`; los cambios de trabajo también retiraron validaciones de descuentos y pruebas de medios centavos. Este punto queda pendiente de revisión.
  - No se implementaron endpoints ni migraciones de pedidos. Los cambios mencionados siguen sin confirmar en Git.
- Verificación del árbol actual: `npm run lint`, `npm run typecheck` y `npm test` pasaron el 2026-12-15; se reportaron 55 pruebas del front y 17 de la API. No son pruebas de pedidos, cuya implementación sigue pendiente.
- Revisión posterior (2026-12-16): la lectura cruzada con el código reveló que varias piezas del diseño figuraban como "existentes" cuando en realidad son **por implementar**. El detalle y las correcciones quedan en el Paso 3.

### Paso 3 · Revisión del diseño y correcciones aplicadas (2026-12-16)

- Prompt: revisar el diseño en [api-pedidos.md](./api-pedidos.md) contra el estado real del árbol (`api/src/config.ts`, `db.ts`, `errores.ts`, `productos/productos.repositorio.ts`) y una tabla de riesgos propuesta por el equipo.
- Qué revisé: la coherencia entre el diseño aprobado y el código actual, la seguridad del UUID como enlace público, la idempotencia del POST, el modelo monetario y la organización de middlewares.
- Correcciones aplicadas al diseño (§10 de `api-pedidos.md` resume la tabla completa):
  - **Bloqueantes.** El total se calcula en memoria **antes** del `INSERT pedidos` para cumplir con `NOT NULL`; la migración ahora describe los cuatro pasos (cooperativas, columnas, backfill con verificación de nulos, `SET NOT NULL`); la reserva de stock se libera con una tarea programada idempotente a las 48 h.
  - **Seguridad.** El UUID se documenta como **token de acceso tipo bearer** para la vista pública, con rate limiting en `GET /pedidos/:id` y evaluación de un token de seguimiento revocable como mejora pendiente. `ADMIN_TOKEN` se restringe explícitamente a entornos confiables y queda prohibido incluirlo en bundles del front.
  - **Reintentos.** `POST /pedidos` acepta `Idempotency-Key`; se agrega la tabla `claves_idempotencia_pedidos` (TTL 24 h) y el código `CLAVE_IDEMPOTENCIA_EN_USO` (409) cuando se reutiliza la clave con otro body.
  - **Consistencia documental.** `ADMIN_TOKEN`, `enTransaccion`, `detalles` en `ErrorHttp` y los campos `stock`/`cooperativa` en el DTO de productos se marcan como **por implementar**, no como existentes.
  - **Contrato.** El orden por endpoint queda `415 → 413/400 → 400 forma → 401 auth → 404 → 422 → 409`, con una justificación breve. `detalles` pasa a ser una lista tipada (`DetalleError` con `campo?`, `codigo`, `mensaje`, `contexto?`) común a todos los endpoints.
  - **Arquitectura.** `autenticacionAdmin.ts` se mueve a `pedidos/` hasta que otro dominio lo use; `requiereJson.ts` se mantiene en `middlewares/` porque ya es transversal.
  - **Dinero y auditoría.** `precio_unitario` y `total` ganan topes (`≤ 999 999,99` y `≤ 9 999 999,99`); el historial pasa a `ON DELETE RESTRICT` y se documenta que los pedidos no se borran físicamente (cancelación lógica); la serialización monetaria usa `.toFixed(2)` hasta cerrar ADR-002.
- No se modificó código de aplicación en este paso: los cambios viven solo en documentación.

### Paso 4 · Revisión de skills y correcciones aplicadas

- Prompt: revisar las tres skills de `.agents/skills/` frente a la rúbrica de M2 (prompts estructurados, contexto y ejemplos, revisión crítica) y al estado real del repo.
- Qué revisé: los tres archivos `SKILL.md`, la guía de arquitectura, el diseño de pedidos y la cobertura de few-shot.
- Hallazgos y correcciones aplicadas sobre las skills:
  - `nuevo-endpoint` ya tenía few-shot con `GET /productos` y referencias a `api/src/app.ts` y `errores.ts`: queda sin cambios. Mejora pendiente (no bloqueante): pedir confirmación cuando el contrato tiene decisiones abiertas antes de implementar.
  - `debug-error`: **aplicado**. Se cambió "enumerá máximamente las dos hipótesis" por "enumerá hasta dos hipótesis" y se agregó la cláusula "si el error no se puede reproducir, informá la limitación y no afirmes una causa" ([.agents/skills/debug-error/SKILL.md:29](.agents/skills/debug-error/SKILL.md#L29)). Motivo: la redacción anterior era ambigua y permitía afirmar causas sin evidencia.
  - `refactor-seguro`: **aplicado**. Se agregó un ejemplo few-shot tomado del repo (extracción de `redondearPesos` desde `calcularTotal` en [web/src/carrito/calcularTotal.ts](web/src/carrito/calcularTotal.ts)) con comportamiento a preservar, transformación esperada y pasos de verificación (`npm --prefix web test/typecheck/lint`). Motivo: era la única skill sin ejemplo concreto y dejaba el criterio 2 de la rúbrica en "en proceso".
- Qué **no** se cambió y por qué: no se modificó código de aplicación ni se ejecutaron las skills contra el árbol. Las correcciones viven en los archivos de skills y en esta bitácora.

## Una decisión que tomó el equipo (y no la IA)

El equipo decidió **no implementar `POST /pedidos` hasta cerrar las tres preguntas abiertas** de la §9 del diseño (expiración de la reserva, datos de entrega y quién confirma los pedidos), aun cuando la IA proponía avanzar con el endpoint y dejar esas decisiones como configuración posterior. Motivos:

- Sin un plazo claro de expiración, pedidos abandonados podrían inmovilizar stock por tiempo indefinido. La tarea programada idempotente de 48 h recién tiene sentido una vez que el equipo confirme el plazo.
- Si no se sabe quién confirma los pedidos (administración central o cada cooperativa), el token único de administración queda como una solución temporal que puede obligar a reescribir controladores y repositorios cuando llegue ADR-004.
- Publicar la API sin definir entrega obliga al front a asumir un flujo (teléfono vs. formulario) que puede cambiar.

Por eso la próxima iteración empieza por una reunión corta con el equipo de feria para resolver esas tres preguntas, y recién después se habilita la skill `nuevo-endpoint` sobre `pedidos/`.

## Qué skill usaría más y por qué

La recomendación es aplicar las skills según el tipo de tarea, no ejecutar las tres sobre el mismo cambio:

1. **`nuevo-endpoint` — siguiente paso recomendado.** Usarlo para implementar el primer endpoint de pedidos cuando el equipo confirme el alcance y las preguntas abiertas del diseño.
   **Pros:** ayuda a mantener el contrato, las validaciones, el manejo de errores y las pruebas alineados con la API existente.
   **Contras:** si el contrato o las decisiones de producto están incompletos, puede acelerar una implementación basada en supuestos; requiere revisar el código generado y el comportamiento transaccional.
2. **`debug-error` — uso bajo demanda.** Activarlo cuando haya un fallo concreto, idealmente con stack trace y una reproducción.
   **Pros:** separa evidencia de hipótesis y orienta el fix a la causa raíz con una prueba de regresión.
   **Contras:** si faltan logs o el fallo depende de un servicio externo, el diagnóstico puede quedar limitado y no debería inventarse un fix.
3. **`refactor-seguro` — mantenimiento posterior.** Usarlo para mejorar estructura de código existente con comportamiento y tests conocidos.
   **Pros:** reduce el riesgo de cambios funcionales accidentales y mantiene el alcance acotado.
   **Contras:** no resuelve funcionalidades nuevas ni compensa pruebas insuficientes; refactorizar antes de acordar el diseño de pedidos podría duplicar trabajo.

La implementación de una skill es una guía para el agente, no código que se ejecute automáticamente en la tienda. Aplicarlas puede mejorar consistencia y reducir omisiones, pero agrega revisión humana y no garantiza por sí sola que el resultado cumpla el contrato. En este momento la API de pedidos no está implementada; primero corresponde cerrar las decisiones sobre reserva de stock, entrega y quién confirma los pedidos.
