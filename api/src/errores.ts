import type { NextFunction, Request, Response } from 'express';
import { registrar } from './registro.ts';

/** Mensaje fijo del 404: evita reflejar input del atacante en la respuesta. */
const MENSAJE_RUTA_NO_ENCONTRADA = 'No existe el recurso solicitado.';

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

/**
 * OWASP A03:2025 Injection (reflected content).
 * Antes se devolvía `No existe ${pedido.method} ${pedido.path}` con el método
 * y la path del atacante embebidos en la respuesta. Aun con Content-Type JSON
 * y CSP estricta, ese texto se termina consumiendo en logs agregados, Slack o
 * dashboards HTML donde podría ejecutarse, y permite envenenar logs con
 * saltos de línea o secuencias de escape. El detalle útil para diagnóstico
 * queda sólo en el log interno vía `registrar`.
 */
export function manejarRutaInexistente(pedido: Request, _respuesta: Response, siguiente: NextFunction) {
  registrar('info', 'Ruta no encontrada', { metodo: pedido.method, ruta: pedido.originalUrl });
  siguiente(new ErrorHttp(404, 'RUTA_NO_ENCONTRADA', MENSAJE_RUTA_NO_ENCONTRADA));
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
