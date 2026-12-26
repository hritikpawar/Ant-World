import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 3000, rollupOptions: { input: 'index.html' } }, server: { host: '127.0.0.1' } });
