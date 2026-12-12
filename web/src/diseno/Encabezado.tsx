import { useSelector } from 'react-redux';
import { seleccionarCantidadArticulos } from '../carrito/carritoSlice';

export function Encabezado() {
  const cantidadArticulos = useSelector(seleccionarCantidadArticulos);

  return (
    <header className="encabezado">
      <div className="encabezado__contenido">
        <a href="#inicio" className="marca">
          <span className="marca__simbolo" aria-hidden="true">
            ◆
          </span>
          Feria Andina
        </a>
        <nav aria-label="Principal">
          <ul className="navegacion">
            <li>
              <a href="#productos">Productos</a>
            </li>
            <li>
              <a href="#carrito" className="enlace-carrito">
                Carrito
                <span className="insignia" aria-label={`${cantidadArticulos} artículos`}>
                  {cantidadArticulos}
                </span>
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <div className="guarda" aria-hidden="true" />
    </header>
  );
}
