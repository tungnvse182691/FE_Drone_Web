import { readFileSync } from 'node:fs'
import { Agent } from 'node:https'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const ubuntuDevServer = () => ({
  host: 'localhost',
  port: 3000,
  strictPort: true,
  https: {
    cert: readFileSync('.local-tls/localhost.pem'),
    key: readFileSync('.local-tls/localhost-key.pem'),
  },
  proxy: {
    '/api/v1': {
      target: 'https://roadguardsystem.tail79aea8.ts.net',
      changeOrigin: true,
      secure: true,
      agent: new Agent({ keepAlive: true, maxSockets: 8, maxFreeSockets: 4 }),
    },
  },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
  ],
  server: mode === 'ubuntu' ? ubuntuDevServer() : {
    port: 5173,
    open: false,
    proxy: {
      '/api': {
        rewrite: path => path === '/api/swagger/v1/swagger.json' ? '/swagger/v1/swagger.json' : path,
        target: 'https://localhost:38443',
        changeOrigin: true,
        secure: false, // Dev proxy only: local backend uses its own TLS certificate.
        headers: {
          'X-Forwarded-Proto': 'https',
        },
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq) => {
            const authHeader = proxyReq.getHeader('authorization')
            if (authHeader) {
              // Ngăn lỗi "Credentials identify different actors" khi browser còn lưu cookie cũ khác actor với Bearer token
              proxyReq.removeHeader('cookie')
            }
          })
          proxy.on('proxyRes', (proxyRes, req) => {
            // Log response nếu có lỗi
            if (proxyRes.statusCode && proxyRes.statusCode >= 400) {
              console.log(`[PROXY RES] ${req.method} ${req.url} -> ${proxyRes.statusCode}`)
            }
          })
        },
      },
    },
  },
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
}))
