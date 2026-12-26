import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { pool } from './db.ts';
import { migrar } from './migrador.ts';
import { registrar } from './registro.ts';

const aqui = dirname(fileURLToPath(import.meta.url));
const directorio = resolve(aqui, '..', 'migrations');

try {
  const aplicadas = await migrar(directorio);
  if (aplicadas.length === 0) {
    registrar('info', 'Nada que migrar', { directorio });
  } else {
    registrar('info', 'Migraciones aplicadas', { aplicadas });
  }
} catch (error) {
  registrar('error', 'Error corriendo migraciones', {
    mensaje: error instanceof Error ? error.message : String(error),
  });
  process.exitCode = 1;
} finally {
  await pool.end();
}
