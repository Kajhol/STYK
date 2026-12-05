/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Backend FastAPI na :8000. W trybie dev Vite przekazuje /api i /health dalej,
// więc frontend woła API tym samym originem (bez CORS i bez wpisywania adresu).
// 127.0.0.1, nie localhost: Node rozwiązuje localhost na IPv6 (::1), a uvicorn domyślnie słucha na IPv4 (502 w proxy).
const API_TARGET = process.env.VITE_API_PROXY ?? 'http://127.0.0.1:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': API_TARGET,
      '/health': API_TARGET,
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
