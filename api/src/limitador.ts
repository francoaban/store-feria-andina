import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { ErrorHttp } from './errores.ts';

export const LIMITE_VENTANA_MS = 60_000;
export const LIMITE_PETICIONES = 120;

/**
 * Limita cada IP a `LIMITE_PETICIONES` peticiones por ventana de `LIMITE_VENTANA_MS`.
 * El reverse-proxy sigue siendo la defensa principal; esta capa es un piso cuando
 * la API queda expuesta directamente, o si el proxy falla en aplicar el límite.
 *
 * Envía 429 con el mismo shape de error del resto del API.
 */
export function crearLimitador(): RequestHandler {
  return rateLimit({
    windowMs: LIMITE_VENTANA_MS,
    limit: LIMITE_PETICIONES,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_pedido, _respuesta, siguiente) => {
      siguiente(new ErrorHttp(429, 'DEMASIADAS_PETICIONES', 'Demasiadas peticiones, probá de nuevo en un minuto.'));
    },
  });
}
