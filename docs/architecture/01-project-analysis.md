# 01 · Análisis del proyecto

> Fecha del análisis: 2026-12-12 · Rama: `branch-claude-code` · Commit base: `77c58f8`
> Alcance: lectura completa del repositorio y ejecución de `npm test`, `npm run typecheck`, `npm run lint` y `npm run test:cobertura`. No se modificó código.

## 1. Resumen ejecutivo

Feria Andina es una tienda online en etapa temprana (MVP). Tiene unas 600 líneas de código propio, una base sana y buenas prácticas ya instaladas:

- El front (React 19 + Redux Toolkit + TypeScript estricto) está bien organizado por funcionalidad (`carrito/`, `catalogo/`, `diseno/`). Tiene 54 tests en verde y **100 % de cobertura** en sentencias, ramas, funciones y líneas.
- La API (Express 5 + `pg`) es mínima: un endpoint `GET /productos`.
- **El front y la API no están conectados.** El catálogo del front está fijo en el estado inicial de Redux y la acción `productosCargados` nunca se despacha.

Los riesgos principales no están en la lógica actual, sino en lo que falta antes de crecer: manejo de errores en la API, un contrato de datos entre front y back, un análisis estático que efectivamente cubra el código TypeScript y restos de la plantilla de Vite en la raíz que confunden la estructura.

**No hace falta reescribir nada.** Se recomienda una evolución incremental.

## 2. Stack tecnológico detectado

| Capa | Tecnología | Versión declarada | Observaciones |
|---|---|---|---|
| Runtime | Node.js | v24.18.0 (local) | No hay `engines` ni `.nvmrc` que la fije. |
| Gestor | npm workspaces | npm 11.16 | Workspaces `web` y `api`. |
| Front | React / React DOM | ^19.0.0 (web), ^19.3.1 (raíz) | Declarado dos veces (ver P1). |
| Estado | Redux Toolkit / React Redux | ^2.0.0 / ^9.0.0 | Incluye RTK Query, que todavía no se usa. |
| Build | Vite + @vitejs/plugin-react | ^8 / ^6 | |
| Lenguaje | TypeScript | ^5.0.0 | `strict: true` en `web` y `api`. |
| Tests | Vitest + Testing Library + jsdom | ^5 / ^16 / ^31 | Cobertura con v8. |
| Back | Express | ^5.0.0 | Express 5 propaga solo los errores de los handlers `async`. |
| BD | PostgreSQL vía `pg` | ^8.0.0 | Pool con variables `PG*`. |
| Lint | ESLint 10 (flat config) | ^10.15 | **Solo analiza `*.js`/`*.jsx`.** |
| Formato | — | — | No hay Prettier ni EditorConfig. |
| CI/CD | — | — | No hay workflows. |

## 3. Estructura actual

```
store-feria-andina/
├── AGENTS.md                    # Instrucciones para agentes (correctas)
├── README.md
├── .github/copilot-instructions.md   # ⚠ Contiene un informe comparativo, no instrucciones
├── package.json                 # Raíz del workspace + deps sobrantes de la plantilla Vite
├── eslint.config.js             # Solo **/*.{js,jsx}
├── vite.config.js               # Redirige a web/ (root: 'web')
├── index.html, src/, public/    # ⚠ Restos de la plantilla de Vite (App.jsx, contador, logos)
├── api/
│   ├── schema.sql               # Tabla productos + seed
│   └── src/{index,db,productos}.ts
└── web/
    ├── package-lock.json        # ⚠ Lockfile duplicado (el workspace usa el de la raíz)
    └── src/
        ├── main.tsx, App.tsx, store.ts, estilos.css
        ├── carrito/   (Carrito, carritoSlice, calcularTotal + tests)
        ├── catalogo/  (ListaProductos, Precio, catalogoSlice + tests)
        ├── diseno/    (Encabezado, Portada, PiePagina)
        └── pruebas/   (renderizarConStore)
```

## 4. Análisis por área

### 4.1 Arquitectura del front
- **Organización por funcionalidad**: correcta y cohesiva. Cada carpeta agrupa su slice, sus componentes y sus tests.
- **Estado**: dos slices (`catalogo`, `carrito`) combinados en `store.ts`. `crearStore()` permite tests aislados (buena decisión).
- **Lógica de dominio pura**: `calcularTotal` está aislada, validada y testeada, incluido el borde del redondeo de medios centavos.
- **Acoplamiento**: `carritoSlice` importa `Producto` desde `catalogoSlice` y `EstadoRaiz` desde `store`. La dependencia circular de tipos (`store` → `carritoSlice` → `store`) es inofensiva porque solo usa `import type`, pero conviene tenerla presente.
- **Comunicación con APIs**: no existe. No hay cliente HTTP, ni proxy de Vite, ni estados de carga o error.
- **Ruteo**: no hay. Es una sola página con anclas (`#productos`, `#carrito`). Es suficiente para el alcance actual.

