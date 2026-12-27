# Bitácora M4 · Calidad antes del deploy

Última actualización: 2026-12-27 (fix del envío con subtotal 0 tras la code review de los cambios de 2026-12-26; bump a Node 24 con `engines` fijado y `.nvmrc`).

## Alcance
M4 cierra la calidad previa al deploy del catálogo y suma el primer flujo de
pedidos: regla de descuento, ruta `POST /pedidos` con integración HTTP real,
repositorio transaccional contra PostgreSQL, sistema de migraciones propio y
auditoría de seguridad. Todo el SQL del dominio va parametrizado (AGENTS.md).

## Cambios 2026-12-26

### Node 24 como runtime mínimo
`engines.node >= 24.0.0` queda fijado en el `package.json` raíz y `.nvmrc`
contiene `24`. El workflow de CI usa `node-version: 24`. Motivación: la
versión actual de desarrollo (`v24.18.0`) ya trae estable el stripping nativo
de TypeScript (`node --watch`, `node --test` sobre `.ts`) de los que el
proyecto depende sin bundler.

### CI en GitHub Actions
Nuevo workflow [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) con
cuatro jobs paralelos sobre `ubuntu-latest` y Node 24, disparados por push a
`main` y PRs a `main`: `lint` (`npm run lint`), `typecheck` (`tsc --noEmit` por
workspace), `test` (unitarios: `vitest` en `web` + `node --test` en `api`) y
`test-integracion-api` (`npm run test:integration -w api`, que usa el Docker
del runner para Testcontainers). Caché de `npm` activo y bloque `concurrency`
que cancela runs viejos del mismo PR cuando llegan commits nuevos.

### Descuento por volumen: escala 0 / 5 / 10 %
`api/src/pedidos/descuentos.ts` pasa de **10 % plano desde 10 unidades** a una
escala por tramos: 0 % bajo 10 u., **5 % desde 10 u.**, **10 % desde 50 u.**
(ambos umbrales inclusivos). El contrato de `calcularDescuento` no cambia, sólo
el valor devuelto en `porcentaje` ∈ `{0, 5, 10}`. Tests actualizados en
`descuentos.test.ts` (nuevos umbrales 49/50, casos decimales para cada tramo) y
en los suites de pedidos que hardcodeaban totales calculados con la regla
anterior.

### Envío por volumen integrado al pedido
Nuevo dominio en `api/src/pedidos/envio.ts`: `calcularEnvio(totalLineas)`
devuelve `{ costo, esGratis, umbralGratis }`. Regla: **gratis desde $50.000 de
subtotal y también cuando el subtotal es exactamente 0** (no se cobra envío
por "nada": aplica a pedidos de productos a $0 como regalos o promos); costo
base **$5.000** para subtotales entre 0 y $50.000 (placeholder a confirmar con
negocio, ver "Pendientes abiertos"). La función es pura, rechaza no-números,
negativos y no-finitos con `RangeError`. El caso borde subtotal = 0 quedó
cubierto tanto en `envio.test.ts` como en `pedidos.rutas.test.ts` (POST con
producto de precio 0).

`Pedido` (`pedidos.dominio.ts`) ahora expone `subtotal`, `costoEnvio` y
`total = subtotal + costoEnvio`. `crearPedido` calcula el envío con el
subtotal ya descontado y lo persiste en la nueva columna `pedidos.costo_envio`
(migración `0003_envio.sql`). Tests de ruta, repositorio e integración
actualizados para verificar las tres cifras y los valores enlazados del
`INSERT INTO pedidos`.

Resultado: `npm test` corre **100 tests** (87 previos + 10 nuevos de envío + 3
casos agregados a la escala de descuento) en verde, `npm run typecheck` y
`npm run lint` limpios.

## Tests

### `calcularDescuento` · unitarios puros

