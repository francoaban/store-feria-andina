# Feria Andina

Tienda online de productos artesanales andinos.

## Estructura

- `web/`: front end con React, TypeScript y Redux Toolkit (Vite).
- `api/`: back end con Node, Express y PostgreSQL.

El repositorio es un workspace de npm que agrupa `web` y `api`.

## Primeros pasos

```bash
npm install
```

## Comandos

| Comando             | Qué hace                                    |
| ------------------- | ------------------------------------------- |
| `npm run dev:web`   | Levanta el front end en modo desarrollo     |
| `npm run dev:api`   | Levanta la API en modo desarrollo           |
| `npm run build`     | Compila el front end                        |
| `npm test`          | Corre los tests (Vitest en `web`, `node --test` en `api`) |
| `npm run typecheck` | Verifica los tipos de `web` y `api`         |

Para trabajar con front y back a la vez, corré `dev:web` y `dev:api` en dos terminales.

## Configuración

La API se conecta a PostgreSQL con las variables de entorno estándar (`PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`) y escucha en el puerto `PUERTO` (por defecto `3000`). En [`api/.env.example`](api/.env.example) están todas las variables. Si las guardás en un archivo `.env`, no lo subas al repositorio: ya está excluido en `.gitignore`.

Los errores de la API se responden siempre en JSON, con la forma `{ "error": { "codigo", "mensaje" } }`, y nunca incluyen detalles internos.

## Documentación

- [`docs/architecture/`](docs/architecture/): análisis, guías y roadmap del proyecto.
