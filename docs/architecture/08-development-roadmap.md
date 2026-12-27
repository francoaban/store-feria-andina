# 08 · Roadmap de desarrollo

Prioridades: **P0** seguridad o funcionamiento crítico · **P1** arquitectura y técnica importante · **P2** calidad, UX y mantenibilidad · **P3** optimización y evolución.
Complejidad: **S** (< 2 h) · **M** (medio día) · **L** (1–2 días) · **XL** (> 2 días).

> Ninguna tarea se implementa sin aprobación (paso 10 de la metodología). Las tareas que agregan dependencias están marcadas con 📦.

---

## Etapa 1: Robustez de la API (P0)

> Aclaración: hoy nada de esto rompe el uso local. Son **bloqueantes antes de exponer la API o conectar el front**.

### P0-01 · Manejo centralizado de errores en la API
- **Problema:** no hay middleware de errores. Fuera de producción, Express devuelve el stack en HTML (OWASP A02/A10).
- **Solución:** `errores.ts` con `ErrorHttp`, un middleware final que responde con JSON sin stack, un 404 en JSON y registro del error.
- **Archivos:** `api/src/errores.ts` (nuevo), `api/src/index.ts`.
- **Dependencias:** ninguna.
- **Complejidad:** S.
- **Criterios de aceptación:**
  - Dado que la BD no está disponible, cuando se pide `GET /productos`, entonces se responde 500 con `{error:{codigo:'ERROR_INTERNO',mensaje}}` y sin stack.
  - Dada una ruta inexistente, se responde 404 en JSON.
  - El error completo queda en el log del servidor.

### P0-02 · El proceso no se cae ante errores del pool
- **Problema:** sin `pool.on('error')`, una conexión inactiva que falla tira abajo Node.
- **Solución:** un listener que registra el error. Opcionalmente, un cierre ordenado ante `SIGTERM` (`pool.end()`).
- **Archivos:** `api/src/db.ts`, `api/src/index.ts`.
- **Dependencias:** ninguna. **Complejidad:** S.
- **Criterios de aceptación:** al reiniciar PostgreSQL con la API levantada, la API sigue viva y la siguiente petición funciona cuando la BD vuelve.

### P0-03 · Contrato de `precio` numérico
- **Problema:** `NUMERIC` llega como string y el front espera `number`.
- **Solución:** un repositorio `productos.repositorio.ts` que mapea las filas a `ProductoDto` con `precio: number` (opción A de la ADR-002).
- **Archivos:** `api/src/productos.ts` → `api/src/productos/`.
- **Dependencias:** P1-05 (para tener tests). **Complejidad:** S.
- **Criterios de aceptación:** `GET /productos` devuelve `precio` como número JSON (`45000`, no `"45000.00"`), verificado por un test.

### P0-04 · Endurecimiento básico de Express
- **Problema:** se envía `X-Powered-By`, no hay encabezados de seguridad ni límite de body, y el puerto es fijo.
- **Solución:** `app.disable('x-powered-by')`, un middleware de encabezados (sin dependencias), `express.json({limit:'100kb'})` y `config.ts` con `PUERTO` desde el entorno. Además, `.env.example`.
- **Archivos:** `api/src/index.ts`, `api/src/config.ts`, `.env.example`.
- **Dependencias:** ninguna. **Complejidad:** S.
- **Criterios de aceptación:** las respuestas incluyen `X-Content-Type-Options: nosniff` y no incluyen `X-Powered-By`. Un body de más de 100 kB recibe 413. El puerto se configura con `PUERTO`.

---

## Etapa 2: Base técnica (P1)

### P1-01 · ESLint para TypeScript 📦
- **Problema:** ESLint solo analiza `*.js/*.jsx`, así que el código real no se analiza y "no `any`" no se verifica.
- **Solución:** agregar `typescript-eslint` y extender la configuración a `**/*.{ts,tsx}` con `no-explicit-any: error` y los hooks de React. Corregir lo que aparezca.
- **Archivos:** `eslint.config.js`, `package.json`.
- **Dependencias:** P1-02 (para no analizar la plantilla sobrante). **Complejidad:** M.
- **Criterios de aceptación:** `npm run lint` analiza `web/src` y `api/src`. Un `any` agregado a propósito hace fallar el lint.

