# 06 · Estrategia de testing

## 1. Estado actual

| Área | Tests | Cobertura | Observación |
|---|---|---|---|
| `web/` | 54 tests en 11 archivos (Vitest) | 100 % (sent./ramas/func./líneas) | Buena base. Algunos tests comparan HTML como texto. |
| `api/` | 0 | — | No hay script `test`. |
| E2E | 0 | — | — |
| CI | No hay | — | — |

Tiempo de la suite web en frío: ~31 s, con el 81 % en arrancar el entorno jsdom en cada archivo.

## 2. Pirámide objetivo

```
        E2E (Playwright)          pocos: flujos críticos de compra
      Integración                 componentes + store real · API + BD real
    Unitarios                     funciones puras, reducers, selectores, repositorios
```

### 2.1 Unitarios (front y back)
- **Qué:** `calcularTotal`, reducers, selectores, mapeo de filas en los repositorios, validadores y utilidades de formato.
- **Cómo:** Vitest, sin DOM (entorno `node`). Son rápidos y deterministas.
- **Bordes obligatorios** en dinero: 0, valores negativos, valores grandes, redondeo de medios centavos y descuentos en 0 y 1.

### 2.2 Integración de front
- **Qué:** componente + store real (`crearStore`) + Testing Library, con consultas **por rol y nombre accesible** (`getByRole('button', { name: … })`).
- **Regla:** preferir esto a `renderToStaticMarkup` + `toContain('<span …>')`. Los tests por rol **también validan la accesibilidad** y no se rompen cuando cambia el marcado.
- **Red:** cuando se conecte RTK Query, simular `fetch` con `vi.spyOn(globalThis, 'fetch')` (sin dependencias). Evaluar MSW solo si los casos se multiplican (requiere aprobación).
- Cubrir siempre los **estados de carga, vacío, error y éxito**.

### 2.3 Integración de API
- **Qué:** rutas HTTP de punta a punta contra una BD real de test.
- **Cómo (sin dependencias nuevas):** `crearApp()` + `app.listen(0)` + `fetch` nativo de Node.
- **BD:** PostgreSQL de test (local o contenedor en CI) con la base `feria_andina_test`. Correr `schema.sql` al inicio y truncar las tablas entre tests.
- **Casos mínimos para `GET /productos`:** 200 con la forma del contrato (`precio` numérico), orden por nombre, lista vacía y 500 con un formato de error sin stack (simulando un error del repositorio).
- **Runner:** agregar `vitest` como devDependency de `api` (ya se usa en el monorepo, así que no suma tecnología nueva). Alternativa sin instalar nada: `node --test`.

### 2.4 E2E (P3)
- **Herramienta sugerida:** Playwright (requiere aprobación). Permite probar varios navegadores y viewports móviles, y validar accesibilidad con `@axe-core/playwright`.
- **Flujos:** ver catálogo → agregar → modificar cantidades → vaciar; carrito vacío; error de API; viewport de 360px con la barra de carrito; navegación solo con teclado.
- Correrlos en CI contra el build de producción (`vite preview`) y la API con la BD de test.

## 3. Cobertura

- **Umbral en CI:** 90 % de líneas y 85 % de ramas en `web` y `api`, como red de seguridad, **no como objetivo**. Hoy `web` está en 100 %.
- Configurar `coverage.thresholds` en `vite.config.ts`.
- Los archivos de arranque (`index.ts`, `main.tsx`) se pueden excluir si su test no aporta.

## 4. Rendimiento de la suite

- Agrupar los tests puros en el entorno `node` (es el default) y declarar `// @vitest-environment jsdom` solo donde haga falta (ya se hace así).
- Evaluar `test.isolate: false` (el mismo Vitest lo sugiere: ~3 s menos), **solo** si los tests no comparten estado global. `main.test.tsx` usa `vi.resetModules()`, así que hay que verificarlo primero.

## 5. Convenciones de tests

- Archivo junto al código: `Nombre.test.tsx`. Para interacción: `Nombre.interaccion.test.tsx` (convención actual).
- `describe` con el nombre de la unidad e `it` con el comportamiento en español: `it('quita la línea al bajar de 1 unidad')`.
- Estructura Preparar / Actuar / Verificar, con un comportamiento por test.
- Utilidades compartidas en `web/src/pruebas/`.
- Prohibidos los tests que dependan del orden de ejecución o de la hora real (usar `vi.useFakeTimers()`).

## 6. Pipeline de CI (GitHub Actions, propuesto)

```yaml
# .github/workflows/ci.yml (borrador, NO creado)
on: [push, pull_request]
jobs:
  calidad:
    runs-on: ubuntu-latest
    services:
      postgres: { image: postgres:17, env: { POSTGRES_PASSWORD: test }, ports: ['5432:5432'] }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24, cache: npm }
      - run: npm ci
      - run: npm run lint
      - run: npm run typecheck
      - run: npm test
      - run: npm run build
      - run: npm audit --omit=dev --audit-level=high
```

## 7. Matriz de escenarios: funcionalidades actuales

| Funcionalidad | Unitario | Integración | E2E |
|---|---|---|---|
| Calcular el total | ✅ existe | — | — |
| Agregar, aumentar, disminuir, quitar y vaciar | ✅ reducer | ✅ interacción | P3 |
| Insignia del encabezado | — | ✅ | P3 |
| Listar productos (API) | Mapeo del repositorio | GET /productos | P3 |
| Carga y error del catálogo | — | Pendiente (con RTK Query) | P3 |
| Persistencia del carrito | Validador de `localStorage` | Restaurar al iniciar | P3 |
