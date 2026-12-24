import express, { type RequestHandler } from 'express';
import { manejarErrores, manejarRutaInexistente } from './errores.ts';
import { crearLimitador } from './limitador.ts';
import { crearPedido as crearPedidoEnLaBase } from './pedidos/pedidos.repositorio.ts';
import type { DependenciasPedidos } from './pedidos/pedidos.dominio.ts';
import { crearRutasPedidos } from './pedidos/pedidos.rutas.ts';
import { crearRutasProductos, type DependenciasProductos } from './productos/productos.rutas.ts';
import { encabezadosDeSeguridad } from './seguridad.ts';

export const LIMITE_CUERPO = '100kb';

export interface DependenciasApp extends Partial<DependenciasProductos>, Partial<DependenciasPedidos> {
  /** Permite reemplazar el limitador en los tests que no quieren contar peticiones. */
  limitador?: RequestHandler;
  /**
   * Valor para `app.set('trust proxy', ...)`. En producción se espera un número
   * de saltos conocido (el de proxys propios); nunca `true`, porque permite
   * falsificar `X-Forwarded-For` y saltear el rate-limiter.
   */
  confiarEnProxy?: number | string | false;
}

/** Arma la aplicación sin abrir el puerto, así se puede probar con `app.listen(0)`. */
export function crearApp(dependencias: DependenciasApp = {}) {
  const app = express();

  if (dependencias.confiarEnProxy !== undefined && dependencias.confiarEnProxy !== false) {
    app.set('trust proxy', dependencias.confiarEnProxy);
  }

  app.disable('x-powered-by');
  app.use(encabezadosDeSeguridad);
  app.use(dependencias.limitador ?? crearLimitador());
  app.use(express.json({ limit: LIMITE_CUERPO }));

  app.use(
    '/productos',
    crearRutasProductos(
      dependencias.listarProductos ? { listarProductos: dependencias.listarProductos } : undefined,
    ),
  );

  app.use(
    '/pedidos',
    crearRutasPedidos({ crearPedido: dependencias.crearPedido ?? crearPedidoEnLaBase }),
  );

  app.use(manejarRutaInexistente);
  app.use(manejarErrores);

  return app;
}
