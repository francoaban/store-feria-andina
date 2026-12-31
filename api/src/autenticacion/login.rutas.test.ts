import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { crearApp, type DependenciasApp } from '../app.ts';
import type { CuerpoError } from '../errores.ts';
import { pool } from '../db.ts';
import { crearControladorIntentos } from './intentos-login.ts';

const sinLimitar: DependenciasApp['limitador'] = (_pedido, _respuesta, siguiente) => siguiente();

/**
 * Nos basta con "el usuario no existe" para que `iniciarSesion` lance 401:
 * respondemos filas vacías a cualquier `SELECT` contra `usuarios`. Un login
 * exitoso en esta suite no haría falta porque esa rama la cubren los tests
 * del controlador de intentos (reset con confirmarExito).
 */
function mockearPoolVacio() {
  const original = pool.query.bind(pool);
  (pool as unknown as { query: unknown }).query = async () => ({
    rows: [], rowCount: 0, command: '', oid: 0, fields: [],
  });
  return () => {
    (pool as unknown as { query: unknown }).query = original;
  };
}

describe('POST /auth/login · rate limit', () => {
  let restaurarPool: () => void;
  let reloj: () => number;
  let avanzar: (ms: number) => void;

  beforeEach(() => {
    restaurarPool = mockearPoolVacio();
    let ahora = 1_000;
    reloj = () => ahora;
    avanzar = (ms) => { ahora += ms; };
  });

  afterEach(() => {
    restaurarPool();
  });

  function montar() {
    // Controlador propio por test: 3 fallos para bloquear, 1 s de ventana.
    const controlador = crearControladorIntentos(reloj, 3, 1_000);
    return request(crearApp({ limitador: sinLimitar, controladorIntentos: controlador }));
  }

  it('contesta 401 en el primer fallo y suma al contador', async () => {
    const cliente = montar();
    const respuesta = await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'una-clave' });
    assert.equal(respuesta.status, 401);
    const cuerpo = respuesta.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'CREDENCIALES_INVALIDAS');
  });

  it('tras N fallos del mismo email+ip devuelve 429 DEMASIADOS_INTENTOS', async () => {
    const cliente = montar();
    for (let i = 0; i < 3; i += 1) {
      const r = await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
      assert.equal(r.status, 401, `intento ${i + 1} debería ser 401`);
    }
    const r4 = await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
    assert.equal(r4.status, 429);
    const cuerpo = r4.body as CuerpoError;
    assert.equal(cuerpo.error.codigo, 'DEMASIADOS_INTENTOS');
    // Mensaje genérico: no revela cuántos intentos quedan ni si el email existe.
    assert.match(cuerpo.error.mensaje, /unos minutos/);
  });

  it('otro email desde la misma ip no está bloqueado', async () => {
    const cliente = montar();
    for (let i = 0; i < 3; i += 1) {
      await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
    }
    const otro = await cliente.post('/auth/login').send({ email: 'z@w.com', password: 'xxxxxxxx' });
    // Otro email → 401 (credenciales inválidas), no 429.
    assert.equal(otro.status, 401);
  });

  it('después de la ventana el bloqueo expira', async () => {
    const cliente = montar();
    for (let i = 0; i < 3; i += 1) {
      await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
    }
    const bloqueado = await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
    assert.equal(bloqueado.status, 429);
    avanzar(1_001); // sobrepasa la ventana de 1 s
    const liberado = await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
    assert.equal(liberado.status, 401);
  });

  it('un cuerpo mal formado (400) no suma al contador', async () => {
    const cliente = montar();
    for (let i = 0; i < 10; i += 1) {
      const r = await cliente.post('/auth/login').send({ email: 123, password: true });
      assert.equal(r.status, 400);
    }
    // No se bloqueó: después de 10 400s, un 401 válido sigue respondiéndose.
    const credencial = await cliente.post('/auth/login').send({ email: 'x@y.com', password: 'xxxxxxxx' });
    assert.equal(credencial.status, 401);
  });
});
