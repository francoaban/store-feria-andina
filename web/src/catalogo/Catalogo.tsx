import { useEffect } from 'react';
import { productoAgregado } from '../carrito/carritoSlice';
import { useAppDispatch, useAppSelector } from '../hooks';
import { cargarProductos, seleccionarProductosDisponibles } from './catalogoSlice';
import { TarjetaProducto } from './TarjetaProducto';
import estilos from './Catalogo.module.css';

interface PropsCatalogo {
  cooperativaId: number;
}

/**
 * Catálogo de una cooperativa: pide la primera página de productos al montarse y
 * muestra una `TarjetaProducto` por cada uno, con su botón para agregar al carrito.
 *
 * Maneja los estados del slice `catalogo`: cargando, error y lista vacía. La carga
 * solo se dispara si todavía no se pidió nada (`estado === 'inicial'`); el cambio de
 * página lo hace `Paginador`.
 */
export function Catalogo({ cooperativaId }: PropsCatalogo) {
  const despachar = useAppDispatch();
  const productos = useAppSelector(seleccionarProductosDisponibles);
  const estado = useAppSelector((raiz) => raiz.catalogo.estado);

  useEffect(() => {
    if (estado === 'inicial') {
      void despachar(cargarProductos({ cooperativaId }));
    }
  }, [despachar, estado, cooperativaId]);

  if (estado === 'inicial' || estado === 'cargando') {
    return <p className={estilos.estado}>Cargando productos…</p>;
  }
  if (estado === 'error') {
    return <p role="alert" className={estilos.estado}>No pudimos cargar el catálogo.</p>;
  }
  if (productos.length === 0) {
    return <p className={estilos.estado}>Por ahora no hay productos en la feria.</p>;
  }

  return (
    <ul className={estilos.grilla}>
      {productos.map((producto) => (
        <li key={producto.id} className={estilos.celda}>
          <TarjetaProducto
            producto={producto}
            acciones={
              <button
                type="button"
                className="boton-principal"
                aria-label={`Agregar ${producto.nombre} al carrito`}
                disabled={producto.stock <= 0}
                onClick={() => despachar(productoAgregado(producto))}
              >
                Agregar al carrito
              </button>
            }
          />
        </li>
      ))}
    </ul>
  );
}
