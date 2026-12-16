# 02 · Guía de arquitectura

## 1. Principios rectores

1. **Evolucionar, no reescribir.** La base es sana. Cada cambio estructural tiene que responder a un problema concreto.
2. **KISS antes que patrones.** Se agrega una capa o un patrón solo cuando hay al menos dos casos que lo justifiquen, o un riesgo documentado.
3. **Organizar por funcionalidad, no por tipo técnico.** Se mantiene el criterio actual del front (`carrito/`, `catalogo/`) y se extiende a la API.
4. **El servidor es la fuente de verdad** de precios, stock e identidad. El cliente nunca decide un precio final.
5. **Contratos explícitos** entre front y back: tipos compartidos y validación en el borde.

## 2. Vista general

```
┌──────────────────────── web (React + RTK) ───────────────────────┐
│  Componentes (presentación)                                      │
│      │ useSelector / hooks RTK Query                             │
│  Slices de estado local (carrito)   catalogoApi (RTK Query)      │
│      │                                   │ fetch /api/...        │
└──────┼───────────────────────────────────┼───────────────────────┘
       │ localStorage (carrito, futuro)    │ HTTP JSON
┌──────┴───────────────────────────────────┴──── api (Express) ────┐
│  rutas  → valida la entrada y responde HTTP                      │
│  servicio → reglas de negocio (precios, stock, pedidos)          │
│  repositorio → SQL parametrizado (pg)                            │
│  errores (middleware central) · config (env) · registro          │
└──────────────────────────────────────────────────────────────────┘
                              │
                         PostgreSQL
```

## 3. Front (`web/`)

### 3.1 Estructura objetivo

```
web/src/
├── main.tsx, App.tsx, store.ts
├── compartido/            # Piezas reutilizables sin dominio
│   ├── componentes/       # Boton, Aviso, Dialogo, EstadoCarga, EstadoError, EstadoVacio
│   └── hooks/             # useAppSelector, useAppDispatch (tipados)
├── catalogo/
│   ├── catalogoApi.ts     # RTK Query: obtenerProductos
│   ├── ListaProductos.tsx
│   ├── TarjetaProducto.tsx   # Extraída cuando ListaProductos crezca
│   └── Precio.tsx         # Se puede mover a compartido/ si otro dominio la usa
├── carrito/
│   ├── carritoSlice.ts, calcularTotal.ts, Carrito.tsx
│   └── persistencia.ts    # Guardar y restaurar en localStorage (cuando se apruebe)
├── diseno/                # Encabezado, Portada, PiePagina (layout de la página)
├── estilos/               # tokens.css, base.css (dividir estilos.css de forma progresiva)
└── pruebas/               # Utilidades de test
```

No hay que crear todas estas carpetas de entrada: se crean **cuando la primera pieza las necesita**.

### 3.2 Gestión de estado

| Tipo de estado | Dónde vive | Ejemplo |
|---|---|---|
| Datos del servidor (cache) | **RTK Query** (`createApi`) | Productos, más adelante pedidos |
| Estado de cliente global | **Slice de Redux** | Carrito |
| Estado efímero de UI | `useState` en el componente | Diálogo abierto, valor de un input |
| Derivados | Selectores | Total, cantidad de artículos |

**Decisión:** usar RTK Query para el catálogo en lugar de `useEffect` + `fetch` + `productosCargados`.
- *A favor*: ya es una dependencia del proyecto, maneja `isLoading`, `isError` y la cache, evita condiciones de carrera y es fácil de testear con un store.
- *En contra*: hay que aprender `createApi`. Agrega un reducer y un middleware al store.
- *Consecuencia*: `catalogoSlice` con datos fijos pasa a usarse solo como respaldo en los tests, o se elimina.

### 3.3 Hooks tipados
Crear `useAppSelector` y `useAppDispatch` con `.withTypes<>()` (API de React Redux 9) para no repetir `useDispatch<Despacho>()` en cada componente.

### 3.4 Componentes
- **Presentacionales** (reciben props, sin Redux): `Precio`, `TarjetaProducto`, `Boton`, `EstadoVacio`.
- **Conectados** (leen y escriben en el store): `ListaProductos`, `Carrito`, `Encabezado`.
- Regla práctica: si un componente supera ~120 líneas o tiene más de una responsabilidad visual, se extrae un subcomponente.

### 3.5 Errores en el front
- Un **Error Boundary** en `App` con un mensaje comprensible y la opción de reintentar.
- Los errores de red se manejan con el `isError` de RTK Query, que muestra un estado de error con un botón "Reintentar".

## 4. Back (`api/`)

### 4.1 Estructura objetivo

