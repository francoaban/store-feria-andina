import express from 'express';
import { manejarErrores, manejarRutaInexistente } from './errores.ts';
import { crearRutasProductos, type DependenciasProductos } from './productos/productos.rutas.ts';
import { encabezadosDeSeguridad } from './seguridad.ts';

export const LIMITE_CUERPO = '100kb';

export type DependenciasApp = Partial<DependenciasProductos>;

/** Arma la aplicación sin abrir el puerto, así se puede probar con `app.listen(0)`. */
export function crearApp(dependencias: DependenciasApp = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(encabezadosDeSeguridad);
  app.use(express.json({ limit: LIMITE_CUERPO }));

  app.use(
    '/productos',
    crearRutasProductos(
      dependencias.listarProductos ? { listarProductos: dependencias.listarProductos } : undefined,
    ),
  );

  app.use(manejarRutaInexistente);
  app.use(manejarErrores);

  return app;
}
