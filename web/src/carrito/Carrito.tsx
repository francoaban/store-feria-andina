import { useDispatch, useSelector } from 'react-redux';
import { useState } from 'react';
import { Precio } from '../catalogo/Precio';
import type { Despacho } from '../store';
import type { UsuarioSesion } from '../autenticacion/InicioSesion';
import {
  cantidadAumentada,
  cantidadDisminuida,
  carritoVaciado,
  productoQuitado,
  seleccionarCantidadArticulos,
  seleccionarLineas,
  seleccionarTotal,
} from './carritoSlice';

interface PropsCarrito {
  /** Usuario de sesión. `null` o `undefined` = sin sesión. */
  usuario?: UsuarioSesion | null;
  /** Cooperativa a la que se le dirige el pedido. */
  cooperativaId: number;
}

export function Carrito({ usuario, cooperativaId }: PropsCarrito) {
  const [confirmacion, setConfirmacion] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const lineas = useSelector(seleccionarLineas);
  const cantidadArticulos = useSelector(seleccionarCantidadArticulos);
  const total = useSelector(seleccionarTotal);
  const despachar = useDispatch<Despacho>();

  const puedeConfirmar = usuario?.rol === 'comprador';

  async function confirmarPedido() {
    setConfirmacion('');
    setConfirmando(true);
    try {
      const respuesta = await fetch('/api/pedidos', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cooperativaId,
          items: lineas.map((linea) => ({
            productoId: linea.productoId,
            cantidad: linea.cantidad,
          })),
        }),
      });
      const cuerpo = (await respuesta.json().catch(() => null)) as
        | { error?: { codigo?: string; mensaje: string }; id?: number }
        | null;
      if (!respuesta.ok) {
        // 401 y 403 son los dos modos en que la API rechaza al que no es comprador:
        // ofrecemos un mensaje accionable en vez del genérico del backend.
        if (respuesta.status === 401 || respuesta.status === 403) {
          setConfirmacion('Tu sesión no es válida. Iniciá sesión como comprador para confirmar el pedido.');
          return;
        }
        setConfirmacion(cuerpo?.error?.mensaje ?? 'No pudimos confirmar el pedido.');
        return;
      }
      despachar(carritoVaciado());
      setConfirmacion(`Pedido ${cuerpo?.id ?? ''} confirmado.`);
    } catch {
      setConfirmacion('No pudimos confirmar el pedido.');
    } finally {
      setConfirmando(false);
    }
  }

  return (
    <aside id="carrito" className="carrito" aria-labelledby="titulo-carrito">
      <h2 id="titulo-carrito" className="carrito__titulo">
        Tu carrito
      </h2>

      {lineas.length === 0 ? (
        <p className="carrito__vacio">El carrito está vacío. Sumá algo rico o abrigado.</p>
      ) : (
        <ul className="carrito__lineas">
          {lineas.map((linea) => (
            <li key={linea.productoId} className="linea-carrito">
              <div className="linea-carrito__datos">
                <span className="linea-carrito__nombre">{linea.nombre}</span>
                <Precio valor={linea.precio * linea.cantidad} />
              </div>
              <div className="linea-carrito__controles">
                <button
                  type="button"
                  className="boton-icono"
                  aria-label={`Quitar una unidad de ${linea.nombre}`}
                  onClick={() => despachar(cantidadDisminuida(linea.productoId))}
                >
                  −
                </button>
                <span className="linea-carrito__cantidad" aria-label="Cantidad">
                  {linea.cantidad}
                </span>
                <button
                  type="button"
                  className="boton-icono"
                  aria-label={`Agregar una unidad de ${linea.nombre}`}
                  disabled={linea.cantidad >= linea.stockMaximo}
                  onClick={() => despachar(cantidadAumentada(linea.productoId))}
                >
                  +
                </button>
                <button
                  type="button"
                  className="boton-texto"
                  onClick={() => despachar(productoQuitado(linea.productoId))}
                >
                  Quitar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="carrito__resumen">
        <span>
          Total ({cantidadArticulos} {cantidadArticulos === 1 ? 'artículo' : 'artículos'})
        </span>
        <strong className="carrito__total" aria-live="polite">
          <Precio valor={total} />
        </strong>
      </div>

      {lineas.length > 0 && (
        <>
          {!puedeConfirmar && (
            <p className="carrito__aviso-sesion" role="status">
              Iniciá sesión como comprador para confirmar tu pedido.
            </p>
          )}
          <button
            type="button"
            className="boton-principal"
            disabled={confirmando || !puedeConfirmar}
            onClick={() => void confirmarPedido()}
          >
            {confirmando ? 'Confirmando…' : 'Confirmar pedido'}
          </button>
          <button
            type="button"
            className="boton-texto carrito__vaciar"
            onClick={() => despachar(carritoVaciado())}
          >
            Vaciar carrito
          </button>
        </>
      )}
      {confirmacion && <p role="status">{confirmacion}</p>}
    </aside>
  );
}
