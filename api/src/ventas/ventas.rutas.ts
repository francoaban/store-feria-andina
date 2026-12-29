import { Router } from 'express';
import { requiereRol } from '../autenticacion/autenticacion.ts';
import type { RequestAutenticado } from '../autenticacion/autenticacion.dominio.ts';
import { ErrorHttp } from '../errores.ts';
import {
  listarVentasPorMes,
  listarVentasPorProducto,
} from './ventas.repositorio.ts';

function cooperativaDelUsuario(pedido: RequestAutenticado): number {
  if (pedido.usuario?.cooperativaId == null) {
    throw new ErrorHttp(403, 'PERMISOS_INSUFICIENTES', 'La cooperativa no tiene un identificador asociado.');
  }
  return pedido.usuario.cooperativaId;
}

export function crearRutasVentas() {
  const rutas = Router();

  rutas.get('/productos', requiereRol('cooperativa'), async (pedido: RequestAutenticado, respuesta) => {
    respuesta.json(await listarVentasPorProducto(cooperativaDelUsuario(pedido)));
  });

  rutas.get('/meses', requiereRol('cooperativa'), async (pedido: RequestAutenticado, respuesta) => {
    respuesta.json(await listarVentasPorMes(cooperativaDelUsuario(pedido)));
  });

  return rutas;
}
