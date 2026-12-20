import { Router, type Request } from 'express';
import { ErrorHttp } from '../errores.ts';
import {
  listarProductos as listarProductosDeLaBase,
  type ConsultaProductos,
  type PaginaProductos,
} from './productos.repositorio.ts';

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

  return rutas;
}
