import https from 'node:https'
import { performance } from 'node:perf_hooks'

const path = '/api/v1/auth/web/session'
const previewPorts = process.argv.slice(2)
if (previewPorts.length && (previewPorts.length !== 2 || previewPorts.some(port => !/^\d{4,5}$/.test(port)))) {
  throw new Error('Provide both localhost preview ports (baseline, candidate) or neither.')
}
const upstream = new URL(path, 'https://roadguardsystem.tail79aea8.ts.net')
const endpoints = previewPorts.length
  ? previewPorts.map(port => new URL(path, `https://localhost:${port}`))
  : [upstream, upstream]
const agent = new https.Agent({ keepAlive: true, maxSockets: 8, maxFreeSockets: 4 })

function sample(index, round) {
  return new Promise(resolve => {
    const begin = performance.now()
    const mode = (previewPorts.length ? ['preview-baseline', 'preview-pool'] : ['close', 'pool'])[index]
    const row = { mode, round, queueMs: null, dnsMs: null, tcpMs: null, tlsMs: null, ttfbMs: null }
    const elapsed = () => Math.round(performance.now() - begin)
    const complete = (error) => {
      clearTimeout(deadline)
      resolve({ ...row, reused: request.reusedSocket, totalMs: elapsed(), error: error?.code ?? null })
    }
    const request = https.get(endpoints[index], {
      agent: mode === 'close' ? false : agent,
      headers: mode === 'close' ? { Connection: 'close' } : undefined,
    }, response => {
      row.status = response.statusCode
      row.ttfbMs = elapsed()
      response.resume().once('end', () => complete()).once('error', complete)
    })
    const deadline = setTimeout(() => request.destroy(Object.assign(new Error('Deadline exceeded'), { code: 'DEADLINE' })), 10000)
    request.on('socket', socket => {
      row.queueMs = elapsed()
      if (!socket.connecting) return
      socket.once('lookup', () => { row.dnsMs = elapsed() })
      socket.once('connect', () => { row.tcpMs = elapsed() })
      socket.once('secureConnect', () => { row.tlsMs = elapsed() })
    })
    request.once('error', complete)
  })
}

try {
  for (let round = 1; round <= 8; round++) {
    const indexes = round % 2 === 1 ? [0, 1] : [1, 0]
    for (const index of indexes) {
      for (const row of await Promise.all(Array.from({ length: 3 }, () => sample(index, round)))) {
        console.log(JSON.stringify(row))
      }
    }
  }
} finally {
  agent.destroy()
}
