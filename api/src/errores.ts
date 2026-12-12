import type { NextFunction, Request, Response } from 'express';
import { registrar } from './registro.ts';

/** Error esperado: su código y mensaje se envían tal cual al cliente. */
export class ErrorHttp extends Error {
  readonly status: number;
  readonly codigo: string;

  constructor(status: number, codigo: string, mensaje: string) {
    super(mensaje);
    this.name = 'ErrorHttp';
    this.status = status;
    this.codigo = codigo;
  }
}

export interface CuerpoError {
  error: { codigo: string; mensaje: string };
}

/** Errores que genera el parser JSON de Express (body-parser). */
interface ErrorDelParser {
  status: number;
  type: string;
}

function esErrorDelParser(error: unknown): error is ErrorDelParser {
  return (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number' &&
    'type' in error &&
    typeof error.type === 'string'
  );
}

function aErrorHttp(error: unknown): ErrorHttp | null {
  if (error instanceof ErrorHttp) {
    return error;
  }
  if (esErrorDelParser(error)) {
    if (error.type === 'entity.too.large') {
      return new ErrorHttp(413, 'CUERPO_DEMASIADO_GRANDE', 'El cuerpo de la petición es demasiado grande.');
    }
    if (error.type === 'entity.parse.failed') {
      return new ErrorHttp(400, 'JSON_INVALIDO', 'El cuerpo de la petición no es un JSON válido.');
    }
    if (error.status >= 400 && error.status < 500) {
      return new ErrorHttp(error.status, 'PETICION_INVALIDA', 'La petición no es válida.');
    }
  }
  return null;
}

export function manejarRutaInexistente(pedido: Request, _respuesta: Response, siguiente: NextFunction) {
  siguiente(new ErrorHttp(404, 'RUTA_NO_ENCONTRADA', `No existe ${pedido.method} ${pedido.path}.`));
}

/** Middleware final: responde siempre en JSON y nunca expone el stack ni detalles internos. */
export function manejarErrores(
  error: unknown,
  pedido: Request,
  respuesta: Response,
  siguiente: NextFunction,
) {
  if (respuesta.headersSent) {
    siguiente(error);
    return;
  }

  const esperado = aErrorHttp(error);
  if (esperado) {
    const cuerpo: CuerpoError = { error: { codigo: esperado.codigo, mensaje: esperado.message } };
    respuesta.status(esperado.status).json(cuerpo);
    return;
  }

  registrar('error', 'Error no controlado', {
    metodo: pedido.method,
    ruta: pedido.originalUrl,
    error: error instanceof Error ? { mensaje: error.message, stack: error.stack } : String(error),
  });

  const cuerpo: CuerpoError = {
    error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado. Probá de nuevo más tarde.' },
  };
  respuesta.status(500).json(cuerpo);
}
