import { cargarProductos } from './catalogoSlice';
import { useAppDispatch, useAppSelector } from '../hooks';

interface PropsPaginador {
  cooperativaId: number;
}

export function Paginador({ cooperativaId }: PropsPaginador) {
  const despachar = useAppDispatch();
  const pagina = useAppSelector((raiz) => raiz.catalogo.pagina);
  const porPagina = useAppSelector((raiz) => raiz.catalogo.porPagina);
  const total = useAppSelector((raiz) => raiz.catalogo.total);
  const estado = useAppSelector((raiz) => raiz.catalogo.estado);

  const totalPaginas = Math.max(1, Math.ceil(total / porPagina));
  const puedeAnterior = pagina > 1 && estado !== 'cargando';
  const puedeSiguiente = pagina < totalPaginas && estado !== 'cargando';

  if (total === 0) return null;

  function irA(nuevaPagina: number) {
    void despachar(cargarProductos({ cooperativaId, pagina: nuevaPagina, porPagina }));
  }

  return (
    <nav className="paginador" aria-label="Paginación de productos">
      <button
        type="button"
        className="boton-secundario"
        onClick={() => irA(pagina - 1)}
        disabled={!puedeAnterior}
      >
        ← Anterior
      </button>
      <span className="paginador__estado" aria-live="polite">
        Página {pagina} de {totalPaginas} · {total} productos
      </span>
      <button
        type="button"
        className="boton-secundario"
        onClick={() => irA(pagina + 1)}
        disabled={!puedeSiguiente}
      >
        Siguiente →
      </button>
    </nav>
  );
}
