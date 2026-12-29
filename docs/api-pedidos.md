# API de pedidos · diseño

> **Estado:** Diseño aprobado con revisión 2026-12-16 (ver §10). El endpoint
> básico `POST /pedidos` ya está implementado: por ahora crea pedidos de una
> sola cooperativa. El cambio de estado de cooperativa está implementado
> mediante `PATCH /pedidos/:id/estado`; el seguimiento público e idempotencia
> siguen pendientes. El contrato actual está en [`openapi.yaml`](openapi.yaml).
> **Fecha:** 2026-12-13 (aprobado 2026-12-13, estructura por funcionalidad). Revisión 2026-12-16: correcciones de orden de inserción, backfill, idempotencia, tratamiento del UUID como token de acceso, consistencia documental y modelo monetario.
> **Relacionado:** `docs/architecture/02-architecture-guide.md`, `05-security-guidelines.md`, `08-development-roadmap.md` (P3-05 checkout)

## 1. Alcance

**Incluye:**
- El modelo de datos de cooperativas, productos y pedidos.
- Tres endpoints: crear un pedido, consultarlo y cambiar su estado.
- La estructura de Express, las validaciones y los errores.

**No incluye:**
- Pagos y envíos.
- Cuentas de comprador y login de cooperativas (ADR-004).
- Listados y paginación de pedidos.
- Endpoints de administración de cooperativas y productos.

### Principios
1. **El servidor es la fuente de verdad.** El cliente envía solo `productoId` y `cantidad`. El precio, el nombre y el total los toma el servidor de la base, y el body **no acepta** `precio`.
2. **Crear un pedido es atómico.** El stock se valida y se descuenta en la misma transacción que inserta el pedido.
3. **Los pedidos son históricos.** Cada línea guarda una copia del nombre y del precio al momento de la compra, así que cambiar un producto después no altera los pedidos ya hechos.
4. **Los cambios de estado siguen una máquina de estados explícita** y quedan registrados en un historial.

---

## 2. Modelo de datos

### 2.1 Diagrama

```
┌──────────────┐ 1      N ┌──────────────┐
│ cooperativas │──────────│  productos   │
└──────┬───────┘          └──────┬───────┘
       │ 1                       │ 1
       │                         │
       │ N                       │ N
┌──────┴─────────────────────────┴───────┐ N      1 ┌──────────┐
│             lineas_pedido              │──────────│ pedidos  │
│ (copia: nombre, precio, cooperativa)   │          └────┬─────┘
└────────────────────────────────────────┘               │ 1
                                                          │ N
                                            ┌─────────────┴────────────┐
                                            │ historial_estados_pedido │
                                            └──────────────────────────┘
```

- Una **cooperativa** tiene muchos **productos**. Cada producto pertenece a una sola cooperativa.
- Un **pedido** tiene de 1 a 50 **líneas**. Cada línea referencia un producto y guarda una copia de su cooperativa.
- Un pedido **puede incluir productos de varias cooperativas**: el comprador arma un único carrito en la feria.
- Cada cambio de estado agrega una fila a **historial_estados_pedido**.

**Alternativa descartada por ahora:** separar automáticamente el pedido en un sub-pedido por cooperativa, cada uno con su propio estado.
- *A favor:* cada cooperativa despacharía su parte por separado.
- *En contra:* duplica la máquina de estados y complica la UI.
- *Cuándo reconsiderarla:* cuando las cooperativas gestionen sus envíos de forma independiente. La columna `lineas_pedido.cooperativa_id` deja preparada esa evolución.

### 2.2 Esquema SQL (migración propuesta `api/migraciones/002_pedidos.sql`)

