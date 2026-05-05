import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8123',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req, res) => {
            try {
              proxyReq.setHeader('X-Accel-Buffering', 'no')
            } catch (e) {
              // ignore
            }
          })
        }
      },
    },
  },
})
