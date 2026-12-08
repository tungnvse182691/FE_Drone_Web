import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

async function getFreePort() {
  const srv = net.createServer()
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
  const { port } = srv.address()
  await new Promise((resolve) => srv.close(resolve))
  return port
}

test('ISSUE-01 regression: Vite dev proxy cleans up aborted active & queued requests without stalling or breaking Keep-Alive', async (t) => {
  let activeUpstream = 0
  let closedEarly = 0
  let streamClosedEarly = 0
  let totalConnections = 0
  const timers = new Set()

  const mockUpstream = http.createServer((req, res) => {
    if (req.url === '/api/v1/auth/web/csrf') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ requestToken: 'test-csrf', headerName: 'X-CSRF-TOKEN' }))
      return
    }
    if (req.url?.startsWith('/api/v1/stream')) {
      res.writeHead(200, { 'content-type': 'application/octet-stream' })
      res.write('chunk-1')
      const timer = setTimeout(() => {
        timers.delete(timer)
        if (!res.writableEnded) res.end('chunk-2')
      }, 4000)
      timers.add(timer)
      res.on('close', () => {
        if (!res.writableEnded) {
          clearTimeout(timer)
          timers.delete(timer)
          streamClosedEarly++
        }
      })
      return
    }
    if (req.url?.startsWith('/api/v1/slow')) {
      activeUpstream++
      let done = false
      const timer = setTimeout(() => {
        timers.delete(timer)
        if (done) return
        done = true
        activeUpstream--
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end('{"ok":true}')
      }, 4000)
      timers.add(timer)
      req.on('close', () => {
        if (!done && !res.writableEnded) {
          done = true
          clearTimeout(timer)
          timers.delete(timer)
          activeUpstream--
          closedEarly++
        }
      })
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  mockUpstream.on('connection', () => {
    totalConnections++
  })

  await new Promise((resolve) => mockUpstream.listen(0, '127.0.0.1', resolve))
  const mockPort = mockUpstream.address().port
  const prevTarget = process.env.VITE_PROXY_TARGET
  process.env.VITE_PROXY_TARGET = `http://127.0.0.1:${mockPort}`

  const viteFreePort = await getFreePort()
  const viteServer = await createServer({
    root: repoRoot,
    configFile: path.join(repoRoot, 'vite.config.ts'),
    server: { host: '127.0.0.1', port: viteFreePort, strictPort: true },
    logLevel: 'error',
    optimizeDeps: { noDiscovery: true },
  })
  await viteServer.listen()
  const vitePort = viteServer.httpServer.address().port

  t.after(async () => {
    for (const timer of timers) clearTimeout(timer)
    if (prevTarget === undefined) delete process.env.VITE_PROXY_TARGET
    else process.env.VITE_PROXY_TARGET = prevTarget
    await viteServer.close()
    mockUpstream.closeAllConnections?.()
    await new Promise((resolve) => mockUpstream.close(resolve))
  })

  // 1. Three consecutive abort storms exceeding maxSockets (16)
  for (let wave = 1; wave <= 3; wave++) {
    const controllers = Array.from({ length: 24 }, () => new AbortController())
    const inflight = controllers.map((ctrl, idx) =>
      fetch(`http://127.0.0.1:${vitePort}/api/v1/slow?w=${wave}&i=${idx}`, { signal: ctrl.signal }).catch((err) => err.name)
    )
    await new Promise((resolve) => setTimeout(resolve, 80))
    for (const ctrl of controllers) ctrl.abort()
    await Promise.all(inflight)

    const startedAt = Date.now()
    const csrfRes = await fetch(`http://127.0.0.1:${vitePort}/api/v1/auth/web/csrf`, {
      signal: AbortSignal.timeout(2500),
    })
    const elapsedMs = Date.now() - startedAt
    assert.equal(csrfRes.status, 200, `Wave ${wave} follow-up CSRF must return 200`)
    assert.ok(elapsedMs < 1500, `Wave ${wave} follow-up CSRF must not stall behind aborted requests (got ${elapsedMs}ms)`)
  }

  // Wait briefly for socket close propagation on mock upstream
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(activeUpstream, 0, 'All aborted upstream requests must be cleaned up with zero zombies')
  assert.ok(closedEarly >= 30, `Expected aborted active requests to close early on upstream (got ${closedEarly})`)

  // 2. Mid-stream response abort must also destroy upstream response stream
  const streamCtrl = new AbortController()
  const streamRes = await fetch(`http://127.0.0.1:${vitePort}/api/v1/stream`, { signal: streamCtrl.signal })
  assert.equal(streamRes.status, 200)
  const reader = streamRes.body.getReader()
  await reader.read()
  streamCtrl.abort()
  await reader.cancel().catch(() => {})
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(streamClosedEarly, 1, 'Mid-stream client abort must close upstream response stream')

  // 3. Keep-Alive reuse must remain intact for normal completed requests
  const warmup = await fetch(`http://127.0.0.1:${vitePort}/api/v1/auth/web/csrf`)
  assert.equal(warmup.status, 200)
  await warmup.text()
  const connBefore = totalConnections
  for (let i = 0; i < 10; i++) {
    const res = await fetch(`http://127.0.0.1:${vitePort}/api/v1/auth/web/csrf`)
    assert.equal(res.status, 200)
    await res.text()
  }
  const newConnections = totalConnections - connBefore
  assert.ok(newConnections <= 1, `Expected Keep-Alive reuse across 10 sequential requests, opened ${newConnections} new sockets`)
})
