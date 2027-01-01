import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

interface ContextoCorrelacion {
  requestId: string;
}

const almacen = new AsyncLocalStorage<ContextoCorrelacion>();

/**
 * Validación estricta para no loguear lo que venga en el header:
 * evita inyección de saltos de línea y secuencias de escape en los logs
 * (ver errores.ts · nota sobre OWASP A03 reflected content).
 */
const PATRON_REQUEST_ID = /^[A-Za-z0-9_-]{1,128}$/;
export const NOMBRE_HEADER_REQUEST_ID = 'x-request-id';

function normalizarEntrante(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const recortado = valor.trim();
  return PATRON_REQUEST_ID.test(recortado) ? recortado : null;
}

/**
 * Middleware de correlación de pedidos: toma X-Request-Id del cliente si es
 * válido, si no genera uno, lo devuelve en la respuesta y lo expone al resto
 * del stack vía AsyncLocalStorage para que `registrar` lo incluya en cada log.
 */
export function correlacionarPedido(pedido: Request, respuesta: Response, siguiente: NextFunction) {
  const entrante = normalizarEntrante(pedido.header(NOMBRE_HEADER_REQUEST_ID));
  const requestId = entrante ?? randomUUID();
  respuesta.setHeader('X-Request-Id', requestId);
  almacen.run({ requestId }, siguiente);
}

/** Devuelve el request-id del contexto actual, o undefined fuera de un pedido. */
export function obtenerRequestId(): string | undefined {
  return almacen.getStore()?.requestId;
}

/** Sólo para tests: ejecuta una función con un contexto fijo. */
export function conRequestId<T>(requestId: string, accion: () => T): T {
  return almacen.run({ requestId }, accion);
}
