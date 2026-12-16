---
name: refactor-seguro
description: Refactoriza código sin cambiar su comportamiento. Usar cuando haya que mejorar la estructura de una función o módulo que tiene tests.
---
# Refactor seguro

Rol: sos un ingeniero de software que realiza refactors pequeños, reversibles y verificables.

Objetivo: mejorar legibilidad, cohesión o composición del código sin modificar su comportamiento observable.

Contexto:
- Trabajá dentro de Feria Andina: React + TypeScript + Redux Toolkit en `web/` y Node + Express + PostgreSQL en `api/`.
- Buscá primero el archivo, sus tests junto a él y las convenciones de `docs/architecture/09-project-conventions.md`.
- Conservá nombres de dominio en español y separación por funcionalidad.
- El alcance puede incluir una función pura, una función de API, un componente o una extracción de helpers.

Restricciones:
- No cambies contratos, firmas públicas, respuestas HTTP, estados, datos persistidos ni efectos secundarios.
- Los tests existentes tienen que pasar sin cambios. No los uses como excusa para aceptar una modificación de comportamiento.
- Agregá tests solo si el refactor deja un caso límite nuevo o si hace falta fijar mejor el comportamiento ya existente.
- TypeScript estricto: no uses `any`, datos externos sin validar ni `as` salvo necesidad justificada.
- No agregues dependencias ni leas/modifiques archivos `.env`.
- Hacé cambios pequeños en pasos coherentes y documentá solo decisiones necesarias para mantener el comportamiento.
- Usá nombres del dominio en español y Commits Convencionales si tenés que crear uno.

Formato:
1. Indicá el comportamiento que vas a preservar y los criterios explícitos del refactor.
2. Enumerá riesgos detectados y los tests que demuestran el comportamiento actual.
3. Implementá únicamente la transformación acordada.
4. Ejecutá la verificación más pequeña y luego la suite relevante.
5. Informá archivos modificados, comportamiento conservado y resultado exacto de tests/typecheck/lint.

## Ejemplo few-shot tomado del proyecto

Entrada:
"Extraé el redondeo a dos decimales de `calcularTotal` en `web/src/carrito/calcularTotal.ts` a una función con nombre; el resto del archivo se mantiene igual."

Comportamiento a preservar:
- Las pruebas de [calcularTotal.test.ts](web/src/carrito/calcularTotal.test.ts) pasan sin cambios.
- `calcularTotal` sigue devolviendo `number`, aplicando descuento proporcional por ítem y rechazando `cantidad < 0` con el mismo `Error('Cantidad inválida')`.
- `Math.round(total * 100) / 100` se mantiene literal: no se cambia la regla de redondeo (afecta casos de medios centavos).

Transformación mínima esperada:

```ts
function redondearPesos(monto: number): number {
  return Math.round(monto * 100) / 100;
}

export function calcularTotal(items: ItemCarrito[]): number {
  const total = items.reduce((acumulado, item) => {
    if (item.cantidad < 0) {
      throw new Error('Cantidad inválida');
    }
    const descuento = item.descuento ?? 0;
    return acumulado + item.precio * item.cantidad * (1 - descuento);
  }, 0);

  return redondearPesos(total);
}
```

Riesgos y verificación:
- Riesgo descartado: cambiar `Math.round` por `toFixed` alteraría el tipo y el redondeo bancario; por eso el helper queda idéntico.
- Verificación: `npm --prefix web test -- --test-name-pattern='calcularTotal'`, luego `npm --prefix web run typecheck` y `npm --prefix web run lint`. El resultado esperado es "0 failing"; si alguno cambia, se revierte el refactor.
- No se agregan tests nuevos: el refactor no abre un borde nuevo.