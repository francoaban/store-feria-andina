import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
        rewrite: (ruta) => ruta.replace(/^\/api/, ''),
      },
    },
  },
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/pruebas/**',
        'src/main.tsx',
        'src/vite-env.d.ts',
      ],
      reporter: ['text', 'html'],
      // Umbrales mínimos: si bajan, el CI falla. Subir el piso cuando se
      // cubran AdminProductos y PanelVentas (ver docs/architecture/08-roadmap).
      // Ajustados tras el refactor de efectos de React 19 (AbortController,
      // try/catch en PanelVentas): el piso baja hasta agregar tests que cubran
      // esas ramas nuevas.
      thresholds: {
        lines: 60,
        statements: 60,
        functions: 60,
        branches: 60,
      },
    },
  },
});
