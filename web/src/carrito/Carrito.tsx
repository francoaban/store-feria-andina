import type { Producto } from '../catalogo/catalogoSlice';
import { Precio } from '../catalogo/Precio';
import { calcularTotal } from './calcularTotal';

interface CarritoProps {
  productos: Producto[];
  cantidades: Record<number, number>;
  onCambiarCantidad: (id: number, cambio: number) => void;
}

export function Carrito({
  productos,
  cantidades,
  onCambiarCantidad,
}: CarritoProps) {
  const items = productos
    .map((producto) => ({
      producto,
      cantidad: cantidades[producto.id] ?? 0,
    }))
    .filter((item) => item.cantidad > 0);

  const total = calcularTotal(
    items.map(({ producto, cantidad }) => ({
      precio: producto.precio,
      cantidad,
    })),
  );
  const cantidadTotal = items.reduce(
    (acumulado, item) => acumulado + item.cantidad,
    0,
  );

  return (
    <aside className="cart-panel" id="carrito" aria-labelledby="carrito-titulo">
      <div className="cart-heading">
        <div className="cart-icon" aria-hidden="true">
          🧺
        </div>
        <div>
          <h2 id="carrito-titulo">Tu bolsa</h2>
          <p>
            {cantidadTotal === 1
              ? '1 producto seleccionado'
              : `${cantidadTotal} productos seleccionados`}
          </p>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="cart-empty">
          <span className="empty-bag" aria-hidden="true">
            🧺
          </span>
          <p>Tu bolsa está esperando algo especial.</p>
          <a href="#productos">Descubrir productos</a>
        </div>
      ) : (
        <ul className="cart-items">
          {items.map(({ producto, cantidad }) => (
            <li className="cart-item" key={producto.id}>
              <span className="cart-item-art" aria-hidden="true">
                {producto.categoria === 'Textiles'
                  ? '🧶'
                  : producto.categoria === 'Cerámica'
                    ? '🏺'
                    : '🍯'}
              </span>
              <div className="cart-item-info">
                <strong>{producto.nombre}</strong>
                <Precio valor={producto.precio * cantidad} />
                <div className="quantity-control" aria-label={`Cantidad de ${producto.nombre}`}>
                  <button
                    type="button"
                    aria-label={`Quitar una unidad de ${producto.nombre}`}
                    onClick={() => onCambiarCantidad(producto.id, -1)}
                  >
                    −
                  </button>
                  <output aria-label={`Unidades de ${producto.nombre}`}>
                    {cantidad}
                  </output>
                  <button
                    type="button"
                    aria-label={`Agregar una unidad de ${producto.nombre}`}
                    onClick={() => onCambiarCantidad(producto.id, 1)}
                  >
                    +
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="cart-summary" aria-live="polite">
        <div className="summary-row">
          <span>Subtotal</span>
          <Precio valor={total} />
        </div>
        <p>Envío calculado al coordinar tu pedido.</p>
        <div className="summary-total">
          <span>Total</span>
          <Precio valor={total} />
        </div>
        <a className="button button-checkout" href="#productos">
          Seguir explorando <span aria-hidden="true">↗</span>
        </a>
      </div>

      <p className="cart-footnote">
        <span aria-hidden="true">♡</span> Compra local, impacto real.
      </p>
    </aside>
  );
}
