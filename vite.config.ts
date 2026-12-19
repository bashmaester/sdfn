import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the same build works on GitHub Pages project sites
// (https://<user>.github.io/sdfn/) and on any branch preview URL.
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app'],
    port: 5173,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: ['.e2b.app'],
    port: 4173,
  },
});
