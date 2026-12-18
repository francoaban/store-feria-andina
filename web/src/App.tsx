import { Carrito } from './carrito/Carrito';
import { Catalogo } from './catalogo/Catalogo';
import { Paginador } from './catalogo/Paginador';
import { Encabezado } from './diseno/Encabezado';
import { PiePagina } from './diseno/PiePagina';
import { Portada } from './diseno/Portada';

const COOPERATIVA_POR_DEFECTO = 1;

export function App() {
  return (
    <>
      <Encabezado />
      <main className="contenido">
        <Portada />
        <div className="tienda">
          <section id="productos" className="catalogo" aria-labelledby="titulo-productos">
            <h2 id="titulo-productos" className="seccion__titulo">
              Productos
            </h2>
            <Catalogo cooperativaId={COOPERATIVA_POR_DEFECTO} />
            <Paginador cooperativaId={COOPERATIVA_POR_DEFECTO} />
          </section>
          <Carrito />
        </div>
      </main>
      <PiePagina />
    </>
  );
}
