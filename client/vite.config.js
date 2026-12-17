import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: '/app-dist/',
  build: {
    outDir: '../public/app-dist',
    emptyOutDir: true
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/stream': 'http://localhost:3000',
      '/cloud': 'http://localhost:3000',
      '/cloud-covers': 'http://localhost:3000',
      '/games': 'http://localhost:3000',
      '/krillion-proxy': 'http://localhost:3000',
      '/ugs-files': 'http://localhost:3000',
      '/net': 'http://localhost:3000',
      '/blox': 'http://localhost:3000',
      '/embed': 'http://localhost:3000'
    }
  }
});
