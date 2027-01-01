# Auditoría de UX móvil · Feria Andina web

Contexto: muchas cooperativas trabajan desde el celular en la feria.
Esta auditoría revisa el front actual contra criterios de usabilidad
móvil y accesibilidad (WCAG 2.1 AA, iOS HIG, Material) al cierre del
Sprint 3.

Método: revisión estática del markup y el CSS. Viewports de referencia:
iPhone SE (375×667), iPhone 15 (393×852), Android mediano (412×915).
No hubo testing en dispositivo real — pendiente.

## Resumen

| Severidad | Hallazgos |
|---|---|
| 🔴 Bloquea uso | 1 |
| 🟡 Fricción | 5 |
| 🟢 Mejora | 4 |

## 🔴 Bloquea uso

### M-01 · Botones `+` / `−` del carrito con target de 32 px

[web/src/estilos.css](../../web/src/estilos.css) · `.boton-icono`:

```css
.boton-icono {
  width: 2rem;   /* 32 px */
  height: 2rem;  /* 32 px */
}
```

WCAG 2.1 SC 2.5.5 (AAA) recomienda 44×44 CSS px. iOS HIG exige 44 pt y
Material 48 dp. Con 32 px la cooperativa falla clic con el pulgar y
termina comprando dos veces el mismo producto o nada, sin feedback.

**Fix propuesto**: subir a `2.75rem` (44 px) en el breakpoint móvil, o
en general si el diseño lo tolera visualmente. Alternativa: pad
invisible con `::before` hit area, manteniendo la grafía pequeña.

## 🟡 Fricción

### M-02 · Formulario de admin-productos sin `contenido-sesion`