```sql
-- gen_random_uuid() viene incluido desde PostgreSQL 13.

CREATE TABLE cooperativas (
  id             SERIAL PRIMARY KEY,
  nombre         TEXT NOT NULL UNIQUE CHECK (char_length(nombre) BETWEEN 2 AND 120),
  localidad      TEXT NOT NULL,
  provincia      TEXT NOT NULL,
  email_contacto TEXT,
  activa         BOOLEAN NOT NULL DEFAULT true,
  creado_en      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Paso 1: cargar cooperativas antes de tocar productos.
-- Paso 2: agregar columnas en productos (cooperativa_id nullable temporal).
ALTER TABLE productos
  ADD COLUMN cooperativa_id INTEGER REFERENCES cooperativas (id) ON DELETE RESTRICT,
  ADD COLUMN stock          INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  ADD COLUMN activo         BOOLEAN NOT NULL DEFAULT true;

-- Paso 3 (backfill obligatorio antes de habilitar la API de pedidos):
--   a) UPDATE productos SET cooperativa_id = <id> WHERE id IN (...);  -- por lotes
--   b) UPDATE productos SET stock = <unidades> WHERE id = <id>;        -- stock inicial por producto
--   c) Verificación: SELECT id, nombre FROM productos WHERE cooperativa_id IS NULL;  -- debe dar 0 filas
-- Paso 4: fijar la restricción ya con datos:
ALTER TABLE productos ALTER COLUMN cooperativa_id SET NOT NULL;

CREATE INDEX productos_cooperativa_idx ON productos (cooperativa_id);

CREATE TABLE pedidos (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  estado             TEXT NOT NULL DEFAULT 'pendiente'
                     CHECK (estado IN ('pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado')),
  comprador_nombre   TEXT NOT NULL,
  comprador_email    TEXT NOT NULL,
  comprador_telefono TEXT,
  total              NUMERIC(12, 2) NOT NULL CHECK (total >= 0 AND total <= 9999999.99),
  creado_en          TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado_en     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pedidos_estado_fecha_idx ON pedidos (estado, creado_en DESC);

CREATE TABLE lineas_pedido (
  pedido_id       UUID    NOT NULL REFERENCES pedidos (id) ON DELETE CASCADE,
  producto_id     INTEGER NOT NULL REFERENCES productos (id) ON DELETE RESTRICT,
  cooperativa_id  INTEGER NOT NULL REFERENCES cooperativas (id) ON DELETE RESTRICT,
  nombre_producto TEXT    NOT NULL,
  precio_unitario NUMERIC(12, 2) NOT NULL CHECK (precio_unitario >= 0 AND precio_unitario <= 999999.99),
  cantidad        INTEGER NOT NULL CHECK (cantidad BETWEEN 1 AND 99),
  subtotal        NUMERIC(12, 2) GENERATED ALWAYS AS (precio_unitario * cantidad) STORED,
  PRIMARY KEY (pedido_id, producto_id)
);
CREATE INDEX lineas_pedido_cooperativa_idx ON lineas_pedido (cooperativa_id);

CREATE TABLE historial_estados_pedido (
  id              BIGSERIAL PRIMARY KEY,
  pedido_id       UUID NOT NULL REFERENCES pedidos (id) ON DELETE RESTRICT,
  estado_anterior TEXT,                -- NULL en la creación
  estado_nuevo    TEXT NOT NULL,
  motivo          TEXT,
  creado_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX historial_pedido_idx ON historial_estados_pedido (pedido_id, creado_en);
-- El historial no se borra en cascada: los pedidos tampoco se borran físicamente.
-- Para retirar un pedido del flujo activo se usa estado = 'cancelado'.

CREATE TABLE claves_idempotencia_pedidos (
  clave        TEXT PRIMARY KEY,                   -- cabecera Idempotency-Key del cliente
  pedido_id    UUID NOT NULL REFERENCES pedidos (id) ON DELETE RESTRICT,
  hash_request TEXT NOT NULL,                      -- hash SHA-256 del body normalizado
  creado_en    TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- TTL sugerido: 24 h. Una tarea programada borra claves vencidas.
```

### 2.3 Decisiones del modelo

| Decisión | Motivo |
|---|---|
| `pedidos.id` es un **UUID** y no un número correlativo | Un id secuencial permite recorrer los pedidos de otras personas probando números (OWASP A01, IDOR). El UUID v4 funciona como **token de acceso tipo bearer** para la vista pública: quien recibe el enlace puede consultar el pedido. No reemplaza autorización; por eso la vista pública oculta email y teléfono, se aplica rate limiting en `GET /pedidos/:id` y se evalúa separar un token de seguimiento revocable (ver §10, mejora pendiente). |
| Estado como `TEXT` + `CHECK` y no como `ENUM` | Es más fácil agregar estados con una migración. |
| Copia de `nombre_producto`, `precio_unitario` y `cooperativa_id` en cada línea | El pedido refleja lo que se compró aunque el producto cambie o se desactive. |
| `subtotal` como columna generada | Nunca puede quedar desincronizado con el precio y la cantidad. |
| `total` guardado en `pedidos` | Es inmutable después de creado, y evita sumar las líneas en cada consulta. |
| `ON DELETE RESTRICT` en productos y cooperativas | No se puede borrar algo que tiene pedidos. Para retirarlo se usa `activo = false`. |
| Dinero en `NUMERIC(12,2)`, calculado en SQL, con límite máximo por precio (≤ 999 999,99) y por total (≤ 9 999 999,99) | Aritmética decimal exacta. La API mantiene el contrato actual (`precio` como número, P0-03), **pero** JSON no garantiza la representación textual con dos decimales: el servidor serializa con `.toFixed(2)` como cadena y el repositorio parsea con `Number`/`BigInt` según la decisión del ADR-002. La migración a centavos (P2-05) queda como ADR-002. |

---

## 3. Máquina de estados

