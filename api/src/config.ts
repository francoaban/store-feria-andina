export interface Configuracion {
  puerto: number;
  esProduccion: boolean;
  /**
   * Valor para `app.set('trust proxy', ...)`. Si la API corre detrás de un
   * reverse-proxy (Nginx, Cloudflare, ALB) hay que decirle a Express hasta
   * cuántos saltos confiar para leer `X-Forwarded-For`.
   *
   * No se usa `true`: eso confía en cualquier IP y rompe el rate-limiter
   * (cualquiera puede inyectar un XFF falso y saltearse el límite,
   * ver aviso de seguridad de express-rate-limit).
   *
   * Formato aceptado por Express: un número de saltos, "loopback",
   * "linklocal", "uniquelocal" o una lista de IPs/CIDR separadas por coma.
   */
  confiarEnProxy: number | string | false;
  /**
   * Configuración SSL para el pool de pg.
   *  - `false`           : sin TLS (local / testcontainers).
   *  - `{ rejectUnauthorized: true }` : TLS estricto (producción).
   *  - `{ rejectUnauthorized: false }`: TLS con cert autofirmado (staging).
   */
  pgSsl: false | { rejectUnauthorized: boolean };
}

const PUERTO_POR_DEFECTO = 3000;

/** Lee y valida la configuración del entorno. Falla rápido si algo es inválido. */
export function leerConfiguracion(entorno: NodeJS.ProcessEnv = process.env): Configuracion {
  const puertoTexto = entorno.PUERTO;
  const puerto = puertoTexto === undefined ? PUERTO_POR_DEFECTO : Number(puertoTexto);

  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
    throw new Error(`PUERTO inválido: "${puertoTexto}". Debe ser un entero entre 1 y 65535.`);
  }

  return {
    puerto,
    esProduccion: entorno.NODE_ENV === 'production',
    confiarEnProxy: leerConfiarEnProxy(entorno.CONFIAR_EN_PROXY),
    pgSsl: leerPgSsl(entorno.PG_SSL),
  };
}

function leerConfiarEnProxy(valor: string | undefined): number | string | false {
  if (valor === undefined || valor === '') return false;
  const comoNumero = Number(valor);
  if (Number.isInteger(comoNumero) && comoNumero >= 0) return comoNumero;
  // Permite "loopback", "linklocal", "uniquelocal" o una lista de IPs/CIDR.
  return valor;
}

function leerPgSsl(valor: string | undefined): false | { rejectUnauthorized: boolean } {
  switch (valor) {
    case undefined:
    case '':
    case 'disable':
      return false;
    case 'require':
      return { rejectUnauthorized: false };
    case 'verify-full':
      return { rejectUnauthorized: true };
    default:
      throw new Error(`PG_SSL inválido: "${valor}". Valores aceptados: disable, require, verify-full.`);
  }
}
