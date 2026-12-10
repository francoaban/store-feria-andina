import { useDispatch, useSelector } from 'react-redux';
import { productoAgregado } from '../carrito/carritoSlice';
import type { Despacho, EstadoRaiz } from '../store';
import { Precio } from './Precio';

const iconosPorCategoria: Record<string, string> = {
  Textiles: '🧶',
  Cerámica: '🏺',
  Alimentos: '🍯',
};

export function iconoDeCategoria(categoria: string): string {
  return iconosPorCategoria[categoria] ?? '🛍️';
}

export function ListaProductos() {
  const productos = useSelector((estado: EstadoRaiz) => estado.catalogo.productos);
  const despachar = useDispatch<Despacho>();

  if (productos.length === 0) {
    return <p className="catalogo__vacio">Por ahora no hay productos en la feria.</p>;
  }

  return (
    <ul className="grilla-productos">
      {productos.map((producto) => (
        <li key={producto.id}>
          <article className="tarjeta-producto">
            <div className="tarjeta-producto__imagen" data-categoria={producto.categoria} aria-hidden="true">
              <span>{iconoDeCategoria(producto.categoria)}</span>
            </div>
            <div className="tarjeta-producto__cuerpo">
              <p className="tarjeta-producto__categoria">{producto.categoria}</p>
              <h3 className="tarjeta-producto__nombre">{producto.nombre}</h3>
              <p className="tarjeta-producto__precio">
                <Precio valor={producto.precio} />
              </p>
              <button
                type="button"
                className="boton-principal"
                aria-label={`Agregar ${producto.nombre} al carrito`}
                onClick={() => despachar(productoAgregado(producto))}
              >
                Agregar al carrito
              </button>
            </div>
          </article>
        </li>
      ))}
    </ul>
  );
}
