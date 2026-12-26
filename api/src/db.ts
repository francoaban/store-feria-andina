import pg from 'pg';
import { leerConfiguracion } from './config.ts';
import { registrar } from './registro.ts';

// La conexión se toma de las variables de entorno estándar de PostgreSQL
// (PGHOST, PGUSER, PGPASSWORD, PGDATABASE).
//
// PG_SSL controla el cifrado: disable (default local), require (TLS sin verificar
// cadena, útil en staging con certificados autofirmados) o verify-full (TLS estricto,
// recomendado en producción).
//
// Los timeouts evitan que un Postgres lento o colgado bloquee el pool entero:
// - statement_timeout     : corta cualquier consulta que se pase de 5 s.
// - connectionTimeoutMillis: falla rápido si no se puede abrir una conexión en 2 s.
// - idleTimeoutMillis     : libera conexiones ociosas al minuto.
const { pgSsl } = leerConfiguracion();

export const pool = new pg.Pool({
  ssl: pgSsl,
  statement_timeout: 5_000,
  connectionTimeoutMillis: 2_000,
  idleTimeoutMillis: 60_000,
});

// Sin este listener, un error en una conexión inactiva (por ejemplo, si se
// reinicia PostgreSQL) es un evento 'error' sin manejar y tira abajo el proceso.
// El pool descarta esa conexión y abre una nueva en la próxima consulta.
pool.on('error', (error) => {
  registrar('error', 'Error en una conexión inactiva del pool', { mensaje: error.message });
});
