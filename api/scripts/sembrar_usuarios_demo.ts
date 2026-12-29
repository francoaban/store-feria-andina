import { pool } from '../src/db.ts';
import { crearHashPassword } from '../src/autenticacion/autenticacion.ts';

async function sembrar() {
  const cooperativa = await pool.query<{ id: number }>(
    'SELECT id FROM cooperativas WHERE id = $1',
    [1],
  );
  if (!cooperativa.rows[0]) {
    throw new Error('Falta la cooperativa con id 1. Aplicá primero las migraciones.');
  }

  await pool.query(
    `INSERT INTO usuarios (cooperativa_id, nombre, email, password_hash, rol)
     VALUES ($1, $2, $3, $4, 'cooperativa')
     ON CONFLICT (email) DO UPDATE
       SET cooperativa_id = EXCLUDED.cooperativa_id,
           nombre = EXCLUDED.nombre,
           password_hash = EXCLUDED.password_hash,
           rol = EXCLUDED.rol,
           activo = TRUE`,
    [1, 'Cooperativa Demo', 'cooperativa@feria.test', crearHashPassword('cooperativa123')],
  );
  await pool.query(
    `INSERT INTO usuarios (cooperativa_id, nombre, email, password_hash, rol)
     VALUES (NULL, $1, $2, $3, 'comprador')
     ON CONFLICT (email) DO UPDATE
       SET cooperativa_id = NULL,
           nombre = EXCLUDED.nombre,
           password_hash = EXCLUDED.password_hash,
           rol = EXCLUDED.rol,
           activo = TRUE`,
    ['Comprador Demo', 'comprador@feria.test', crearHashPassword('comprador123')],
  );
  console.log('Usuarios demo listos: cooperativa@feria.test / comprador@feria.test');
}

sembrar()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
