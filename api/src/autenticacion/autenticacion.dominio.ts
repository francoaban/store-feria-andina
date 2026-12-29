import type { Request } from 'express';

export type RolUsuario = 'cooperativa' | 'comprador';

export interface UsuarioSesion {
  id: number;
  nombre: string;
  email: string;
  rol: RolUsuario;
  cooperativaId: number | null;
}

export interface RequestAutenticado extends Request {
  usuario?: UsuarioSesion;
}
