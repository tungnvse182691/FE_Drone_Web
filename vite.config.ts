import path from 'node:path'
import { existsSync, readFileSync } from 'node:fs'
import { Agent as HttpAgent } from 'node:http'
import { Agent as HttpsAgent } from 'node:https'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const resolveRadixSingleton = (pkg: string) => {
  const nested = path.resolve(__dirname, 'node_modules/@radix-ui/react-dialog/node_modules', pkg)
  return existsSync(nested) ? nested : path.resolve(__dirname, 'node_modules', pkg)
}

// Reuse upstream TCP/TLS connections across API reads; credentials remain per request.
const upstreamHttpAgent = new HttpAgent({ keepAlive: true, maxSockets: 16, maxFreeSockets: 8 })
const upstreamHttpsAgent = new HttpsAgent({ keepAlive: true, maxSockets: 16, maxFreeSockets: 8 })

// Vite's bundled http-proxy only listens to deprecated req 'aborted' (which does not fire
// for completed GET requests on Node 18+/22). Destroy upstream requests/streams when the
// browser aborts before the response completes so keep-alive agent sockets are never starved.
const attachProxyAbortCleanup = (proxy: import('vite').HttpProxy.Server) => {
  proxy.on('proxyReq', (proxyReq, req, res) => {
    const abortUpstream = () => {
      if (!res.writableEnded && !proxyReq.destroyed) {
        proxyReq.destroy()
      }
    }
    if (res.destroyed || res.closed) {
      abortUpstream()
      return
    }
    res.once('close', abortUpstream)
    req.once('aborted', abortUpstream)
  })
  proxy.on('proxyRes', (proxyRes, _req, res) => {
    const abortUpstreamRes = () => {
      if (!res.writableEnded && !proxyRes.destroyed) {
        proxyRes.destroy()
      }
    }
    if (res.destroyed || res.closed) {
      abortUpstreamRes()
      return
    }
    res.once('close', abortUpstreamRes)
  })
}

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
      agent: upstreamHttpsAgent,
      changeOrigin: true,
      secure: true,
      configure: (proxy: import('vite').HttpProxy.Server) => {
        attachProxyAbortCleanup(proxy)
      },
    },
  },
})

const proxyTarget = process.env.VITE_PROXY_TARGET || 'https://roadguardsystem.tail79aea8.ts.net'
const isLocalTarget = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(proxyTarget)

const createApiProxy = () => ({
  '/api': {
    rewrite: (reqPath: string) => (reqPath === '/api/swagger/v1/swagger.json' ? '/swagger/v1/swagger.json' : reqPath),
    target: proxyTarget,
    agent: proxyTarget.startsWith('https:') ? upstreamHttpsAgent : upstreamHttpAgent,
    changeOrigin: true,
    secure: !isLocalTarget,
    cookieDomainRewrite: '',
    headers: {
      'X-Forwarded-Proto': 'https',
    },
    configure: (proxy: import('vite').HttpProxy.Server) => {
      attachProxyAbortCleanup(proxy)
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
      '@radix-ui/react-dismissable-layer': resolveRadixSingleton('@radix-ui/react-dismissable-layer'),
      '@radix-ui/react-focus-scope': resolveRadixSingleton('@radix-ui/react-focus-scope'),
      '@radix-ui/react-focus-guards': resolveRadixSingleton('@radix-ui/react-focus-guards'),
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
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('maplibre-gl')) return
          if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) {
            return 'vendor-react'
          }
          if (id.includes('@tanstack/')) return 'vendor-query'
          if (/[\\/]node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/.test(id)) {
            return 'vendor-motion'
          }
        },
      },
    },
  },
}))
