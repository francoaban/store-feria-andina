import { obtenerRequestId } from './correlacion.ts';

type Nivel = 'info' | 'error';

/**
 * Registro mínimo en JSON de una línea (fácil de filtrar y de enviar a un colector).
 * Si hay un pedido en curso, agrega automáticamente su request-id para correlacionar
 * todas las líneas del mismo pedido.
 */
export function registrar(nivel: Nivel, mensaje: string, datos: Record<string, unknown> = {}) {
  const requestId = obtenerRequestId();
  const linea = JSON.stringify({
    nivel,
    mensaje,
    fecha: new Date().toISOString(),
    ...(requestId ? { requestId } : {}),
    ...datos,
  });
  if (nivel === 'error') {
    console.error(linea);
  } else {
    console.log(linea);
  }
}