### 4.2 Arquitectura del back
- Tres archivos: `index.ts` (arranque), `db.ts` (pool), `productos.ts` (router con SQL embebido).
- **No hay capas**: el SQL vive en el handler. Para un solo endpoint es aceptable (KISS), pero no escala bien cuando lleguen pedidos, stock o usuarios.
- **Puerto fijo** (`3000`), sin configuración por entorno.
- **Sin middleware de errores**: un fallo de la BD llega al handler por defecto de Express. Si `NODE_ENV` no es `production`, ese handler **devuelve el stack trace en HTML**.
- **Sin listener `pool.on('error')`**: si un cliente inactivo del pool falla (por ejemplo, porque se reinicia la BD), el evento `error` queda sin manejar y **el proceso de Node se cae**.
- **Contrato de datos roto en potencia**: `precio` es `NUMERIC(12,2)` y `node-pg` devuelve `NUMERIC` como **string** (`"45000.00"`), pero el front tipa `precio: number`. Con el front conectado, el tipo mentiría en tiempo de ejecución.
- **Sin tests** en `api/` y sin script `test`.
- **Sin migraciones**: `schema.sql` es un script único con `CREATE TABLE` sin `IF NOT EXISTS`, y además contiene el seed mezclado.
- `node --watch src/index.ts` depende de la eliminación de tipos nativa de Node (Node ≥ 22.18/23.6). Funciona en el Node local, pero no hay `engines` que lo garantice ni script de build o `start` para producción.

### 4.3 Persistencia y acceso a datos
- Una tabla `productos` con `CHECK (precio >= 0)`: es correcto.
- `categoria TEXT` es libre. El front mapea íconos por el texto exacto (`'Cerámica'`), así que un error de tipeo en la BD rompe el ícono en silencio.
- Los precios están en pesos con decimales. El front opera con `number` en coma flotante, lo que obliga a la lógica de tolerancia de `calcularTotal`.

### 4.4 Autenticación y autorización
- No existe. Es coherente con el alcance actual (catálogo público y carrito local), pero debe diseñarse **antes** de implementar el checkout o un panel de administración.

### 4.5 Manejo de errores
- Front: `calcularTotal` lanza `Error` ante datos inválidos, pero no hay Error Boundary. Hoy no puede ocurrir porque el reducer impide cantidades negativas, pero si ocurriera, la app quedaría en blanco.
- Back: inexistente (ver 4.2).

### 4.6 Configuración de entornos
- La API usa las variables `PG*` estándar. `.env` y `.env.*` están en `.gitignore` (correcto).
- No hay `.env.example` que documente las variables necesarias.

### 4.7 Testing
- 11 archivos y 54 tests en verde. Cobertura del 100 % en `web/src`.
- Hay tests de interacción reales con Testing Library (`Carrito.interaccion.test.tsx`).
- Varios tests comparan el HTML como texto (`renderToStaticMarkup` + `toContain('aria-label="0 artículos">0</span>')`). Son frágiles ante cambios de marcado que no alteran el comportamiento.
- La suite tarda unos 31 s en frío, de los cuales el 81 % se va en arrancar jsdom en cada archivo. Hay margen para optimizar.
- **API: 0 tests.** No hay E2E.

### 4.8 Build, calidad y despliegue
- `npm run lint` pasa, pero **solo porque no analiza ningún archivo `.ts`/`.tsx`**. La regla de AGENTS.md "no usar `any`" no tiene ninguna herramienta que la haga cumplir.
- No hay Prettier, ni hooks de pre-commit, ni CI, ni Dockerfile, ni estrategia de despliegue documentada.

### 4.9 Documentación
- README claro y actualizado. AGENTS.md es breve y útil.
- `.github/copilot-instructions.md` **no contiene instrucciones**: es un informe comparativo entre Copilot y Claude Code. Copilot lo carga como instrucciones de sistema, así que está metiendo ruido en sus respuestas.

### 4.10 UI/UX, responsividad y accesibilidad
**Fortalezas**: HTML semántico (`header`, `nav`, `main`, `aside`, `section` con `aria-labelledby`), `lang="es-AR"`, `:focus-visible` global, `prefers-reduced-motion`, `aria-live` en el total, botones con `aria-label` contextual, tokens de color en variables CSS, tipografía fluida con `clamp()` en la portada, y una identidad visual propia (guarda andina, paleta terracota/índigo/ocre).

**Problemas detectados** (ratios calculados con la fórmula de WCAG):

