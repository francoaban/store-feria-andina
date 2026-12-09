import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Carrito } from './carrito/Carrito';
import { ListaProductos } from './catalogo/ListaProductos';
import type { EstadoRaiz } from './store';
import './styles.css';

export function App() {
  const productos = useSelector((estado: EstadoRaiz) => estado.catalogo.productos);
  const [cantidades, setCantidades] = useState<Record<number, number>>({});

  const cantidadTotal = Object.values(cantidades).reduce(
    (acumulado, cantidad) => acumulado + cantidad,
    0,
  );

  function cambiarCantidad(id: number, cambio: number) {
    setCantidades((actuales) => ({
      ...actuales,
      [id]: Math.max(0, (actuales[id] ?? 0) + cambio),
    }));
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Feria Andina, inicio">
          <span className="brand-mark" aria-hidden="true">
            FA
          </span>
          <span>
            FERIA <strong>ANDINA</strong>
          </span>
        </a>
        <nav className="main-nav" aria-label="Navegación principal">
          <a href="#productos">Productos</a>
          <a
            className="nav-cart"
            href="#carrito"
            aria-label={`Ver bolsa, ${cantidadTotal} ${
              cantidadTotal === 1 ? 'unidad' : 'unidades'
            }`}
          >
            <span aria-hidden="true">Bolsa</span>
            <span className="cart-count" aria-hidden="true">
              {cantidadTotal}
            </span>
          </a>
        </nav>
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-titulo">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-dot" aria-hidden="true" />
              MERCADO DE PRODUCTORES
            </p>
            <h1 id="hero-titulo">
              Sabores y oficios
              <br />
              de nuestra <em>tierra.</em>
            </h1>
            <p className="hero-description">
              Encontrá piezas únicas y productos de pequeños productores
              andinos, hechos con dedicación y tradición.
            </p>
            <a className="button button-primary hero-button" href="#productos">
              Explorar productos <span aria-hidden="true">↘</span>
            </a>
            <div className="hero-note">
              <span className="note-icon" aria-hidden="true">
                ✳
              </span>
              <span>Directo de quienes lo hacen, a tu hogar.</span>
            </div>
          </div>

          <div
            className="hero-art"
            role="img"
            aria-label="Ilustración de montañas andinas"
          >
            <div className="sun" />
            <div className="mountain mountain-back" />
            <div className="mountain mountain-front" />
            <div className="hero-art-label">
              <span className="label-star" aria-hidden="true">
                ✳
              </span>
              <span>
                <strong>Hecho en los Andes</strong>
                <small>Con historia y corazón</small>
              </span>
            </div>
            <span className="art-sparkle sparkle-one" aria-hidden="true">
              ✳
            </span>
            <span className="art-sparkle sparkle-two" aria-hidden="true">
              ·
            </span>
          </div>
        </section>

        <div className="shop-layout">
          <ListaProductos
            productos={productos}
            cantidades={cantidades}
            onCambiarCantidad={cambiarCantidad}
          />
          <Carrito
            productos={productos}
            cantidades={cantidades}
            onCambiarCantidad={cambiarCantidad}
          />
        </div>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#" aria-label="Feria Andina, inicio">
          <span className="brand-mark" aria-hidden="true">
            FA
          </span>
          <span>
            FERIA <strong>ANDINA</strong>
          </span>
        </a>
        <p>Un mercado con raíces, hecho para compartir.</p>
      </footer>
    </div>
  );
}
