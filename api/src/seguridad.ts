import type { NextFunction, Request, Response } from 'express';

/** Encabezados de seguridad básicos para una API JSON (OWASP A02). */
export function encabezadosDeSeguridad(_pedido: Request, respuesta: Response, siguiente: NextFunction) {
  respuesta.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });
  siguiente();
}
