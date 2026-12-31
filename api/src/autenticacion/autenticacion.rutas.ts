import { Router } from 'express';
import { ErrorHttp } from '../errores.ts';
import type { RequestAutenticado } from './autenticacion.dominio.ts';
import { cargarUsuarioSesion, cerrarSesion, iniciarSesion, requiereAutenticacion } from './autenticacion.ts';
import { controladorIntentos as controladorPorDefecto, type ControladorIntentos } from './intentos-login.ts';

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

export interface DependenciasAutenticacion {
  controladorIntentos?: ControladorIntentos;
}

export function crearRutasAutenticacion(
  produccion: boolean,
  { controladorIntentos = controladorPorDefecto }: DependenciasAutenticacion = {},
) {
  const rutas = Router();

  rutas.post('/login', async (pedido, respuesta) => {
    const datos = cuerpoValido(pedido.body);
    // La IP sale de `req.ip`, que Express calcula a partir de `trust proxy`.
    // Si el proxy no está configurado o es ' ', ip puede ser string vacío:
    // usamos 'desconocida' como etiqueta para no mezclarla con IPs reales.
    const ip = pedido.ip ?? 'desconocida';
    controladorIntentos.verificarBloqueo(datos.email, ip);
    try {
      const resultado = await iniciarSesion(datos.email, datos.password, produccion);
      controladorIntentos.confirmarExito(datos.email, ip);
      respuesta.setHeader('Set-Cookie', resultado.cookie);
      respuesta.json({ usuario: resultado.usuario });
    } catch (error) {
      // Cualquier fallo contable (credencial inválida, usuario inactivo que
      // dispara 401) suma al contador. Un 5xx no debería sumar: dejamos que
      // `instanceof ErrorHttp` filtre para contar solo los 4xx esperados.
      if (error instanceof ErrorHttp && error.status === 401) {
        controladorIntentos.registrarFallo(datos.email, ip);
      }
      throw error;
    }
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
