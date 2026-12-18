import type { ReactNode } from 'react';
import type { Producto } from '../types';
import { Precio } from './Precio';
import estilos from './TarjetaProducto.module.css';

interface PropsTarjetaProducto {
  producto: Producto;
  /** Contenido opcional debajo del stock, por ejemplo el botón para agregar al carrito. */
  acciones?: ReactNode;
}

function textoStock(stock: number): string {
  return `Stock disponible: ${stock} ${stock === 1 ? 'unidad' : 'unidades'}`;
}

/**
 * Tarjeta de un producto del catálogo.
 *
 * Muestra el nombre, el precio en pesos y el stock. Con `stock <= 0` el stock se
 * reemplaza por «Sin stock» y el precio pierde el énfasis. No lee el store: recibe
 * el producto por props, así se prueba sin Redux.
 */
export function TarjetaProducto({ producto, acciones }: PropsTarjetaProducto) {
  const sinStock = producto.stock <= 0;

  return (
    <article className={estilos.tarjeta}>
      <h3 className={estilos.nombre}>{producto.nombre}</h3>
      <p className={sinStock ? estilos.precio : `${estilos.precio} ${estilos.precioDestacado}`}>
        <Precio valor={producto.precio} />
      </p>
      <p className={sinStock ? estilos.sinStock : estilos.stock}>
        {sinStock ? 'Sin stock' : textoStock(producto.stock)}
      </p>
      {acciones}
    </article>
  );
}
