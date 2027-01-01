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

interface DatosVentas {
  productos: VentaPorProducto[];
  meses: VentaPorMes[];
}

export function PanelVentas({ usuario }: PropsPanelVentas) {
  const [datos, setDatos] = useState<DatosVentas | null>(null);
  const esCooperativa = usuario?.rol === 'cooperativa';

  useEffect(() => {
    if (!esCooperativa) return;
    let vigente = true;
    void (async () => {
      try {
        const [porProducto, porMes] = await Promise.all([
          fetch('/api/ventas/productos', { credentials: 'include' }),
          fetch('/api/ventas/meses', { credentials: 'include' }),
        ]);
        if (!vigente) return;
        if (!porProducto.ok || !porMes.ok) {
          setDatos(null);
          return;
        }
        const productos = await porProducto.json() as VentaPorProducto[];
        const meses = await porMes.json() as VentaPorMes[];
        if (!vigente) return;
        setDatos({ productos, meses });
      } catch {
        if (vigente) setDatos(null);
      }
    })();
    return () => { vigente = false; };
  }, [esCooperativa]);

  if (!esCooperativa || !datos) return null;
  const { productos, meses } = datos;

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
