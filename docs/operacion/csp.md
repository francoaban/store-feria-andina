# Content-Security-Policy · Feria Andina web

El `web/index.html` ya trae una CSP estricta como `<meta http-equiv>`. Es la
mejor línea de defensa cuando no hay un webserver delante (file hosting,
S3+CloudFront sin configurar cabeceras, etc.), y también actúa como seguro
para entornos con una CSP distinta más arriba en la cadena.

## Qué cubre el meta tag

```
default-src 'self';
script-src 'self';
style-src 'self';
img-src 'self' data:;
font-src 'self';
connect-src 'self';
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'none';
upgrade-insecure-requests
```

- `connect-src 'self'` alcanza porque el front pega contra `/api` vía proxy
  del mismo origen (ver `web/vite.config.ts`). Si en producción la API
  vive en otro host (ej. `api.feria-andina.ar`), hay que agregar ese
  origen a `connect-src`.
- `img-src` permite `data:` sólo para el favicon SVG embebido. Si se suman
  imágenes de productos desde otro CDN hay que listarlo.
- `frame-ancestors` **no es efectivo en un meta tag** (CSP spec). Se cubre
  con `X-Frame-Options: DENY` servido como cabecera HTTP.

## Cabeceras HTTP recomendadas en producción

Cuando haya un webserver/proxy delante del bundle estático, agregarlas
igual (son más robustas que el meta tag y cubren `frame-ancestors`).

### nginx

```nginx
location / {
  add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.feria-andina.ar; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" always;
  add_header X-Frame-Options "DENY" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header Referrer-Policy "no-referrer" always;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
}
```

### Vercel / Netlify (`_headers` o `vercel.json`)

```json
{
  "headers": [{
    "source": "/(.*)",
    "headers": [
      { "key": "Content-Security-Policy", "value": "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://api.feria-andina.ar; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests" },
      { "key": "X-Frame-Options", "value": "DENY" },
      { "key": "X-Content-Type-Options", "value": "nosniff" },
      { "key": "Referrer-Policy", "value": "no-referrer" }
    ]
  }]
}
```

## Qué pasa en desarrollo

El dev server de Vite (HMR, overlay de errores) inyecta scripts y
websockets que romperían una CSP estricta. El meta tag vive en el
template, pero Vite sirve un HTML transformado en dev y —según el
entorno— algunos navegadores ignoran el meta durante HMR. En la
práctica: correr `npm run build && npm run preview -w web` es la forma
de validar la CSP productiva.

## Troubleshooting

Si alguna integración futura rompe la CSP (p.ej. se agrega un CDN de
imágenes, fuentes de Google Fonts, analytics de un tercero):

1. Abrir DevTools → pestaña Console. Las violaciones salen con
   `Refused to load the ... because it violates the following Content
   Security Policy directive: ...`.
2. Agregar el origen **específico** al directivo correspondiente, nunca
   `*` ni `'unsafe-inline'` / `'unsafe-eval'`.
3. Correr `npm run build -w web` para confirmar que no aparecen nuevos
   inline scripts o styles que pisen la política.
