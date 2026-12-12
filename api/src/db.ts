import pg from 'pg';
import { registrar } from './registro.ts';

// La conexión se toma de las variables de entorno estándar de PostgreSQL
// (PGHOST, PGUSER, PGPASSWORD, PGDATABASE).
export const pool = new pg.Pool();

// Sin este listener, un error en una conexión inactiva (por ejemplo, si se
// reinicia PostgreSQL) es un evento 'error' sin manejar y tira abajo el proceso.
// El pool descarta esa conexión y abre una nueva en la próxima consulta.
pool.on('error', (error) => {
  registrar('error', 'Error en una conexión inactiva del pool', { mensaje: error.message });
});
