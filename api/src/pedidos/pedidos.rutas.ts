import { Router } from 'express';
import { ErrorHttp } from '../errores.ts';
import { SinStock, type DependenciasPedidos, type ItemPedido } from './pedidos.dominio.ts';
import { cambiarEstadoPedido, type EstadoPedido } from './pedidos.repositorio.ts';
import { requiereRol } from '../autenticacion/autenticacion.ts';
import type { RequestAutenticado } from '../autenticacion/autenticacion.dominio.ts';
import { registrarEvento } from '../auditoria.ts';

const COOPERATIVA_ID_MAXIMO = 2_147_483_647;
const PRODUCTO_ID_MAXIMO = 2_147_483_647;
const CANTIDAD_MAXIMA = 10_000;
const ITEMS_MAXIMO = 100;

function esObjetoPlano(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function enteroEnRango(valor: unknown, campo: string, minimo: number, maximo: number): number {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new ErrorHttp(
      400,
      'PEDIDO_INVALIDO',
      `"${campo}" debe ser un entero entre ${minimo} y ${maximo}.`,
    );
  }
  return valor;
}

function validarCuerpo(cuerpo: unknown): { cooperativaId: number; items: ItemPedido[] } {
  if (!esObjetoPlano(cuerpo)) {
    throw new ErrorHttp(400, 'PEDIDO_INVALIDO', 'El cuerpo debe ser un objeto JSON.');
  }
  const cooperativaId = enteroEnRango(cuerpo.cooperativaId, 'cooperativaId', 1, COOPERATIVA_ID_MAXIMO);
  // "compradorId" ya no viene del body: lo fijamos desde la sesión autenticada.

  if (!Array.isArray(cuerpo.items) || cuerpo.items.length === 0) {
    throw new ErrorHttp(400, 'PEDIDO_INVALIDO', '"items" debe ser un arreglo con al menos un elemento.');
  }
  if (cuerpo.items.length > ITEMS_MAXIMO) {
    throw new ErrorHttp(400, 'PEDIDO_INVALIDO', `"items" no puede tener más de ${ITEMS_MAXIMO} elementos.`);
  }

  const items: ItemPedido[] = cuerpo.items.map((item, i) => {
    if (!esObjetoPlano(item)) {
      throw new ErrorHttp(400, 'PEDIDO_INVALIDO', `"items[${i}]" debe ser un objeto.`);
    }
    return {
      productoId: enteroEnRango(item.productoId, `items[${i}].productoId`, 1, PRODUCTO_ID_MAXIMO),
      cantidad: enteroEnRango(item.cantidad, `items[${i}].cantidad`, 1, CANTIDAD_MAXIMA),
    };
  });

  return { cooperativaId, items };
}

/** El repositorio es siempre inyectado: la ruta no conoce la capa de datos. */
export function crearRutasPedidos({ crearPedido }: DependenciasPedidos) {
  const rutas = Router();

  rutas.post('/', requiereRol('comprador'), async (pedido: RequestAutenticado, respuesta) => {
    const compradorId = pedido.usuario?.id;
    if (compradorId == null) {
      // `requiereRol` ya garantiza sesión; esto es una invariante defensiva.
      throw new ErrorHttp(401, 'SESION_REQUERIDA', 'No hay sesión vigente.');
    }
    const datos = validarCuerpo(pedido.body);
    try {
      const creado = await crearPedido({ ...datos, compradorId });
      await registrarEvento(pedido, {
        accion: 'pedido.crear',
        entidad: 'pedido',
        entidadId: creado.id,
        detalle: { total: creado.total, itemsCantidad: datos.items.length },
      });
      respuesta.status(201).json(creado);
    } catch (error) {
      if (error instanceof SinStock) {
        throw new ErrorHttp(409, 'SIN_STOCK', error.message);
      }
      throw error;
    }
  });

  rutas.patch('/:id/estado', requiereRol('cooperativa'), async (pedido: RequestAutenticado, respuesta) => {
    if (typeof pedido.params.id !== 'string' || !/^[0-9]+$/.test(pedido.params.id)) {
      throw new ErrorHttp(400, 'PEDIDO_INVALIDO', '"id" debe ser un entero positivo.');
    }
    const id = enteroEnRango(Number(pedido.params.id), 'id', 1, COOPERATIVA_ID_MAXIMO);
    if (!esObjetoPlano(pedido.body) || typeof pedido.body.estado !== 'string') {
      throw new ErrorHttp(400, 'ESTADO_INVALIDO', 'Se requiere el nuevo estado del pedido.');
    }
    const estado = pedido.body.estado;
    if (!['recibido', 'preparado', 'entregado', 'cancelado'].includes(estado)) {
      throw new ErrorHttp(400, 'ESTADO_INVALIDO', 'Estado de pedido inválido.');
    }
    if (pedido.usuario?.cooperativaId == null) {
      throw new ErrorHttp(403, 'PERMISOS_INSUFICIENTES', 'La cooperativa no tiene un identificador asociado.');
    }
    try {
      const cambiado = await cambiarEstadoPedido(
        id,
        pedido.usuario.cooperativaId,
        estado as EstadoPedido,
      );
      await registrarEvento(pedido, {
        accion: 'pedido.cambiarEstado',
        entidad: 'pedido',
        entidadId: id,
        detalle: { nuevoEstado: estado },
      });
      respuesta.json(cambiado);
    } catch (error) {
      if (error instanceof Error && error.message === 'PEDIDO_NO_ENCONTRADO') {
        throw new ErrorHttp(404, 'PEDIDO_NO_ENCONTRADO', 'No existe el pedido solicitado.');
      }
      if (error instanceof Error && error.message === 'PEDIDO_DE_OTRA_COOPERATIVA') {
        throw new ErrorHttp(403, 'PERMISOS_INSUFICIENTES', 'El pedido pertenece a otra cooperativa.');
      }
      if (error instanceof Error && error.message === 'TRANSICION_INVALIDA') {
        throw new ErrorHttp(409, 'TRANSICION_INVALIDA', 'El pedido no puede pasar al estado solicitado.');
      }
      throw error;
    }
  });

  return rutas;
}
