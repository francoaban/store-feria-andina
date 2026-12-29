# Feria Andina · instrucciones para agentes de IA

## Stack

- **Backend** (`/api`): Node ≥ 24 (ESM, `"type": "module"`), Express 4, PostgreSQL vía `pg`, TypeScript estricto, tests con `node:test` + `vitest`.
- **Frontend** (`/web`): React 19 + TypeScript + Redux Toolkit + Vite 8, tests con Vitest + Testing Library + jsdom.
- **Workspace**: raíz con `eslint.config.js` compartido; `package.json` por paquete.
- **Runtime fijado** en `engines`, `.nvmrc` y CI: Node 24.

## Estructura relevante

```
api/
├── migrations/           0001_init.sql, 0003_envio.sql, 0004_compras_y_reservas.sql
├── scripts/              crear_rol_app.sql (NO lo corre el migrador)
├── src/
│   ├── app.ts            Montaje Express + middlewares
│   ├── config.ts         Lectura y validación de entorno (fail-fast)
│   ├── db.ts             Pool de pg
│   ├── migrador.ts       Migrador automático al arranque
│   ├── seguridad.ts      Encabezados OWASP A02
│   ├── limitador.ts      Rate limiting
│   ├── registro.ts       Logs estructurados
│   ├── errores.ts        ErrorHttp + manejador JSON
│   ├── pedidos/          dominio, repositorio, rutas, descuentos, envío
│   └── productos/        repositorio, rutas
└── test-integracion/
docs/
├── openapi.yaml          v1.3.0 (fuente de verdad del contrato)
├── api-pedidos.md
├── bitacora-m2.md … m5.md
└── architecture/, informes/
```

## Convenciones

- **TypeScript estricto**: prohibido `any`. Nombres del dominio en **español** (`pedido`, `cooperativa`, `linea`, `calcularDescuento`, `pedidos.repositorio.ts`).
- **Commits Conventional Commits** en español: `feat(api): …`, `fix(web): …`, `docs(openapi): …`, `chore(node): …`, `refactor(tests): …`.
- **Imports con extensión `.ts`** (ESM + `moduleResolution: bundler`): `import { registrar } from './registro.ts'`.
- **SQL parametrizado siempre**: usar placeholders y parámetros enlazados (`$1`, `$2`, …). Prohibido interpolar o concatenar valores en el SQL aunque parezcan confiables.
- **Migraciones versionadas** en `api/migrations/NNNN_descripcion.sql`, idempotentes de ser posible. El migrador corre al iniciar la API; **excluye** por diseño los scripts de `api/scripts/` (como `crear_rol_app.sql`), que son operaciones manuales de DBA.
- **Documentación**: toda ruta HTTP nueva o cambio de contrato debe reflejarse en `docs/openapi.yaml` y bumpear su versión.

## Modelo de autenticación

Hoy la API **no usa JWT**. La autorización se apoya en dos secretos del entorno:

- `ADMIN_TOKEN` (≥ 32 caracteres): bearer para endpoints de administración.
- `TRACKING_TOKEN_KEY` (base64 de 32 bytes): clave AES para cifrar temporalmente tokens de seguimiento dentro de la ventana de idempotencia.

Ambos se leen y validan en `api/src/config.ts` al arranque; si están mal, la app **no levanta**. No inventar un sistema de JWT con `cooperativa_id` / `rol`: ese era el diseño de un snapshot antiguo del proyecto, no el actual.

## Manejo de errores HTTP

- Usar `ErrorHttp(status, codigo, mensaje)` de `api/src/errores.ts`; el middleware final responde siempre en JSON con la forma:
  ```json
  { "error": { "codigo": "CUERPO_DEMASIADO_GRANDE", "mensaje": "…" } }
  ```
- **No reflejar input del cliente** en la respuesta (método, path, payload). El detalle de diagnóstico va al log vía `registrar(nivel, msg, meta)`.
- **No exponer stack ni detalles internos**: cualquier error inesperado responde `500 ERROR_INTERNO` con mensaje genérico.
- Códigos ya en uso: `RUTA_NO_ENCONTRADA` (404), `JSON_INVALIDO` (400), `CUERPO_DEMASIADO_GRANDE` (413), `PETICION_INVALIDA` (4xx), `ERROR_INTERNO` (500). Reutilizarlos antes de inventar.

## Seguridad (OWASP)

- **Encabezados** (`seguridad.ts`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`.
- **TLS a Postgres** (`PG_SSL`): `disable` (dev / testcontainers), `require` (TLS sin verificar), `verify-full` (producción).
- **Proxy** (`CONFIAR_EN_PROXY`): número de saltos, lista de IPs/CIDR, o `loopback`/`linklocal`/`uniquelocal`. **Nunca** `true` — rompe el rate-limiter (XFF falsificable).
- **Modelo de amenazas**: ver `THREAT-MODEL.md`.

## Testing y CI

- Checks requeridos: **`test (api)`** y **`test (web)`** en GitHub Actions.
- En `/api` conviven `node:test` (unitarios del dominio, p. ej. `descuentos.test.ts`) y `vitest` (integración, `test-integracion/`). Al agregar tests, seguir el estilo del archivo vecino.
- En `/web` usar Vitest + Testing Library + jsdom. `npm run test:cobertura` genera reporte v8.
- **No bajar el runtime de Node** de 24 en `engines`, `.nvmrc` ni workflows.

## No hacer

- No agregar dependencias nuevas sin avisar (ni en `/api` ni en `/web` ni en la raíz).
- No leer ni modificar archivos `.env`. Los `.env.example` sí se versionan; actualizarlos cuando se agregue una variable nueva.
- No interpolar valores en SQL.
- No reflejar input del cliente en mensajes de error.
- No agregar scripts al migrador automático que requieran privilegios de superusuario (van a `api/scripts/` y se corren a mano).
- No usar `trust proxy: true` en Express.
- No introducir `any`, `// @ts-ignore` ni `// @ts-expect-error` sin comentario que justifique y referencia a un issue.
