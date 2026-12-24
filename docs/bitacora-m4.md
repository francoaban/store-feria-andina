# Bitácora M4 · Calidad antes del deploy

Última actualización: 2026-12-22.

## Alcance
M4 cierra la calidad previa al deploy del catálogo y suma el primer flujo de
pedidos: regla de descuento, ruta `POST /pedidos` con integración HTTP real,
repositorio transaccional contra PostgreSQL, sistema de migraciones propio y
auditoría de seguridad. Todo el SQL del dominio va parametrizado (AGENTS.md).

## Tests

### `calcularDescuento` · unitarios puros

- Regla elegida: desde 10 unidades enteras se aplica 10 %; las cantidades
  fraccionarias se rechazan.
- Casos borde (✅ validados / ❌ no aplican / ➕ agregados al revisar el código):
  - ✅ Umbral: 9, 10 y 11 unidades (inclusivo en 10).
  - ✅ Cantidad 0 (sin descuento, todo en cero).
  - ✅ Cantidad fraccionaria (2.5, 9.99, 10.001) → `CantidadNoEntera`.
  - ✅ Tipos inválidos: `string`, `null`, `undefined`, `boolean` → `TipoInvalido`.
  - ✅ No finitos: `NaN`, `+Infinity`, `-Infinity` → `NumeroNoFinito`.
  - ✅ Redondeo del subtotal y del descuento a dos decimales (ej. `99.95 × 13`, `1.005 → 1.01`).
  - ❌ ~~Pedido vacío~~ · ~~categoría ausente~~ · ~~cancelación de pedido enviado~~ · ~~concurrencia por la última unidad~~: son pruebas de pedidos/API, no de `calcularDescuento` (y hoy están cubiertas en los suites de pedidos, no acá).
  - ➕ Valores negativos: `cantidad = -1` y `precioUnitario = -0.01` → `ValorNegativo`.
  - ➕ Precio 0 con `cantidad ≥ 10`: no se aplica descuento aunque pase el umbral (`aplicaDescuento` exige `precioUnitario > 0`).
  - ➕ Invariante `subtotal - montoDescuento === total` y `porcentaje ∈ {0, 10}`.
  - ⏳ `-0` como cantidad o precio: pendiente. `-0 < 0` es `false` y `Number.isInteger(-0)` es `true`, así que debería tratarse como 0; falta un caso explícito.
  - ⏳ Cantidades muy grandes (`Number.MAX_SAFE_INTEGER` o `1e15` con precio decimal): pendiente. El subtotal crudo pierde precisión antes del redondeo; falta un caso que documente el límite aceptado.
  - ⏳ Precio con más de dos decimales (ej. `99.999`): pendiente. Se redondea sin aviso; conviene fijarlo en un test.
- Cobertura: `node --experimental-test-coverage --test src/pedidos/descuentos.test.ts`
  pasó 30/30 tests y reportó `descuentos.ts` con 100 % de líneas, ramas y
  funciones.

### `POST /pedidos` · integración HTTP con Supertest

Archivo: `api/src/pedidos/pedidos.rutas.test.ts`. Base de prueba en memoria que
respeta la invariante "todo o nada" sobre stock.

- **201** con cuerpo válido: descuento aplicado, stock descontado y total redondeado.
- **400 `PEDIDO_INVALIDO`** cuando el cuerpo no cumple el contrato: ninguna
  mutación de stock.
- **409 `SIN_STOCK`** cuando una línea no alcanza: ninguna otra línea
  descuenta, ni siquiera la que sí tenía stock.

### Repositorio contra PostgreSQL · unitario con `PoolClient` falso

Archivo: `api/src/pedidos/pedidos.repositorio.test.ts`. 5 casos que verifican
la disciplina transaccional sin levantar Postgres:

- Orden exacto `BEGIN → SELECT FOR UPDATE → UPDATE → INSERT pedidos → INSERT pedido_lineas → COMMIT`.
- Consolidación: dos líneas del mismo producto generan un solo `UPDATE` con la
  cantidad sumada.
- `SinStock` cuando falta stock y cuando el producto no existe en la cooperativa.
- Error inesperado de la base: `ROLLBACK` y `release()` siempre corren.

### Repositorio contra PostgreSQL · integración real con Testcontainers

Archivo: `api/test-integracion/pedidos.repositorio.test.ts`. Levanta
`postgres:16-alpine` con `@testcontainers/postgresql`, aplica las migraciones y
ejercita el repositorio real contra la base:

- Persistencia: pedido y líneas se insertan, stock se descuenta en la BD.
- `ROLLBACK` efectivo: un fallo por `SinStock` no deja fila en `pedidos` ni
  toca el stock de las demás líneas.
- Concurrencia: dos pedidos en paralelo por el último stock → uno gana, el otro
  rebota con `SinStock`, stock nunca negativo (`FOR UPDATE` + `CHECK (stock >= 0)`).

Se saltea con mensaje si Docker no está arriba — vive en un glob aparte
(`test-integracion/**`) para que `npm test` no requiera Docker.

### Migraciones

Archivo: `api/src/migrador.test.ts`. 4 casos sobre `listarPendientes`: orden
alfabético, descarte de las aplicadas, filtro por patrón `NNNN_nombre.sql`, y
caso vacío (idempotencia del runner).

### Totales

- `npm --prefix api test` → **73/73** en verde (los 3 tests nuevos del refactor "un test por cantidad" en `descuentos.test.ts`).
- `npm --prefix api run test:integration` → **3/3 saltados** sin Docker,
  **3/3 reales** cuando Docker Desktop corre.
- `npm --prefix api run typecheck` → sin errores.

