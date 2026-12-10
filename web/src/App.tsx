import { Carrito } from './carrito/Carrito';
import { ListaProductos } from './catalogo/ListaProductos';
import { Encabezado } from './diseno/Encabezado';
import { PiePagina } from './diseno/PiePagina';
import { Portada } from './diseno/Portada';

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
            <ListaProductos />
          </section>
          <Carrito />
        </div>
      </main>
      <PiePagina />
    </>
  );
}
