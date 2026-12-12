# 04 · Lineamientos de UI/UX

## 1. Identidad visual (se conserva)

La tienda ya tiene una identidad propia que **no hay que reemplazar por una plantilla genérica**: la guarda inspirada en tejidos andinos, la paleta terracota/índigo/ocre, los títulos con serif y las tarjetas con textura por categoría. Las mejoras apuntan a sistematizarla, no a rediseñarla.

## 2. Sistema de diseño: tokens

### 2.1 Color (existentes, con su uso)

| Token | Valor | Uso | Contraste verificado |
|---|---|---|---|
| `--color-fondo` | `#faf5ec` | Fondo de la página | — |
| `--color-superficie` | `#ffffff` | Tarjetas, carrito | — |
| `--color-texto` | `#2b2118` | Texto principal | — |
| `--color-texto-suave` | `#6b5a4a` | Texto secundario | 6,07:1 sobre el fondo ✅ |
| `--color-terracota` | `#b5452b` | Botón principal | Blanco encima: 5,45:1 ✅ |
| `--color-terracota-oscuro` | `#8f3320` | Hover, precios, enlaces | 7,89:1 sobre blanco ✅ |
| `--color-ocre` | `#d9a23f` | Acento, insignia, CTA de la portada | Texto encima: 6,89:1 ✅ |
| `--color-indigo` | `#2e3a6b` | Encabezado y pie | Blanco encima: 10,86:1 ✅ |
| `--color-verde` | `#3f6f5a` | Etiqueta de categoría | 5,78:1 sobre blanco ✅ |
| `--color-borde` | `#e8dccb` | Bordes decorativos | 1,35:1, solo decorativo |

### 2.2 Tokens a agregar

```css
--color-foco: #2e3a6b;              /* índigo: ≥ 3:1 sobre fondo y superficie */
--color-ocre-claro: #e6b55c;        /* hoy está hardcodeado en el hover del CTA */
--color-borde-control: #8a7a68;     /* borde de controles interactivos (≥ 3:1) */
--color-exito: …; --color-error: …; /* para avisos; verificar 4,5:1 */

--espacio-1: 0.25rem; --espacio-2: 0.5rem; --espacio-3: 0.75rem;
--espacio-4: 1rem;    --espacio-6: 1.5rem; --espacio-8: 2rem;

--texto-sm: 0.875rem; --texto-base: 1rem; --texto-lg: 1.15rem;
--texto-xl: clamp(1.4rem, 1.2rem + 1vw, 1.8rem);
--texto-2xl: clamp(1.8rem, 1.4rem + 2vw, 2.8rem);

--objetivo-tactil: 44px;
```

**Regla:** ningún color, espaciado ni tamaño de fuente literal fuera de `tokens.css`. Las texturas por categoría pueden tener sus propios tokens (`--textura-textiles-1`, …).

### 2.3 Tipografía
- Títulos: serif del sistema (`Georgia`). Texto: `system-ui`. Sin fuentes web, para no penalizar el rendimiento.
- `line-height`: 1.5 en el texto y 1.2 en los títulos (ya se aplica).
- Medida de línea máxima: ~65ch en párrafos largos.

## 3. Componentes base

| Componente | Variantes y estados | Notas de accesibilidad |
|---|---|---|
| `Boton` | principal, secundario, texto, ícono · normal, hover, foco, deshabilitado, cargando | Un botón de ícono necesita `aria-label`. Si está cargando, usar `aria-busy`. |
| `Aviso` (toast / región viva) | éxito, error, info | `role="status"` (éxito/info) o `role="alert"` (error). No depender solo del color. |
| `Dialogo` | confirmación | `<dialog>` nativo con `showModal()`, foco atrapado, cierre con Esc, devolver el foco al cerrar. |
| `EstadoCarga` | esqueleto de tarjetas | `aria-busy="true"` en la región y texto oculto "Cargando productos". |
| `EstadoVacio` | catálogo, carrito | Mensaje y acción sugerida. |
| `EstadoError` | red, servidor | Mensaje claro y botón "Reintentar". |
| `Precio` | normal, tachado (descuento) | En un descuento, anunciar "Antes $X, ahora $Y". |

## 4. Responsividad: estrategia Mobile First

### 4.1 Breakpoints (con `min-width`)

| Nombre | Desde | Dispositivo | Layout de la tienda |
|---|---|---|---|
| base | 0 | Smartphone (360–479) | Una columna. Barra de carrito fija abajo. |
| `sm` | 480px | Smartphone grande | Grilla de 2 columnas |
| `md` | 768px | Tablet | Grilla de 2 o 3 columnas. El carrito sigue abajo o en un panel. |
| `lg` | 1024px | Notebook | Grilla + carrito lateral *sticky* (layout actual) |
| `xl` | 1440px | Escritorio / alta resolución | Contenedor máximo de 1120–1280px centrado |

