import pg from 'pg';

// La conexión se toma de las variables de entorno estándar de PostgreSQL
// (PGHOST, PGUSER, PGPASSWORD, PGDATABASE).
export const pool = new pg.Pool();
