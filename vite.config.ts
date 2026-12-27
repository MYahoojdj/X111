import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { LOCAL_API_BASE_URL } from './src/lib/api-url.js'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  server: {
    proxy: {
      '^/[^/]+/v1/': {
        target: LOCAL_API_BASE_URL,
        changeOrigin: true,
      },
    },
  },
  build: { sourcemap: false },
})
