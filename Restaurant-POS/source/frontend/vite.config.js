import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Dev: run the PHP API with  php -S localhost:8000 -t ../backend ../backend/index.php
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/backend': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 2500 },
})
