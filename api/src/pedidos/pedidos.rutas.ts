import { Router } from 'express';
import { ErrorHttp } from '../errores.ts';
import { calcularDescuento, type Descuento } from './descuentos.ts';

const COOPERATIVA_ID_MAXIMO = 2_147_483_647;
const PRODUCTO_ID_MAXIMO = 2_147_483_647;
const CANTIDAD_MAXIMA = 10_000;
const ITEMS_MAXIMO = 100;

/** Item tal como lo recibe la ruta, ya validado. */
export interface ItemPedido {
  productoId: number;
  cantidad: number;
}

export interface LineaPedido extends ItemPedido, Descuento {
  precioUnitario: number;
}

export interface Pedido {
  id: number;
  cooperativaId: number;
  lineas: LineaPedido[];
  total: number;
}

/** El repositorio marca stock insuficiente lanzando este error; la ruta lo mapea a 409. */
export class SinStock extends Error {
  readonly codigo = 'SIN_STOCK';
  readonly productoId: number;
  readonly disponible: number;
  readonly pedido: number;

  constructor(productoId: number, disponible: number, pedido: number) {
    super(
      `Stock insuficiente para el producto ${productoId}: disponible ${disponible}, pedido ${pedido}.`,
    );
    this.name = 'SinStock';
    this.productoId = productoId;
    this.disponible = disponible;
    this.pedido = pedido;
  }
}

export interface DependenciasPedidos {
  crearPedido: (datos: { cooperativaId: number; items: ItemPedido[] }) => Promise<Pedido>;
}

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

  rutas.post('/', async (pedido, respuesta) => {
    const datos = validarCuerpo(pedido.body);
    try {
      const creado = await crearPedido(datos);
      respuesta.status(201).json(creado);
    } catch (error) {
      if (error instanceof SinStock) {
        throw new ErrorHttp(409, 'SIN_STOCK', error.message);
      }
      throw error;
    }
  });

  return rutas;
}

/** Utilidad compartida para armar una línea a partir de un item y el precio del producto. */
export function armarLinea(item: ItemPedido, precioUnitario: number): LineaPedido {
  const descuento = calcularDescuento(item.cantidad, precioUnitario);
  return { ...item, precioUnitario, ...descuento };
}
