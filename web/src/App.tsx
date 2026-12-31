import { Carrito } from './carrito/Carrito';
import { Catalogo } from './catalogo/Catalogo';
import { Paginador } from './catalogo/Paginador';
import { Encabezado } from './diseno/Encabezado';
import { PiePagina } from './diseno/PiePagina';
import { Portada } from './diseno/Portada';
import { InicioSesion } from './autenticacion/InicioSesion';
import { PanelVentas } from './ventas/PanelVentas';
import { useState } from 'react';
import type { UsuarioSesion } from './autenticacion/InicioSesion';
import { AdminProductos } from './productos/AdminProductos';

const COOPERATIVA_POR_DEFECTO = 1;

export function App() {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);

  return (
    <>
      <Encabezado />
      <div className="contenido contenido-sesion">
        <InicioSesion onUsuarioCambiado={setUsuario} />
        {usuario?.rol === 'cooperativa' && (
          <>
            <AdminProductos cooperativaId={usuario.cooperativaId ?? 1} />
            <PanelVentas usuario={usuario} />
          </>
        )}
      </div>
      <main className="contenido">
        <Portada />
        <div className="tienda">
          <section id="productos" className="catalogo" aria-labelledby="titulo-productos">
            <h2 id="titulo-productos" className="seccion__titulo">
              Productos
            </h2>
            <Catalogo cooperativaId={COOPERATIVA_POR_DEFECTO} />
            <Paginador cooperativaId={COOPERATIVA_POR_DEFECTO} />
          </section>
          <Carrito usuario={usuario} cooperativaId={COOPERATIVA_POR_DEFECTO} />
        </div>
      </main>
      <PiePagina />
    </>
  );
}