```
             ┌────────────┐     ┌──────────┐     ┌───────────┐
 (creación)→ │ pendiente  │ ──→ │confirmado│ ──→ │  enviado  │ ──→ entregado
             └─────┬──────┘     └────┬─────┘     └───────────┘
                   │                 │
                   └──→ cancelado ←──┘
```

| Desde \ Hacia | confirmado | enviado | entregado | cancelado |
|---|---|---|---|---|
| pendiente | ✅ | ❌ | ❌ | ✅ (con motivo) |
| confirmado | ❌ | ✅ | ❌ | ✅ (con motivo) |
| enviado | ❌ | ❌ | ✅ | ❌ |
| entregado | ❌ | ❌ | ❌ | ❌ (final) |
| cancelado | ❌ | ❌ | ❌ | ❌ (final) |

- **Efecto de cancelar:** devuelve al stock las cantidades de cada línea, en la misma transacción.
- **Concurrencia:** se usa `UPDATE pedidos SET estado = $nuevo … WHERE id = $id AND estado = $actual`. Si otra petición cambió el estado en el medio, el `UPDATE` no afecta ninguna fila y se responde **409**.
- La tabla de transiciones vive en `dominio/estadosPedido.ts` como función pura, para poder testearla sin base de datos.

---

## 4. Contrato de endpoints

### 4.0 Convenciones comunes

- **Prefijo:** las rutas se muestran sin prefijo, igual que el `/productos` actual. Cuando se haga P1-06, todas pasan a `/api/...`.
- **Formato:** JSON en UTF-8. Las fechas van en ISO 8601 UTC y los montos como números en pesos con 2 decimales.
- **Formato de error** (extiende el actual con `detalles`, que es opcional):

```json
{
  "error": {
    "codigo": "VALIDACION",
    "mensaje": "Hay datos inválidos en el pedido.",
    "detalles": [
      { "campo": "lineas[1].cantidad", "mensaje": "Debe ser un entero entre 1 y 99." }
    ]
  }
}
```

- **Autenticación de administración (provisoria hasta ADR-004):**
  - Va en el encabezado `Authorization: Bearer <token>`.
  - El token se compara contra la variable de entorno `ADMIN_TOKEN` (de al menos 32 caracteres) con `crypto.timingSafeEqual`.
  - Va en un encabezado, no en una cookie, así que no aplica CSRF.
  - Si `ADMIN_TOKEN` no está definida, los endpoints de administración responden **503** y nunca quedan abiertos.
  - **Uso exclusivo desde entornos confiables** (scripts de operación o un backoffice servido por el mismo back): **nunca** se incluye en bundles servidos al navegador ni en apps móviles. No identifica al operador, por lo que el log registra `admin` como actor; una interfaz con roles requiere primero ADR-004 (autenticación y autorización por rol de cooperativa/plataforma).

- **Idempotencia en `POST /pedidos` (nuevo, ver §4.1):** el cliente puede enviar `Idempotency-Key: <uuid>`; un reintento con la misma clave y el mismo body devuelve el mismo pedido sin volver a reservar stock. Se guarda en `claves_idempotencia_pedidos` con TTL de 24 h.

### 4.1 Crear un pedido: `POST /pedidos`

**Acceso:** público (la tienda).

**Encabezados:** `Content-Type: application/json`. Opcional: `Idempotency-Key: <uuid v4>` para reintentos seguros.

**Body:**
```json
{
  "comprador": {
    "nombre": "Ana Quispe",
    "email": "ana@example.com",
    "telefono": "+54 388 4123456"
  },
  "lineas": [
    { "productoId": 1, "cantidad": 2 },
    { "productoId": 3, "cantidad": 1 }
  ]
}
```

**201 Created**, con el encabezado `Location: /pedidos/7d0f…`:
```json
{
  "id": "7d0f5c3e-3c1a-4b5e-9a57-1f2d8c0b6a11",
  "estado": "pendiente",
  "comprador": { "nombre": "Ana Quispe", "email": "ana@example.com", "telefono": "+54 388 4123456" },
  "lineas": [
    {
      "productoId": 1,
      "nombre": "Poncho de llama",
      "cooperativa": { "id": 1, "nombre": "Cooperativa Puna Textil" },
      "precioUnitario": 45000,
      "cantidad": 2,
      "subtotal": 90000
    },
    {
      "productoId": 3,
      "nombre": "Dulce de cayote",
      "cooperativa": { "id": 2, "nombre": "Dulces de Tilcara" },
      "precioUnitario": 4800,
      "cantidad": 1,
      "subtotal": 4800
    }
  ],
  "total": 94800,
  "creadoEn": "2026-12-13T14:05:00.000Z",
  "actualizadoEn": "2026-12-13T14:05:00.000Z"
}
```