```
api/src/
├── index.ts                    # Solo arranca el servidor (listen)
├── app.ts                      # crearApp(): arma Express sin escuchar (testeable)
├── config.ts                   # Lee y valida variables de entorno (PUERTO, NODE_ENV)
├── db.ts                       # Pool + pool.on('error')
├── errores.ts                  # ErrorHttp, middleware de errores, handler 404
├── registro.ts, seguridad.ts
├── middlewares/                # Solo transversales (usados por 2+ dominios)
│   └── <nombre>.ts             # Por ejemplo requiereJson, autenticacionAdmin
├── comun/                      # (opcional) Validadores o helpers compartidos
└── <dominio>/                  # Una carpeta por dominio: productos, cooperativas, pedidos…
    ├── <dominio>.rutas.ts
    ├── <dominio>.controlador.ts   # (solo si hay bastante lógica HTTP)
    ├── <dominio>.servicio.ts      # (solo si hay reglas no CRUD)
    ├── <dominio>.validacion.ts    # (si el dominio recibe bodies)
    ├── <dominio>.repositorio.ts   # SQL parametrizado + mapeo de filas
    ├── <dominio>.dominio.ts       # (si hace falta) Tipos y funciones puras
    └── *.test.ts                  # Tests junto al archivo que prueban
```

**Regla:** toda la lógica de un dominio vive en una sola carpeta. Las capas existen como **archivos con roles** en el nombre, no como carpetas. Si algo se usa en 2+ dominios, se mueve a `comun/` o se queda en el dominio que lo originó y los demás lo importan. Beneficios: encontrar todo lo de un dominio es abrir una carpeta y borrarlo es borrar una carpeta.

Cuándo agregar cada rol:
- **repositorio**: siempre que un dominio toque la base.
- **servicio**: cuando haya reglas que no sean un CRUD directo (crear un pedido recalculando precios y controlando stock, por ejemplo). Para `GET /productos` alcanza con ruta → repositorio.
- **controlador**: cuando la lógica HTTP excede 2 o 3 líneas por endpoint; antes, la ruta puede llamar directamente al servicio o al repositorio.
- **validación**: cuando el dominio recibe un body.
- **dominio**: cuando hay una función pura o una máquina de estados que conviene testear sin Express ni BD.

### 4.2 Patrones recomendados (con justificación)

| Patrón | Dónde | Por qué |
|---|---|---|
| **Repositorio** (funciones, no clases) | `*.repositorio.ts` | Aísla el SQL, permite mapear `NUMERIC` → número o centavos y facilita los tests. |
| **Fábrica de app** (`crearApp`) | `app.ts` | Permite testear con `app.listen(0)` + `fetch` nativo, sin dependencias nuevas. |
| **Middleware central de errores** | `errores.ts` | Un solo lugar para el formato de error y para no filtrar el stack. |
| **Configuración validada al arrancar** | `config.ts` | Falla rápido si falta una variable. |

**No recomendados por ahora**: inyección de dependencias con contenedor, ORM, CQRS o arquitectura hexagonal completa. Son sobreingeniería para el tamaño actual.

### 4.3 Formato de respuesta

- Éxito: el recurso o la colección directamente (`[{...}]`). Se agrega paginación cuando haya más de ~50 productos.
- Error: `{ "error": { "codigo": "PRODUCTO_NO_ENCONTRADO", "mensaje": "..." } }` con el status HTTP correspondiente.
- Prefijo de versión opcional: `/api/productos` (permite usar el proxy de Vite y servir todo en el mismo origen en producción).

## 5. Contrato de datos front ↔ back

**Problema:** `pg` devuelve `NUMERIC` como string.

**Alternativas evaluadas:**

| Opción | Ventajas | Desventajas |
|---|---|---|
| A. Mapear a `number` en el repositorio (`Number(fila.precio)`) | Simple, cambio mínimo | Arrastra la coma flotante al front. |
| B. **Guardar y transportar en centavos enteros** (`precio_centavos INTEGER`) | Aritmética exacta y se elimina la tolerancia de `calcularTotal` | Requiere migración y ajustar `Precio` y los tests. |
| C. `pg.types.setTypeParser(1700, parseFloat)` global | Una sola línea | Afecta a todo `NUMERIC` de forma global e implícita. |

**Recomendación:** empezar con **A** para integrar el front cuanto antes (P0/P1) y planificar **B** (P2) antes de implementar el checkout. Se documenta como ADR-002.

**Tipos compartidos:** al principio, definir `ProductoDto` en la API y una copia idéntica en el front, con un test de contrato en la API que valide la forma de la respuesta. Si los tipos compartidos pasan de 3 o 4, evaluar un workspace `contratos/` con tipos TS puros, sin dependencias.

## 6. Integración en desarrollo y producción

- **Desarrollo:** proxy de Vite `/api → http://localhost:3000`. Evita configurar CORS.
- **Producción (a definir):** servir `web/dist` como archivos estáticos detrás del mismo origen que la API (Express o un reverse proxy). Si fueran orígenes distintos, configurar CORS con una lista de orígenes permitidos (nunca `*` si hay cookies).

## 7. Registro de decisiones (ADR)

Se propone `docs/architecture/adr/NNN-titulo.md` con el formato *Contexto → Decisión → Alternativas → Consecuencias*. Primeras ADR sugeridas:

- ADR-001: RTK Query para datos del servidor.
- ADR-002: representación del dinero (número → centavos enteros).
- ADR-003: estructura por funcionalidad en la API (ruta / repositorio / servicio).
- ADR-004: estrategia de autenticación (cuando se planifique el checkout).
