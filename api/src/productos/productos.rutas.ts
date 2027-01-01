import { Router, type Request } from 'express';
import { ErrorHttp } from '../errores.ts';
import {
  listarProductos as listarProductosDeLaBase,
  crearProducto,
  actualizarProducto,
  eliminarProducto,
  type DatosProducto,
  type ConsultaProductos,
  type PaginaProductos,
} from './productos.repositorio.ts';
import { requiereRol } from '../autenticacion/autenticacion.ts';
import type { RequestAutenticado } from '../autenticacion/autenticacion.dominio.ts';
import { registrarEvento } from '../auditoria.ts';

export interface DependenciasProductos {
  listarProductos: (consulta: ConsultaProductos) => Promise<PaginaProductos>;
}

export const PAGINA_POR_DEFECTO = 1;
export const PAGINA_MAXIMA = 1_000_000;
export const POR_PAGINA_POR_DEFECTO = 20;
export const POR_PAGINA_MAXIMO = 100;
const COOPERATIVA_ID_MAXIMO = 2_147_483_647;

function validarEnteroPositivo(texto: unknown, nombre: string, maximo?: number): number {
  if (typeof texto !== 'string') {
    throw new ErrorHttp(400, 'QUERY_INVALIDO', `El parámetro "${nombre}" debe aparecer una sola vez.`);
  }
  if (!/^[0-9]+$/.test(texto)) {
    throw new ErrorHttp(400, 'QUERY_INVALIDO', `El parámetro "${nombre}" debe ser un entero mayor o igual a 1.`);
  }
  const valor = Number(texto);
  if (!Number.isSafeInteger(valor) || valor < 1) {
    throw new ErrorHttp(400, 'QUERY_INVALIDO', `El parámetro "${nombre}" debe ser un entero mayor o igual a 1.`);
  }
  if (maximo !== undefined && valor > maximo) {
    throw new ErrorHttp(400, 'QUERY_INVALIDO', `El parámetro "${nombre}" no puede ser mayor que ${maximo}.`);
  }
  return valor;
}

/** Lee un entero positivo del query string o devuelve el default. Lanza `ErrorHttp` si es inválido. */
function enteroPositivo(pedido: Request, nombre: string, defecto: number, maximo?: number): number {
  const texto = pedido.query[nombre];
  if (texto === undefined) return defecto;
  return validarEnteroPositivo(texto, nombre, maximo);
}

/** Las dependencias se pueden reemplazar en los tests para no necesitar una base de datos. */
export function crearRutasProductos(
  { listarProductos }: DependenciasProductos = { listarProductos: listarProductosDeLaBase },
) {
  const rutas = Router();

  rutas.get('/', async (pedido, respuesta) => {
    const cooperativaTexto = pedido.query.cooperativaId;
    if (cooperativaTexto === undefined) {
      throw new ErrorHttp(400, 'QUERY_INVALIDO', 'Falta el parámetro "cooperativaId".');
    }
    const cooperativaId = validarEnteroPositivo(cooperativaTexto, 'cooperativaId', COOPERATIVA_ID_MAXIMO);

    const pagina = enteroPositivo(pedido, 'pagina', PAGINA_POR_DEFECTO, PAGINA_MAXIMA);
    const porPagina = enteroPositivo(pedido, 'porPagina', POR_PAGINA_POR_DEFECTO, POR_PAGINA_MAXIMO);

    respuesta.json(await listarProductos({ cooperativaId, pagina, porPagina }));
  });

  function validarProducto(cuerpo: unknown): DatosProducto {
    if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', 'El cuerpo debe ser un objeto.');
    }
    const datos = cuerpo as Record<string, unknown>;
    if (typeof datos.nombre !== 'string' || datos.nombre.trim().length < 2) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', '"nombre" debe tener al menos 2 caracteres.');
    }
    if (typeof datos.categoria !== 'string' || datos.categoria.trim().length < 2) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', '"categoria" debe tener al menos 2 caracteres.');
    }
    if (typeof datos.precio !== 'number' || !Number.isFinite(datos.precio) || datos.precio < 0) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', '"precio" debe ser un número mayor o igual a 0.');
    }
    if (typeof datos.stock !== 'number' || !Number.isInteger(datos.stock) || datos.stock < 0) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', '"stock" debe ser un entero mayor o igual a 0.');
    }
    return { nombre: datos.nombre.trim(), categoria: datos.categoria.trim(), precio: datos.precio, stock: datos.stock };
  }

  function cooperativaDelUsuario(pedido: RequestAutenticado): number {
    if (pedido.usuario?.cooperativaId == null) {
      throw new ErrorHttp(403, 'PERMISOS_INSUFICIENTES', 'La cooperativa no tiene un identificador asociado.');
    }
    return pedido.usuario.cooperativaId;
  }

  rutas.post('/', requiereRol('cooperativa'), async (pedido: RequestAutenticado, respuesta) => {
    const datos = validarProducto(pedido.body);
    const creado = await crearProducto(cooperativaDelUsuario(pedido), datos);
    await registrarEvento(pedido, {
      accion: 'producto.crear',
      entidad: 'producto',
      entidadId: creado.id,
      detalle: { nombre: datos.nombre, precio: datos.precio, stock: datos.stock },
    });
    respuesta.status(201).json(creado);
  });

  rutas.put('/:id', requiereRol('cooperativa'), async (pedido: RequestAutenticado, respuesta) => {
    const idTexto = pedido.params.id;
    if (typeof idTexto !== 'string' || !/^[0-9]+$/.test(idTexto)) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', '"id" debe ser un entero positivo.');
    }
    const datos = validarProducto(pedido.body);
    const actualizado = await actualizarProducto(cooperativaDelUsuario(pedido), Number(idTexto), datos);
    if (!actualizado) {
      throw new ErrorHttp(404, 'PRODUCTO_NO_ENCONTRADO', 'No existe el producto solicitado.');
    }
    await registrarEvento(pedido, {
      accion: 'producto.editar',
      entidad: 'producto',
      entidadId: actualizado.id,
      detalle: { nombre: datos.nombre, precio: datos.precio, stock: datos.stock },
    });
    respuesta.json(actualizado);
  });

  rutas.delete('/:id', requiereRol('cooperativa'), async (pedido: RequestAutenticado, respuesta) => {
    const idTexto = pedido.params.id;
    if (typeof idTexto !== 'string' || !/^[0-9]+$/.test(idTexto)) {
      throw new ErrorHttp(400, 'PRODUCTO_INVALIDO', '"id" debe ser un entero positivo.');
    }
    const id = Number(idTexto);
    const resultado = await eliminarProducto(cooperativaDelUsuario(pedido), id);
    if (resultado === 'no_encontrado') {
      throw new ErrorHttp(404, 'PRODUCTO_NO_ENCONTRADO', 'No existe el producto solicitado.');
    }
    if (resultado === 'en_uso') {
      throw new ErrorHttp(409, 'PRODUCTO_EN_USO', 'El producto ya fue incluido en pedidos y no puede eliminarse.');
    }
    await registrarEvento(pedido, { accion: 'producto.eliminar', entidad: 'producto', entidadId: id });
    respuesta.status(204).send();
  });

  return rutas;
}