[web/src/productos/AdminProductos.tsx:101](../../web/src/productos/AdminProductos.tsx#L101):

```tsx
<section aria-labelledby="titulo-admin-productos">
  <h2 id="titulo-admin-productos">Administrar productos</h2>
  <form onSubmit={...}>
```

El `section` no envuelve la vista en `contenido-sesion`, por lo que
los `input` y `button` no heredan `min-height: 44px`. Son tipo default
del navegador — en iOS con font-size < 16 px **hace zoom al enfocar**,
rompiendo el layout.

**Fix propuesto**: envolver la vista en un div/section con clase
`contenido-sesion`, o migrar las reglas de ese selector a `form` y
`section[aria-labelledby]`. Además, asegurar `font-size: 16px` mínimo
en los inputs para evitar el zoom de iOS.

### M-03 · Tabla de admin-productos con `white-space: nowrap`

[web/src/estilos.css](../../web/src/estilos.css) · `.contenido-sesion th, td`:

```css
white-space: nowrap;
```

Con 5 columnas (Producto, Categoría, Precio, Stock, Acciones) la tabla
excede 375 px y requiere scroll horizontal dentro del scroll vertical
del contenedor. El `overflow-x: auto` en `table` lo habilita, pero es
una interacción de dos dedos poco ergonómica y las acciones ("Editar" /
"Eliminar") quedan fuera del viewport inicial.

**Fix propuesto**: en el breakpoint móvil, transformar la tabla en
tarjetas apiladas (patrón `display: block` + pseudo-labels en cada td
con `data-label`). Alternativa más simple: esconder columnas
secundarias (`Categoría`, `Stock`) y exponerlas sólo al expandir.

### M-04 · Grilla de productos no aprovecha el ancho en teléfonos chicos

[web/src/estilos.css](../../web/src/estilos.css) · `.grilla-productos`:

```css
grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
```

A 375 px de viewport con `padding 1.25rem` a los lados, quedan 335 px
útiles → cabe **una** tarjeta por fila. Una segunda columna entra
bajando el mínimo a ~160 px, lo que suele ser preferible en móvil
(más productos visibles sin scroll).

**Fix propuesto**: agregar breakpoint `max-width: 820px` con `minmax(160px, 1fr)`.

### M-05 · Navegación principal en el header ocupa mucho alto en móvil

[web/src/estilos.css](../../web/src/estilos.css) · `.encabezado` está
`position: sticky; top: 0` y en móvil hace `flex-wrap: wrap`. Con
4 enlaces más "Carrito" y nombre del usuario puede ocupar 3 líneas,
consumiendo ~140 px de viewport (21% de un iPhone SE).

**Fix propuesto**: menú hamburguesa en `max-width: 520px` con
`<dialog>` o detalle nativo (`<details>`). Mantener visibles sólo
"Marca" y el badge del carrito; el resto bajo el menú.

### M-06 · Mensajes de error con `role="alert"` sin estilo visual

Varios componentes usan `<p role="alert">{mensaje}</p>` sin clase. En
móvil donde la atención es intermitente, un mensaje sin color ni ícono
pasa desapercibido.

**Fix propuesto**: clase `.mensaje-error` con fondo rosa suave, ícono,
padding y `scroll-margin` para que el foco se mueva al mensaje cuando
aparece (`useEffect` + `element.focus({ preventScroll: false })`).

## 🟢 Mejoras

### M-07 · Añadir `inputmode="decimal"` y `inputmode="numeric"`

Los `<input type="number">` en móvil iOS abren el teclado numérico,
pero `type="number"` tiene side-effects (spinners, parsing distinto).
`inputmode="decimal"` en precio e `inputmode="numeric"` en stock da el
teclado correcto sin los side-effects.

### M-08 · Indicador global de carga / sin conexión

En la feria hay 4G inestable. Cada componente maneja su propio
`confirmando`, pero no hay indicador global. Propuesta: un banner
sticky `.estado-red` que se muestra cuando `navigator.onLine === false`
o cuando hay fetch en vuelo > 2 s.

### M-09 · Cookie `SameSite=Lax` para móvil PWA

No es UX puro, pero: si en algún momento la app se empaqueta como PWA o
se usa desde otro origen embebido (p.ej. Mercado Shops, WhatsApp), la
cookie `feria_sesion` tiene que sobrevivir la navegación. Confirmar
que `autenticacion.ts` setea `SameSite=Lax` explícitamente.

### M-10 · Safe areas en iPhone con notch

`.pie` y `.encabezado` no contemplan `env(safe-area-inset-*)`. En
iPhones con notch y en landscape pueden quedar tapados por la barra de
estado / home indicator. Añadir:

```css
.encabezado__contenido { padding-top: max(0.9rem, env(safe-area-inset-top)); }
.pie p { padding-bottom: max(1.5rem, env(safe-area-inset-bottom)); }
```

## Aspectos positivos ya presentes

- **Viewport meta** correcto: `width=device-width, initial-scale=1`.
- **Media query 820 px** convierte el grid tienda+carrito en una sola
  columna y quita el `position: sticky` del carrito.
- **`min-height: 44 px`** en `input` y `button` del `contenido-sesion`
  (aplica a InicioSesion, parcialmente a admin — ver M-02).
- **`font-size: clamp(1.8rem, 4vw, 2.8rem)`** en el título de portada.
- **`prefers-reduced-motion: reduce`** deshabilita la transición del
  hover en tarjetas.
- **`focus-visible`** con outline ocre de 3 px y offset — contraste OK
  sobre todos los fondos usados.
- **`type="number"` con `min` y `step`** en precio y stock.
- **Botón "Vaciar carrito"** como `.boton-texto`, accesible desde
  teclado.

## Plan de acción sugerido

Trabajar por lote, no por hallazgo aislado:

1. **Lote A · touch targets** (M-01 + M-02 + M-07): sube los iconos a
   44 px, envuelve AdminProductos en `contenido-sesion`, agrega
   `inputmode`. Cost: bajo, impacto alto.
2. **Lote B · layout móvil** (M-03 + M-04 + M-05): tabla colapsable,
   grid denso, menú hamburguesa. Cost: medio-alto, impacto alto.
3. **Lote C · robustez** (M-06 + M-08): feedback visual unificado y
   banner de conectividad. Cost: medio, impacto alto bajo 4G.
4. **Lote D · pulido** (M-09 + M-10): cookie attrs y safe areas. Cost:
   bajo, impacto bajo-medio.

## Pendiente fuera de esta auditoría

- **Testing en dispositivo real**: al menos iPhone SE, iPhone 15 y un
  Android de gama media con 4G degradado.
- **Contraste formal**: medir ratios de `--color-texto-suave` sobre
  `--color-fondo` con una tool (axe, Lighthouse). A ojo parece ≥ 4.5:1
  pero conviene confirmar.
- **Reader screen**: probar con VoiceOver y TalkBack el flujo de login
  → agregar al carrito → confirmar pedido.
