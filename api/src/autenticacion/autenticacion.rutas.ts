import { Router } from 'express';
import { ErrorHttp } from '../errores.ts';
import type { RequestAutenticado } from './autenticacion.dominio.ts';
import { cargarUsuarioSesion, cerrarSesion, iniciarSesion, requiereAutenticacion } from './autenticacion.ts';

function cuerpoValido(cuerpo: unknown): { email: string; password: string } {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
    throw new ErrorHttp(400, 'LOGIN_INVALIDO', 'El cuerpo debe ser un objeto.');
  }
  const posible = cuerpo as Record<string, unknown>;
  if (typeof posible.email !== 'string' || typeof posible.password !== 'string') {
    throw new ErrorHttp(400, 'LOGIN_INVALIDO', 'Se requieren email y contraseña.');
  }
  return { email: posible.email, password: posible.password };
}

export function crearRutasAutenticacion(produccion: boolean) {
  const rutas = Router();

  rutas.post('/login', async (pedido, respuesta) => {
    const datos = cuerpoValido(pedido.body);
    const resultado = await iniciarSesion(datos.email, datos.password, produccion);
    respuesta.setHeader('Set-Cookie', resultado.cookie);
    respuesta.json({ usuario: resultado.usuario });
  });

  rutas.get('/me', cargarUsuarioSesion, requiereAutenticacion, (pedido: RequestAutenticado, respuesta) => {
    respuesta.json({ usuario: pedido.usuario });
  });

  rutas.post('/logout', cargarUsuarioSesion, async (pedido: RequestAutenticado, respuesta) => {
    respuesta.setHeader('Set-Cookie', await cerrarSesion(pedido, produccion));
    respuesta.status(204).send();
  });

  return rutas;
}
