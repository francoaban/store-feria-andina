# Threat model: Feria Andina
<!-- threat-model-format: 1 -->

## System
Feria Andina es una tienda web para una cooperativa de artesanos del noroeste argentino. `/api` es un servicio Express 5 (Node) sobre PostgreSQL que expone un catálogo paginado por cooperativa. `/web` es una SPA React/Redux Toolkit que consume ese API a través de un proxy Vite. La app todavía no ofrece checkout, pagos, cuentas de usuario ni panel admin. El operador despliega los dos servicios por separado detrás de un reverse-proxy (asumido). No se incluyen en la distribución las carpetas `web/src/pruebas/`, cualquier archivo `*.test.ts(x)` ni `web/src/vite-env.d.ts`.

## Principals
- P1 Visitante anónimo: controla URL, query string, cuerpo y encabezados HTTP hacia `/api/*` (vía proxy Vite en dev o reverse-proxy en prod), y todo lo que el browser envía al front estático. Trusted for: nada.
- P2 Operador de la cooperativa: controla variables de entorno (`api/.env`), las migraciones en `api/migrations/` y el despliegue. Trusted for: todo (configuración DB, feature flags, pipeline).
- P3 Base de datos PostgreSQL local: controlada por P2. Trusted for: la integridad y disponibilidad de los datos que el API consulta.

## Assets
- A1 Integridad del catálogo: nombre, categoría, precio y stock de productos. Un cambio no autorizado los corrompe.
- A2 Disponibilidad del `/api`: caída o costo computacional desproporcionado por una petición de P1.
- A3 Confidencialidad del backend: credenciales en `.env`, strings internos, stack traces, versiones de software.
- A4 Integridad del carrito en el cliente (A4 es intrascendente porque el carrito vive sólo en el browser del visitante; se mantiene como asset para indicar explícitamente que es self-impact).

## Wanted
- W1 Inyección SQL o modificación de la cláusula WHERE vía `cooperativaId`, `pagina`, `porPagina` (asumido). Where: S1. Why: `listarProductos` interpola parámetros a `pg.Pool.query`.
- W2 Bypass de la validación numérica del query (valores que `Number()` acepta pero `Number.isInteger` debería rechazar: notación científica, hexadecimal, infinito, enteros fuera de rango seguro, prototype pollution por `Object` en URLSearchParams). Where: S1. Why: la ruta decide el `LIMIT/OFFSET` a partir de esos enteros.
- W3 Exposición de información interna en respuestas o logs (stack, mensaje de `pg`, path de archivo, versión). Where: S1. Why: `manejarErrores` promete mapear todo a `ERROR_INTERNO` sin fugar detalle.
- W4 Denial-of-service no autenticado por cuerpo grande, abuso de paginación costosa (`porPagina` alto, muchas páginas), o input que fuerza `Promise.all` lentos. Where: S1. Why: el servicio es público y el API computa `COUNT(*)` + consulta paginada por request.
- W5 XSS reflejado desde la respuesta del API hacia el front (nombre/categoría del producto se renderizan en `TarjetaProducto`). Where: S1, S2. Why: React escapa, pero una concatenación insegura o un `dangerouslySetInnerHTML` futuro podría romper la propiedad.
- W6 Mal manejo de errores del thunk del front: estado `error` persistente que permite confusión o un flash de contenido antiguo. Where: S2. Why: `cargarProductos.rejected` vacía productos; un `role="alert"` reciente previene parte del problema.
- W7 Fuga de credenciales DB en logs, en el bundle del front, o en un commit por accidente. Where: S3, S4. Why: `api/.env` existe en el workspace; `.gitignore` lo cubre, pero `.env.example` y `vite.config.ts` podrían filtrar valores.

## Not wanted
- N1 Autenticación/autorización de usuarios finales: no existe en el repo porque la tienda aún no vende; no acciones por "falta de login" salvo que el defecto permita escribir/alterar datos (assumed). Reason: feature pendiente. Source: ausencia de cualquier módulo de auth en el repo.
- N2 Falta de TLS/HTTPS en el código: termina en el reverse-proxy del operador (assumed). Reason: deployment concern. Source: no hay servidor HTTP propio en el código más allá de `express.listen`.
- N3 Hallazgos que requieran acceso al archivo `.env` o al PostgreSQL local: P2 ya es confiable. Reason: el modelo asume que un atacante con credenciales DB es game-over.
- N4 Self-XSS o self-DoS del propio visitante en su carrito: A4 es explícitamente self-impact. Source: el carrito vive en Redux del cliente.

## Validation
- V1 Un finding nombra: la request (método, path, query/body), el principal que la envía (normalmente P1), y la función exacta del handler (archivo:línea) donde falla la propiedad. Sin esos tres datos un candidate no es finding.
- V2 Un finding de SQLi muestra el payload concreto, la query que genera `pg`, y lo que un atacante gana (lectura de otra cooperativa, escritura, error de parseo que leakea). Un payload que sólo rebota en `Number.isInteger` no es finding.
- V3 Un finding de DoS cuenta sólo si una petición única y no autenticada deja al proceso o la DB sin responder; un DoS que requiere miles de peticiones concurrentes es informational salvo que la amplificación sea decisiva.
- V4 Un finding de fuga en respuesta cita el string sensible y el request que lo devuelve.
- V5 Tests: `cd api && npm test` y `cd web && npm run test` ya cubren el shape de las respuestas de error (ver `api/src/app.test.ts`: `ERROR_INTERNO`, `JSON_INVALIDO`, `CUERPO_DEMASIADO_GRANDE`). Un finding que contradice uno de esos tests debe explicar por qué el test no lo detecta.