**Flujo en el servicio (una transacción):**
1. Si viene `Idempotency-Key`, buscar la clave en `claves_idempotencia_pedidos`. Si existe y el hash del body coincide, responder el pedido guardado con **200 OK** sin tocar stock. Si existe y el hash no coincide, responder **409 `CLAVE_IDEMPOTENCIA_EN_USO`**.
2. `SELECT id, nombre, precio, stock, cooperativa_id, activo FROM productos JOIN cooperativas … WHERE productos.id = ANY($1) ORDER BY productos.id FOR UPDATE`. Bloquea las filas en orden de id para evitar deadlocks entre pedidos simultáneos.
3. Verificar que todos los productos existen, están activos y pertenecen a una cooperativa activa. Si no, responde **422**.
4. Verificar que `stock >= cantidad` en cada línea. Si no, responde **409**.
5. **Calcular el total en memoria** a partir de los precios recién bloqueados: `total = Σ precio_unitario_i × cantidad_i`. Esto resuelve que `pedidos.total` sea `NOT NULL`: el total se conoce antes del `INSERT pedidos`.
6. `INSERT pedidos (id, estado, comprador_*, total)` con el total ya calculado → `INSERT lineas_pedido` (con las copias de precio, nombre y cooperativa) → `UPDATE productos SET stock = stock - cantidad` → `INSERT historial` (`NULL → pendiente`).
7. Si vino `Idempotency-Key`, `INSERT INTO claves_idempotencia_pedidos (clave, pedido_id, hash_request)`.
8. `COMMIT`. Ante cualquier error, `ROLLBACK`.

**Verificación posterior opcional:** `SELECT SUM(subtotal) FROM lineas_pedido WHERE pedido_id = $1` debe coincidir con `pedidos.total`; una prueba de integración valida la igualdad.

### 4.2 Consultar un pedido: `GET /pedidos/:id`

**Acceso:**
- **Público con el UUID** (funciona como un enlace de seguimiento): devuelve el pedido **sin** `comprador.email` ni `comprador.telefono` (protege los datos personales si el enlace se comparte).
- **Con token de administración:** devuelve el pedido completo.

**200 OK (vista pública):**
```json
{
  "id": "7d0f5c3e-3c1a-4b5e-9a57-1f2d8c0b6a11",
  "estado": "confirmado",
  "comprador": { "nombre": "Ana Quispe" },
  "lineas": [ /* igual que en 4.1 */ ],
  "total": 94800,
  "historial": [
    { "estadoAnterior": null, "estadoNuevo": "pendiente", "motivo": null, "fecha": "2026-12-13T14:05:00.000Z" },
    { "estadoAnterior": "pendiente", "estadoNuevo": "confirmado", "motivo": null, "fecha": "2026-12-13T15:10:00.000Z" }
  ],
  "creadoEn": "2026-12-13T14:05:00.000Z",
  "actualizadoEn": "2026-12-13T15:10:00.000Z"
}
```

Encabezado `Cache-Control: no-store` (son datos personales y cambian).

### 4.3 Cambiar el estado: `PATCH /pedidos/:id/estado`

**Acceso:** solo con token de administración.

**Body:**
```json
{ "estado": "cancelado", "motivo": "El comprador pidió cancelar." }
```

**200 OK:** el pedido completo (la misma forma que en la vista de administración de 4.2), con el historial actualizado.

**Flujo en el servicio (una transacción):**
1. `SELECT estado FROM pedidos WHERE id = $1 FOR UPDATE`. Si no existe, responde **404**.
2. `transicionPermitida(actual, nuevo)`. Si no está permitida, responde **409**.
3. `UPDATE pedidos SET estado = $nuevo, actualizado_en = now() WHERE id = $1 AND estado = $actual`.
4. Si el nuevo estado es `cancelado`, `UPDATE productos SET stock = stock + cantidad` para cada línea.
5. `INSERT historial`. `COMMIT`.

**¿Por qué `PATCH /pedidos/:id/estado` y no `PATCH /pedidos/:id`?** Porque así queda claro que lo único que se puede modificar es el estado. Evita la asignación masiva de campos (como `total` o `lineas`) y permite aplicar una autorización específica a esta ruta.

---

## 5. Validaciones y errores por endpoint

### 5.1 Orden de evaluación (el mismo en los tres endpoints)

```
415 Content-Type → 413/400 parser JSON → 400 validación de forma (incluye :id)
→ 401 autenticación (si aplica) → 404 recurso → 422 referencias → 409 estado/stock → 2xx
```

La autenticación se evalúa **después** de la forma del request (incluido el formato del `:id`) porque un token nunca habilita a procesar un UUID mal formado, y el 400 no revela información sensible. El 404 queda luego del 401 para no filtrar la existencia de pedidos a quien no tiene token.

