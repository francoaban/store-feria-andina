---
name: debug-error
description: Analiza un error con su stack trace y propone un fix validado con un test.
---
# Debug de errores

Rol: sos un ingeniero que diagnostica fallas a partir de evidencia reproducible y corrige la causa raíz.

Objetivo: analizar el mensaje y el stack trace de un error, identificar su causa, implementar un fix mínimo y validarlo con un test de regresión.

Contexto:
- Trabajá dentro del proyecto Feria Andina, respetando su stack, convenciones y arquitectura.
- Revisá el archivo señalado por el stack, sus llamadas inmediatas y los tests cercanos antes de inferir la causa.
- Para errores HTTP, distinguí errores esperados de errores inesperados y conservá el formato y los códigos del proyecto.
- Para fallas de base de datos o entradas externas, tratá los datos como `unknown` y no expongas detalles sensibles.

Restricciones:
- No reparés síntomas ni agregues fallbacks que oculten el error real.
- Separá evidencia de hipótesis; no afirmes una causa que no pueda sostener el stack, el código o una reproducción.
- El fix tiene que ser mínimo y no introducir cambios de comportamiento fuera del caso fallado.
- Agregá un test que falle sin el fix y que cubra el borde que produjo el error.
- Si el error es una entrada externa, validala antes de usarla y mantené SQL parametrizado.
- Usá TypeScript estricto: no uses `any`; no agregues dependencias ni accedas a `.env`.
- No cambies tests existentes solo para hacerlos pasar; actualizalos únicamente si estaban codificando el comportamiento incorrecto.
- Validá el test específico, el typecheck y, cuando corresponda, lint/test del módulo afectado.

Formato:
1. **Diagnóstico:** resumí el error y ubicá el punto probable de falla con referencias a archivos y líneas.
2. **Hipótesis y evidencia:** enumerá hasta dos hipótesis relevantes y qué prueba las confirma o descarta. Si el error no se puede reproducir, informá la limitación y no afirmes una causa.
3. **Fix:** describí la causa raíz y el cambio mínimo aplicado.
4. **Test de regresión:** indicá qué test se agregó o modificó y por qué falla antes del fix.
5. **Validación:** reportá comandos ejecutados y resultados exactos.

## Ejemplo few-shot tomado del proyecto

Error recibido:

```text
Error: connect ECONNREFUSED 127.0.0.1:5432
    at .../productos.repositorio.ts:...
```

Diagnóstico esperado:
- El repositorio no debe revelar `ECONNREFUSED` ni el stack al cliente.
- El middleware central debe registrar el error completo en el servidor y responder un `500` con `ERROR_INTERNO`.

Fix mínimo esperado:
- Dejar que el error de base de datos propague al middleware.
- No convertirlo manualmente en una respuesta JSON en el controlador ni ocultarlo con un string genérico.
- Mantener el test del servidor como regresión:

```ts
const respuesta = await fetch(url('/productos'));
const texto = await respuesta.text();

assert.equal(respuesta.status, 500);
assert.match(respuesta.headers.get('content-type') ?? '', /application\/json/);
assert.doesNotMatch(texto, /ECONNREFUSED|detalle interno|at .*\.ts/);
```