## Refactors

| Smell | Archivo | Resuelto cómo |
|---|---|---|
| Aserción redundante de porcentaje (solo validaba que fuera 0 o 10) | `api/src/pedidos/descuentos.test.ts` | Eliminada; los casos 9/10/11 unidades ya verifican el porcentaje exacto. |
| Prueba de pureza que comparaba dos llamadas iguales sin detectar efectos secundarios | `api/src/pedidos/descuentos.test.ts` | Eliminada; sin estado observable que reemplace la comprobación. |
| Falta de capa de dominio para pedidos (SQL embebido en handler seguía siendo el único patrón) | `api/src/pedidos/pedidos.rutas.ts`, `api/src/pedidos/pedidos.repositorio.ts` | Separación ruta/repositorio con inyección de dependencia; `SinStock` como error de dominio y `ErrorHttp` como mapeo HTTP. |
| Riesgo de sobreventa por falta de bloqueo en el UPDATE de stock | `api/src/pedidos/pedidos.repositorio.ts` | Transacción con `SELECT … FOR UPDATE` en orden ascendente de id (evita deadlocks) y validación todo-antes-de-mutar. |
| `schema.sql` monolítico con `CREATE TABLE` sin control de aplicación | `api/migrations/0001_init.sql`, `api/src/migrador.ts`, `api/src/migrador.cli.ts` | Esquema partido en migraciones numeradas; runner propio con tabla `migraciones` (idempotente, transacción por archivo). |
| Falta de prueba del repositorio contra PostgreSQL real | `api/test-integracion/pedidos.repositorio.test.ts` | Suite de integración con `@testcontainers/postgresql` en glob separado. |
| Varios valores dentro de un solo `it` (ocultaba qué cantidad fallaba) | `api/src/pedidos/descuentos.test.ts` | El bucle quedó fuera del `it`, generando un test independiente por cantidad. |

## Code review (PR: link)

| Comentario de la IA | Veredicto | Motivo |
|---|---|---|
| Aserción débil/redundante del porcentaje en `descuentos.test.ts` | Aplicado: eliminada la comprobación redundante | Los tests 9/10/11 unidades verifican el porcentaje exacto; el barrido `{0, 10}` no añadía garantía distinta. |
| Prueba de pureza en `descuentos.test.ts` | Aplicado: eliminada la prueba sin valor diagnóstico | La igualdad entre dos llamadas iguales no demuestra ausencia de efectos secundarios; no se reemplazó porque no hay estado observable que fijar. |
| Varios valores dentro de un solo test en `descuentos.test.ts` ([línea 28](../api/src/pedidos/descuentos.test.ts#L28)) | Aplicado: bucle movido fuera del `it`, un test por cantidad | El bucle generaba `it(...)` dinámicos (10, 11, 50, 100); ahora un fallo no corta las otras cantidades y el reporter lista cuál cantidad rompió. |

## Seguridad

- **npm audit** con `npm_config_offline=true`: 0 vulnerabilidades reportadas
  usando la caché local; no se consultó el registro en vivo. Reejecutar al
  agregar Testcontainers y sus transitivas antes del deploy.
- **SQL parametrizado**: todas las consultas del repositorio usan placeholders
  (`$1`, `$2`, …) con valores enlazados; no hay interpolación (AGENTS.md). El
  test unitario del repositorio verifica que cada query con `$N` reciba sus
  `valores`.
- **Nuevas invariantes en vigencia**:

  | Id  | Enunciado | Dónde se enforza |
  |-----|-----------|------------------|
  | I15 | Cada migración corre en su propia transacción: si falla, no queda registrada ni persiste cambios. | `api/src/migrador.ts` `migrar` |
  | I16 | `migraciones.nombre` es `PRIMARY KEY` y el runner solo acepta `NNNN_nombre.sql`: reaplicar es no-op. | `api/src/migrador.ts` `PATRON_ARCHIVO` |
  | —   | Un pedido sin stock suficiente en alguna línea no descuenta ninguna otra (todo-o-nada). | Repo con `SELECT … FOR UPDATE` + validación previa |
  | —   | Dos pedidos concurrentes por el último stock nunca pueden ganar los dos. | `FOR UPDATE` ordenado por id + `CHECK (stock >= 0)` (verificado en integración) |

  I15–I16 ya están reflejadas en `THREAT-MODEL.md` §S3.
- **OWASP Top 10:2025**: sin hallazgos nuevos. La API sigue exponiendo solo
  catálogo público + creación de pedidos sin autenticación (no hay cuentas ni
  pagos aún); el modelo de amenazas explícitamente deja auth fuera.
- **Pendiente de validar en despliegue**: privilegios mínimos del rol de BD
  (hoy la app corre con el rol dueño del schema), `trust proxy` para que el
  rate limiter cuente IPs reales detrás del reverse-proxy, y terminación TLS.

## Pendientes abiertos

- **Casos borde sin test** · `descuentos.test.ts`: `-0`, cantidades enormes y
  precios con más de dos decimales (ver sección Tests).
- ~~**Snapshot histórico de arquitectura**~~ · resuelto: [`docs/architecture/01-project-analysis.md`](architecture/01-project-analysis.md#7-estado-al-2026-12-22-delta-sobre-este-audit)
  §7 agrega una nota de estado con tabla "afirmación → estado hoy → referencia"
  sin tocar el audit original.
- **Auditoría de la cadena de Testcontainers** antes del primer deploy: la
  devDep agrega transitivas (`ssh2`, `protobufjs`, dockerode) que `npm audit`
  debe revisar contra el registro en vivo, no solo la caché local.
