import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { crearApp, type DependenciasApp } from './app.ts';
import type { CuerpoError } from './errores.ts';
import type { ProductoDto } from './productos/productos.repositorio.ts';

/** Levanta la app en un puerto libre y devuelve su URL base. */
function levantar(dependencias: DependenciasApp) {
  let servidor: Server;
  let base = '';

  before(async () => {
    servidor = crearApp(dependencias).listen(0);
    await new Promise<void>((resolver) => servidor.once('listening', resolver));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });

  after(async () => {
    await new Promise<void>((resolver) => servidor.close(() => resolver()));
  });

  return { url: (ruta: string) => `${base}${ruta}` };
}

const productos: ProductoDto[] = [
  { id: 3, nombre: 'Dulce de cayote', categoria: 'Alimentos', precio: 4800 },
  { id: 2, nombre: 'Olla de barro', categoria: 'Cerámica', precio: 12500 },
];

describe('GET /productos', () => {
  const { url } = levantar({ listarProductos: async () => productos });

  it('responde 200 con los productos y precio numérico', async () => {
    const respuesta = await fetch(url('/productos'));

    assert.equal(respuesta.status, 200);
    const cuerpo = (await respuesta.json()) as ProductoDto[];
    assert.deepEqual(cuerpo, productos);
    assert.equal(typeof cuerpo[0].precio, 'number');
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

    const respuesta = await fetch(url('/productos'));
    const texto = await respuesta.text();

    assert.equal(respuesta.status, 500);
    assert.match(respuesta.headers.get('content-type') ?? '', /application\/json/);
    const cuerpo = JSON.parse(texto) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'ERROR_INTERNO');
    assert.doesNotMatch(texto, /ECONNREFUSED|detalle interno|at .*\.ts/);
  });

  it('registra el error completo en el servidor', async (contexto) => {
    const registroDeErrores = contexto.mock.method(console, 'error', () => {});

    await fetch(url('/productos'));

    assert.equal(registroDeErrores.mock.callCount(), 1);
    assert.match(String(registroDeErrores.mock.calls[0].arguments[0]), /ECONNREFUSED/);
  });
});

describe('endurecimiento', () => {
  const { url } = levantar({ listarProductos: async () => [] });

  it('responde 404 en JSON para rutas inexistentes', async () => {
    const respuesta = await fetch(url('/no-existe'));

    assert.equal(respuesta.status, 404);
    const cuerpo = (await respuesta.json()) as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'RUTA_NO_ENCONTRADA');
  });

  it('envía encabezados de seguridad y oculta X-Powered-By', async () => {
    const respuesta = await fetch(url('/productos'));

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
