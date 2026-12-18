import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { rateLimit } from 'express-rate-limit';
import { crearApp, type DependenciasApp } from './app.ts';
import { ErrorHttp, type CuerpoError } from './errores.ts';
import type { PaginaProductos, ProductoDto } from './productos/productos.repositorio.ts';

/** Limitador no-op para los tests que no quieren contar peticiones. */
const sinLimitar: DependenciasApp['limitador'] = (_pedido, _respuesta, siguiente) => siguiente();

/** Levanta la app en un puerto libre y devuelve su URL base. */
function levantar(dependencias: DependenciasApp) {
  let servidor: Server;
  let base = '';

  before(async () => {
    servidor = crearApp({ limitador: sinLimitar, ...dependencias }).listen(0);
    await new Promise<void>((resolver) => servidor.once('listening', resolver));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise<void>((resolver) => servidor.close(() => resolver()));
  });

  return { url: (ruta: string) => `${base}${ruta}` };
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
  const { url } = levantar({
    listarProductos: async (consulta) => {
      llamadas.push(consulta);
      return pagina(productos, consulta.pagina, consulta.porPagina);
    },
  });

  it('responde 200 con la página de productos y precio numérico', async () => {
    const respuesta = await fetch(url('/productos?cooperativaId=1'));

    assert.equal(respuesta.status, 200);
    const cuerpo = (await respuesta.json()) as PaginaProductos;
    assert.deepEqual(cuerpo.items, productos);
    assert.equal(typeof cuerpo.items[0].precio, 'number');
    assert.equal(cuerpo.pagina, 1);
    assert.equal(cuerpo.porPagina, 20);
    assert.equal(cuerpo.total, 2);
  });

  it('usa los defaults de paginación si no vienen en el query', async () => {
    llamadas.length = 0;
    await fetch(url('/productos?cooperativaId=7'));
    assert.deepEqual(llamadas.at(-1), { cooperativaId: 7, pagina: 1, porPagina: 20 });
  });

  it('respeta pagina y porPagina del query', async () => {
    llamadas.length = 0;
    await fetch(url('/productos?cooperativaId=1&pagina=3&porPagina=5'));
    assert.deepEqual(llamadas.at(-1), { cooperativaId: 1, pagina: 3, porPagina: 5 });
  });

  it('400 si falta cooperativaId', async () => {
    const respuesta = await fetch(url('/productos'));
    assert.equal(respuesta.status, 400);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
    assert.match(cuerpo.error.mensaje, /cooperativaId/);
  });

  it('400 si cooperativaId no es un entero positivo', async () => {
    const respuesta = await fetch(url('/productos?cooperativaId=abc'));
    assert.equal(respuesta.status, 400);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si pagina es 0', async () => {
    const respuesta = await fetch(url('/productos?cooperativaId=1&pagina=0'));
    assert.equal(respuesta.status, 400);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
  });

  it('400 si pagina supera el máximo', async () => {
    const respuesta = await fetch(url('/productos?cooperativaId=1&pagina=1000001'));
    assert.equal(respuesta.status, 400);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
    assert.match(cuerpo.error.mensaje, /pagina/);
  });

  it('400 si porPagina supera el máximo', async () => {
    const respuesta = await fetch(url('/productos?cooperativaId=1&porPagina=101'));
    assert.equal(respuesta.status, 400);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'QUERY_INVALIDO');
    assert.match(cuerpo.error.mensaje, /porPagina/);
  });
});

describe('GET /productos con la base de datos caída', () => {
  const { url } = levantar({
    listarProductos: async () => {
      throw new Error('connect ECONNREFUSED 127.0.0.1:5432 (detalle interno)');
    },
  });

  it('responde 500 en JSON sin stack ni detalles internos', async (contexto) => {
    contexto.mock.method(console, 'error', () => {});

    const respuesta = await fetch(url('/productos?cooperativaId=1'));
    const texto = await respuesta.text();

    assert.equal(respuesta.status, 500);
    assert.match(respuesta.headers.get('content-type') ?? '', /application\/json/);
    const cuerpo = JSON.parse(texto) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'ERROR_INTERNO');
    assert.doesNotMatch(texto, /ECONNREFUSED|detalle interno|at .*\.ts/);
  });

  it('registra el error completo en el servidor', async (contexto) => {
    const registroDeErrores = contexto.mock.method(console, 'error', () => {});

    await fetch(url('/productos?cooperativaId=1'));

    assert.equal(registroDeErrores.mock.callCount(), 1);
    assert.match(String(registroDeErrores.mock.calls[0].arguments[0]), /ECONNREFUSED/);
  });
});

describe('endurecimiento', () => {
  const { url } = levantar({ listarProductos: async () => pagina([]) });

  it('responde 404 en JSON para rutas inexistentes', async () => {
    const respuesta = await fetch(url('/no-existe'));

    assert.equal(respuesta.status, 404);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'RUTA_NO_ENCONTRADA');
  });

  it('envía encabezados de seguridad y oculta X-Powered-By', async () => {
    const respuesta = await fetch(url('/productos?cooperativaId=1'));

    assert.equal(respuesta.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(respuesta.headers.get('x-frame-options'), 'DENY');
    assert.equal(respuesta.headers.get('x-powered-by'), null);
  });

  it('rechaza con 413 un cuerpo de más de 100 kB', async () => {
    const respuesta = await fetch(url('/productos'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ relleno: 'x'.repeat(101 * 1024) }),
    });

    assert.equal(respuesta.status, 413);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'CUERPO_DEMASIADO_GRANDE');
  });

  it('rechaza con 400 un JSON mal formado', async () => {
    const respuesta = await fetch(url('/productos'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{ no es json',
    });

    assert.equal(respuesta.status, 400);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'JSON_INVALIDO');
  });
});

describe('rate limiting', () => {
  const { url } = levantar({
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
    const ok1 = await fetch(url('/productos?cooperativaId=1'));
    const ok2 = await fetch(url('/productos?cooperativaId=1'));
    const limitada = await fetch(url('/productos?cooperativaId=1'));

    assert.equal(ok1.status, 200);
    assert.equal(ok2.status, 200);
    assert.equal(limitada.status, 429);

    const cuerpo = (await limitada.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'DEMASIADAS_PETICIONES');
  });
});
