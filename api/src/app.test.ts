import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { rateLimit } from 'express-rate-limit';
import request from 'supertest';
import { crearApp, type DependenciasApp } from './app.ts';
import { ErrorHttp, type CuerpoError } from './errores.ts';
import type { PaginaProductos, ProductoDto } from './productos/productos.repositorio.ts';

/** Limitador no-op para los tests que no quieren contar peticiones. */
const sinLimitar: DependenciasApp['limitador'] = (_pedido, _respuesta, siguiente) => siguiente();

/** Supertest ejercita Express sin abrir un puerto real. */
function crearCliente(dependencias: DependenciasApp) {
  return request(crearApp({ limitador: sinLimitar, ...dependencias }));
}

const productos: ProductoDto[] = [
  { id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800, stock: 12 },
  { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500, stock: 7 },
];

function pagina(items: ProductoDto[], pagina = 1, porPagina = 20): PaginaProductos {
  return { items, pagina, porPagina, total: items.length };
}

describe('GET /productos', () => {
  const llamadas: Array<{ cooperativaId: number; pagina: number; porPagina: number }> = [];
  const cliente = crearCliente({
    listarProductos: async (consulta) => {
      llamadas.push(consulta);
      return pagina(productos, consulta.pagina, consulta.porPagina);
    },
  });

  it('responde 200 con la página de productos y precio numérico', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1');

    assert.equal(respuesta.status, 200);
    const cuerpo = respuesta.body as PaginaProductos;
    assert.deepEqual(cuerpo.items, productos);
    assert.equal(typeof cuerpo.items[0].precio, 'number');
    assert.equal(cuerpo.pagina, 1);
    assert.equal(cuerpo.porPagina, 20);
    assert.equal(cuerpo.total, 2);
  });

  it('usa los defaults de paginación si no vienen en el query', async () => {
    llamadas.length = 0;
    await cliente.get('/productos?cooperativaId=7');
    assert.deepEqual(llamadas.at(-1), { cooperativaId: 7, pagina: 1, porPagina: 20 });
  });

  it('respeta pagina y porPagina del query', async () => {
    llamadas.length = 0;
    await cliente.get('/productos?cooperativaId=1&pagina=3&porPagina=5');
    assert.deepEqual(llamadas.at(-1), { cooperativaId: 1, pagina: 3, porPagina: 5 });
  });

  it('400 si falta cooperativaId', async () => {
    const respuesta = await cliente.get('/productos');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
    assert.match(cuerpo.error.mensaje, /cooperativaId/);
  });

  it('400 si cooperativaId no es un entero positivo', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=abc');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si cooperativaId contiene sintaxis que no es decimal', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1%20OR%201%3D1');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si cooperativaId excede el rango INTEGER de PostgreSQL', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=2147483648');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si pagina usa notación numérica que no es decimal', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1&pagina=1e2');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si pagina es 0', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1&pagina=0');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si pagina supera el máximo', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1&pagina=1000001');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
    assert.match(cuerpo.error.mensaje, /pagina/);
  });

  it('400 si porPagina supera el máximo', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1&porPagina=101');
    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
    assert.match(cuerpo.error.mensaje, /porPagina/);
  });
});

describe('GET /productos con la base de datos caída', () => {
  const cliente = crearCliente({
    listarProductos: async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:5432 (detalle interno)');
    },
  });

  it('responde 500 en JSON sin stack ni detalles internos', async (contexto) => {
    contexto.mock.method(console, 'error', () => {});

    const respuesta = await cliente.get('/productos?cooperativaId=1');
    const texto = respuesta.text;

    assert.equal(respuesta.status, 500);
    assert.match(respuesta.headers['content-type'] ?? '', /application\/json/);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'ERROR_INTERNO');
    assert.doesNotMatch(texto, /ECONNREFUSED|detalle interno|at .*\.ts/);
  });

  it('registra el error completo en el servidor', async (contexto) => {
    const registroDeErrores = contexto.mock.method(console, 'error', () => {});

    await cliente.get('/productos?cooperativaId=1');

    assert.equal(registroDeErrores.mock.callCount(), 1);
    assert.match(String(registroDeErrores.mock.calls[0].arguments[0]), /ECONNREFUSED/);
  });
});

