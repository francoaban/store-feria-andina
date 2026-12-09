# Comparativa M1 · calcularTotal

## Herramientas usadas
- Herramienta A: Copilot en VS Code (asistente de esta sesión). Se implementó `calcularTotal`, se conectó el carrito a la home y se ejecutaron las verificaciones del proyecto.
- Herramienta B: …

## Comparación
| Criterio | Herramienta A | Herramienta B |
|---|---|---|
| Tiempo hasta una versión aceptable |9:51 minutos | |
| Correcciones necesarias | aplicado de estilos | |
| Tests (¿pasan? ¿cubren casos borde?) | 6 test | |
| Fidelidad a AGENTS.md |  | |

## Qué acepté, qué corregí y por qué
en copilot se aceptó la función pura y su integración en el carrito de la home. Se corrigió el redondeo: sumar una Number.EPSILON fija no alcanzaba para algunos valores decimales representados en binario; por ejemplo, 10.075 podía terminar como 10.07. La tolerancia ahora escala con la magnitud del total. Se agregó una prueba de regresión para ese borde. Las pruebas existentes de carrito vacío, descuento y cantidad negativa se conservaron.


## Un caso borde que el prompt no contemplaba
…

## Para qué tarea usaría cada herramienta
…