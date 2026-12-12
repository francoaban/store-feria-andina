# 05 · Lineamientos de seguridad

Referencia: **OWASP Top 10 (2025)** y OWASP ASVS. La superficie actual es pequeña (un `GET` público y sin autenticación), así que el objetivo es **corregir lo existente y dejar diseñados los controles antes** de que lleguen el checkout, los usuarios y la administración.

## 1. Estado actual frente a OWASP Top 10

| Categoría | Estado | Hallazgo / acción |
|---|---|---|
| A01 Control de acceso roto | N/A hoy | No hay recursos privados. Diseñar la autorización por rol antes del panel de administración. |
| A02 Configuración de seguridad incorrecta | ⚠ | El handler por defecto de Express muestra el stack fuera de producción. Se envía el encabezado `X-Powered-By`. No hay encabezados de seguridad. No hay `.env.example`. |
| A03 Fallas en la cadena de suministro | ⚠ | No hay `npm audit` en CI. Dependencias con `^` (aceptable con lockfile). Hay un lockfile duplicado en `web/`. |
| A04 Fallas criptográficas | N/A hoy | Cuando haya auth: contraseñas con argon2id o bcrypt, HTTPS obligatorio, cookies `Secure`. |
| A05 Inyección | ✅ | La consulta actual es estática. **Regla: siempre parámetros `$n`.** React escapa por defecto. Prohibido `dangerouslySetInnerHTML`. |
| A06 Diseño inseguro | ⚠ futuro | El carrito guarda el precio en el cliente. **El servidor debe recalcular precios y stock** en el checkout. |
| A07 Fallas de autenticación | N/A hoy | Ver §4. |
| A08 Integridad de software y datos | ⚠ futuro | El carrito en `localStorage` es manipulable por el usuario: tratarlo como `unknown` y validarlo al restaurar. |
| A09 Registro y alertas | ⚠ | Solo hay un `console.log` al arrancar. No se registran los errores. |
| A10 Manejo incorrecto de condiciones excepcionales | ❌ | No hay middleware de errores ni `pool.on('error')`: un error de conexión inactiva **tira abajo el proceso**. |

## 2. Controles obligatorios para la API (P0)

1. **Middleware central de errores** al final de la cadena:
   - Registra el error completo en el servidor.
   - Responde `{ error: { codigo, mensaje } }` **sin stack ni detalles de SQL**.
   - Un 500 genérico para errores inesperados.
2. **Handler 404** en formato JSON para rutas inexistentes.
3. **`pool.on('error', …)`** que registra el error y deja que el pool reconecte.
4. **`app.disable('x-powered-by')`**.
5. **Encabezados de seguridad** (se pueden poner a mano en un middleware de ~10 líneas, sin dependencias):
   `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` (o `frame-ancestors` en la CSP) y `Cross-Origin-Resource-Policy: same-origin`. Si se prefiere `helmet`, requiere aprobación.
6. **Límite de tamaño del body**: `express.json({ limit: '100kb' })`.
7. **Configuración validada** al arrancar (puerto y `NODE_ENV`), con un error claro si falta algo.

## 3. Validación y sanitización de entradas

- **Validar en el borde** (la ruta), con tipos y rangos: ids enteros positivos, cantidades entre 1 y un máximo razonable, strings con longitud máxima.
- Rechazar con `400` y un mensaje comprensible, sin repetir la entrada en crudo dentro del mensaje.
- Mientras haya pocos endpoints, usar validadores escritos a mano. Con 3 o más cuerpos `POST`/`PUT`, evaluar `zod` (requiere aprobación).
- **No confiar en el cliente** para precios, descuentos, totales ni stock.
- Front: los datos de `localStorage` y de la API se validan antes de entrar al store.

## 4. Autenticación y sesiones (diseño previo al checkout)

Lineamientos para cuando se planifique (ADR-004):
- Preferir **sesiones del lado del servidor con cookie `HttpOnly; Secure; SameSite=Lax`** antes que JWT en `localStorage` (que queda expuesto ante un XSS).
- Si se usan cookies, aplicar **protección CSRF** (`SameSite` + token o verificación de `Origin` en las mutaciones).
- Rotar el id de sesión al iniciar sesión e invalidarlo al cerrarla. Definir expiración por inactividad.
- Rate limiting en el login y en la creación de pedidos.
- Autorización por rol (`cliente`, `administrador`) verificada **en cada endpoint**, nunca solo en la UI.
- Considerar un proveedor de identidad gestionado para no implementar la criptografía a mano.

## 5. Gestión de secretos

- Los secretos solo viven en variables de entorno. `.env` y `.env.*` ya están en `.gitignore`.
- Crear **`.env.example`** con los nombres de las variables (sin valores reales).
- Los agentes de IA **no leen ni modifican `.env`** (regla de AGENTS.md).
- Usar un usuario de BD con privilegios mínimos (sin `DROP` ni `CREATE` en producción). Las migraciones se corren con otro rol.
- En CI, usar los secrets del proveedor y nunca imprimirlos en los logs.

## 6. XSS, CSP y front

- React escapa el contenido interpolado. **Prohibido `dangerouslySetInnerHTML`** salvo con una ADR y sanitización.
- **Content-Security-Policy** en producción. Base sugerida: `default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'`. Verificarla contra el build de Vite.
- Enlaces externos con `rel="noopener noreferrer"`.
- No guardar información sensible en `localStorage`.

## 7. CORS

- En desarrollo, usar el proxy de Vite, sin CORS.
- En producción, servir desde el mismo origen. Si no es posible, armar una lista de orígenes permitidos explícita y no usar `*` si hay credenciales.

## 8. Dependencias y cadena de suministro

- `npm audit --omit=dev` en CI, fallando solo en vulnerabilidades `high`/`critical`.
- Dependabot o Renovate para las actualizaciones (configuración en `.github/`, sin dependencias).
- Usar `npm ci` en CI (instalación reproducible con el lockfile).
- Un único lockfile en la raíz.

## 9. Registro

- Registrar: método, ruta, status, duración e id de la petición. **Nunca** contraseñas, tokens, cookies ni datos de pago.
- Al principio alcanza con `console` en formato JSON de una línea. Evaluar `pino` cuando haya despliegue (requiere aprobación).

## 10. Checklist de seguridad por PR

- [ ] ¿Entra un dato nuevo del usuario? → Validado en el servidor.
- [ ] ¿SQL nuevo? → Parametrizado.
- [ ] ¿Endpoint nuevo? → ¿Requiere auth o rol? ¿Tiene límite de tamaño o tasa?
- [ ] ¿Los mensajes de error exponen detalles internos?
- [ ] ¿Se agrega alguna dependencia? → Justificada y revisada con `npm audit`.
- [ ] ¿Se toca la autenticación, los pagos o los datos personales? → Correr el skill `security-review`.
