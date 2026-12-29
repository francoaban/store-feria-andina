import { crearApp } from './app.ts';
import { leerConfiguracion } from './config.ts';
import { pool } from './db.ts';
import { registrar } from './registro.ts';

const { puerto, confiarEnProxy, esProduccion } = leerConfiguracion();
const servidor = crearApp({ confiarEnProxy, esProduccion }).listen(puerto, () => {
  registrar('info', `API de Feria Andina en http://localhost:${puerto}`);
});

function cerrar(senal: string) {
  registrar('info', `Recibí ${senal}, cerrando la API`);
  servidor.close(() => {
    pool.end().finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => cerrar('SIGTERM'));
process.on('SIGINT', () => cerrar('SIGINT'));
