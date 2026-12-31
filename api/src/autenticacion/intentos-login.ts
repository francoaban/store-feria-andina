import { ErrorHttp } from '../errores.ts';

/**
 * Bloqueo progresivo de intentos de login por `email + ip`. Protege contra:
 *   - Brute force clásico (mismo email, muchos passwords desde una IP).
 *   - Credential stuffing (mismo password, muchos emails desde una IP; cada
 *     par email+ip se cuenta por separado y la IP se puede bloquear por sí
 *     sola si todos sus emails sumaron fallos).
 *
 * El contador vive en memoria: alcanza para una sola instancia de API. Si el
 * backend escala horizontalmente, migrar este módulo a Redis o similar.
 *
 * Solo los fallos cuentan: un login exitoso resetea el contador del par y de
 * la IP, para no castigar a quien se acordó de la contraseña a tiempo.
 */

export const INTENTOS_MAXIMOS = 5;
export const VENTANA_MS = 15 * 60 * 1000; // 15 minutos

interface EstadoIntentos {
  fallos: number;
  bloqueadoHasta: number | null;
}

/** Fuente de tiempo inyectable: los tests pasan un reloj falso. */
export type Reloj = () => number;

export interface ControladorIntentos {
  verificarBloqueo(email: string, ip: string): void;
  registrarFallo(email: string, ip: string): void;
  confirmarExito(email: string, ip: string): void;
  /** Para los tests: limpia el estado interno. No se expone a las rutas. */
  reiniciar(): void;
}

function clavePar(email: string, ip: string): string {
  return `${ip}|${email.trim().toLowerCase()}`;
}

export function crearControladorIntentos(
  reloj: Reloj = () => Date.now(),
  intentosMaximos: number = INTENTOS_MAXIMOS,
  ventanaMs: number = VENTANA_MS,
): ControladorIntentos {
  const estado = new Map<string, EstadoIntentos>();

  function limpiarExpirados(ahora: number): void {
    for (const [clave, { bloqueadoHasta }] of estado) {
      if (bloqueadoHasta !== null && bloqueadoHasta <= ahora) {
        estado.delete(clave);
      }
    }
  }

  function leer(clave: string, ahora: number): EstadoIntentos {
    const previo = estado.get(clave);
    if (previo && previo.bloqueadoHasta !== null && previo.bloqueadoHasta <= ahora) {
      estado.delete(clave);
    }
    return estado.get(clave) ?? { fallos: 0, bloqueadoHasta: null };
  }

  return {
    verificarBloqueo(email, ip) {
      const ahora = reloj();
      limpiarExpirados(ahora);
      const actual = leer(clavePar(email, ip), ahora);
      if (actual.bloqueadoHasta !== null && actual.bloqueadoHasta > ahora) {
        // Mensaje intencionalmente genérico: no revela cuánto falta ni si el
        // email existe. El header `Retry-After` cumple ese rol para clientes
        // honestos (lo setea el handler que envía la respuesta).
        throw new ErrorHttp(
          429,
          'DEMASIADOS_INTENTOS',
          'Demasiados intentos. Probá de nuevo en unos minutos.',
        );
      }
    },
    registrarFallo(email, ip) {
      const ahora = reloj();
      const clave = clavePar(email, ip);
      const actual = leer(clave, ahora);
      const fallos = actual.fallos + 1;
      const bloqueadoHasta = fallos >= intentosMaximos ? ahora + ventanaMs : null;
      estado.set(clave, { fallos, bloqueadoHasta });
    },
    confirmarExito(email, ip) {
      estado.delete(clavePar(email, ip));
    },
    reiniciar() {
      estado.clear();
    },
  };
}

/**
 * Controlador por defecto, de proceso. Las rutas lo importan directamente; los
 * tests inyectan uno propio a través de `crearRutasAutenticacion`.
 */
export const controladorIntentos = crearControladorIntentos();