describe('endurecimiento', () => {
  const cliente = crearCliente({ listarProductos: async () => pagina([]) });

  it('responde 404 en JSON para rutas inexistentes', async () => {
    const respuesta = await cliente.get('/no-existe');

    assert.equal(respuesta.status, 404);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'RUTA_NO_ENCONTRADA');
  });

  // Regresión · OWASP A03:2025 Injection (reflected content).
  // Antes del fix, el 404 reflejaba crudo `${method} ${path}` del pedido en el
  // cuerpo de la respuesta. No era XSS directo (Content-Type JSON + CSP), pero
  // sí reflejaba input controlado por el atacante en un canal que después se
  // consume en logs o paneles HTML; además permite envenenar logs con saltos
  // de línea o secuencias de escape embebidas en el path.
  it('el 404 no refleja la path controlada por el atacante en el cuerpo', async () => {
    const atacante = '/eval(alert(1))--xss--';
    const respuesta = await cliente.get(atacante);

    assert.equal(respuesta.status, 404);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'RUTA_NO_ENCONTRADA');
    assert.doesNotMatch(cuerpo.error.mensaje, /eval|xss|alert|--/);
  });

  it('envía encabezados de seguridad y oculta X-Powered-By', async () => {
    const respuesta = await cliente.get('/productos?cooperativaId=1');

    assert.equal(respuesta.headers['x-content-type-options'], 'nosniff');
    assert.equal(respuesta.headers['x-frame-options'], 'DENY');
    assert.equal(respuesta.headers['x-powered-by'], undefined);
  });

  it('rechaza con 413 un cuerpo de más de 100 kB', async () => {
    const respuesta = await cliente
      .post('/productos')
      .set('Content-Type', 'application/json')
      .send({ relleno: 'x'.repeat(101 * 1024) });

    assert.equal(respuesta.status, 413);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'CUERPO_DEMASIADO_GRANDE');
  });

  it('rechaza con 400 un JSON mal formado', async () => {
    const respuesta = await cliente
      .post('/productos')
      .set('Content-Type', 'application/json')
      .send('{ no es json');

    assert.equal(respuesta.status, 400);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'JSON_INVALIDO');
  });
});

describe('rate limiting', () => {
  const cliente = crearCliente({
    listarProductos: async () => pagina([]),
    limitador: rateLimit({
      windowMs: 60_000,
      limit: 2,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (_pedido, _respuesta, siguiente) => {
        siguiente(new ErrorHttp(429, 'DEMASIADAS_PETICIONES', 'Demasiadas peticiones.'));
      },
    }),
  });

  it('responde 429 cuando se supera el límite por IP', async () => {
    const ok1 = await cliente.get('/productos?cooperativaId=1');
    const ok2 = await cliente.get('/productos?cooperativaId=1');
    const limitada = await cliente.get('/productos?cooperativaId=1');

    assert.equal(ok1.status, 200);
    assert.equal(ok2.status, 200);
    assert.equal(limitada.status, 429);

    const cuerpo = limitada.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'DEMASIADAS_PETICIONES');
  });
});

describe('operaciones protegidas', () => {
  const cliente = crearCliente({});

  it('rechaza crear un producto sin sesión', async () => {
    const respuesta = await cliente
      .post('/productos')
      .send({ nombre: 'Producto', categoria: 'General', precio: 100, stock: 2 });

    assert.equal(respuesta.status, 401);
  });

  it('rechaza cambiar el estado sin sesión', async () => {
    const respuesta = await cliente.patch('/pedidos/1/estado').send({ estado: 'preparado' });

    assert.equal(respuesta.status, 401);
  });

  it('rechaza consultar ventas por producto sin sesión', async () => {
    const respuesta = await cliente.get('/ventas/productos');

    assert.equal(respuesta.status, 401);
  });

  it('rechaza consultar ventas por mes sin sesión', async () => {
    const respuesta = await cliente.get('/ventas/meses');

    assert.equal(respuesta.status, 401);
  });
});
