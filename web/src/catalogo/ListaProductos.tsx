import type { Producto } from './catalogoSlice';
import { Precio } from './Precio';

interface ListaProductosProps {
  productos: Producto[];
  cantidades: Record<number, number>;
  onCambiarCantidad: (id: number, cambio: number) => void;
}

const iconosCategoria: Record<string, string> = {
  Textiles: '🧶',
  Cerámica: '🏺',
  Alimentos: '🍯',
};

const descripcionesCategoria: Record<string, string> = {
  Textiles: 'Tejido artesanal, abrigo con historia.',
  Cerámica: 'Piezas nobles hechas a mano.',
  Alimentos: 'Dulzura regional para compartir.',
};

export function ListaProductos({
  productos,
  cantidades,
  onCambiarCantidad,
}: ListaProductosProps) {
  return (
    <section className="products-section" id="productos" aria-labelledby="productos-titulo">
      <div className="section-heading">
        <div>
          <p className="eyebrow">SELECCIÓN DE TEMPORADA</p>
          <h2 id="productos-titulo">Del productor a tu hogar</h2>
        </div>
        <p className="section-intro">
          Cada compra celebra el trabajo y la cultura de nuestra región.
        </p>
      </div>

      <div className="product-grid">
        {productos.map((producto, indice) => (
          <article className="product-card" key={producto.id}>
            <div className={`product-art product-art-${indice % 3}`}>
              <span className="product-category">{producto.categoria}</span>
              <span className="product-emoji" aria-hidden="true">
                {iconosCategoria[producto.categoria] ?? '✳'}
              </span>
              <span className="product-art-caption" aria-hidden="true">
                FERIA ANDINA
              </span>
            </div>
            <div className="product-details">
              <div>
                <h3>{producto.nombre}</h3>
                <p className="product-description">
                  {descripcionesCategoria[producto.categoria] ??
                    'Una pieza especial de nuestra tierra.'}
                </p>
              </div>
              <div className="product-buy-row">
                <Precio valor={producto.precio} />
                <button
                  className="add-button"
                  type="button"
                  aria-label={`Agregar ${producto.nombre} al carrito`}
                  onClick={() => onCambiarCantidad(producto.id, 1)}
                >
                  {cantidades[producto.id] ? (
                    <>
                      Agregado <span aria-hidden="true">✓</span>
                    </>
                  ) : (
                    <>
                      Agregar <span aria-hidden="true">+</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