## Surfaces
### S1 API HTTP
- paths: `api/src/app.ts`, `api/src/index.ts`, `api/src/productos/**`, `api/src/errores.ts`, `api/src/seguridad.ts`, `api/src/registro.ts`, `api/src/db.ts`, `api/src/config.ts`
- reached by: P1 (vía reverse-proxy / proxy Vite)
- input: método HTTP, path, query string (`cooperativaId`, `pagina`, `porPagina`), encabezados, cuerpo JSON (POST sólo rechazado hoy)
- invariants:
  - I1 El cuerpo JSON se limita a 100 KiB. Enforced: `api/src/app.ts` `LIMITE_CUERPO` + `express.json({ limit })`.
  - I2 `x-powered-by` nunca se envía, y `X-Content-Type-Options: nosniff` + `X-Frame-Options: DENY` sí. Enforced: `api/src/app.ts` `app.disable('x-powered-by')` + `api/src/seguridad.ts` `encabezadosDeSeguridad`.
  - I3 Errores inesperados se responden como `{ error: { codigo: 'ERROR_INTERNO', mensaje: ... } }` con status 500 y sin stack. Enforced: `api/src/errores.ts` `manejarErrores`.
  - I4 Toda ruta inexistente responde 404 con `codigo: 'RUTA_NO_ENCONTRADA'`. Enforced: `api/src/errores.ts` `manejarRutaInexistente`.
  - I5 `cooperativaId` es obligatorio, entero ≥ 1; `pagina` entero ≥ 1 (default 1); `porPagina` entero ≥ 1 y ≤ 100 (default 20). Enforced: `api/src/productos/productos.rutas.ts` `enteroPositivo` y validación inline.
  - I6 `listarProductos` ejecuta SQL parametrizado (`$1/$2/$3`). Enforced: `api/src/productos/productos.repositorio.ts` `pool.query` con array de parámetros.
  - I12 Cada IP está limitada a 120 peticiones por minuto; el exceso responde `429 DEMASIADAS_PETICIONES`. Enforced: `api/src/limitador.ts` `crearLimitador` + `api/src/app.ts` lo monta antes de las rutas.
  - I13 `pg.Pool` usa `statement_timeout: 5s` y `connectionTimeoutMillis: 2s`. Enforced: `api/src/db.ts`.
  - I14 `pagina` tiene tope superior 1 000 000 además del piso 1. Enforced: `api/src/productos/productos.rutas.ts` `PAGINA_MAXIMA`.

### S2 Front web
- paths: `web/src/**`
- reached by: P1 (el browser del visitante ejecuta el bundle; también P1 controla las respuestas si logra comprometer el API)
- input: respuesta JSON de `/api/productos` y clicks/keyboard.
- invariants:
  - I7 El thunk `cargarProductos` sólo acepta respuestas que pasen `esPaginaProductos`, que valida el contenedor **y cada item con `esProducto`**. Enforced: `web/src/catalogo/catalogoSlice.ts`.
  - I8 La UI renderiza todos los strings de producto como texto React (no `dangerouslySetInnerHTML`, no `innerHTML` manual). Enforced: `web/src/catalogo/TarjetaProducto.tsx`, `web/src/catalogo/Catalogo.tsx`.

### S3 Esquema y migraciones
- paths: `api/migrations/*.sql`, `api/src/migrador.ts`, `api/src/migrador.cli.ts`
- reached by: P2 (ejecuta `npm --prefix api run migrate`)
- input: SQL confiable escrito por el repo.
- invariants:
  - I9 `productos.precio ≥ 0`, `productos.stock ≥ 0`, `productos.cooperativa_id NOT NULL REFERENCES cooperativas(id)`. Enforced: `api/migrations/0001_init.sql` constraints.
  - I15 Toda migración corre dentro de una transacción individual: si su SQL falla, la tabla `migraciones` no la registra y ningún cambio se persiste. Enforced: `api/src/migrador.ts` `migrar` (BEGIN/COMMIT/ROLLBACK por archivo).
  - I16 `migraciones.nombre` es `PRIMARY KEY`, y el runner solo acepta nombres `NNNN_nombre.sql`: aplicar dos veces el mismo archivo es un no-op. Enforced: `api/src/migrador.ts` `PATRON_ARCHIVO` + `0001_init.sql` registro.

### S4 Config y toolchain
- paths: `api/.env.example`, `api/package.json`, `api/tsconfig.json`, `web/vite.config.ts`, `web/package.json`, `web/tsconfig.json`
- reached by: P2
- input: variables de entorno, scripts npm.
- invariants:
  - I10 `.env` está en `.gitignore`. Enforced: `.gitignore` entries `.env`, `.env.*` + excepción `!.env.example`.
  - I11 `api/.env.example` no contiene valores reales (sólo placeholders). Enforced: contenido del archivo.

## Global invariants
- G1 El API nunca interpola input del usuario como SQL concatenado; toda consulta usa parámetros `$n` con el array de valores. Enforced: `api/src/productos/productos.repositorio.ts` y cualquier `pool.query` futuro.
- G2 Toda respuesta de error del API sigue el shape `CuerpoError`. Enforced: `api/src/errores.ts` `manejarErrores`.
- G3 Los tests `api/src/app.test.ts` prueban las invariantes I1–I5, I8 y G2 con dependencias inyectadas, sin DB real. Enforced: suite de `node --test`.