**Regla general de códigos:**
- **400:** el request está mal formado.
- **422:** el request está bien formado, pero referencia datos que no son válidos.
- **409:** el request choca con el estado actual del recurso.

### 5.2 `POST /pedidos`

| Qué se valida | Regla | HTTP | `codigo` |
|---|---|---|---|
| Content-Type | `application/json` | 415 | `TIPO_DE_CONTENIDO_NO_SOPORTADO` |
| Tamaño del body | ≤ 100 kB (ya existe) | 413 | `CUERPO_DEMASIADO_GRANDE` |
| JSON bien formado | — (ya existe) | 400 | `JSON_INVALIDO` |
| Campos desconocidos | Solo se aceptan `comprador` y `lineas`, y dentro de ellos solo sus campos (por ejemplo, se **rechaza `precio`**) | 400 | `VALIDACION` |
| `comprador.nombre` | string, se recortan los espacios, 2–120 caracteres | 400 | `VALIDACION` |
| `comprador.email` | string, ≤ 254 caracteres, formato `algo@dominio.tld` (validación simple), se guarda en minúsculas | 400 | `VALIDACION` |
| `comprador.telefono` | opcional, string de 6–30 caracteres `[0-9 +()-]` | 400 | `VALIDACION` |
| `lineas` | array con 1–50 elementos | 400 | `VALIDACION` |
| `lineas[i].productoId` | entero ≥ 1 | 400 | `VALIDACION` |
| `lineas[i].cantidad` | entero entre 1 y 99 | 400 | `VALIDACION` |
| `productoId` repetido | no puede aparecer dos veces | 400 | `VALIDACION` |
| El producto existe | todos los ids están en la BD | 422 | `PRODUCTO_INEXISTENTE` (con `detalles` de los ids) |
| Producto o cooperativa activos | `activo` y `cooperativas.activa` | 422 | `PRODUCTO_NO_DISPONIBLE` |
| Stock suficiente | `stock >= cantidad` | 409 | `STOCK_INSUFICIENTE` (con `detalles`: `productoId` y `disponible`) |
| `Idempotency-Key` reutilizada con otro body | hash SHA-256 del body normalizado | 409 | `CLAVE_IDEMPOTENCIA_EN_USO` |
| Error inesperado o de BD | — | 500 | `ERROR_INTERNO` (sin detalles, ya existe) |

**Esquema estable de `detalles`.** Es siempre una lista de objetos con la misma forma, para que el front pueda recorrerla sin ramas por `codigo`:

```ts
type DetalleError = {
  campo?: string;        // ruta JSON del campo (p. ej. "lineas[1].cantidad"); ausente en errores de recurso
  codigo: string;        // VALIDACION_LONGITUD, PRODUCTO_INEXISTENTE, STOCK_INSUFICIENTE, …
  mensaje: string;       // texto para mostrar
  contexto?: Record<string, string | number | boolean>;  // ej. { disponible: 3 } o { estadoActual: "enviado" }
};
```

Todos los errores de validación se devuelven **juntos** en `detalles`, no solo el primero, para que el front pueda marcar cada campo.

### 5.3 `GET /pedidos/:id`

El orden sigue la regla general de §5.1: primero la forma del `:id`, luego el token, luego la existencia del recurso.

| Qué se valida | Regla | HTTP | `codigo` |
|---|---|---|---|
| `:id` | formato UUID | 400 | `ID_INVALIDO` |
| Token (si viene) | si viene `Authorization` y es inválido, se responde 401 (no se degrada en silencio a la vista pública) | 401 | `NO_AUTENTICADO` |
| El pedido existe | — | 404 | `PEDIDO_NO_ENCONTRADO` |

### 5.4 `PATCH /pedidos/:id/estado`

| Qué se valida | Regla | HTTP | `codigo` |
|---|---|---|---|
| Servidor sin `ADMIN_TOKEN` | — | 503 | `ADMINISTRACION_NO_CONFIGURADA` |
| Token | presente y correcto | 401 | `NO_AUTENTICADO` (con el encabezado `WWW-Authenticate: Bearer`) |
| Content-Type, tamaño y JSON | igual que en POST | 415 / 413 / 400 | — |
| `:id` | formato UUID | 400 | `ID_INVALIDO` |
| Campos desconocidos | solo `estado` y `motivo` | 400 | `VALIDACION` |
| `estado` | uno de `confirmado`, `enviado`, `entregado`, `cancelado` (`pendiente` no se asigna a mano) | 400 | `VALIDACION` |
| `motivo` | **obligatorio si `estado = cancelado`**, de 3–500 caracteres; opcional en los demás casos | 400 | `VALIDACION` |
| El pedido existe | — | 404 | `PEDIDO_NO_ENCONTRADO` |
| Transición permitida | tabla de la §3 | 409 | `TRANSICION_INVALIDA` (con `detalles`: `estadoActual` y `estadoPedido`) |
| Carrera con otra petición | el `UPDATE` no afectó ninguna fila | 409 | `TRANSICION_INVALIDA` |

