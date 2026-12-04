import path from 'node:path'
import { readFileSync } from 'node:fs'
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
    },
  },
})

const proxyTarget = process.env.VITE_PROXY_TARGET || 'https://roadguardsystem.tail79aea8.ts.net'
const isLocalTarget = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(proxyTarget)

const createApiProxy = () => ({
  '/api': {
    rewrite: (reqPath: string) => (reqPath === '/api/swagger/v1/swagger.json' ? '/swagger/v1/swagger.json' : reqPath),
    target: proxyTarget,
    changeOrigin: true,
    secure: !isLocalTarget,
    cookieDomainRewrite: '',
    headers: {
      'X-Forwarded-Proto': 'https',
    },
    configure: (proxy: import('vite').HttpProxy.Server) => {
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
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: mode === 'ubuntu' ? ubuntuDevServer() : {
    port: 5173,
    open: false,
    proxy: createApiProxy(),
  },
  preview: {
    port: 4173,
    proxy: createApiProxy(),
  },
  optimizeDeps: {
    exclude: ['maplibre-gl'],
  },
}))
