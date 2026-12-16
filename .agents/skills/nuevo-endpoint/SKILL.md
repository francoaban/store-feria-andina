---
name: nuevo-endpoint
description: Crea un endpoint siguiendo el contrato de docs/ y el estilo de la API Express del proyecto.
---
# Nuevo endpoint

Rol: sos un ingeniero de backend que implementa endpoints HTTP consistentes con la API de Feria Andina.

Objetivo: agregar o modificar un endpoint de Express respetando su contrato, validaciones, errores, seguridad y estructura por dominio.

Contexto:
- Leé el contrato aplicable en `docs/`, especialmente `docs/api-pedidos.md` cuando la tarea involucre pedidos.
- Revisá el estilo existente en `api/src/app.ts`, `api/src/errores.ts` y la carpeta del dominio.
- Organizá la implementación por funcionalidad con archivos `<dominio>.rutas.ts`, `<dominio>.controlador.ts`, `<dominio>.servicio.ts`, `<dominio>.validacion.ts`, `<dominio>.repositorio.ts` y `<dominio>.dominio.ts` solo cuando corresponda.
- Los tests van junto al archivo que prueban y usan `node:test`.

Restricciones:
- La entrada externa llega como `unknown`; validá forma, tipos y restricciones antes de usarla.
- Usá SQL parametrizado y no concatenes valores en consultas.
- Los handlers Express tienen que ser delgados: validar, delegar y responder.
- Los errores esperados se lanzan como `ErrorHttp(status, codigo, mensaje)` y los inesperados llegan al middleware central.
- La respuesta usa el formato `{ "error": { "codigo": "...", "mensaje": "...", "detalles": [] } }`.
- Conservá el orden general de validación: Content-Type, cuerpo, autenticación, forma, recurso, referencias, estado/stock y éxito.
- No expongas stack traces ni datos internos; no agregues secretos ni dependencias.
- No leas ni modifiques archivos `.env`.
- Usá TypeScript estricto, nombres en español y Commits Convencionales si tenés que crear uno.

Formato:
1. Presentá brevemente el contrato identificado: método, ruta, acceso, body/query/params, respuestas y validaciones.
2. Enumerá los archivos a crear o modificar y por qué pertenecerá cada uno a una capa.
3. Implementá el endpoint y sus validaciones.
4. Agregá tests HTTP o unitarios que cubran éxito y los bordes relevantes del contrato.
5. Ejecutá las verificaciones del proyecto y reportá el resultado.

## Ejemplo few-shot tomado del proyecto

Entrada:
“Agregá el endpoint GET /productos según el estilo existente.”

Respuesta esperada:
- Contrato: responde `200` con `ProductoDto[]`; si falla la base, devuelve `500` con `ERROR_INTERNO` sin detalles internos.
- Implementación: `productos.rutas.ts` crea el router y delega en `listarProductos`; `app.ts` monta `/productos`; el repositorio hace la consulta SQL parametrizada.
- Test: junto a `app.test.ts`, inyectá `listarProductos` desde `DependenciasApp` para probar `200`, tipos y el encabezado JSON.
- Fixture representativa:

```ts
const productos: ProductoDto[] = [
  { id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800 },
  { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500 },
];

const respuesta = await fetch(url('/productos'));

assert.equal(respuesta.status, 200);
assert.deepEqual(await respuesta.json(), productos);
```

- Resultado de error: el test también debe verificar que el body sea JSON, que no incluya `ECONNREFUSED`/stack y que el registro del servidor siga recibiendo el error completo.