Cuando haya roles (ADR-004), se agrega **403 `SIN_PERMISO`**: por ejemplo, una cooperativa que intenta cambiar un pedido que no incluye productos suyos.

### 5.5 Seguridad (resumen)

| Riesgo (OWASP 2025) | Control |
|---|---|
| A01 IDOR | Ids UUID, vista pública sin datos de contacto y `PATCH` solo para administración |
| A05 Inyección | Todo el SQL es parametrizado (`$n`, `ANY($1)`) |
| A06 Diseño inseguro | El precio y el total los calcula el servidor, y se rechaza `precio` en el body |
| A06 Abuso (pedidos falsos que bloquean stock) | Límites de líneas y cantidad. Rate limiting en `POST /pedidos` y `GET /pedidos/:id` (consulta pública) en el reverse proxy, o con `express-rate-limit` (requiere aprobación). **Reserva de stock con vencimiento:** los pedidos `pendiente` expiran a las 48 h (ver §9 pregunta 1); una tarea programada los cancela y devuelve el stock. Si la tarea falla, el pedido queda `pendiente` y la próxima corrida lo procesa (operación idempotente). |
| A09 Registro | Cada creación y cambio de estado queda en `historial_estados_pedido`. El log del servidor no guarda email ni teléfono. |
| A10 Excepciones | Siempre se hace `ROLLBACK` y el middleware central responde 500 genérico |

---

## 6. Estructura en Express

Se conserva la organización **por funcionalidad** de [`02-architecture-guide.md`](architecture/02-architecture-guide.md) y [`09-project-conventions.md`](architecture/09-project-conventions.md): toda la lógica de un dominio vive en una sola carpeta y las capas existen como **archivos con roles** (`<dominio>.<rol>.ts`), no como carpetas.

```
api/src/
├── index.ts                                # Arranque (existe)
├── app.ts                                  # crearApp(): monta las rutas (existe)
├── config.ts                               # por implementar: ADMIN_TOKEN opcional (hoy solo expone puerto y entorno)
├── db.ts                                   # por implementar: enTransaccion(fn) (hoy exporta el pool sin helper)
├── errores.ts                              # por implementar: `detalles` opcional en ErrorHttp (hoy no existe)
├── registro.ts, seguridad.ts               # (existen)
├── middlewares/                            # Solo middlewares transversales (usados por 2+ dominios)
│   └── requiereJson.ts                     # 415
├── productos/                              # existe: hay que agregar stock y cooperativa al DTO/repositorio
│   ├── productos.rutas.ts
│   ├── productos.repositorio.ts
│   └── productos.repositorio.test.ts
├── cooperativas/
│   ├── cooperativas.rutas.ts
│   └── cooperativas.repositorio.ts
└── pedidos/                                # Todo pedidos en una carpeta
    ├── pedidos.rutas.ts                    # Monta el router: middlewares + controlador
    ├── pedidos.controlador.ts              # HTTP ↔ servicio: lee params/body, valida, responde (status + Location)
    ├── pedidos.servicio.ts                 # Reglas de negocio + transacciones (stock, total, historial, idempotencia)
    ├── pedidos.validacion.ts               # validarNuevoPedido, validarCambioEstado → Resultado<T>
    ├── pedidos.repositorio.ts              # SQL de pedidos, líneas, historial; mapeo fila → DTO
    ├── pedidos.dominio.ts                  # Tipos (Pedido, EstadoPedido) + transicionPermitida() (función pura)
    ├── autenticacionAdmin.ts               # 401 / 503 — vive dentro del dominio hasta que otro lo use
    └── *.test.ts                           # Tests junto a cada archivo
```

**Regla:** si algo se usa en 2 o más dominios, se mueve a `api/src/comun/` o a `middlewares/`; mientras siga usándose en uno solo, queda en el dominio que lo originó. Por eso `autenticacionAdmin.ts` arranca dentro de `pedidos/` y recién se promueve cuando aparezca otro consumidor (por ejemplo, un endpoint administrativo de cooperativas). `requiereJson.ts` sí es transversal porque hoy ya lo usan productos y pedidos.

**Estado real del árbol (2026-12-16):** `config.ts`, `db.ts` y `errores.ts` aún no exponen las piezas que este diseño necesita (`ADMIN_TOKEN`, `enTransaccion`, `detalles`). El DTO de `productos.repositorio.ts` tampoco incluye `stock` ni `cooperativa`. Los cambios se marcan como **por implementar** en la columna correspondiente para no confundirlos con el estado actual.

