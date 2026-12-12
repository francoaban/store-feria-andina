# 03 · Guía de desarrollo

## 1. Reglas del proyecto (obligatorias, tomadas de AGENTS.md)

- TypeScript estricto. **Prohibido `any`**: usar `unknown` y estrechar el tipo, o genéricos.
- Nombres del dominio **en español** (variables, funciones, tipos, archivos y clases CSS).
- Commits con **Conventional Commits** (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`). La descripción va en español.
- **No agregar dependencias** sin avisar y sin justificarlo (ver §5).
- **No leer ni modificar archivos `.env`**. Documentar las variables en `.env.example`.

## 2. Proceso por funcionalidad (metodología)

Toda funcionalidad sigue estos 14 pasos. Los pasos 1 a 9 producen una **propuesta** y el paso 10 es una **compuerta de aprobación**.

| # | Paso | Producto |
|---|---|---|
| 1 | Analizar el requerimiento | Problema, usuario afectado, alcance y lo que queda fuera |
| 2 | Identificar los módulos afectados | Lista de archivos y carpetas |
| 3 | Evaluar alternativas | 2 o 3 opciones |
| 4 | Recomendar patrones (si corresponde) | Patrón y justificación, o "ninguno" |
| 5 | Ventajas y desventajas | Tabla comparativa |
| 6 | Comportamiento esperado | Flujos feliz, de error, vacío y de carga |
| 7 | Escenarios de prueba | Lista de casos (unitarios, integración, E2E) |
| 8 | Riesgos de seguridad | Referencias a 05-security-guidelines |
| 9 | Criterios de aceptación | Lista verificable (Dado / Cuando / Entonces) |
| 10 | **Esperar aprobación** | — |
| 11 | Implementar | Respetando 09-project-conventions |
| 12 | Ejecutar pruebas | `npm run lint && npm run typecheck && npm test` |
| 13 | Revisión de código | Skill `code-review` y, si toca la API o la entrada de datos, `security-review` |
| 14 | Actualizar la documentación | README, ADR, estos documentos |

### Plantilla de propuesta

```markdown
## Propuesta: <nombre>
**Requerimiento:** …
**Módulos afectados:** …
**Alternativas:** | Opción | Pros | Contras |
**Recomendación:** …
**Comportamiento:** feliz / error / vacío / carga
**Pruebas:** …
**Riesgos de seguridad:** …
**Criterios de aceptación:**
- [ ] Dado … cuando … entonces …
**Dependencias nuevas:** ninguna | <paquete> — motivo
```

## 3. Definición de terminado (DoD)

Una tarea está terminada solo si:

- [ ] Se cumplen todos sus criterios de aceptación (y se verificaron, no se dan por supuestos).
- [ ] `npm run lint`, `npm run typecheck` y `npm test` pasan sin errores.
- [ ] Hay tests nuevos que cubren el comportamiento agregado y sus bordes.
- [ ] Las pantallas nuevas tienen estados de carga, vacío y error, y funcionan con teclado.
- [ ] Se probó en anchos de 360, 768 y 1280 px.
- [ ] Se actualizó la documentación si cambió una convención, un contrato o una decisión.
- [ ] El commit sigue Conventional Commits.

## 4. Estándares de código

### TypeScript
- Tipos explícitos en las **firmas públicas** (props, retornos de funciones exportadas, payloads de acciones). Dentro de las funciones, dejar que TS infiera.
- `interface` para formas de objetos públicos y `type` para uniones o utilitarios.
- `import type` para importaciones que son solo de tipos (ya se aplica).
- Los datos externos (HTTP, `localStorage`, BD) entran como `unknown` y se validan antes de usarse.
- Evitar `as` para forzar tipos. Si es inevitable, comentar por qué.

### React
- Solo componentes funcionales con **exportación nombrada** (convención actual).
- Props tipadas con `interface PropsNombreComponente`.
- Nada de lógica de negocio en el JSX: extraerla a funciones puras o selectores.
- Hooks personalizados cuando la misma combinación de hooks aparece en 2 o más componentes.
- `key` estables (ids), nunca índices, en listas que pueden cambiar.

### Redux
- Acciones nombradas como **eventos en participio** (`productoAgregado`, `carritoVaciado`), siguiendo la convención actual.
- Selectores `seleccionarX` junto al slice.
- Nada de efectos secundarios en los reducers.

### API
- Handlers `async` delgados: validan, llaman al repositorio o servicio y responden.
- **Siempre SQL parametrizado** (`$1, $2`). Prohibido concatenar strings en las consultas.
- Los errores esperados se lanzan como `ErrorHttp(status, codigo, mensaje)`. El middleware central los formatea.

### Funciones
- Pequeñas y con una sola responsabilidad. Si hace falta un comentario para explicar *qué* hace un bloque, el bloque probablemente merece su propia función.
- Funciones puras para el cálculo (precio, total, descuento), testeadas de forma unitaria.

## 5. Política de dependencias

Antes de proponer una dependencia, responder:

1. ¿Lo resuelve algo que ya está instalado? (por ejemplo, RTK Query en lugar de axios o react-query, o `fetch` nativo en lugar de supertest).
2. ¿Lo resuelve una función de menos de 30 líneas?
3. ¿Está mantenida, tiene tipos y cuánto pesa en el bundle?
4. ¿Es de desarrollo o de producción? (las de producción requieren una justificación más fuerte).

Dependencias **candidatas** ya evaluadas en este análisis (todas requieren aprobación):

| Paquete | Tipo | Motivo | Prioridad |
|---|---|---|---|
| `typescript-eslint` | dev | Que ESLint analice TS y haga cumplir "no `any`" | P1 |
| `prettier` | dev | Formato uniforme entre personas y agentes | P2 |
| `@playwright/test` | dev | E2E del flujo de compra | P3 |
| `zod` | prod (api) | Validar cuerpos de POST cuando existan (pedidos) | P2/P3 |
| `vitest` en `api` | dev | Tests de API con el mismo runner que el front (ya está en el monorepo) | P1 |

## 6. Flujo de Git

- Ramas: `feat/<tema>`, `fix/<tema>`, `docs/<tema>`, `chore/<tema>` a partir de `main`.
- Pull requests pequeños (idealmente menos de 400 líneas cambiadas) con una descripción que enlace la propuesta aprobada.
- Integrar a `main` solo con CI en verde (cuando exista CI).
