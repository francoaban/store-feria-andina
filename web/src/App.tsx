import { useEffect } from 'react';
import { Carrito } from './carrito/Carrito';
import { cargarProductos } from './catalogo/catalogoSlice';
import { ListaProductos } from './catalogo/ListaProductos';
import { Paginador } from './catalogo/Paginador';
import { Encabezado } from './diseno/Encabezado';
import { PiePagina } from './diseno/PiePagina';
import { Portada } from './diseno/Portada';
import { useAppDispatch, useAppSelector } from './hooks';

const COOPERATIVA_POR_DEFECTO = 1;
const POR_PAGINA = 8;

export function App() {
  const despachar = useAppDispatch();
  const estado = useAppSelector((raiz) => raiz.catalogo.estado);

  useEffect(() => {
    if (estado === 'inicial') {
      void despachar(cargarProductos({ cooperativaId: COOPERATIVA_POR_DEFECTO, porPagina: POR_PAGINA }));
    }
  }, [despachar, estado]);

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
            {estado === 'cargando' || estado === 'inicial' ? (
              <p className="catalogo__vacio">Cargando productos…</p>
            ) : estado === 'error' ? (
              <p role="alert" className="catalogo__vacio">No pudimos cargar el catálogo.</p>
            ) : (
              <>
                <ListaProductos />
                <Paginador cooperativaId={COOPERATIVA_POR_DEFECTO} />
              </>
            )}
          </section>
          <Carrito />
        </div>
      </main>
      <PiePagina />
    </>
  );
}
