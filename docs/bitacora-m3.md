# Bitácora M3 · Catálogo paginado y API más segura

> Borrador preliminar (2026-12-18). Se redactó leyendo el diff `main...feat/catalogo-paginado-y-api-segura` (commit `1dd4e82`) y siguiendo la estructura de [bitacora-m2.md](./bitacora-m2.md). Los puntos marcados **[completar]** dependen de información que solo conoce el equipo (por ejemplo, los prompts literales).

## Herramienta usada

- **Claude Code** como herramienta de IA de M3.
- Estado de M3: el catálogo ya se sirve paginado desde la API y el front lo consume; la API tiene limitación de peticiones y timeouts de base de datos. Todo vive en la rama `feat/catalogo-paginado-y-api-segura`, en un solo commit sin fusionar a `main`.
- Sigue pendiente lo de M2: la API **no** tiene endpoints de pedidos (el diseño aprobado está en [api-pedidos.md](./api-pedidos.md)).

## Cambios respecto de `main`

Resumen de `git diff main...feat/catalogo-paginado-y-api-segura`: 26 archivos, +959 / −69.

| Área | Qué cambió | Archivos principales |
| --- | --- | --- |
| Datos | Tabla `cooperativas`; `productos` gana `stock` y `cooperativa_id` (FK, índice) | `api/schema.sql` |
| API · catálogo | `GET /productos` exige `cooperativaId` y pagina con `pagina` y `porPagina`; responde `{ items, pagina, porPagina, total }` | `productos.rutas.ts`, `productos.repositorio.ts` |
| API · seguridad | Límite de 120 peticiones/min por IP (429 `DEMASIADAS_PETICIONES`); `statement_timeout` 5 s y `connectionTimeoutMillis` 2 s en el pool | `limitador.ts`, `app.ts`, `db.ts` |
| Front · catálogo | El catálogo se carga desde `/api/productos` con un thunk; nuevo `Paginador`; estados de carga y error en `App` | `catalogoSlice.ts`, `Paginador.tsx`, `App.tsx`, `hooks.ts` |
| Front · desarrollo | Proxy de Vite `/api` → `http://localhost:3000` | `web/vite.config.ts` |
| Documentación | Modelo de amenazas del sistema | `THREAT-MODEL.md` |
| Dependencias | **Nueva:** `express-rate-limit` en `api` | `api/package.json`, `package-lock.json` |

Cambios que rompen compatibilidad:

- `GET /productos` sin `cooperativaId` ahora responde 400 `QUERY_INVALIDO`, y la respuesta pasó de un arreglo a un objeto paginado.
- `npm run dev:api` ahora usa `node --env-file=.env`, por lo que requiere `api/.env` (se copia desde `api/.env.example`).

## Cadena de prompts

### Paso 1 · Contrato y consulta del catálogo paginado (API)

- Prompt: **[completar]** (texto literal o indicar que no se conservó, como en el Paso 2 de M2).
- Qué quedó implementado:
  - Validación del query: `cooperativaId` obligatorio (entero ≥ 1); `pagina` entero entre 1 y 1 000 000 (por defecto 1); `porPagina` entero entre 1 y 100 (por defecto 20). Un parámetro repetido se rechaza.
  - SQL parametrizado (`$1/$2/$3`) con `ORDER BY nombre LIMIT/OFFSET`, más un `COUNT(*)` en paralelo para calcular el total.
  - `stock` se agrega al DTO de productos, lo que cierra la brecha que M2 dejó marcada como "por implementar" para ese campo.
- Qué revisé / **[completar]** qué corregí y por qué. Puntos a considerar, observados en el código:
  - `Number()` acepta notación científica, hexadecimal o cadenas vacías; se valida con `Number.isInteger` y el piso 1 para rechazarlos.
  - El tope de `pagina` (1 000 000) limita el `OFFSET`, pero con `porPagina = 100` sigue permitiendo un desplazamiento enorme: es un punto de rendimiento a vigilar.
  - `COUNT(*)` y la consulta de la página no comparten transacción; entre ambas el total puede variar si cambia el catálogo.

### Paso 2 · Consumo desde el front

- Prompt: **[completar]**.
- Qué quedó implementado:
  - `cargarProductos` (thunk) arma el query con `URLSearchParams` y valida la forma de la respuesta con `esPaginaProductos` / `esProducto` antes de guardarla; si no coincide, el estado pasa a `error`.
  - `Paginador` (anterior/siguiente, "Página X de Y", `aria-live`) y estados de carga y error con `role="alert"` en `App`.
  - Los datos locales del catálogo se retiraron del estado inicial: ahora el front **sí consume la API** (en M2 todavía mostraba datos locales).
