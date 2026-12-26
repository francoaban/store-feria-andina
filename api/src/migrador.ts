import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { PoolClient } from 'pg';
import { pool } from './db.ts';
import { registrar } from './registro.ts';

/** Nombre válido de archivo: `NNNN_descripcion.sql`. La tabla `migraciones` guarda solo este nombre. */
const PATRON_ARCHIVO = /^\d{4}_[a-z0-9_]+\.sql$/i;

/** Dado el registro aplicado y lo disponible en disco, decide qué migraciones faltan correr. */
export function listarPendientes(disponibles: string[], aplicadas: Set<string>): string[] {
  return disponibles
    .filter((nombre) => PATRON_ARCHIVO.test(nombre))
    .sort()
    .filter((nombre) => !aplicadas.has(nombre));
}

async function garantizarTablaRegistro(cliente: PoolClient): Promise<void> {
  await cliente.query(`
    CREATE TABLE IF NOT EXISTS migraciones (
      nombre     TEXT PRIMARY KEY,
      aplicada_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function leerAplicadas(cliente: PoolClient): Promise<Set<string>> {
  const { rows } = await cliente.query<{ nombre: string }>('SELECT nombre FROM migraciones');
  return new Set(rows.map((fila) => fila.nombre));
}

/**
 * Aplica las migraciones pendientes del directorio en orden alfabético.
 * Cada migración corre en su propia transacción: si falla, revierte solo esa
 * y aborta el proceso. Devuelve los nombres aplicados en esta corrida.
 */
export async function migrar(directorio: string): Promise<string[]> {
  const archivos = await readdir(directorio);
  const cliente = await pool.connect();
  const aplicadas: string[] = [];
  try {
    await garantizarTablaRegistro(cliente);
    const yaAplicadas = await leerAplicadas(cliente);
    const pendientes = listarPendientes(archivos, yaAplicadas);

    for (const nombre of pendientes) {
      const sql = await readFile(join(directorio, nombre), 'utf8');
      await cliente.query('BEGIN');
      try {
        await cliente.query(sql);
        await cliente.query('INSERT INTO migraciones (nombre) VALUES ($1)', [nombre]);
        await cliente.query('COMMIT');
        aplicadas.push(nombre);
        registrar('info', `Migración aplicada`, { nombre });
      } catch (error) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw new Error(`Falló la migración ${nombre}: ${(error as Error).message}`);
      }
    }
    return aplicadas;
  } finally {
    cliente.release();
  }
}
