import { useEffect, useState, type FormEvent } from 'react';

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  rol: 'cooperativa' | 'comprador';
  cooperativaId: number | null;
}

interface PropsInicioSesion {
  onUsuarioCambiado?: (usuario: UsuarioSesion | null) => void;
}

export function InicioSesion({ onUsuarioCambiado }: PropsInicioSesion = {}) {
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mensaje, setMensaje] = useState('');

  useEffect(() => {
    void fetch('/api/auth/me', { credentials: 'include' })
      .then((respuesta) => respuesta.ok ? respuesta.json() : null)
      .then((cuerpo: { usuario: UsuarioSesion } | null) => {
        const usuarioActual = cuerpo?.usuario ?? null;
        setUsuario(usuarioActual);
        onUsuarioCambiado?.(usuarioActual);
      })
      .catch(() => {
        setUsuario(null);
        onUsuarioCambiado?.(null);
      });
  }, [onUsuarioCambiado]);

  async function iniciarSesion(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setMensaje('');
    const respuesta = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!respuesta.ok) {
      setMensaje('Email o contraseña incorrectos.');
      return;
    }
    const cuerpo = await respuesta.json() as { usuario: UsuarioSesion };
    setUsuario(cuerpo.usuario);
    onUsuarioCambiado?.(cuerpo.usuario);
    setPassword('');
  }

  async function cerrarSesion() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    setUsuario(null);
    onUsuarioCambiado?.(null);
  }

  if (usuario) {
    return (
      <div>
        <span>{usuario.nombre} · {usuario.rol}</span>
        <button type="button" onClick={() => void cerrarSesion()}>Cerrar sesión</button>
      </div>
    );
  }

  return (
    <form onSubmit={(evento) => void iniciarSesion(evento)}>
      <label>
        Email
        <input type="email" value={email} onChange={(evento) => setEmail(evento.target.value)} required />
      </label>
      <label>
        Contraseña
        <input type="password" value={password} onChange={(evento) => setPassword(evento.target.value)} required />
      </label>
      <button type="submit">Iniciar sesión</button>
      {mensaje && <p role="alert">{mensaje}</p>}
    </form>
  );
}
