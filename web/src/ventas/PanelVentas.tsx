import { useEffect, useState } from 'react';
import type { UsuarioSesion } from '../autenticacion/InicioSesion';

interface VentaPorProducto {
  productoId: number;
  nombre: string;
  cantidad: number;
  total: number;
}

interface VentaPorMes {
  mes: string;
  cantidad: number;
  total: number;
}

interface PropsPanelVentas {
  usuario: UsuarioSesion | null;
}

export function PanelVentas({ usuario }: PropsPanelVentas) {
  const [productos, setProductos] = useState<VentaPorProducto[]>([]);
  const [meses, setMeses] = useState<VentaPorMes[]>([]);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (usuario?.rol !== 'cooperativa') {
      setVisible(false);
      return;
    }
    void Promise.all([
      fetch('/api/ventas/productos', { credentials: 'include' }),
      fetch('/api/ventas/meses', { credentials: 'include' }),
    ]).then(async ([porProducto, porMes]) => {
      if (!porProducto.ok || !porMes.ok) {
        setVisible(false);
        return;
      }
      setProductos(await porProducto.json() as VentaPorProducto[]);
      setMeses(await porMes.json() as VentaPorMes[]);
      setVisible(true);
    }).catch(() => setVisible(false));
  }, [usuario]);

  if (!visible) return null;

  return (
    <section aria-labelledby="titulo-ventas">
      <h2 id="titulo-ventas">Ventas</h2>
      <h3>Por producto</h3>
      <table>
        <thead><tr><th>Producto</th><th>Cantidad</th><th>Total</th></tr></thead>
        <tbody>
          {productos.map((venta) => (
            <tr key={venta.productoId}>
              <td>{venta.nombre}</td><td>{venta.cantidad}</td><td>{venta.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Por mes</h3>
      <table>
        <thead><tr><th>Mes</th><th>Cantidad</th><th>Total</th></tr></thead>
        <tbody>
          {meses.map((venta) => (
            <tr key={venta.mes}>
              <td>{venta.mes}</td><td>{venta.cantidad}</td><td>{venta.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
