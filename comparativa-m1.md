# Comparativa M1 · `calcularTotal`

**Fecha:** 2026-12-08  
**Alcance:** función de total del carrito, pruebas y acceso desde la home.

## Herramientas usadas

- **Herramienta A:** Copilot en VS Code (asistente de esta sesión). Se implementó `calcularTotal`, se conectó el carrito a la home y se ejecutaron las verificaciones del proyecto.
- **Herramienta B:** Claude Code. Fue indicado como herramienta a comparar, pero no se ejecutó en este entorno. No hay un resultado suyo para medir o atribuirle cambios.

## Comparación

| Criterio | Copilot en VS Code | Claude Code |
|---|---|---|
| Tiempo hasta una versión aceptable | No se cronometró de forma controlada; no asigno una cifra. | Sin medición: no ejecutado. |
| Correcciones necesarias | La inspección detectó un fallo de redondeo con `10.075`; se corrigió usando una tolerancia proporcional a la magnitud y se agregó una prueba de regresión. | Sin datos: no ejecutado. |
| Tests (¿pasan? ¿cubren casos borde?) | Vitest pasó con los casos de carrito vacío, descuento, cantidad negativa, redondeo y el borde `10.075`. Build, lint y typecheck también pasaron. | Sin tests ejecutados ni resultado disponible. |
| Fidelidad a `AGENTS.md` | Se mantuvo TypeScript estricto, nombres del dominio en español y no se agregó ninguna dependencia en esta corrección. | No evaluable sin una implementación. |

Esta comparación es parcial: solo Copilot produjo una implementación verificable. No permite concluir que una herramienta sea más rápida o mejor que la otra.

## Qué acepté, qué corregí y por qué

- Acepté la función pura y su integración en el carrito de la home.
- Corregí el redondeo: sumar una `Number.EPSILON` fija no alcanzaba para algunos valores decimales representados en binario; por ejemplo, `10.075` podía terminar como `10.07`. La tolerancia ahora escala con la magnitud del total.
- Agregué una prueba de regresión para ese borde. Las pruebas existentes de carrito vacío, descuento y cantidad negativa se conservaron.

## Un caso borde que el prompt no contemplaba

La representación binaria de `10.075` puede hacer que el redondeo ingenuo lo convierta en `10.07` en vez de `10.08`. Se agregó una prueba que verifica el resultado esperado.

## Para qué tarea usaría cada herramienta

- **Copilot en VS Code:** cambios que requieren leer el workspace, integrar el código con la home y ejecutar tests, build y lint en el mismo entorno.
- **Claude Code:** una segunda implementación o revisión independiente podría servir para contrastar enfoques, pero primero habría que ejecutarlo con el mismo prompt y validar sus cambios. No hay evidencia en esta comparación para recomendarlo por encima o por debajo de Copilot.

## Mejoras sugeridas

1. Repetir el ejercicio en Claude Code con el mismo prompt, estado inicial y comandos de validación; registrar tiempo real y cada corrección manual.
2. Añadir pruebas para descuentos límite `0` y `1`, y para varios productos cuyo total acumulado requiera redondeo.
3. Decidir y documentar cómo manejar descuentos fuera del intervalo `[0, 1]`; el tipo TypeScript actual no valida valores recibidos en tiempo de ejecución.
4. Si el carrito va a producción, acordar una estrategia de aritmética monetaria para montos grandes y cálculos con descuentos, además de los casos cubiertos por `Number`.
