import { Router } from 'express';
import { listarProductos as listarProductosDeLaBase, type ProductoDto } from './productos.repositorio.ts';

export interface DependenciasProductos {
  listarProductos: () => Promise<ProductoDto[]>;
}

/** Las dependencias se pueden reemplazar en los tests para no necesitar una base de datos. */
export function crearRutasProductos(
  { listarProductos }: DependenciasProductos = { listarProductos: listarProductosDeLaBase },
) {
  const rutas = Router();

  rutas.get('/', async (_pedido, respuesta) => {
    respuesta.json(await listarProductos());
  });

  return rutas;
}
