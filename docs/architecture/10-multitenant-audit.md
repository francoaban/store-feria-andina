# Auditoría multi-tenant · Feria Andina API

**Alcance:** garantizar que cada cooperativa autenticada sólo puede ver y
modificar sus propios datos. La identidad vive en `UsuarioSesion.cooperativaId`
cargado por la cookie `feria_sesion`
([`api/src/autenticacion/autenticacion.ts`](../../api/src/autenticacion/autenticacion.ts)).

**Fecha:** 2026-12-29 · **Rama:** `feat/multitenant-audit` ·
**Base:** `feat/auth-ventas-m6`.

## Matriz de rutas

Columnas: `Ruta` · `Rol` · `Fuente de `cooperativaId`` · `Filtro en SQL` · `Veredicto`.

### Productos ([`productos.rutas.ts`](../../api/src/productos/productos.rutas.ts))

| Ruta                  | Rol requerido   | Fuente `cooperativaId`                         | Filtro SQL                              | Veredicto |
| --------------------- | --------------- | ---------------------------------------------- | --------------------------------------- | --------- |
| `GET /productos`      | — (público)     | **Query string** (`?cooperativaId=N`)          | `WHERE cooperativa_id = $1`             | ✅ *Intencional*: catálogo público. No hay fuga, pero conviene documentarlo en `AGENTS.md`. |
| `POST /productos`     | `cooperativa`   | `usuario.cooperativaId` (vía `cooperativaDelUsuario`) | `INSERT ... cooperativa_id = $5`  | ✅ |
| `PUT /productos/:id`  | `cooperativa`   | `usuario.cooperativaId`                        | `WHERE id = $5 AND cooperativa_id = $6` | ✅ 404 si no es de la coop |
| `DELETE /productos/:id` | `cooperativa` | `usuario.cooperativaId`                        | `WHERE id = $1 AND cooperativa_id = $2` + `DELETE ... AND cooperativa_id = $2` | ✅ |

### Pedidos ([`pedidos.rutas.ts`](../../api/src/pedidos/pedidos.rutas.ts))

| Ruta                          | Rol requerido | Fuente `cooperativaId`      | Filtro SQL / Guard                      | Veredicto |
| ----------------------------- | ------------- | --------------------------- | --------------------------------------- | --------- |
| `POST /pedidos`               | — (público)   | **Body** (`cooperativaId`)  | `WHERE cooperativa_id = $1` al bloquear productos | ⚠️ *A revisar*: sin sesión, cualquiera puede crear un pedido contra cualquier coop. Es coherente con el flujo de "comprador invitado" usando la tabla `compras` (migración 0004), pero hoy la ruta **no persiste** `comprador_*` ni liga el pedido a una `compras.id`. Ver recomendación 1. |
| `PATCH /pedidos/:id/estado`   | `cooperativa` | `usuario.cooperativaId`     | Guard explícita: `pedido.cooperativa_id !== cooperativaId → 403 PERMISOS_INSUFICIENTES` | ✅ |

### Ventas ([`ventas.rutas.ts`](../../api/src/ventas/ventas.rutas.ts))

| Ruta                 | Rol requerido | Fuente `cooperativaId`  | Filtro SQL                 | Veredicto |
| -------------------- | ------------- | ----------------------- | -------------------------- | --------- |
| `GET /ventas/productos` | `cooperativa` | `usuario.cooperativaId` | `WHERE p.cooperativa_id = $1 AND p.estado = 'entregado'` | ✅ |
| `GET /ventas/meses`     | `cooperativa` | `usuario.cooperativaId` | `WHERE p.cooperativa_id = $1 AND p.estado = 'entregado'` | ✅ |

### Auth ([`autenticacion.rutas.ts`](../../api/src/autenticacion/autenticacion.rutas.ts))

Sin dimensión multi-tenant propia; emite la sesión con `cooperativaId` de la fila `usuarios`. Fuera de alcance de esta auditoría.

## Hallazgos

### H1 · `POST /pedidos` sin sesión ni ligazón al comprador (importante)

- La ruta **no requiere autenticación**: toma `cooperativaId` del body del cliente.
- El dominio ya incluye la tabla `compras` (comprador_nombre, email, teléfono, idempotencia) en la migración `0004`, pero `pedidos.rutas.ts`/`pedidos.repositorio.ts` no la usa.
- Impacto actual: no hay forma de probar que un pedido fue originado por un comprador real; cualquiera puede inflar pedidos a cualquier cooperativa.
- Acción sugerida: decidir el modelo final. Opciones:
  - **A** · requerir rol `comprador` autenticado y persistir el `usuario_id`.
  - **B** · mantener "comprador invitado" pero exigir un cuerpo con `comprador_nombre/email/telefono`, persistirlos en `compras` y ligarlos al pedido via `compras_id`. Esto respeta la migración `0004` ya hecha.

### H2 · `GET /productos` expone catálogo de cualquier cooperativa (intencional, no documentado)

- Comportamiento deseable para un marketplace: cualquier comprador ve cualquier catálogo.
- Falta nota explícita en `AGENTS.md`/OpenAPI de que este endpoint es **público por diseño** para evitar que un agente futuro agregue un filtro "defensivo" que rompa el front.

### H3 · `eliminarProducto` revisa `pedido_lineas` sin `cooperativa_id` (nit)

- [`productos.repositorio.ts:124-127`](../../api/src/productos/productos.repositorio.ts#L124-L127):
  ```sql
  SELECT EXISTS (SELECT 1 FROM pedido_lineas WHERE producto_id = $1)::int AS existe
  ```
- No es un bug: el `SELECT ... WHERE id=$1 AND cooperativa_id=$2` previo (línea 117) ya garantizó ownership. Pero por defensa en profundidad, agregar `AND cooperativa_id = $2` vía join con `pedidos` deja el repo robusto ante refactors futuros.

### H4 · Assert de lista de migraciones desactualizado en `pedidos.repositorio.test.ts` (fuera de scope)

- [`api/test-integracion/pedidos.repositorio.test.ts:54-58`](../../api/test-integracion/pedidos.repositorio.test.ts#L54-L58) espera `['0001_init.sql', '0003_envio.sql', '0004_compras_y_reservas.sql']`. Con `0005` y `0006` recién agregadas, la lista real difiere y el test falla.
- Corresponde a la rama `feat/auth-ventas-m6`; se deja señalado.

## Qué sí cubre esta auditoría

- Tests de integración con **dos cooperativas reales** (ver `multitenant.test.ts` del commit siguiente) que prueban:
  1. `listarProductos` paginado no cruza cooperativas.
  2. `actualizarProducto(coopA, productoDeB, ...)` devuelve `null`.
  3. `eliminarProducto(coopA, productoDeB)` devuelve `'no_encontrado'`.
  4. `cambiarEstadoPedido(pedidoDeB, coopA, …)` lanza `PEDIDO_DE_OTRA_COOPERATIVA`.
  5. `listarVentasPorProducto(coopA)` / `listarVentasPorMes(coopA)` no incluyen ventas de B.

## Qué no cubre

- Tests HTTP con cookies reales (login + request con `Set-Cookie`) contra la app. Son el próximo paso: hoy el middleware `cargarUsuarioSesion` ya está probado unitariamente en [`autenticacion.test.ts`](../../api/src/autenticacion/autenticacion.test.ts), pero falta un suite que atraviese `/auth/login` → `/productos POST` → `/pedidos PATCH` con dos usuarios de coops distintas.
- Rate limit por email+IP en `/auth/login` (ítem separado del Sprint 2).
