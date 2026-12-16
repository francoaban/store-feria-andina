# 09 · Convenciones del proyecto

Estas convenciones **documentan las que ya existen en el código** y las completan donde falta definición. Ante una duda, manda el código existente y luego este documento.

## 1. Idioma

| Elemento | Idioma | Ejemplo |
|---|---|---|
| Dominio (variables, funciones, tipos, archivos, clases CSS) | Español | `calcularTotal`, `LineaCarrito`, `.tarjeta-producto` |
| API de librerías y palabras reservadas | Original | `useSelector`, `createSlice`, `PayloadAction` |
| Parámetros de Express | Español | `(pedido, respuesta, siguiente)` |
| Commits, tests y comentarios | Español | `it('quita la línea al bajar de 1 unidad')` |
| Textos de UI | Español rioplatense (voseo) | "Sumá algo rico o abrigado" |

Sin tildes ni `ñ` en los identificadores de código (`diseno`, `catalogo`), con tildes en los textos visibles.

## 2. Nombres

| Elemento | Convención | Ejemplo |
|---|---|---|
| Componente React | `PascalCase`, archivo `.tsx` con el mismo nombre | `ListaProductos.tsx` |
| Props | `interface Props<Componente>` | `PropsPrecio` |
| Hook | `useCamelCase` | `useAppSelector`, `useCarritoPersistido` |
| Slice | `<dominio>Slice.ts`, exporta `<dominio>Reducer` | `carritoSlice.ts` → `carritoReducer` |
| Acción | Evento en participio | `productoAgregado`, `cantidadDisminuida` |
| Selector | `seleccionar<Dato>` | `seleccionarTotal` |
| API RTK Query | `<dominio>Api.ts` con endpoints en verbo infinitivo | `catalogoApi.obtenerProductos` |
| Función pura | Verbo en infinitivo | `calcularTotal`, `iconoDeCategoria` |
| Tipo de estado | `Estado<Dominio>` | `EstadoCarrito`, `EstadoRaiz` |
| DTO de API | `<Entidad>Dto` | `ProductoDto` |
| Router de Express | `rutas<Dominio>` | `rutasProductos` |
| Archivos de API | `<dominio>.<rol>.ts` | `pedidos.rutas.ts`, `pedidos.controlador.ts`, `pedidos.servicio.ts`, `pedidos.validacion.ts`, `pedidos.repositorio.ts`, `pedidos.dominio.ts` |
| Tablas SQL | plural, `snake_case` | `productos`, `lineas_pedido` |
| Columnas SQL | `snake_case` | `precio_centavos`, `creado_en` |
| Variables de entorno | `MAYUSCULAS_SNAKE` | `PUERTO`, `PGHOST` |
| Clases CSS | BEM en español: `bloque__elemento--modificador` | `.linea-carrito__controles`, `.boton--secundario` |
| Custom properties CSS | `--<categoria>-<nombre>` | `--color-terracota`, `--espacio-4` |

## 3. Estructura

- **Por funcionalidad**: `web/src/<dominio>/` y `api/src/<dominio>/`. Toda la lógica de un dominio vive en una sola carpeta; las capas (ruta, controlador, servicio, validación, repositorio, dominio) existen como **archivos con roles en el nombre**, no como carpetas. Encontrar todo lo de un dominio es abrir una carpeta; borrarlo es borrar una carpeta.
- En el front: `compartido/` solo para lo que usan **2 o más dominios**. No se mueve nada ahí "por si acaso".
- En la API: `middlewares/` para transversales (Content-Type, autenticación) y `comun/` (opcional) para validadores o helpers compartidos. Misma regla de "2+ dominios".
- Tests **junto al archivo** que prueban.
- Sin archivos `index.ts` de reexportación (barrels): las importaciones son directas al archivo, como hoy.
- Exportaciones **nombradas**. Sin `export default`, salvo donde una herramienta lo exija (`vite.config.ts`).

## 4. Componentes

```tsx
interface PropsTarjetaProducto {
  producto: Producto;
  alAgregar: (producto: Producto) => void;
}

export function TarjetaProducto({ producto, alAgregar }: PropsTarjetaProducto) {
  return (/* … */);
}
```

- Los callbacks en las props llevan el prefijo `al` (`alAgregar`, `alCerrar`), el equivalente de `on*`.
- Primero HTML semántico y después ARIA. Ningún `div` con `onClick`.
- Un componente por archivo, salvo subcomponentes privados triviales.

## 5. Servicios y repositorios (API)

```ts
// productos.repositorio.ts
export async function listarProductos(): Promise<ProductoDto[]> {
  const { rows } = await pool.query<FilaProducto>(
    'SELECT id, nombre, categoria, precio FROM productos ORDER BY nombre',
  );
  return rows.map(aProductoDto);
}
```

- Los repositorios **solo** hacen SQL y mapean. No conocen Express.
- Los servicios (cuando existan) contienen las reglas de negocio y no conocen SQL ni Express.
- Las rutas validan la entrada, llaman al servicio o al repositorio y responden.

## 6. Manejo de errores

| Capa | Convención |
|---|---|
| Funciones puras (front y back) | `throw new Error('<mensaje en español>')` ante datos imposibles (como hace `calcularTotal`). |
| API: error esperado | `throw new ErrorHttp(404, 'PRODUCTO_NO_ENCONTRADO', 'El producto no existe')` |
| API: error inesperado | Se deja propagar. El middleware central registra el error y responde 500 genérico. |
| Formato de respuesta | `{ "error": { "codigo": "SNAKE_MAYUS", "mensaje": "texto para humanos" } }` |
| Front: datos remotos | `isError` de RTK Query → `<EstadoError alReintentar={refetch} />` |
| Front: render | `ErrorBoundary` en `App` |
| Mensajes al usuario | Qué pasó + qué hacer. Nunca un stack ni un código interno solo. |

## 7. Estilos

- Variables de `tokens.css` para color, espaciado, tipografía, radio y sombra.
- Mobile First: estilos base para móvil y `@media (min-width: …)` para ampliar.
- Unidades `rem` para tipografía y espaciado, y `px` solo para bordes finos.
- Nada de `!important`, salvo en la utilidad `.solo-lectores`.
- Respetar `prefers-reduced-motion` en toda animación.

## 8. Commits (Conventional Commits)

```
<tipo>(<alcance opcional>): <descripción en imperativo, en español>

feat(catalogo): carga los productos desde la API
fix(api): evita que un error del pool tire abajo el proceso
docs(arquitectura): agrega el análisis inicial del proyecto
```

Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `style`, `chore`, `ci`, `perf`, `build`.
Alcances sugeridos: `catalogo`, `carrito`, `diseno`, `api`, `bd`, `arquitectura`, `ci`.
