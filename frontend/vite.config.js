import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  cacheDir: '.vite-local-demo-cache',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    cors: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  }
})