### 6.1 Responsabilidades por rol

El flujo dentro de una petición es el mismo que antes, aunque los archivos vivan juntos:

```
rutas → middlewares → controlador → validación
                                  → servicio → repositorio → db
                                             → dominio
```

| Rol | Archivo | Hace | No hace |
|---|---|---|---|
| **rutas** | `pedidos.rutas.ts` | Conecta método + ruta + middlewares + controlador | Lógica |
| **middlewares** | `middlewares/*.ts` | Content-Type y autenticación | Validar el body |
| **controlador** | `pedidos.controlador.ts` | Llama a la validación, al servicio y elige el status HTTP | SQL o reglas de negocio |
| **validación** | `pedidos.validacion.ts` | Convierte `unknown` en datos tipados o en una lista de errores. Funciones puras. | Ir a la BD (las referencias las verifica el servicio) |
| **servicio** | `pedidos.servicio.ts` | Reglas de negocio, transacciones y `ErrorHttp` de dominio (409, 422, 404) | Conocer `req` o `res` |
| **repositorio** | `pedidos.repositorio.ts` | SQL parametrizado y mapeo de filas | Decidir reglas |
| **dominio** | `pedidos.dominio.ts` | Tipos y funciones puras (máquina de estados) | E/S |

**Inyección de dependencias:** se mantiene el patrón actual. `crearApp({ ... })` recibe implementaciones alternativas del servicio para los tests de HTTP, sin base de datos y sin contenedor de dependencias.

**Por qué por funcionalidad:**
- Encontrar todo lo de pedidos pasa de saltar entre 6 carpetas a abrir una.
- Al borrar el dominio en el futuro, se borra una carpeta.
- Es consistente con `productos/` tal como ya está y con las convenciones ya aprobadas.

### 6.2 Transacciones (`db.ts`)

```ts
export async function enTransaccion<T>(trabajo: (cliente: pg.PoolClient) => Promise<T>): Promise<T> {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}
```

Los repositorios reciben el `cliente` de la transacción como parámetro.

### 6.3 Validaciones: escritas a mano, sin dependencias

Hoy hay 2 bodies (POST y PATCH). La guía de seguridad (05 §3) indica evaluar `zod` a partir de 3. Se proponen validadores propios que devuelven:

```ts
type Resultado<T> = { ok: true; valor: T } | { ok: false; detalles: DetalleError[] };
```

**Alternativa:** `zod` (requiere aprobación). Ventajas: menos código y tipos inferidos. Desventaja: una dependencia de producción.

### 6.4 Impacto sobre lo existente

- `productos/` ya está organizado por funcionalidad; solo hay que **extender** el repositorio y el DTO para exponer `stock` y `cooperativa`. No se parte en carpetas por rol.
- `GET /productos` ya expone `stock` y el front consume `/api/productos`. Queda pendiente agregar `cooperativa: { id, nombre }` a la respuesta.
- `ErrorHttp` sumará `detalles?` (**por implementar**). Los tests actuales no cambian.
- Variables nuevas en `api/.env.example`: `ADMIN_TOKEN` (**por implementar**).
- `db.ts` agrega `enTransaccion<T>()` (**por implementar**); el pool actual se mantiene para consultas que no requieran transacción.

---

## 7. Escenarios de prueba

**Unitarios (sin BD):**
- `transicionPermitida`: las 20 combinaciones de la tabla de la §3.
- `validarNuevoPedido`: cada regla de 5.2, errores múltiples juntos, rechazo de `precio`, ids repetidos, límites (0, 1, 99, 100 y 50/51 líneas).
- `validarCambioEstado`: `motivo` obligatorio al cancelar y rechazo de `pendiente`.
- Middleware de autenticación: sin token, token incorrecto, token correcto y `ADMIN_TOKEN` ausente (503).

**HTTP (con `crearApp` + servicio simulado):**
- Códigos y formato de error de cada fila de las tablas de la §5.
- `Location` en 201, `Cache-Control: no-store` en GET y vista pública sin email ni teléfono.

**Integración con BD de test:**
- Crear un pedido descuenta el stock y guarda las copias de nombre y precio. El total se calcula bien.
- Stock insuficiente no crea nada y no toca el stock (rollback).
- **Dos pedidos simultáneos por la última unidad:** uno da 201 y el otro 409.
- Cancelar devuelve el stock. Las transiciones inválidas dan 409. El historial queda completo.
- Si cambia el precio del producto después de crear el pedido, el pedido no cambia.

## 8. Criterios de aceptación

