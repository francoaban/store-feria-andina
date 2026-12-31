import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ErrorHttp } from '../errores.ts';
import { crearControladorIntentos } from './intentos-login.ts';

const INTENTOS = 3;
const VENTANA = 10_000;

function conReloj(inicio: number) {
  let ahora = inicio;
  return {
    reloj: () => ahora,
    avanzar(ms: number) {
      ahora += ms;
    },
  };
}

describe('controlador de intentos de login', () => {
  it('no bloquea al inicio', () => {
    const { reloj } = conReloj(1_000);
    const ctrl = crearControladorIntentos(reloj, INTENTOS, VENTANA);
    assert.doesNotThrow(() => ctrl.verificarBloqueo('a@b.com', '1.1.1.1'));
  });

  it('bloquea tras alcanzar el umbral de fallos', () => {
    const { reloj } = conReloj(1_000);
    const ctrl = crearControladorIntentos(reloj, INTENTOS, VENTANA);
    for (let i = 0; i < INTENTOS; i += 1) ctrl.registrarFallo('a@b.com', '1.1.1.1');
    assert.throws(
      () => ctrl.verificarBloqueo('a@b.com', '1.1.1.1'),
      (error: unknown) => error instanceof ErrorHttp && error.status === 429 && error.codigo === 'DEMASIADOS_INTENTOS',
    );
  });

  it('solo bloquea el par email+ip que falló', () => {
    const { reloj } = conReloj(1_000);
    const ctrl = crearControladorIntentos(reloj, INTENTOS, VENTANA);
    for (let i = 0; i < INTENTOS; i += 1) ctrl.registrarFallo('a@b.com', '1.1.1.1');
    // Misma IP, otro email: no bloqueado.
    assert.doesNotThrow(() => ctrl.verificarBloqueo('c@d.com', '1.1.1.1'));
    // Mismo email, otra IP: no bloqueado.
    assert.doesNotThrow(() => ctrl.verificarBloqueo('a@b.com', '2.2.2.2'));
  });

  it('normaliza el email (case, trim) para no evadir el bloqueo', () => {
    const { reloj } = conReloj(1_000);
    const ctrl = crearControladorIntentos(reloj, INTENTOS, VENTANA);
    for (let i = 0; i < INTENTOS; i += 1) ctrl.registrarFallo('a@b.com', '1.1.1.1');
    assert.throws(
      () => ctrl.verificarBloqueo('  A@B.COM  ', '1.1.1.1'),
      (error: unknown) => error instanceof ErrorHttp && error.status === 429,
    );
  });

  it('expira el bloqueo después de la ventana', () => {
    const { reloj, avanzar } = conReloj(1_000);
    const ctrl = crearControladorIntentos(reloj, INTENTOS, VENTANA);
    for (let i = 0; i < INTENTOS; i += 1) ctrl.registrarFallo('a@b.com', '1.1.1.1');
    assert.throws(() => ctrl.verificarBloqueo('a@b.com', '1.1.1.1'));
    avanzar(VENTANA + 1);
    assert.doesNotThrow(() => ctrl.verificarBloqueo('a@b.com', '1.1.1.1'));
  });

  it('un login exitoso resetea el contador', () => {
    const { reloj } = conReloj(1_000);
    const ctrl = crearControladorIntentos(reloj, INTENTOS, VENTANA);
    ctrl.registrarFallo('a@b.com', '1.1.1.1');
    ctrl.registrarFallo('a@b.com', '1.1.1.1');
    ctrl.confirmarExito('a@b.com', '1.1.1.1');
    // Después del éxito, se vuelve a empezar: hacen falta `INTENTOS` fallos
    // frescos para volver a bloquear.
    for (let i = 0; i < INTENTOS - 1; i += 1) ctrl.registrarFallo('a@b.com', '1.1.1.1');
    assert.doesNotThrow(() => ctrl.verificarBloqueo('a@b.com', '1.1.1.1'));
  });
});
