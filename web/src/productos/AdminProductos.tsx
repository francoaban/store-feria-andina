import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { Producto } from '../types';

interface PropsAdminProductos {
  cooperativaId: number;
}

interface FormularioProducto {
  nombre: string;
  categoria: string;
  precio: string;
  stock: string;
}

const formularioInicial: FormularioProducto = {
  nombre: '',
  categoria: '',
  precio: '0',
  stock: '0',
};

export function AdminProductos({ cooperativaId }: PropsAdminProductos) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [formulario, setFormulario] = useState(formularioInicial);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [mensaje, setMensaje] = useState('');

  const pedirProductos = useCallback(async (signal?: AbortSignal) => {
    const respuesta = await fetch(
      `/api/productos?cooperativaId=${cooperativaId}&pagina=1&porPagina=100`,
      { credentials: 'include', signal },
    );
    if (!respuesta.ok) return { ok: false as const };
    const pagina = await respuesta.json() as { items: Producto[] };
    return { ok: true as const, items: pagina.items };
  }, [cooperativaId]);

  const cargar = useCallback(async () => {
    const resultado = await pedirProductos();
    if (!resultado.ok) {
      setMensaje('No pudimos cargar los productos.');
      return;
    }
    setProductos(resultado.items);
  }, [pedirProductos]);

  useEffect(() => {
    const controlador = new AbortController();
    void (async () => {
      try {
        const resultado = await pedirProductos(controlador.signal);
        if (controlador.signal.aborted) return;
        if (!resultado.ok) {
          setMensaje('No pudimos cargar los productos.');
          return;
        }
        setProductos(resultado.items);
      } catch (error) {
        if ((error as { name?: string }).name !== 'AbortError') {
          setMensaje('No pudimos cargar los productos.');
        }
      }
    })();
    return () => controlador.abort();
  }, [pedirProductos]);

  function editar(producto: Producto) {
    setEditandoId(producto.id);
    setFormulario({
      nombre: producto.nombre,
      categoria: producto.categoria,
      precio: String(producto.precio),
      stock: String(producto.stock),
    });
  }

  function limpiar() {
    setEditandoId(null);
    setFormulario(formularioInicial);
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensaje('');
    const datos = {
      nombre: formulario.nombre,
      categoria: formulario.categoria,
      precio: Number(formulario.precio),
      stock: Number(formulario.stock),
    };
    const respuesta = await fetch(
      editandoId == null ? '/api/productos' : `/api/productos/${editandoId}`,
      {
        method: editandoId == null ? 'POST' : 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      },
    );
    if (!respuesta.ok) {
      const error = await respuesta.json() as { error?: { mensaje: string } };
      setMensaje(error.error?.mensaje ?? 'No pudimos guardar el producto.');
      return;
    }
    limpiar();
    await cargar();
  }

  async function eliminar(id: number) {
    const respuesta = await fetch(`/api/productos/${id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!respuesta.ok) {
      const error = await respuesta.json() as { error?: { mensaje: string } };
      setMensaje(error.error?.mensaje ?? 'No pudimos eliminar el producto.');
      return;
    }
    await cargar();
  }

  return (
    <section aria-labelledby="titulo-admin-productos">
      <h2 id="titulo-admin-productos">Administrar productos</h2>
      <form onSubmit={(evento) => void guardar(evento)}>
        <label>
          Nombre
          <input value={formulario.nombre} onChange={(evento) => setFormulario({ ...formulario, nombre: evento.target.value })} required />
        </label>
        <label>
          Categoría
          <input value={formulario.categoria} onChange={(evento) => setFormulario({ ...formulario, categoria: evento.target.value })} required />
        </label>
        <label>
          Precio
          <input type="number" min="0" step="0.01" value={formulario.precio} onChange={(evento) => setFormulario({ ...formulario, precio: evento.target.value })} required />
        </label>
        <label>
          Stock
          <input type="number" min="0" step="1" value={formulario.stock} onChange={(evento) => setFormulario({ ...formulario, stock: evento.target.value })} required />
        </label>
        <button type="submit">{editandoId == null ? 'Crear producto' : 'Guardar cambios'}</button>
        {editandoId != null && <button type="button" onClick={limpiar}>Cancelar</button>}
      </form>
      {mensaje && <p role="alert">{mensaje}</p>}
      <table>
        <thead><tr><th>Producto</th><th>Categoría</th><th>Precio</th><th>Stock</th><th>Acciones</th></tr></thead>
        <tbody>
          {productos.map((producto) => (
            <tr key={producto.id}>
              <td>{producto.nombre}</td>
              <td>{producto.categoria}</td>
              <td>{producto.precio}</td>
              <td>{producto.stock}</td>
              <td>
                <button type="button" onClick={() => editar(producto)}>Editar</button>
                <button type="button" onClick={() => void eliminar(producto.id)}>Eliminar</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
