# Bitácora M4 · Calidad antes del deploy

## Tests
- Regla elegida: desde 10 unidades enteras se aplica 10 %; las cantidades fraccionarias se rechazan.
- Casos borde (✅ validados / ❌ no aplican / ➕ agregados al revisar el código):
  - ✅ Umbral: 9, 10 y 11 unidades (inclusivo en 10).
  - ✅ Cantidad 0 (sin descuento, todo en cero).
  - ✅ Cantidad fraccionaria (2.5, 9.99, 10.001) → `CantidadNoEntera`.
  - ✅ Tipos inválidos: `string`, `null`, `undefined`, `boolean` → `TipoInvalido`.
  - ✅ No finitos: `NaN`, `+Infinity`, `-Infinity` → `NumeroNoFinito`.
  - ✅ Redondeo del subtotal y del descuento a dos decimales (ej. `99.95 × 13`, `1.005 → 1.01`).
  - ❌ ~~Pedido vacío~~ · ~~categoría ausente~~ · ~~cancelación de pedido enviado~~ · ~~concurrencia por la última unidad~~: son pruebas de pedidos/API, no de `calcularDescuento`.
  - ➕ Valores negativos: `cantidad = -1` y `precioUnitario = -0.01` → `ValorNegativo` (cubiertos en tests, faltaban en la lista).
  - ➕ Precio 0 con `cantidad ≥ 10`: no se aplica descuento aunque pase el umbral (`aplicaDescuento` exige `precioUnitario > 0`); cubierto en tests, faltaba en la lista.
  - ➕ Invariante `subtotal - montoDescuento === total` y `porcentaje ∈ {0, 10}`: cubiertos en tests, faltaban en la lista.
  - ➕ `-0` como cantidad o precio: no probado; `-0 < 0` es `false` y `Number.isInteger(-0)` es `true`, así que debería tratarse como 0. Falta un caso explícito.
  - ➕ Cantidades muy grandes (p. ej. `Number.MAX_SAFE_INTEGER` o `1e15` con precio decimal): no probado; el subtotal crudo pierde precisión antes del redondeo y el resultado deja de ser confiable. Falta un caso que documente el límite aceptado.
  - ➕ Precio con más de dos decimales (ej. `99.999`): no probado como caso propio; se redondea sin aviso, conviene fijarlo en un test.
- Qué mostró la cobertura: después de retirar las dos pruebas redundantes, `node --experimental-test-coverage --test src/pedidos/descuentos.test.ts` pasó 30/30 tests y reportó `descuentos.ts` con 100 % de líneas, ramas y funciones; no quedaron líneas o ramas sin ejecutar en este módulo.
- Qué no estaba probado: integración con la creación de pedidos (la función no aparece conectada a una ruta de pedidos), pedido vacío, producto sin categoría, cancelación de un pedido enviado y concurrencia por la última unidad. Son comportamientos de otras capas y no quedan cubiertos por el 100 % unitario de `descuentos.ts`.

## Refactors
| Smell | Archivo | Commit |
|---|---|---|
| Aserción redundante de porcentaje (solo validaba que fuera 0 o 10) | `api/src/pedidos/descuentos.test.ts` | Sin commit |
| Prueba de pureza que comparaba dos llamadas iguales sin detectar efectos secundarios | `api/src/pedidos/descuentos.test.ts` | Sin commit |

## Code review (PR: link)
| Comentario de la IA | Veredicto | Motivo |
|---|---|---|
| Aserción débil/redundante del porcentaje en `descuentos.test.ts` | Aplicado: eliminada la comprobación redundante | Los tests 9, 10 y 11 unidades verifican el porcentaje exacto correspondiente al límite; el barrido `{0, 10}` no añadía una garantía distinta. |
| Prueba de pureza en `descuentos.test.ts` | Aplicado: eliminada la prueba sin valor diagnóstico | La igualdad entre dos llamadas iguales no demuestra ausencia de efectos secundarios; no se reemplazó porque la función acepta valores primitivos y no hay estado observable que la prueba pueda fijar. |
| Varios valores dentro de un solo test en `descuentos.test.ts` ([línea 28](../api/src/pedidos/descuentos.test.ts#L28)) | Diagnóstico registrado; sin cambios | El bucle detiene la prueba en el primer fallo y no reporta cada caso como test independiente. |

## Seguridad
- npm audit: `npm audit` con `npm_config_offline=true`: 0 vulnerabilidades reportadas usando la caché local; no se consultó el registro en vivo.
- Vulnerabilidad corregida: ninguna confirmada en la revisión de secretos y control de acceso. La API actual solo expone el catálogo público; las credenciales de BD se leen del entorno y `.env` está excluido de Git. OWASP Top 10:2025: sin hallazgos que clasificar.
- Test que lo demuestra: no aplica; al no haber vulnerabilidad confirmada ni fix, no corresponde inventar un test red-green. La suite existente pasó en la última ejecución.
- Pendiente de validar en despliegue: privilegios mínimos del rol de BD, confianza en proxy para IP/rate limit y terminación TLS.