| Problema | Criterio WCAG 2.2 | Detalle |
|---|---|---|
| Indicador de foco ocre sobre fondo claro: **2,10:1** (fondo) y **2,29:1** (blanco) | 1.4.11 Contraste no textual (≥ 3:1), 2.4.13 Apariencia del foco (AAA) | Sobre el índigo del encabezado da 4,75:1 (correcto). |
| `aria-label="Cantidad"` en un `<span>` sin rol | 4.1.2 Nombre, función, valor | Los lectores de pantalla ignoran `aria-label` en elementos genéricos. |
| `aria-label` en la insignia `<span>` del encabezado | 4.1.2 | Mismo caso. El nombre accesible del enlace termina siendo "Carrito 3", sin la palabra "artículos". |
| Botones "Quitar" sin contexto | 2.4.6 / 2.4.9 | Con varias líneas, el lector anuncia "Quitar" varias veces sin decir qué producto quita. |
| Botones `−`/`+` de 32 × 32 px | 2.5.8 Tamaño del objetivo (mín. 24 px, se cumple) | Recomendado: 44 px en táctil. |
| Sin aviso al agregar un producto | 4.1.3 Mensajes de estado | En móvil el carrito queda debajo de la grilla, así que el usuario no ve que se agregó. |
| "Vaciar carrito" sin confirmación ni opción de deshacer | 3.3.4 Prevención de errores | Es una acción destructiva de un solo clic. |
| CSS *desktop-first* (`max-width: 820px`) | — | Contradice la estrategia Mobile First pedida. Hay un único breakpoint. |
| Colores hardcodeados fuera de los tokens | — | `#e6b55c`, `#c8563a`, `#d98f5c`, `#a65a32`, `#e3b45a`, `#fde7c2`, `#e9e4f5`. |
| Hover con `transform` en tarjetas que no son interactivas | — | Sugiere que se puede hacer clic donde no se puede. |

## 5. Hallazgos clasificados

| # | Hallazgo | Tipo | Prioridad |
|---|---|---|---|
| H1 | La API no tiene middleware de errores y filtra el stack trace fuera de producción | Seguridad / robustez | P0 |
| H2 | No hay `pool.on('error')`: el proceso se cae si se reinicia la BD | Robustez | P0 |
| H3 | `precio` llega como string desde `pg` pero el front lo tipa como `number` | Contrato de datos | P0 (antes de integrar) |
| H4 | ESLint no analiza TypeScript, así que la regla "no `any`" no se verifica | Calidad | P1 |
| H5 | Restos de la plantilla de Vite en la raíz (`src/`, `index.html`, `public/`, deps) y lockfile duplicado | Mantenibilidad | P1 |
| H6 | `.github/copilot-instructions.md` contiene un informe en lugar de instrucciones | Gobernanza de IA | P1 |
| H7 | El front no consume la API: no hay capa de datos ni estados de carga o error | Funcional / arquitectura | P1 |
| H8 | La API no tiene tests, ni configuración por entorno, ni `.env.example` | Calidad | P1 |
| H9 | No hay CI | Calidad | P1 |
| H10 | Dinero en coma flotante | Diseño de dominio | P2 |
| H11 | Problemas de accesibilidad (foco, `aria-label` inválidos, "Quitar", aviso al agregar) | A11y | P2 |
| H12 | CSS *desktop-first*, colores fuera de los tokens, un único archivo de 422 líneas | UI / mantenibilidad | P2 |
| H13 | Tests frágiles por comparar HTML como texto; suite lenta en frío | Calidad | P2 |
| H14 | Carrito sin persistencia, sin confirmación al vaciar | UX | P2 |
| H15 | Categorías como texto libre | Dominio | P3 |
| H16 | Faltan ruteo, checkout, auth, imágenes de producto y E2E | Evolución | P3 |

## 6. Lo que NO es un problema

Para evitar refactorizaciones innecesarias:

- **No falta memoización** en los selectores. Con un carrito de pocas líneas, `createSelector` no aporta nada medible.
- **No hace falta otra librería de estado ni de fetching**: RTK Query ya viene incluido en `@reduxjs/toolkit`.
- **No hace falta un framework CSS**: el sistema actual de variables CSS y clases tipo BEM alcanza y tiene personalidad propia.
- **No hace falta ruteo todavía**: se justifica cuando exista una página de detalle o de checkout.
- **La cobertura del 100 % no debe convertirse en una meta en sí misma**: lo que importa es probar comportamiento.

## 7. Estado al 2026-12-22 (delta sobre este audit)

Este documento es el audit inicial del proyecto y se preserva como foto fija.
Tras los milestones M3 y M4, varias afirmaciones del §3–§4 ya no describen el
código actual. La tabla siguiente lista cada afirmación desactualizada, su
estado hoy y a dónde ir por el detalle; para la lista completa de entregables
de M4 ver [`docs/bitacora-m4.md`](../bitacora-m4.md).

