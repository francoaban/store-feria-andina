import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { NOMBRE_HEADER_REQUEST_ID, conRequestId, correlacionarPedido, obtenerRequestId } from './correlacion.ts';

function appConEco() {
  const app = express();
  app.use(correlacionarPedido);
  app.get('/eco', (_p, respuesta) => {
    respuesta.json({ requestId: obtenerRequestId() });
  });
  return app;
}

describe('correlacion · X-Request-Id', () => {
  it('genera un UUID cuando el cliente no manda header', async () => {
    const respuesta = await request(appConEco()).get('/eco');
    const id = respuesta.headers['x-request-id'];
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.equal(respuesta.body.requestId, id);
  });

  it('respeta el header del cliente si es válido', async () => {
    const respuesta = await request(appConEco())
      .get('/eco')
      .set(NOMBRE_HEADER_REQUEST_ID, 'mi-trace-123');
    assert.equal(respuesta.headers['x-request-id'], 'mi-trace-123');
    assert.equal(respuesta.body.requestId, 'mi-trace-123');
  });

  it('descarta un header con caracteres fuera del patrón y genera uno propio', async () => {
    const respuesta = await request(appConEco())
      .get('/eco')
      .set(NOMBRE_HEADER_REQUEST_ID, 'tiene espacios y; puntos.coma');
    const id = respuesta.headers['x-request-id'];
    assert.match(id, /^[0-9a-f-]{36}$/);
    assert.notEqual(id, 'tiene espacios y; puntos.coma');
  });

  it('descarta un header demasiado largo', async () => {
    const respuesta = await request(appConEco())
      .get('/eco')
      .set(NOMBRE_HEADER_REQUEST_ID, 'a'.repeat(200));
    const id = respuesta.headers['x-request-id'];
    assert.match(id, /^[0-9a-f-]{36}$/);
  });

  it('devuelve undefined si no hay contexto activo', () => {
    assert.equal(obtenerRequestId(), undefined);
  });

  it('conRequestId expone el valor dentro del callback', () => {
    const visto = conRequestId('fijo-999', () => obtenerRequestId());
    assert.equal(visto, 'fijo-999');
    assert.equal(obtenerRequestId(), undefined);
  });
});