- [ ] Dado un body válido con stock suficiente, cuando se hace `POST /pedidos`, entonces se responde 201 con `Location`, el total lo calcula el servidor y el stock se descuenta.
- [ ] Dado un body con `precio` o campos desconocidos, entonces se responde 400 `VALIDACION`.
- [ ] Dada una línea sin stock suficiente, entonces se responde 409 `STOCK_INSUFICIENTE`, no se crea el pedido y el stock no cambia.
- [ ] Dado un UUID válido sin token, cuando se hace `GET /pedidos/:id`, entonces la respuesta no incluye ni email ni teléfono.
- [ ] Dado un `PATCH` sin token, entonces se responde 401. Con token y una transición no permitida, 409.
- [ ] Cancelar un pedido `confirmado` devuelve el stock y registra el motivo en el historial.
- [ ] Ningún error expone el stack ni detalles de SQL.
- [ ] `npm run lint`, `npm run typecheck` y `npm test` pasan.

## 9. Preguntas abiertas

Estas preguntas forman parte del diseño aprobado y deben resolverse antes de
implementar el flujo completo de seguimiento y gestión de estados. El
`POST /pedidos` básico ya está implementado, pero no cubre todavía todos los campos,
reglas ni capacidades de este documento.

1. ¿Cuánto tiempo puede quedar un pedido `pendiente` reservando stock antes de liberarse automáticamente? Propuesta: **48 h**, con una tarea programada idempotente que cancela y devuelve el stock; el pedido pasa a `cancelado` con `motivo = "Reserva expirada"`.
2. ¿Se necesitan datos de entrega (dirección o retiro en la feria) en esta versión, o se coordinan por teléfono?
3. ¿Quién confirma los pedidos: una administración central (token único) o cada cooperativa? Esto define la prioridad de ADR-004.

## 10. Revisión 2026-12-16 · hallazgos y correcciones aplicadas

| Prioridad | Hallazgo original | Resolución en este documento |
|---|---|---|
| Bloqueante | `pedidos.total` es `NOT NULL` pero el flujo insertaba antes de calcular | §4.1 flujo: el total se calcula en memoria con los precios ya bloqueados **antes** del `INSERT pedidos` |
| Bloqueante | La migración dejaba `cooperativa_id` nullable sin pasos de backfill | §2.2 bloque SQL: pasos 1–4 explícitos (cargar cooperativas, agregar columnas, backfill, `SET NOT NULL`) |
| Bloqueante de planificación | Expiración, entrega y confirmación quedaban abiertas y la reserva de stock no se liberaba | §5.5 incorpora la tarea programada de 48 h (idempotente); §9 se marca como bloqueante hasta decidir |
| Alta · seguridad | El UUID se presentaba como "no se puede adivinar" y hacía de enlace público | §2.3 redefine el UUID como **token de acceso tipo bearer** + rate limiting en `GET /pedidos/:id`; se evalúa un token de seguimiento revocable como **mejora pendiente** |
| Alta · seguridad | `ADMIN_TOKEN` no identifica al operador ni restringe entornos | §4.0 aclara uso exclusivo desde entornos confiables, nunca en bundles del front, y deja ADR-004 como paso previo a una UI con roles |
| Alta · reintentos | `POST /pedidos` no definía idempotencia | §4.0 + §4.1 agregan `Idempotency-Key`; §2.2 agrega `claves_idempotencia_pedidos`; §5.2 agrega `CLAVE_IDEMPOTENCIA_EN_USO` |
| Alta · consistencia documental | "Existe" aplicado a piezas aún no implementadas | §6 marca `ADMIN_TOKEN`, `enTransaccion`, `detalles` y el DTO con `stock`/`cooperativa` como **por implementar** |
| Media · contrato | Orden de autenticación y forma estable de `detalles` | §5.1 fija el orden 415 → 413/400 → **400 forma** → **401 auth** → 404 → 422 → 409; §5.2 agrega el tipo `DetalleError` común a todos los endpoints |
| Media · arquitectura | `autenticacionAdmin` vivía en `middlewares/` sin tener un segundo consumidor | §6 lo baja a `pedidos/autenticacionAdmin.ts` hasta que otro dominio lo use |
| Media · dinero y auditoría | NUMERIC sin tope y `ON DELETE CASCADE` en historial | §2.2 agrega topes (`≤ 999 999,99` por precio, `≤ 9 999 999,99` por total) y cambia el historial a `ON DELETE RESTRICT`; §2.3 aclara serialización monetaria con `.toFixed(2)` |

**Mejoras pendientes (no bloquean la implementación, se registran como seguimiento):**
- Evaluar un **token de seguimiento separado** del `pedidos.id` (alta entropía, revocable, con expiración) para la vista pública. Mientras tanto, el UUID actúa como bearer y el rate limiting mitiga el abuso.
- Rate limiting concreto (ventana y cupo) en `express-rate-limit` o en el reverse proxy, a definir con operaciones.
- ADR-002 (centavos enteros vs. cadenas decimales) debe cerrarse antes de P2-05.