- Pendientes detectados al leer el diff:
  - `Catalogo.tsx` (con su CSS y prueba) no está montado en ninguna parte: `App` usa `ListaProductos` + `Paginador`. Hay que decidir si se integra o se elimina para no dejar código muerto.
  - La acción `productosCargados` quedó como camino heredado; revisar si sigue siendo necesaria.
  - `COOPERATIVA_POR_DEFECTO = 1` está fijo en `App.tsx`; la interfaz todavía no permite elegir cooperativa.

### Paso 3 · Endurecimiento de la API y modelo de amenazas

- Prompt: **[completar]**.
- Qué quedó implementado:
  - Limitador por IP (120/min) montado antes del parser JSON y de las rutas; responde con el mismo shape de error del resto de la API. Es inyectable (`limitador`) para que los tests no cuenten peticiones.
  - Timeouts del pool de PostgreSQL para que una base lenta no bloquee la API.
  - [THREAT-MODEL.md](../THREAT-MODEL.md): principales, activos, superficies e invariantes (I1–I14, G1–G3) enlazados con el código que los hace cumplir.
- Riesgos y puntos a verificar:
  - **Proxy inverso.** `app.ts` no configura `trust proxy`. Detrás de un reverse-proxy todos los visitantes podrían compartir una misma IP y consumir juntos las 120 peticiones por minuto; a la inversa, confiar en `X-Forwarded-For` sin configurarlo bien permite falsearla. Definir el despliegue antes de producción.
  - El límite se guarda en memoria del proceso: no se comparte entre varias instancias.
  - **Dependencia nueva.** [AGENTS.md](../AGENTS.md) pide avisar antes de agregar dependencias; `express-rate-limit` queda registrada aquí para que el equipo la apruebe o la reemplace.
  - [THREAT-MODEL.md](../THREAT-MODEL.md) es un documento de la raíz y su `Surfaces` lista archivos como `api/src/seguridad.ts`; conviene mantenerlo sincronizado cuando cambie el código.

## Verificación

Ejecutada el 2026-12-18 sobre la rama (commit `1dd4e82`), con `npm ci` previo:

| Comando | Resultado |
| --- | --- |
| `npm run lint` | Sin errores |
| `npm run typecheck` | Sin errores (`web` y `api`) |
| `npm test` | Front: 72 pruebas en 15 archivos, todas pasan. API: 25 pruebas, todas pasan |
| `npm run build` | Compila el front correctamente |

- Referencia: la bitácora M2 reportaba 55 pruebas del front y 17 de la API el 2026-12-15.
- No se midió cobertura (`npm run test:cobertura` no se ejecutó), así que no se afirma ningún porcentaje.
- No se ejecutó la API contra una base PostgreSQL real: las pruebas de la API usan dependencias inyectadas. El esquema nuevo (`cooperativas`, `stock`, `cooperativa_id`) quedó sin probar contra una base.
- No se probó el flujo completo en navegador (front + proxy + API).

## Una decisión que tomó el equipo (y no la IA)

El equipo decidió **pedirle a la IA opciones sobre las funciones de ejemplo** (las funciones del repositorio que sirven de modelo, como `enteroPositivo`, `listarProductos` o `crearLimitador`) para **robustecer el código**, en lugar de aceptar una única propuesta. Esa elección de alternativas, y qué opción adoptar en cada caso, quedó en manos del equipo.

- **[completar]** Las opciones concretas que se compararon y los motivos de la elegida (por ejemplo, cómo validar los parámetros del query o dónde aplicar el límite de peticiones).
- Lo que sí consta en el código: validación estricta de enteros con piso y tope, SQL parametrizado, validación de la forma de la respuesta en el front, límite de peticiones y timeouts de base de datos (ver pasos 1 a 3).
- Sigue vigente la decisión de M2: `POST /pedidos` no se implementa hasta cerrar la §9 de [api-pedidos.md](./api-pedidos.md).

## Qué skill usaría más y por qué

Recomendación preliminar, a confirmar por el equipo:

1. **`nuevo-endpoint`** sigue siendo el paso para `pedidos/`, pero continúa condicionado a cerrar la §9 del diseño. M3 dejó listo el patrón que debería reutilizar: validación inline con `ErrorHttp`, SQL parametrizado, dependencias inyectables para pruebas y limitador global.
2. **`refactor-seguro`** encaja en la limpieza pendiente de M3 (`Catalogo.tsx` sin usar, `productosCargados` heredado, validación de `cooperativaId` duplicada respecto de `enteroPositivo`), porque hay pruebas que fijan el comportamiento actual.
3. **`debug-error`** queda para fallos concretos; por ahora no hubo ninguno.

Igual que en M2: una skill es una guía para el agente y no garantiza por sí sola que el resultado cumpla el contrato, por lo que sigue siendo necesaria la revisión humana.
