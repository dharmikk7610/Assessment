/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const devProxyTarget = process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8081';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // In development, forward /api and /health calls to the backend (Spring Boot local :8081 by default).
    // The browser sees a single origin, so no CORS preflight is needed locally.
    proxy: {
      '/api': devProxyTarget,
      '/health': devProxyTarget,
    },
  },
  test: {
    environment: 'jsdom',
    pool: 'vmThreads',
    testTimeout: 10000,
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts'],
    css: false,
  },
});
