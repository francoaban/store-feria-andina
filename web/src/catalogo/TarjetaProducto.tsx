import type { Producto } from '../types';
import { Precio } from './Precio';
import estilos from './TarjetaProducto.module.css';

interface PropsTarjetaProducto {
  producto: Producto;
}

function textoStock(stock: number): string {
  return `Stock disponible: ${stock} ${stock === 1 ? 'unidad' : 'unidades'}`;
}

export function TarjetaProducto({ producto }: PropsTarjetaProducto) {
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
    </article>
  );
}
