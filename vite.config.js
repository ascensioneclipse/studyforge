import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
  worker: { format: 'es' },
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA || 'dev').slice(0, 7)) },
  server: { proxy: { '/api': 'http://localhost:3000' } },
});
