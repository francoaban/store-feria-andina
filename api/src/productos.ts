import { Router } from 'express';
import { pool } from './db.ts';

export const rutasProductos = Router();

rutasProductos.get('/', async (_pedido, respuesta) => {
  const resultado = await pool.query(
    'SELECT id, nombre, categoria, precio FROM productos ORDER BY nombre',
  );

  respuesta.json(resultado.rows);
});