### P1-02 · Eliminar los restos de la plantilla de Vite
- **Problema:** en la raíz quedan `src/`, `index.html` (`lang="en"`, apunta a `main.jsx`), `public/`, `react`/`react-dom` duplicados, `@vitejs/devtools*` sin uso y `web/package-lock.json` duplicado.
- **Solución:** borrar los archivos sobrantes, mover a `web` las devDependencies que correspondan, quitar de la raíz las deps que no se usan y regenerar el lockfile de la raíz. Revisar si `vite.config.js` de la raíz sigue siendo necesario (`npm run dev` ya delega en `-w web`).
- **Archivos:** raíz.
- **Dependencias:** ninguna. **Complejidad:** S.
- **Criterios de aceptación:** `npm ci && npm run build && npm test && npm run dev:web` funcionan. Queda un único lockfile. No queda ningún archivo de la plantilla.

### P1-03 · Corregir las instrucciones de Copilot
- **Problema:** `.github/copilot-instructions.md` contiene un informe y no instrucciones.
- **Solución:** mover el informe a `docs/informes/` y reemplazar el archivo por las reglas de AGENTS.md.
- **Complejidad:** S.
- **Criterios de aceptación:** el archivo solo contiene instrucciones coherentes con AGENTS.md.

### P1-04 · Reestructurar la API por funcionalidad
- **Problema:** el SQL está dentro del handler y `index.ts` mezcla el armado de la app con el arranque.
- **Solución:** `app.ts` (`crearApp`), `index.ts` (listen) y `productos/{rutas,repositorio}.ts`.
- **Dependencias:** P0-01..04. **Complejidad:** S.
- **Criterios de aceptación:** `crearApp()` se puede importar sin abrir el puerto. El comportamiento no cambia.

### P1-05 · Tests de la API 📦 (vitest como devDependency de `api`)
- **Problema:** la API no tiene tests.
- **Solución:** script `test` en `api`, tests de integración con `crearApp` + `fetch` y una BD de test. Mapeo del repositorio con tests unitarios.
- **Dependencias:** P1-04. **Complejidad:** M.
- **Criterios de aceptación:** `npm test` en la raíz corre los tests de la API. Quedan cubiertos los casos 200, vacío y 500 de `GET /productos`.

### P1-06 · Conectar el catálogo a la API con RTK Query
- **Problema:** el catálogo está fijo en el front.
- **Solución:** `catalogoApi` con `createApi`, proxy de Vite `/api`, `ListaProductos` con estados de carga, error (con Reintentar) y vacío. El catálogo fijo pasa a ser un fixture de los tests.
- **Archivos:** `web/src/catalogo/*`, `web/src/store.ts`, `web/vite.config.ts`, `api/src/app.ts` (prefijo `/api`).
- **Dependencias:** P0-03, P1-04. **Complejidad:** M.
- **Criterios de aceptación:** con la API levantada, el catálogo muestra los productos de la BD. Con la API caída, se ve el error y "Reintentar" funciona. Mientras carga, hay un esqueleto con `aria-busy`. Hay tests de cada estado.

### P1-07 · Integración continua
- **Problema:** no hay CI.
- **Solución:** `.github/workflows/ci.yml` con lint, typecheck, test, build y audit, y un servicio Postgres para la API (ver 06 §6). Fijar `engines.node >= 24.0.0`.
- **Dependencias:** P1-01, P1-05. **Complejidad:** M.
- **Criterios de aceptación:** un PR con un test roto queda en rojo. Un PR correcto queda en verde.

---

## Etapa 3: Calidad, UX y accesibilidad (P2)

### P2-01 · Correcciones de accesibilidad
- **Problema:** H11 (foco 2,1:1, `aria-label` en `span`, "Quitar" ambiguo, objetivos de 32px).
- **Solución:** las 7 correcciones de 04 §5.2.
- **Archivos:** `estilos.css`, `Carrito.tsx`, `Encabezado.tsx` y sus tests.
- **Complejidad:** S–M.
- **Criterios de aceptación:** foco ≥ 3:1 en todos los fondos. Cada botón tiene un nombre accesible único. El skill `design:accessibility-review` no encuentra problemas AA.

