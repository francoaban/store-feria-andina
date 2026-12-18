import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '../hooks';
import { cargarProductos } from './catalogoSlice';
import { TarjetaProducto } from './TarjetaProducto';
import estilos from './Catalogo.module.css';

interface PropsCatalogo {
  cooperativaId: number;
}

export function Catalogo({ cooperativaId }: PropsCatalogo) {
  const despachar = useAppDispatch();
  const productos = useAppSelector((raiz) => raiz.catalogo.productos);
  const estado = useAppSelector((raiz) => raiz.catalogo.estado);

  useEffect(() => {
    void despachar(cargarProductos({ cooperativaId }));
  }, [despachar, cooperativaId]);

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
          <TarjetaProducto producto={producto} />
        </li>
      ))}
    </ul>
  );
}
