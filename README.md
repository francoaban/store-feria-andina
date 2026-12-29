# Feria Andina

Tienda online de productos artesanales andinos.

## Estructura

- `web/`: front end con React, TypeScript y Redux Toolkit (Vite).
- `api/`: back end con Node, Express y PostgreSQL.

El repositorio es un workspace de npm que agrupa `web` y `api`.

## Primeros pasos

Tres comandos para tener el back corriendo contra una base real:

```bash
npm install
docker compose up -d                     # Postgres 16 en :5432 (ver docker-compose.yml)
cp api/.env.example api/.env             # ajustá PGPASSWORD a "feria_andina_dev"
npm --prefix api run migrate             # aplica api/migrations/ en orden
npm run dev:api                          # API en :3000
```

Si preferís tu propio Postgres en vez de Docker, saltate `docker compose up -d` y apuntá `api/.env` a tu instancia. El compose levanta solo la base; la API y el front corren con Node para evitar bind-mounts en Windows.

Alternativa sin Docker:

```bash
createdb feria_andina
npm --prefix api run migrate
```

Las migraciones viven en [`api/migrations/`](api/migrations/) como archivos `NNNN_nombre.sql` y se aplican en orden; la tabla `migraciones` registra las ya corridas, así `npm run migrate` es idempotente. Ver [`api/migrations/README.md`](api/migrations/README.md) para la convención de numeración y por qué falta `0002`.

Después de aplicar las migraciones, podés crear usuarios locales de prueba:

```bash
npm --prefix api run seed:demo
```

Credenciales demo:

- Cooperativa: `cooperativa@feria.test` / `cooperativa123`
- Comprador: `comprador@feria.test` / `comprador123`

## Comandos

| Comando             | Qué hace                                    |
| ------------------- | ------------------------------------------- |
| `npm run dev:web`   | Levanta el front end en modo desarrollo     |
| `npm run dev:api`   | Levanta la API en modo desarrollo (requiere `api/.env`) |
| `npm run build`     | Compila el front end                        |
| `npm test`          | Corre los tests (Vitest en `web`, `node --test` en `api`) |
| `npm --prefix api run test:integration` | Levanta un Postgres real en Docker (Testcontainers) y corre los tests de integración |
| `npm --prefix api run migrate` | Aplica las migraciones pendientes contra la base configurada |
| `npm --prefix api run seed:demo` | Crea usuario demo cooperativa y comprador |
| `npm run typecheck` | Verifica los tipos de `web` y `api`         |
| `npm run lint`      | Corre ESLint en todo el repositorio         |

Para trabajar con front y back a la vez, corré `dev:web` y `dev:api` en dos terminales. En desarrollo, Vite reenvía las llamadas a `/api/*` hacia `http://localhost:3000`, así que el front consume la API sin configurar CORS.

## Protección de rama

El workflow `.github/workflows/ci.yml` ejecuta lint, verificación de `any`,
typecheck, tests, build y tests de integración en cada PR hacia `main`.
Para que un fallo bloquee el merge, configurá en GitHub **Settings → Branches
→ Branch protection rules** la rama `main` con "Require status checks to pass
before merging" y marcá como obligatorios `Lint`, `Typecheck`,
`Tests unitarios`, `Build` y `Tests de integración (api)`.

## Configuración

La API se conecta a PostgreSQL con las variables de entorno estándar (`PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) y escucha en el puerto `PUERTO` (por defecto `3000`). En [`api/.env.example`](api/.env.example) están todas las variables: copialo como `api/.env` y completá los valores. El archivo `.env` no se sube al repositorio: ya está excluido en `.gitignore`.

Los errores de la API se responden siempre en JSON, con la forma `{ "error": { "codigo", "mensaje" } }`, y nunca incluyen detalles internos.

## API

### `GET /productos`

Devuelve una página del catálogo de una cooperativa, ordenada por nombre.

| Parámetro       | Obligatorio | Valores                              |
| --------------- | ----------- | ------------------------------------ |
| `cooperativaId` | Sí          | Entero ≥ 1                           |
| `pagina`        | No          | Entero entre 1 y 1 000 000 (por defecto 1) |
| `porPagina`     | No          | Entero entre 1 y 100 (por defecto 20) |

```json
{
  "items": [{ "id": 2, "nombre": "Olla de barro", "categoria": "Cerámica", "precio": 12500, "stock": 7 }],
  "pagina": 1,
  "porPagina": 20,
  "total": 3
}
```

Si falta `cooperativaId`, se repite cualquier parámetro o un valor está fuera
de rango, la API responde `400 QUERY_INVALIDO`. `pagina` y `porPagina` son
opcionales y usan los valores por defecto de la tabla.

### `POST /pedidos`

Crea un pedido para una cooperativa. El cliente envía `cooperativaId` e `items`
con `productoId` y `cantidad`; la API consulta los precios vigentes, calcula
descuentos y envío, y descuenta el stock dentro de una transacción.

```json
{
  "cooperativaId": 1,
  "items": [{ "productoId": 2, "cantidad": 10 }]
}
```

Responde `201` con el pedido creado, incluyendo sus líneas, subtotal, costo de
envío y total. Un cuerpo inválido responde `400 PEDIDO_INVALIDO`; si no alcanza
el stock, responde `409 SIN_STOCK`. El límite global también puede responder
`429 DEMASIADAS_PETICIONES`.

El contrato completo está en [`docs/openapi.yaml`](docs/openapi.yaml). La gestión
de estados implementada es `PATCH /pedidos/:id/estado`, restringida a la
cooperativa propietaria. El seguimiento público e idempotencia siguen
documentados como mejoras pendientes en [`docs/api-pedidos.md`](docs/api-pedidos.md).

### Protecciones

- **Límite de peticiones (decisión del equipo):** 120 por minuto por IP; el exceso responde `429 DEMASIADAS_PETICIONES`.
- **Cuerpo JSON:** máximo 100 KB.
- **Base de datos:** cada consulta se corta a los 5 s y la conexión debe abrirse en 2 s.
- **Consultas:** siempre parametrizadas, sin concatenar datos del usuario.

Si la API queda detrás de un reverse-proxy, hay que configurar cómo se obtiene la IP real del visitante antes de depender del límite de peticiones (ver [bitácora M3](docs/bitacora-m3.md)).

## Catálogo en el front

- `Catalogo` (`web/src/catalogo/Catalogo.tsx`): pide la primera página de productos de una cooperativa y muestra una `TarjetaProducto` por cada uno, con su botón «Agregar al carrito». Maneja los estados de carga, error y lista vacía del slice `catalogo`.
- `TarjetaProducto` (`web/src/catalogo/TarjetaProducto.tsx`): muestra nombre, precio en pesos y stock; con stock 0 muestra «Sin stock». Recibe el producto por props y acepta `acciones` opcionales (por ejemplo, el botón del carrito).
- `Paginador`: cambia de página con el thunk `cargarProductos`.

## Documentación

- [`docs/architecture/`](docs/architecture/): análisis, guías y roadmap del proyecto.
- [`docs/openapi.yaml`](docs/openapi.yaml): contrato OpenAPI de los endpoints implementados.
- [`docs/api-pedidos.md`](docs/api-pedidos.md): diseño de seguimiento público e idempotencia; pendientes.
- [`THREAT-MODEL.md`](THREAT-MODEL.md): modelo de amenazas de la API y del front.
- Bitácoras de trabajo con IA: [`M2`](docs/bitacora-m2.md) · [`M3`](docs/bitacora-m3.md) · [`M4`](docs/bitacora-m4.md) · [`M5`](docs/bitacora-m5.md).