| Afirmación del audit (§) | Estado actual | Referencia |
|---|---|---|
| §3 Árbol: `api/schema.sql` + `api/src/{index,db,productos}.ts` | Se sumaron `api/src/pedidos/` (ruta, repositorio y descuentos), `api/src/{app,config,errores,limitador,seguridad,registro,migrador,migrador.cli}.ts`, `api/migrations/0001_init.sql`, `api/test-integracion/` | `api/src/`, `api/migrations/`, `api/test-integracion/` |
| §3 Árbol: `web/src/catalogo/ListaProductos` + restos de la plantilla de Vite en la raíz | `ListaProductos` reemplazado por `Catalogo` + `TarjetaProducto`; restos de plantilla eliminados | `web/src/catalogo/`, commit `80cf1ec` |
| §4.2 "Tres archivos: `index.ts`, `db.ts`, `productos.ts`" | Back en capas: ruta por recurso, repositorio con SQL parametrizado, manejo de errores, limitador, seguridad, logger y config aislados | `api/src/app.ts` + subcarpetas por recurso |
| §4.2 "No hay capas: el SQL vive en el handler" | Separación ruta/repositorio con inyección de dependencia; la ruta no conoce `pg` | `api/src/pedidos/pedidos.rutas.ts`, `api/src/pedidos/pedidos.repositorio.ts` |
| §4.2 "Puerto fijo (3000), sin configuración por entorno" | `leerConfiguracion()` toma `PUERTO` del entorno con validación | `api/src/config.ts`, `api/src/config.test.ts` |
| §4.2 "Sin middleware de errores: devuelve el stack trace en HTML" | `manejarErrores` responde siempre en JSON, mapea códigos (`ERROR_INTERNO`, `JSON_INVALIDO`, `CUERPO_DEMASIADO_GRANDE`, `RUTA_NO_ENCONTRADA`, `SIN_STOCK`, `PEDIDO_INVALIDO`) y no fuga stack | `api/src/errores.ts`, `api/src/app.test.ts` |
| §4.2 "Sin listener `pool.on('error')`: el proceso se cae" | Listener registrado; el pool descarta la conexión rota y abre otra | `api/src/db.ts` |
| §4.2 "`precio` NUMERIC tipado como `number` en el front" | Conversión explícita en `aProductoDto` con validación de `Number.isFinite`; tipada y testeada | `api/src/productos/productos.repositorio.ts`, `productos.repositorio.test.ts` |
| §4.2 "Sin tests en `api/` y sin script `test`" | `npm --prefix api test` corre 73 unitarios; suite de integración aparte con Testcontainers (`test:integration`) | `api/package.json`, `api/src/**/*.test.ts`, `api/test-integracion/` |
| §4.2 "Sin migraciones: `schema.sql` es un script único" | Migraciones numeradas con runner propio (transacción por archivo, registro `migraciones`, patrón `NNNN_nombre.sql`) | `api/migrations/`, `api/src/migrador.ts`, `migrador.cli.ts`, `migrador.test.ts` |
| §4 General: catálogo sin paginación ni límite de peticiones | `GET /productos` paginado (`pagina`, `porPagina` con cotas), `express-rate-limit` por IP | `api/src/productos/productos.rutas.ts`, `api/src/limitador.ts` |
| §4 General: no hay flujo de pedidos | `POST /pedidos` con validación, transacción con `SELECT … FOR UPDATE`, `SinStock → 409`, tablas `pedidos` y `pedido_lineas` | `api/src/pedidos/*`, `api/migrations/0001_init.sql` |

### Lo que sí sigue vigente del audit

- El §4.1 (front) y el §5 (hallazgos del front) se mantienen en pie salvo por
  el reemplazo de `ListaProductos`; las deudas de UX, ruteo y persistencia del
  carrito no se tocaron en M3/M4.
- §6 "Lo que NO es un problema" sigue vigente completo.
- La observación sobre `node --watch` y la falta de `engines` o script `start`
  para producción: `engines.node >= 24.0.0` quedó fijado en el `package.json`
  raíz junto con el bump a Node 24 (2026-12-27); el script `start` para
  producción sigue pendiente.

### Lo que este delta no cubre

- Deploy real (rol mínimo de BD, `trust proxy`, TLS): pendientes listados en
  [`docs/bitacora-m4.md`](../bitacora-m4.md) §Seguridad, no son código.
- Casos borde de `calcularDescuento` todavía sin test (`-0`, cantidades
  enormes, precios con más de dos decimales): ídem bitácora §Tests.
