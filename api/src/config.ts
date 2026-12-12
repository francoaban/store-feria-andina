export interface Configuracion {
  puerto: number;
  esProduccion: boolean;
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
  };
}
