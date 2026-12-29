import crypto from 'node:crypto';
import type { NextFunction, Response } from 'express';
import { pool } from '../db.ts';
import { ErrorHttp } from '../errores.ts';
import type { RequestAutenticado, UsuarioSesion } from './autenticacion.dominio.ts';

const DURACION_SESION_MS = 8 * 60 * 60 * 1000;
const NOMBRE_COOKIE = 'feria_sesion';

export function crearHashPassword(password: string): string {
  if (password.length < 8) {
    throw new ErrorHttp(400, 'CREDENCIAL_INVALIDA', 'La contraseña debe tener al menos 8 caracteres.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const clave = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${clave}`;
}

export function verificarPassword(password: string, hash: string): boolean {
  const partes = hash.split(':');
  if (partes.length !== 3 || partes[0] !== 'scrypt') return false;
  const [, salt, claveEsperada] = partes;
  const clave = crypto.scryptSync(password, salt, 64);
  const esperada = Buffer.from(claveEsperada, 'hex');
  return esperada.length === clave.length && crypto.timingSafeEqual(clave, esperada);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function leerCookie(cabecera: string | undefined, nombre: string): string | null {
  if (!cabecera) return null;
  for (const parte of cabecera.split(';')) {
    const [clave, ...valor] = parte.trim().split('=');
    if (clave === nombre) return decodeURIComponent(valor.join('='));
  }
  return null;
}

export async function cargarUsuarioSesion(
  pedido: RequestAutenticado,
  _respuesta: Response,
  siguiente: NextFunction,
) {
  pedido.usuario = undefined;
  const token = leerCookie(pedido.headers.cookie, NOMBRE_COOKIE);
  if (!token) {
    siguiente();
    return;
  }

  try {
    const { rows } = await pool.query<{
      id: number;
      nombre: string;
      email: string;
      rol: UsuarioSesion['rol'];
      cooperativa_id: number | null;
    }>(
      `SELECT u.id, u.nombre, u.email, u.rol, u.cooperativa_id
         FROM sesiones s
         JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = $1
          AND s.vence_en > NOW()
          AND u.activo = TRUE`,
      [hashToken(token)],
    );
    const fila = rows[0];
    if (fila) {
      pedido.usuario = {
        id: fila.id,
        nombre: fila.nombre,
        email: fila.email,
        rol: fila.rol,
        cooperativaId: fila.cooperativa_id,
      };
    }
  } catch (error) {
    siguiente(error);
    return;
  }
  siguiente();
}

export function requiereAutenticacion(
  pedido: RequestAutenticado,
  _respuesta: Response,
  siguiente: NextFunction,
) {
  if (!pedido.usuario) {
    siguiente(new ErrorHttp(401, 'NO_AUTENTICADO', 'Iniciá sesión para continuar.'));
    return;
  }
  siguiente();
}

export function requiereRol(...roles: UsuarioSesion['rol'][] ) {
  return (pedido: RequestAutenticado, _respuesta: Response, siguiente: NextFunction) => {
    if (!pedido.usuario) {
      siguiente(new ErrorHttp(401, 'NO_AUTENTICADO', 'Iniciá sesión para continuar.'));
      return;
    }
    if (!roles.includes(pedido.usuario.rol)) {
      siguiente(new ErrorHttp(403, 'PERMISOS_INSUFICIENTES', 'No tenés permisos para realizar esta acción.'));
      return;
    }
    siguiente();
  };
}

export async function iniciarSesion(email: string, password: string, produccion: boolean): Promise<{
  usuario: UsuarioSesion;
  cookie: string;
}> {
  const { rows } = await pool.query<{
    id: number;
    nombre: string;
    email: string;
    password_hash: string;
    rol: UsuarioSesion['rol'];
    cooperativa_id: number | null;
  }>(
    `SELECT id, nombre, email, password_hash, rol, cooperativa_id
       FROM usuarios
      WHERE lower(email) = lower($1)
        AND activo = TRUE`,
    [email.trim()],
  );
  const fila = rows[0];
  if (!fila || !verificarPassword(password, fila.password_hash)) {
    throw new ErrorHttp(401, 'CREDENCIALES_INVALIDAS', 'Email o contraseña incorrectos.');
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const venceEn = new Date(Date.now() + DURACION_SESION_MS);
  await pool.query(
    `INSERT INTO sesiones (usuario_id, token_hash, vence_en)
     VALUES ($1, $2, $3)`,
    [fila.id, hashToken(token), venceEn],
  );

  const usuario: UsuarioSesion = {
    id: fila.id,
    nombre: fila.nombre,
    email: fila.email,
    rol: fila.rol,
    cooperativaId: fila.cooperativa_id,
  };
  const atributos = [
    `feria_sesion=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.floor(DURACION_SESION_MS / 1000)}`,
    'Path=/',
  ];
  if (produccion) atributos.push('Secure');
  return { usuario, cookie: atributos.join('; ') };
}

export async function cerrarSesion(pedido: RequestAutenticado, produccion: boolean): Promise<string> {
  const token = leerCookie(pedido.headers.cookie, NOMBRE_COOKIE);
  if (token) {
    await pool.query('DELETE FROM sesiones WHERE token_hash = $1', [hashToken(token)]);
  }
  const atributos = ['feria_sesion=', 'HttpOnly', 'SameSite=Strict', 'Max-Age=0', 'Path=/'];
  if (produccion) atributos.push('Secure');
  return atributos.join('; ');
}
