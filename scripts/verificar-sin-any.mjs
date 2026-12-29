import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const carpetas = ['api/src', 'web/src'];
const patronesProhibidos = [
  /:\s*any\b/,
  /\bas\s+any\b/,
  /<any(?:\s*,|\s*>)/,
  /\bany\[\]\b/,
];

async function archivosTs(directorio) {
  const entradas = await readdir(directorio, { withFileTypes: true });
  const encontrados = [];
  for (const entrada of entradas) {
    const ruta = join(directorio, entrada.name);
    if (entrada.isDirectory()) encontrados.push(...await archivosTs(ruta));
    if (entrada.isFile() && /\.(?:ts|tsx)$/.test(entrada.name)) encontrados.push(ruta);
  }
  return encontrados;
}

let problemas = 0;
for (const carpeta of carpetas) {
  for (const archivo of await archivosTs(carpeta)) {
    const contenido = await readFile(archivo, 'utf8');
    const coincidencias = patronesProhibidos
      .map((patron) => contenido.match(patron)?.[0])
      .filter((coincidencia) => coincidencia !== undefined);
    if (coincidencias.length > 0) {
      console.error(`${archivo}: uso explícito de any (${coincidencias.join(', ')})`);
      problemas += 1;
    }
  }
}

if (problemas > 0) process.exit(1);