- Regla (actualizada 2026-12-26): escala por volumen 0 / 5 / 10 %; desde 10
  unidades enteras aplica 5 % y desde 50 pasa a 10 % (ver sección "Cambios
  2026-12-26"). Las cantidades fraccionarias se rechazan.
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
  - ✅ `-0` como cantidad o precio: documentado como equivalente a 0 (pasa las validaciones porque `Number.isInteger(-0)` es `true` y `-0 >= 0` es `true`); dos tests nuevos fijan el contrato en `calcularDescuento · casos borde numéricos`.
  - ✅ Cantidad muy grande (`1_000_000` × `1234.56`): nuevo test que verifica la invariante `subtotal - montoDescuento === total` tras redondeo y que los tres montos quedan `Number.isFinite`.
  - ✅ Precio con más de dos decimales: dos tests nuevos (`1.235` sin descuento → subtotal 1.24; `1.2345 × 10` con descuento → subtotal 12.35, descuento 1.23, total 11.12).
- Cobertura: `node --experimental-test-coverage --test src/pedidos/descuentos.test.ts`
  pasó 38/38 tests y reportó `descuentos.ts` con 100 % de líneas, ramas y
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

- `npm test` (raíz, `web` + `api` unitarios) → **82/82** en verde. El salto respecto de 73/73 se explica por los 5 casos borde nuevos de `descuentos.test.ts` y los 4 tests nuevos de `config.test.ts` para `CONFIAR_EN_PROXY` y `PG_SSL`.
- `npm --prefix api run test:integration` → **3/3 saltados** sin Docker,
  **3/3 reales** con Docker Desktop corriendo (verificado en esta iteración, ~74 s por el arranque del contenedor).
- `npm run typecheck` → sin errores en `web` ni `api`.
- `npm run lint` → 0 errores, 0 warnings.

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
| Acoplamiento inverso infra→HTTP: `pedidos.repositorio.ts` importaba `SinStock`, tipos y `armarLinea` desde `pedidos.rutas.ts` | `api/src/pedidos/pedidos.dominio.ts` (nuevo), `api/src/pedidos/pedidos.rutas.ts`, `api/src/pedidos/pedidos.repositorio.ts` | Extracción a `pedidos.dominio.ts` con los tipos, `SinStock`, `DependenciasPedidos` y `armarLinea`. Rutas y repositorio pasan a depender del dominio, no entre sí. Commit aparte `refactor(pedidos): extrae dominio…` (`5a113fb`). |
| Rama imposible con comentario-disculpa: el `map` de líneas en `crearPedido` disfrazaba un bug interno de `SinStock`/409 | `api/src/pedidos/pedidos.repositorio.ts` | Nuevo helper `filaBloqueadaDe` que lanza `Error` con mensaje de invariante violada; el `map` queda como proyección pura. Commit aparte `refactor(pedidos): elimina la rama imposible…` (`1c2fce6`). |

## Code review (PR: link)

| Comentario de la IA | Veredicto | Motivo |
|---|---|---|
| Aserción débil/redundante del porcentaje en `descuentos.test.ts` | Aplicado: eliminada la comprobación redundante | Los tests 9/10/11 unidades verifican el porcentaje exacto; el barrido `{0, 10}` no añadía garantía distinta. |
| Prueba de pureza en `descuentos.test.ts` | Aplicado: eliminada la prueba sin valor diagnóstico | La igualdad entre dos llamadas iguales no demuestra ausencia de efectos secundarios; no se reemplazó porque no hay estado observable que fijar. |
| Varios valores dentro de un solo test en `descuentos.test.ts` ([línea 28](../api/src/pedidos/descuentos.test.ts#L28)) | Aplicado: bucle movido fuera del `it`, un test por cantidad | El bucle generaba `it(...)` dinámicos (10, 11, 50, 100); ahora un fallo no corta las otras cantidades y el reporter lista cuál cantidad rompió. |
| Acoplamiento inverso infra→HTTP en `pedidos.repositorio.ts` (importaba de `pedidos.rutas.ts`) | Aplicado en commit propio `5a113fb` | Dominio movido a `pedidos.dominio.ts`; rompe el ciclo conceptual y permite usar el repo sin la capa Express. Tests 82/82 verde sin cambios de aserción. |
| Rama imposible en el `map` de líneas de `crearPedido` que disfrazaba un bug interno de `SinStock` | Aplicado en commit propio `1c2fce6` | Helper `filaBloqueadaDe` con invariante explícita; un bug futuro se expondría como 500 en logs en vez de 409 falso al operador. Tests 82/82 verde; la rama era inalcanzable, por eso no hay test que la cubra. |

## Seguridad

- **npm audit en vivo** (raíz, `api/` y `web/`) con `--audit-level=low`: **0 vulnerabilidades** contra el registro público, incluyendo las transitivas que agrega `@testcontainers/postgresql` (`ssh2`, `protobufjs`, dockerode y compañía). Se vuelve a correr como último gate del pipeline antes del deploy, porque el advisory DB se actualiza varias veces al día.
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
- **OWASP Top 10:2025 · hallazgo cerrado:** [api/src/errores.ts](../api/src/errores.ts) en `manejarRutaInexistente` devolvía
  `No existe ${pedido.method} ${pedido.path}` en el cuerpo JSON del 404, reflejando
  input atacante en la respuesta. Aun con `Content-Type: application/json` y CSP
  estricta, el texto se consume después en logs agregados, Slack o paneles HTML
  donde la reflexión sí puede ejecutarse; también permitía **log injection** vía
  `%0D%0A` embebidos en la URL.

  | Dato | Valor |
  |---|---|
  | Categoría OWASP | **A03:2025 Injection (reflected content / log injection)** |
  | Severidad | Baja-media (defensa en profundidad: no explotable directo, pero sí en sinks downstream y envenenamiento de logs) |
  | Fix | Mensaje fijo `"No existe el recurso solicitado."` en la respuesta; `method` y `originalUrl` quedan sólo en el log vía `registrar('info', 'Ruta no encontrada', ...)` como campos estructurados, no concatenados |
  | Commit | `f6b2c81` `fix(seguridad): no reflejar method/path del pedido en el 404` |
  | Test de regresión | [api/src/app.test.ts](../api/src/app.test.ts) · `endurecimiento > el 404 no refleja la path controlada por el atacante en el cuerpo` |
  | Antes del fix | `AssertionError: The input was expected to not match /eval\|xss\|alert\|--/` (el mensaje contenía literalmente `/eval(alert(1))--xss--`) |
  | Después del fix | ✔ verde; suite completa 83/83 (incluye el test nuevo) |

  Quedan como no-explotables en este audit: el resto de la API ya expone sólo
  catálogo público + creación de pedidos sin auth (el threat model explícita
  que auth está fuera de alcance).
- **Endurecimiento pre-deploy aplicado en esta iteración:**

  | Capa | Cambio | Archivo |
  |---|---|---|
  | Rol mínimo de PostgreSQL | `feria_andina_app` con `CONNECT`, `USAGE`, `SELECT` sobre catálogo, `UPDATE (stock)` sobre `productos`, `SELECT/INSERT` sobre `pedidos` y `pedido_lineas`, `USAGE` sobre secuencias. Sin `DELETE`, `TRUNCATE`, `CREATE`, ni privilegios por defecto; cada nueva tabla deberá otorgar su propio GRANT. El script se corre una vez con un usuario admin pasando `-v app_password=...`. | `api/migrations/0002_rol_app.sql` |
  | `trust proxy` configurable y seguro | Nueva variable `CONFIAR_EN_PROXY` validada en `config.ts`: se aceptan número de saltos, `loopback`, `linklocal`, `uniquelocal` o listas de IP/CIDR; **nunca `true`** (es un CVE conocido de `express-rate-limit`: cualquiera podría spoofear `X-Forwarded-For` y saltear el límite). Se aplica desde `crearApp({ confiarEnProxy })`. | `api/src/config.ts`, `api/src/app.ts`, `api/src/index.ts` |
  | TLS hacia PostgreSQL | Nueva variable `PG_SSL` con tres modos: `disable` (default local/tests), `require` (TLS sin verificar cadena, staging) y `verify-full` (TLS estricto, producción). Cualquier otro valor falla rápido en el arranque. El pool consume `ssl: pgSsl` desde `config.ts`. | `api/src/db.ts`, `api/src/config.ts` |
  | Documentación de entorno | Se agregan `PG_SSL` y `CONFIAR_EN_PROXY` al `.env.example` con nota explícita de no usar `true`. | `api/.env.example` |
  | Cobertura de la config | Tests nuevos en `config.test.ts` para número de saltos, string IP, los dos modos TLS válidos y el rechazo de `PG_SSL` desconocido. | `api/src/config.test.ts` |

## Pendientes abiertos

- ~~**Casos borde sin test** · `descuentos.test.ts`: `-0`, cantidades enormes y precios con más de dos decimales~~ · resuelto en esta iteración (sección Tests, 5 casos nuevos en `calcularDescuento · casos borde numéricos`).
- ~~**Snapshot histórico de arquitectura**~~ · resuelto: [`docs/architecture/01-project-analysis.md`](architecture/01-project-analysis.md#7-estado-al-2026-12-22-delta-sobre-este-audit)
  §7 agrega una nota de estado con tabla "afirmación → estado hoy → referencia"
  sin tocar el audit original.
- ~~**Auditoría de la cadena de Testcontainers** antes del primer deploy~~ · resuelto: `npm audit --audit-level=low` corrió en vivo contra el registro público en los tres workspaces (raíz, `api/`, `web/`) sin vulnerabilidades. Repetir inmediatamente antes del deploy como gate final del CI.
- **Aplicar `0002_rol_app.sql` en el entorno de despliegue** · falta ejecutarla con el usuario admin y rotar `PGUSER` de la app a `feria_andina_app` con contraseña provista por el gestor de secretos. Hasta entonces, el endurecimiento del rol está codificado pero no aplicado.
- **Aplicar `0003_envio.sql` en el entorno de despliegue** · agrega `pedidos.costo_envio NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (costo_envio >= 0)`. Los pedidos preexistentes quedan con `costo_envio = 0` por el `DEFAULT`; la columna no requiere backfill manual.
- **Confirmar el costo base de envío con el negocio** · `COSTO_ENVIO_BASE` en `api/src/pedidos/envio.ts` quedó fijado en **$5.000** como *placeholder* al no estar especificado. El `UMBRAL_ENVIO_GRATIS` ($50.000) sí viene del requerimiento. Cambiar el valor acá y los tests afectados en `api/src/pedidos/envio.test.ts`, `pedidos.rutas.test.ts`, `pedidos.repositorio.test.ts` y `test-integracion/pedidos.repositorio.test.ts`.
- **Configurar `CONFIAR_EN_PROXY` y `PG_SSL=verify-full` en el entorno real** · los valores por defecto siguen siendo "sin proxy" y "sin TLS" para no romper dev/tests; hay que fijarlos en el deploy concreto (número exacto de saltos según topología del reverse-proxy, cert válido para la base).
