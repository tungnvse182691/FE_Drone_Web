import { performance } from 'node:perf_hooks'
import { appendFile, readFile } from 'node:fs/promises'
import { loadConfigFromFile, preview } from 'vite'
import { puppeteer } from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'

const fileId = '0448fd2b-9761-4a4e-833a-a4e907d9bd49'
const path = '/api/v1/files/' + fileId + '/content'
const startByte = 454230016
const size = 4 * 1024 * 1024
const range = 'bytes=' + startByte + '-' + (startByte + size - 1)
const expectedRange = range.replace('=', ' ') + '/837890547'
const output = 'artifacts/roadguard-ai-perf/range-delivery.jsonl'
const config = await loadConfigFromFile({ command: 'serve', mode: 'ubuntu', isPreview: true })
const ubuntu = config.config.server
const proxyOptions = ubuntu.proxy['/api/v1']
const trace = new WeakMap()
const upstreamByCorrelation = new Map()
const server = await preview({
  configFile: false,
  mode: 'ubuntu',
  preview: {
    ...ubuntu,
    port: 4227,
    strictPort: true,
    proxy: {
      '/api/v1': {
        ...proxyOptions,
        configure(proxy) {
          proxy.on('proxyReq', (_upstream, request) => {
            if (request.url === path && request.headers.range === range) trace.set(request, performance.now())
          })
          proxy.on('proxyRes', (response, request) => {
            const start = trace.get(request)
            if (start === undefined) return
            const correlation = response.headers['x-correlation-id']
            const elapsed = () => Math.round(performance.now() - start)
            const row = { headersMs: elapsed(), firstChunkMs: null, fullBodyMs: null, bytes: 0 }
            response.on('data', chunk => {
              row.firstChunkMs ??= elapsed()
              row.bytes += chunk.length
            })
            response.once('end', () => { row.fullBodyMs = elapsed() })
            if (correlation) upstreamByCorrelation.set(correlation, row)
          })
        },
      },
    },
  },
})

let browser
try {
  browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
  const page = await browser.newPage()
  const origin = 'https://localhost:4227'
  const fields = (await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md', 'utf8'))
    .split(/\r?\n/)[8].split('|').map(field => field.trim().replace(/^`|`$/g, ''))
  await page.goto(origin + '/login', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('input[type=email]', { timeout: 25000 })
  await page.type('input[type=email]', fields[3])
  await page.type('input[type=password]', fields[4])
  await page.click('button[type=submit]')
  await page.waitForFunction(() => location.pathname.startsWith('/pm/'))
  await page.goto(origin + '/favicon.png')
  for (let sample = 1; sample <= 5; sample++) {
    const measuredAt = new Date().toISOString()
    const client = await page.evaluate(async ({ path, range, expectedRange, size }) => {
      const started = performance.now()
      const elapsed = () => Math.round(performance.now() - started)
      const result = { headersMs: null, firstChunkMs: null, fullBodyMs: null, bytes: 0 }
      try {
        const response = await fetch(path, {
          cache: 'no-store',
          headers: { Range: range },
          signal: AbortSignal.timeout(35000),
        })
        Object.assign(result, {
          headersMs: elapsed(),
          status: response.status,
          contentRange: response.headers.get('content-range'),
          etag: response.headers.get('etag'),
          correlation: response.headers.get('x-correlation-id'),
        })
        if (response.status !== 206 || result.contentRange !== expectedRange) {
          await response.body?.cancel()
          throw new Error('Unexpected response to bounded range')
        }
        const reader = response.body.getReader()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          result.firstChunkMs ??= elapsed()
          result.bytes += value.length
          if (result.bytes > size) {
            await reader.cancel()
            throw new Error('Body exceeded requested range')
          }
        }
        if (result.bytes !== size) throw new Error('Incomplete response body')
        result.fullBodyMs = elapsed()
      } catch (error) {
        result.error = error.name + ': ' + error.message
      }
      return result
    }, { path, range, expectedRange, size })
    const upstream = upstreamByCorrelation.get(client.correlation) ?? null
    const row = { measuredAt, sample, range, client, upstream }
    await appendFile(output, JSON.stringify(row) + '\n')
    console.log(JSON.stringify(row))
    if (client.error || upstream?.bytes !== size) process.exitCode = 1
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await browser?.close()
  server.httpServer.closeAllConnections()
  await new Promise(resolve => server.httpServer.close(resolve))
}