### P2-02 · Aviso al agregar y barra de carrito en móvil
- **Problema:** en móvil, agregar un producto no da ninguna señal visible.
- **Solución:** región `role="status"` con "X agregado al carrito" y una barra inferior fija por debajo de `lg`.
- **Complejidad:** M.
- **Criterios de aceptación:** a 360px, al agregar se ve y se anuncia el aviso, y la barra muestra la cantidad y el total. En escritorio no cambia nada.

### P2-03 · Confirmación al vaciar el carrito
- **Solución:** un `<dialog>` de confirmación o un aviso de "deshacer" durante 5 s (se elige en la propuesta).
- **Complejidad:** S–M.
- **Criterios de aceptación:** vaciar requiere confirmación (o se puede deshacer). El foco vuelve al disparador.

### P2-04 · Tokens y CSS Mobile First
- **Problema:** colores hardcodeados, *desktop-first* y un único archivo de 422 líneas.
- **Solución:** `estilos/tokens.css` con los tokens de 04 §2.2, migración a `min-width` y división por módulo, sin cambios visuales en escritorio.
- **Complejidad:** M.
- **Criterios de aceptación:** no queda ningún color literal fuera de los tokens. La comparación visual en 360, 768, 1024 y 1440px se ve igual o mejor. Hay reflujo a 320px.

### P2-05 · Dinero en centavos enteros (ADR-002)
- **Problema:** aritmética en coma flotante.
- **Solución:** migrar la BD a `precio_centavos INTEGER`, el DTO, el estado y `Precio` (formatea dividiendo por 100), y simplificar `calcularTotal`.
- **Dependencias:** P1-06. **Complejidad:** M.
- **Criterios de aceptación:** todos los cálculos se hacen con enteros. Los tests de redondeo siguen pasando o se reescriben sobre centavos.

### P2-06 · Persistencia del carrito
- **Solución:** guardar en `localStorage` con versión del esquema, validar al restaurar (descartar si es inválido) y no guardar datos sensibles.
- **Complejidad:** S–M.
- **Criterios de aceptación:** el carrito sobrevive a recargar la página. Un JSON corrupto no rompe la app.

### P2-07 · Tests más robustos y suite más rápida
- **Solución:** migrar los tests de HTML como texto a consultas por rol y evaluar `isolate: false` y los umbrales de cobertura.
- **Complejidad:** M.
- **Criterios de aceptación:** ningún test compara marcado literal. La suite tarda menos que hoy y tiene umbrales en CI.

### P2-08 · Prettier y jsx-a11y 📦
- **Complejidad:** S. **Criterios de aceptación:** `npm run format:check` en CI y las reglas de a11y activas.

### P2-09 · Error Boundary y hooks tipados
- **Solución:** `ErrorBoundary` en `App`, más `useAppSelector`/`useAppDispatch`.
- **Complejidad:** S.

---

## Etapa 4: Evolución (P3)

| Id | Tarea | Dependencias | Complejidad |
|---|---|---|---|
| P3-01 | Tabla `categorias` (FK) y migraciones versionadas (evaluar herramienta 📦 o SQL numerado) | P1-05 | M |
| P3-02 | Imágenes de producto (almacenamiento, `srcset`, lazy) | P1-06 | L |
| P3-03 | Ruteo (📦 react-router) y página de detalle de producto | P1-06 | L |
| P3-04 | Diseño de autenticación (ADR-004) | — | M (diseño) |
| P3-05 | Checkout: el servidor recalcula precios y stock, crea el pedido en una transacción | P2-05, P3-04 | XL |
| P3-06 | E2E con Playwright 📦 + axe | P1-07 | M |
| P3-07 | Estrategia de despliegue (mismo origen, CSP, HTTPS, BD gestionada) | P0-*, P1-07 | L |
| P3-08 | Búsqueda y filtros por categoría, paginación | P1-06 | M |
| P3-09 | Presupuesto de rendimiento (Lighthouse CI: LCP < 2,5 s, CLS < 0,1) | P1-07 | S |

---

## Orden sugerido de ejecución

```
P1-02 → P1-03 → P0-01 → P0-02 → P0-04 → P1-04 → P0-03 → P1-05 → P1-01 → P1-07
      → P1-06 → P2-01 → P2-02 → P2-03 → P2-04 → P2-09 → P2-07 → P2-05 → P2-06 → P2-08 → P3…
```

P1-02 y P1-03 van primero porque son limpiezas triviales que reducen el ruido para todo lo demás (incluido el lint).
