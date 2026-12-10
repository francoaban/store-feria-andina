# Comparativa M1 · calcularTotal

## Herramientas usadas
- Herramienta A: Copilot en VS Code (asistente de esta sesión). Se implementó `calcularTotal`, se conectó el carrito a la home y se ejecutaron las verificaciones del proyecto.
- Herramienta B: Claude Code en VS Code (Opus 5.5). Se implementó `calcularTotal` con sus tests, se conectó el carrito a la home, se configuró el workspace (`web` + `api`), se aplicó un template de tienda y se ampliaron las pruebas unitarias.

## Comparación
| Criterio | Herramienta A | Herramienta B |
|---|---|---|
| Tiempo hasta una versión aceptable | ~10 minutos | ~15 minutos |
| Correcciones necesarias | aplicado de estilos | Estilos: botón de la portada sin contraste y nombre de la marca partido en móvil. Configuración: ESLint revisaba `web/dist` (216 errores). Ninguna en la lógica del carrito |
| Tests (¿pasan? ¿cubren casos borde?) | 6 test | Pasan 36 tests en 7 archivos (3 pedidos + 33 nuevos). Cubren carrito vacío, descuento, cantidad negativa en cualquier posición, cantidad 0, descuento 1 y 0.1 × 3. No cubren medios centavos (10.075) |
| Fidelidad a AGENTS.md |  | Alta: TypeScript estricto sin `any`, nombres en español, sin dependencias nuevas (solo instaló las ya declaradas) y sin leer `.env`. Sin commits todavía, así que Conventional Commits no se evaluó |

## Qué acepté, qué corregí y por qué
en copilot se aceptó la función pura y su integración en el carrito de la home. Se corrigió el redondeo: sumar una Number.EPSILON fija no alcanzaba para algunos valores decimales representados en binario; por ejemplo, 10.075 podía terminar como 10.07. La tolerancia ahora escala con la magnitud del total. Se agregó una prueba de regresión para ese borde. Las pruebas existentes de carrito vacío, descuento y cantidad negativa se conservaron.


## Un caso borde que el prompt no contemplaba
Redondeo de medios centavos. Claude Code usó `Math.round(total * 100) / 100`, que con valores como 10.075 o 1.005 redondea hacia abajo (10.07 y 1.00) por la representación binaria. Es el mismo borde que se corrigió en la versión de Copilot; en la versión de Claude Code quedó detectado pero sin corregir. También queda sin validar un descuento fuera del rango 0 a 1.

## Para qué tarea usaría cada herramienta
- Copilot: para tareas de implementación rápida, con prompts cortos y sin necesidad de tests unitarios. Ideal para tareas de integración o refactorización.
- Claude Code: para tareas de implementación más complejas, con prompts largos y detallados, que requieren tests unitarios y validación de casos borde. Ideal para tareas de desarrollo más estructurado y con mayor control de calidad.