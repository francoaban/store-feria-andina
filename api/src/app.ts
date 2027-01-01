import express, { type RequestHandler } from 'express';
import { correlacionarPedido } from './correlacion.ts';
import { manejarErrores, manejarRutaInexistente } from './errores.ts';
import { crearLimitador } from './limitador.ts';
import { crearPedido as crearPedidoEnLaBase } from './pedidos/pedidos.repositorio.ts';
import type { DependenciasPedidos } from './pedidos/pedidos.dominio.ts';
import { crearRutasPedidos } from './pedidos/pedidos.rutas.ts';
import { crearRutasProductos, type DependenciasProductos } from './productos/productos.rutas.ts';
import { encabezadosDeSeguridad } from './seguridad.ts';
import { crearRutasAutenticacion } from './autenticacion/autenticacion.rutas.ts';
import { cargarUsuarioSesion } from './autenticacion/autenticacion.ts';
import type { ControladorIntentos } from './autenticacion/intentos-login.ts';
import { crearRutasVentas } from './ventas/ventas.rutas.ts';

export const LIMITE_CUERPO = '100kb';

export interface DependenciasApp extends Partial<DependenciasProductos>, Partial<DependenciasPedidos> {
  /** Permite reemplazar el limitador en los tests que no quieren contar peticiones. */
  limitador?: RequestHandler;
  /**
   * Middleware que carga la sesión en `pedido.usuario`. En tests se puede
   * pasar uno que fije un usuario sin pegarle a la base.
   */
  cargarSesion?: RequestHandler;
  /**
   * Valor para `app.set('trust proxy', ...)`. En producción se espera un número
   * de saltos conocido (el de proxys propios); nunca `true`, porque permite
   * falsificar `X-Forwarded-For` y saltear el rate-limiter.
   */
  confiarEnProxy?: number | string | false;
  esProduccion?: boolean;
  /** Controlador de bloqueo progresivo de /auth/login; los tests lo mockean con un reloj. */
  controladorIntentos?: ControladorIntentos;
}

/** Arma la aplicación sin abrir el puerto, así se puede probar con `app.listen(0)`. */
export function crearApp(dependencias: DependenciasApp = {}) {
  const app = express();

  if (dependencias.confiarEnProxy !== undefined && dependencias.confiarEnProxy !== false) {
    app.set('trust proxy', dependencias.confiarEnProxy);
  }

  app.disable('x-powered-by');
  // Primero: correlación. Todo lo que venga después (logs, errores, rate
  // limiter) se ejecuta dentro del contexto con requestId.
  app.use(correlacionarPedido);
  app.use(encabezadosDeSeguridad);
  app.use(dependencias.limitador ?? crearLimitador());
  app.use(express.json({ limit: LIMITE_CUERPO }));
  app.use(dependencias.cargarSesion ?? cargarUsuarioSesion);

  app.use(
    '/auth',
    crearRutasAutenticacion(
      dependencias.esProduccion ?? false,
      dependencias.controladorIntentos ? { controladorIntentos: dependencias.controladorIntentos } : undefined,
    ),
  );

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
  app.use('/ventas', crearRutasVentas());

  app.use(manejarRutaInexistente);
  app.use(manejarErrores);

  return app;
}
