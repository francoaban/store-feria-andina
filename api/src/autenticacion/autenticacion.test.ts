import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ErrorHttp } from '../errores.ts';
import { crearHashPassword, verificarPassword } from './autenticacion.ts';
import { requiereRol } from './autenticacion.ts';
import type { NextFunction, Response } from 'express';
import type { RequestAutenticado } from './autenticacion.dominio.ts';

describe('contraseñas de sesión', () => {
  it('genera un hash verificable', () => {
    const hash = crearHashPassword('clave-segura');
    assert.equal(verificarPassword('clave-segura', hash), true);
    assert.equal(verificarPassword('clave-incorrecta', hash), false);
  });

  describe('autorización por rol', () => {
    it('rechaza un comprador en una ruta de cooperativa', () => {
      const pedido = {
        usuario: {
          id: 2,
          nombre: 'Comprador',
          email: 'comprador@feria.test',
          rol: 'comprador',
          cooperativaId: null,
        },
      } as RequestAutenticado;
      let error: unknown;
      const siguiente: NextFunction = (resultado) => {
        error = resultado;
      };

      requiereRol('cooperativa')(pedido, {} as Response, siguiente);

      assert.equal(error instanceof Error, true);
    });

    it('permite una cooperativa en su ruta', () => {
      const pedido = {
        usuario: {
          id: 1,
          nombre: 'Cooperativa',
          email: 'cooperativa@feria.test',
          rol: 'cooperativa',
          cooperativaId: 1,
        },
      } as RequestAutenticado;
      let continuado = false;
      const siguiente: NextFunction = (resultado) => {
        if (resultado === undefined) continuado = true;
      };

      requiereRol('cooperativa')(pedido, {} as Response, siguiente);

      assert.equal(continuado, true);
    });
  });

  it('rechaza contraseñas cortas', () => {
    assert.throws(
      () => crearHashPassword('corta'),
      (error) => error instanceof ErrorHttp && error.status === 400,
    );
  });

  it('rechaza formatos de hash inválidos', () => {
    assert.equal(verificarPassword('clave-segura', 'plain:text'), false);
  });
});
