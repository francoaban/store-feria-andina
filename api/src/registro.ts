type Nivel = 'info' | 'error';

/** Registro mínimo en JSON de una línea (fácil de filtrar y de enviar a un colector). */
export function registrar(nivel: Nivel, mensaje: string, datos: Record<string, unknown> = {}) {
  const linea = JSON.stringify({ nivel, mensaje, fecha: new Date().toISOString(), ...datos });
  if (nivel === 'error') {
    console.error(linea);
  } else {
    console.log(linea);
  }
}