Hoy el CSS es *desktop-first* (`@media (max-width: 820px)`). La migración se hace **de a un componente** y sin cambios visuales en escritorio.

### 4.2 Técnicas
- Grilla de productos con `repeat(auto-fill, minmax(220px, 1fr))` (ya se usa) y considerar `min(220px, 100%)` para pantallas de menos de 240px.
- **Container queries** para la tarjeta de producto si se reutiliza en contextos de distinto ancho.
- Tipografía fluida con `clamp()` en todos los títulos.
- Imágenes futuras: `aspect-ratio`, `loading="lazy"`, `srcset`/`sizes` y `width`/`height` explícitos (evita saltos de layout).
- Tablas futuras (historial de pedidos): en móvil, convertirlas en tarjetas apiladas o usar `overflow-x: auto` con encabezado visible.
- Formularios futuros (checkout): una columna en móvil, `autocomplete` correcto, `inputmode` (numérico para el código postal o el teléfono).

### 4.3 Carrito en móvil (propuesta)
En anchos menores a `lg`, el carrito queda debajo de toda la grilla y el usuario no ve el efecto de "Agregar". Propuesta:
- Una **barra inferior fija** con "N artículos · $total · Ver carrito", que lleva a `#carrito` o abre un panel.
- Un **aviso** "Poncho de llama agregado al carrito" en una región `role="status"`.

## 5. Accesibilidad (WCAG 2.2 AA)

### 5.1 Checklist por pantalla
- [ ] Un único `h1` y jerarquía de encabezados sin saltos.
- [ ] Todo es operable con teclado, en orden lógico, sin trampas de foco.
- [ ] El foco se ve con ≥ 3:1 frente a los colores adyacentes (**hoy no se cumple sobre fondos claros**).
- [ ] Contraste de texto ≥ 4,5:1 (≥ 3:1 en texto grande) y de componentes ≥ 3:1.
- [ ] Objetivos táctiles ≥ 24×24px (mínimo AA), con 44×44px como objetivo.
- [ ] Nombres accesibles únicos y con contexto ("Quitar Olla de barro", no "Quitar").
- [ ] `aria-label` solo en elementos interactivos o con rol. Para texto adicional, usar `<span className="solo-lectores">`.
- [ ] Los cambios dinámicos se anuncian con `role="status"` o `aria-live`.
- [ ] Se respeta `prefers-reduced-motion` (ya se hace).
- [ ] Zoom al 200 % y reflujo a 320px sin scroll horizontal.
- [ ] Un "Saltar al contenido" como primer elemento enfocable.

### 5.2 Correcciones concretas detectadas
1. Foco: cambiar a `--color-foco` (índigo) en fondos claros y mantener el ocre sobre el índigo del encabezado.
2. `Carrito.tsx`: reemplazar `aria-label="Cantidad"` del `<span>` por texto oculto ("Cantidad: 2").
3. `Encabezado.tsx`: reemplazar el `aria-label` de la insignia por texto oculto ("Carrito, 3 artículos").
4. Botón "Quitar": agregar `aria-label={`Quitar ${nombre} del carrito`}`.
5. Botones `−`/`+`: 44px en táctil (`@media (pointer: coarse)`).
6. Tarjetas: quitar el `translateY` en hover (no son clicables) o hacer que toda la tarjeta enlace a un detalle cuando exista.
7. Agregar la clase utilitaria `.solo-lectores` (visualmente oculta).

## 6. Estados de UX obligatorios

| Estado | Catálogo | Carrito | Checkout (futuro) |
|---|---|---|---|
| Carga | Esqueleto de 3–6 tarjetas | — | Botón con `aria-busy` y deshabilitado |
| Vacío | "Por ahora no hay productos" (existe) | Existe | — |
| Error | "No pudimos cargar los productos" + Reintentar | — | Mensaje por campo y resumen arriba |
| Éxito | — | Aviso "X agregado" | Página de confirmación |
| Confirmación | — | "¿Vaciar el carrito?" o deshacer por 5 s | Revisión antes de pagar |

## 7. Redacción (microcopy)
- Usar voseo rioplatense, coherente con el tono actual ("Sumá algo rico o abrigado").
- Errores que dicen **qué pasó y qué hacer**: "No pudimos conectar con la feria. Revisá tu conexión y probá de nuevo."
- Botones con verbo + objeto: "Agregar al carrito", "Vaciar carrito", "Reintentar".
