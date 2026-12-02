import { puppeteer } from 'file:///C:/Users/Admin/AppData/Local/npm-cache/_npx/15c61037b1978c83/node_modules/chrome-devtools-mcp/out/Default/gen/src/third_party/browser.js'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true })
try {
  const page = await browser.newPage()
  const fields = (await readFile('C:/Users/Admin/Downloads/ROADGUARD-TAI-KHOAN-UBUNTU.md', 'utf8')).split(/\r?\n/)[8].split('|').map(s => s.trim().replace(/^`|`$/g, ''))
  await page.goto('https://localhost:4214/login')
  await page.waitForSelector('input[type=email]')
  await page.type('input[type=email]', fields[3]); await page.type('input[type=password]', fields[4])
  await page.click('button[type=submit]')
  await page.waitForFunction(() => location.pathname.startsWith('/pm/'))
  const result = await page.evaluate(async fileId => {
    const base = '/api/v1/files/' + fileId
    const metadata = await fetch(base, { credentials: 'include' })
    const meta = await metadata.json()
    const headers = r => Object.fromEntries(['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'cache-control'].map(k => [k, r.headers.get(k)]))
    const readRange = async range => {
      const started = performance.now()
      const r = await fetch(base + '/content', { credentials: 'include', headers: { Range: range } })
      const ttfbMs = performance.now() - started
      // Never consume a server's full response when it ignores Range.
      const bytes = r.status === 206 ? new Uint8Array(await r.arrayBuffer()) : (await r.body?.cancel(), new Uint8Array())
      return { status: r.status, headers: headers(r), ttfbMs, elapsedMs: performance.now() - started, bytes }
    }
    const probe = await readRange('bytes=0-0')
    const invalid = await readRange(`bytes=${meta.sizeBytes}-`)
    const atoms = []
    let offset = 0, moov
    for (let i = 0; i < 20 && offset + 8 <= meta.sizeBytes; i++) {
      const r = await readRange(`bytes=${offset}-${Math.min(offset + 15, meta.sizeBytes - 1)}`)
      if (r.status !== 206 || r.bytes.length < 8) break
      const view = new DataView(r.bytes.buffer), type = String.fromCharCode(...r.bytes.slice(4, 8))
      let size = view.getUint32(0)
      if (size === 1) size = Number(view.getBigUint64(8))
      if (size === 0) size = meta.sizeBytes - offset
      atoms.push({ type, offset, size })
      if (type === 'moov' && size <= 1024 * 1024) moov = (await readRange(`bytes=${offset}-${offset + size - 1}`)).bytes
      if (size < 8 || !Number.isSafeInteger(size)) break
      offset += size
    }
    const trackMetadata = []
    if (moov) {
      const view = new DataView(moov.buffer), text = new TextDecoder('latin1').decode(moov)
      for (let i = 4; i < moov.length - 32; i++) {
        const type = text.slice(i, i + 4)
        if (['avc1', 'avc3', 'hvc1', 'hev1', 'vp09', 'av01'].includes(type)) trackMetadata.push({ type, width: view.getUint16(i + 28), height: view.getUint16(i + 30) })
        if (type === 'stss') trackMetadata.push({ type, syncSampleCount: view.getUint32(i + 8) })
        if (type === 'mdhd' && moov[i + 4] === 0) {
          const timescale = view.getUint32(i + 16), duration = view.getUint32(i + 20)
          trackMetadata.push({ type, timescale, duration, durationSeconds: duration / timescale })
        }
      }
    }
    const compact = ({ bytes, ...r }) => ({ ...r, bytesRead: bytes.length })
    return { measuredAt: new Date().toISOString(), fileId, metadataStatus: metadata.status, sizeBytes: meta.sizeBytes, mediaType: meta.mediaType,
      probe: compact(probe), invalid: compact(invalid), atoms, trackMetadata,
      fastStart: atoms.findIndex(a => a.type === 'moov') >= 0 && atoms.findIndex(a => a.type === 'moov') < atoms.findIndex(a => a.type === 'mdat') }
  }, '0448fd2b-9761-4a4e-833a-a4e907d9bd49')
  await mkdir('artifacts/roadguard-ai-perf', { recursive: true })
  await writeFile('artifacts/roadguard-ai-perf/media-audit.json', JSON.stringify(result, null, 2))
  console.log(JSON.stringify(result))
} finally { await browser.close() }
