# Bitácora M3 · Catálogo de Feria Andina

## Herramienta usada

- Claude Code como asistente de IA para escribir, revisar y documentar el catálogo.
- Alcance: `GET /productos` paginado por cooperativa (API) y catálogo con Redux (front). Rama `feat/catalogo-paginado-y-api-segura`.

## Decisiones sobre el código de la IA

### 1. Paginación con `LIMIT/OFFSET` y `COUNT(*)` en paralelo
- Decisión: 🟡 ajustar
- Por qué: la paginación y el total que necesita el paginador eran correctos, pero un `pagina` enorme genera un `OFFSET` costoso y un valor como `1e3` o `0x10` pasa `Number()`.
- Qué cambié: validación estricta de dígitos decimales con `Number.isSafeInteger`, piso 1, tope `pagina ≤ 1 000 000`, `porPagina ≤ 100` y `cooperativaId ≤ 2 147 483 647` (rango `INTEGER`); los parámetros repetidos se rechazan con 400. El SQL sigue parametrizado (`$1/$2/$3`) y solo trae `id, nombre, categoria, precio, stock`.

### 2. Respuesta del API usada en el front
- Decisión: 🟡 ajustar
- Por qué: el thunk confiaba en la forma del JSON recibido; si el API cambia o se compromete, datos inválidos llegarían al estado y a la UI.
- Qué cambié: `esPaginaProductos` y `esProducto` validan el contenedor y cada ítem antes de guardarlos, sin `any` ni `as`; si no coinciden, el estado pasa a `error`.

### 3. `TarjetaProducto` con precio en pesos y «Sin stock»
- Decisión: 🟢 aceptar
- Por qué: cumple lo pedido: muestra nombre, precio en pesos (con el componente `Precio`) y stock, y con stock 0 muestra «Sin stock». Usa CSS Modules y la prueba busca por rol y por texto.
- Qué cambié: la lógica de la tarjeta quedó igual (stock 4, 1 en singular y 0, con sus tests). Se agregó la prop opcional `acciones` y JSDoc, y `Catalogo` pasó a ser el componente que `App` monta: usa `TarjetaProducto` para cada producto y le suma el botón «Agregar al carrito». `Catalogo` solo pide productos si el estado es `inicial`.
- Seguimiento: `ListaProductos` se eliminó (con sus tests) por quedar sin uso tras montar `Catalogo` + `TarjetaProducto`.

### 4. Límite de peticiones por IP — decisión del equipo
- Decisión: 🟡 ajustar (decidido por el equipo, no por la IA)
- Por qué: el equipo decidió incorporar un límite de 120 peticiones por minuto por IP para proteger el endpoint público. El reverse-proxy sigue siendo la defensa principal; esta capa es un piso si la API queda expuesta o el proxy no aplica el límite.
- Qué cambié: se agregó `express-rate-limit` (dependencia nueva, avisada aquí por la regla de AGENTS.md). El exceso responde `429 DEMASIADAS_PETICIONES` con el mismo shape de error del resto de la API, y el limitador se puede reemplazar en los tests.
- Riesgos abiertos: `app.ts` no configura `trust proxy`; detrás de un reverse-proxy todas las visitas podrían compartir el cupo. El contador vive en la memoria del proceso y no se comparte entre instancias.

## Prueba de los tests

Rompí el código a propósito (cada cambio se revirtió después) y registré qué test falló:

| Cambio | Test que falló |
| --- | --- |
| Quitar el piso `valor ≥ 1` de `enteroPositivo` | `400 si pagina es 0` (esperaba 400, devolvió 200) |
| Dejar de exigir `cooperativaId` | `400 si falta cooperativaId` |
| `stock <= 0` → `stock < 0` en `TarjetaProducto` | `con stock 0 muestra "Sin stock"…` |
| El thunk deja `estado = 'listo'` al fallar | 4 tests: tres de `catalogoSlice.thunk` y uno de `Catalogo` (`expected 'listo' to be 'error'`) |

Con el código original, `npm test` pasa: 73 pruebas del front y 28 de la API.

## Lo que sumaría al AGENTS.md

- Validar enteros del query con dígitos decimales estrictos, `Number.isSafeInteger`, piso y tope, y rechazar parámetros repetidos.
- Todo dato externo en el front se valida con guardas de tipo; nada de `as` ni `any`.
- No agregar dependencias nuevas sin avisar: toda dependencia nueva se anota en la bitácora con su motivo (en M3, `express-rate-limit`).
- Después de escribir un test, romper el código a propósito y comprobar que el test falla.
- Todo componente nuevo se integra en la pantalla o no se agrega.

## Actualización 2026-12-19 · Pruebas HTTP y documentación

### 5. Pruebas del endpoint con Supertest
- Propuesta: reemplazar las pruebas HTTP que levantaban un servidor local y usaban `fetch` por Supertest sobre `crearApp()`.
- Decisión: 🟢 aceptar.
- Por qué: probar la app Express directamente evita abrir un puerto y hace explícito el contrato HTTP del endpoint.
- Qué cambié: agregué `supertest` y `@types/supertest` como dependencias de desarrollo de `api/`; `api/src/app.test.ts` usa Supertest para casos válidos, errores 400, errores 500, 404, límites del body y rate limiting. El repositorio se inyecta en las pruebas, así que no hace falta una base de datos real.

### 6. Documentación del catálogo y sus pruebas
- Propuesta: sincronizar el README y las guías con el estado implementado del catálogo y el método de pruebas del API.
- Decisión: 🟡 ajustar.
- Por qué: `docs/api-pedidos.md` todavía afirmaba que el front no consumía la API, y `docs/architecture/06-testing-strategy.md` describía las pruebas del API como inexistentes y basadas en `fetch`.
- Qué cambié: documenté la ruta de `TarjetaProducto` en el README, corregí el estado actual del consumo de `/api/productos` y actualicé la estrategia para reflejar Supertest, `node:test` y el uso de un repositorio inyectado. La prueba deliberada de romper código y los fallos esperados siguen registrados en la tabla de la sección anterior.
- Verificación: `npm run lint`, `npm run typecheck` y `npm test` pasaron; 78 pruebas de `web/` y 28 de `api/`.
