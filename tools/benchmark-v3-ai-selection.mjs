// Each invocation measures one authenticated Supervisor preview in a fresh Chrome context.
import { readFile, appendFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const { values: args } = parseArgs({ options: {
  ui: { type: 'string' }, base: { type: 'string' }, fixture: { type: 'string' }, count: { type: 'string' },
  out: { type: 'string' }, build: { type: 'string' }, 'storage-state': { type: 'string' }, help: { type: 'boolean' },
} })
if (args.help) {
  console.log('node tools/benchmark-v3-ai-selection.mjs --ui target|reference --base <localhost preview> --build <SHA> --fixture <JSON> --count <full job count> --out <JSONL> [--storage-state <JSON>]')
  console.log('Fixture: {project,task,dataset,work,job} or the V3 pagination probe array. Login via RG_SUP_EMAIL / RG_SUP_PASSWORD or --storage-state. Set RG_PLAYWRIGHT_MODULE to an installed Playwright index.mjs when outside node_modules.')
  process.exit(0)
}
const reference = args.ui === 'reference'
const count = Number(args.count)
const base = new URL(args.base)
if (!['target', 'reference'].includes(args.ui) || !args.build || !args.out || !Number.isSafeInteger(count) || count < 50 ||
    !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || !['https:', 'http:'].includes(base.protocol)) throw Error('Invalid benchmark options. See --help.')
const input = JSON.parse(await readFile(args.fixture, 'utf8'))
const fixture = Array.isArray(input) ? input.find(row => row.kind === 'page' && row.status === 200 && row.scope) : input
const { project, task, dataset, work, job } = fixture
if (![project, task, dataset, work, job].every(id => /^[a-f0-9-]{36}$/i.test(id))) throw Error('Invalid fixture identity.')
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 16)
const { chromium } = await import(process.env.RG_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.RG_PLAYWRIGHT_MODULE).href : 'playwright')
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const result = { ui: args.ui, base: base.origin, build: args.build, fixture: hash([project, task, dataset, work, job].join('/')),
  at: new Date().toISOString(), browser: browser.version(), fullJobSize: count, httpCache: 'disabled', selections: [], errors: [] }
let stage = 'login'
let diagnosticPage

// Capture the paused demuxer origin before either player can seek; a still image cannot emit a video frame.
function observeMedia() {
  const origins = new WeakMap()
  window.rgOrigins = origins
  for (const event of ['loadedmetadata', 'loadeddata']) {
    document.addEventListener(event, e => {
      const video = e.target
      if (video instanceof HTMLVideoElement && !origins.has(video) && video.paused && !video.seeking && Number.isFinite(video.currentTime)) {
        origins.set(video, video.currentTime)
      }
    }, true)
  }
}

function observeRows({ reference, count }) {
  const start = reference ? performance.now() : 0
  const metric = window.rgRows = { navigation: reference ? 'hash' : 'document', listed50Ms: null, settled50Ms: null, settledAllMs: null }
  const observer = new MutationObserver(() => {
    const rows = [...document.querySelectorAll(reference ? '.analysisItemBtn' : '[data-detection-id]')]
    if (rows.length < 50) return
    const ms = performance.now() - start
    metric.listed50Ms ??= ms
    if (reference) {
      if (document.querySelector('.analysisScreen')?.textContent.includes('Đang sắp xếp theo thời gian')) return
      metric.settled50Ms ??= ms
    } else {
      const unsettled = row => /Chưa đọc chi tiết|Đang đọc chi tiết/.test(row.textContent)
      if (rows.slice(0, 50).some(unsettled)) return
      metric.settled50Ms ??= ms
      if (rows.length !== count || rows.some(unsettled)) return
      metric.settledAllMs ??= ms
    }
    observer.disconnect()
  })
  observer.observe(document, { subtree: true, childList: true, characterData: true })
}

// Scope timing to the real DOM click. Observe renders on frame boundaries and record exact decoded PTS separately.
function armSelection({ reference, id, timestampMs, bbox, role }) {
  const video = document.querySelector('video')
  const origin = video && window.rgOrigins.get(video)
  const metric = window.rgSelection = { t4Ms: null, targetFrameMs: null, overlayMs: null, seekedMs: null, origin: origin ?? null, mediaTime: null }
  document.addEventListener('click', () => {
    const start = performance.now()
    metric.clicked = true
    let raf, frame
    function seeked() { metric.seekedMs ??= performance.now() - start }
    const onFrame = (_, metadata) => {
      metric.lastFrameTime = metadata.mediaTime
      if (origin != null && Math.round((metadata.mediaTime - origin) * 1000) === timestampMs) {
        metric.targetFrameMs = performance.now() - start
        metric.mediaTime = metadata.mediaTime
      } else frame = video.requestVideoFrameCallback(onFrame)
    }
    if (video?.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(onFrame)
    video?.addEventListener('seeked', seeked)
    const inspect = () => {
      const panel = document.querySelector('.ai-review-decision')
      const selected = reference ? document.querySelector('.analysisThumbBtn img')?.dataset.detection === id
        : new URLSearchParams(location.search).get('det') === id && !!document.querySelector('[data-detection-id="' + id + '"] button[aria-pressed=true]') &&
          panel?.querySelector('h2')?.textContent.includes(role === 'SUPERVISOR' ? 'Thẩm tra kỹ thuật khiếm khuyết' : 'Quyết định thẩm định') &&
          document.querySelector('.ai-review-media > div:first-child p')?.textContent.includes((timestampMs / 1000).toFixed(3) + ' giây trong video')
      if (selected) metric.t4Ms ??= performance.now() - start
      const box = reference ? document.querySelector('[data-testid="video-detection-box"] rect') : document.querySelector('[data-video-detection="' + id + '"]')
      if (selected && box && video && metric.targetFrameMs != null) {
        const actual = reference ? ['x', 'y', 'width', 'height'].map(key => Number(box.getAttribute(key)))
          : ['left', 'top', 'width', 'height'].map(key => parseFloat(box.style[key]) / 100)
        const still = !reference && video.parentElement.querySelector('img[alt^="Khung hình trích xuất"], .z-\\[1\\]')
        if (!still && actual.every((value, i) => Math.abs(value - bbox[i]) <= 0.00001)) metric.overlayMs ??= performance.now() - start
      }
      if (metric.overlayMs == null) raf = requestAnimationFrame(inspect)
    }
    raf = requestAnimationFrame(inspect)
    window.rgEndSelection = () => {
      cancelAnimationFrame(raf)
      if (frame != null) video?.cancelVideoFrameCallback(frame)
      video?.removeEventListener('seeked', seeked)
      return { ...metric, media: !video ? 'absent' : video.currentSrc.includes('/preview/content') ? 'preview' : 'source',
        mediaError: video?.error?.code ?? null, currentTime: video?.currentTime ?? null }
    }
  }, { capture: true, once: true })
}

try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, ignoreHTTPSErrors: true, storageState: args['storage-state'] })
  const page = await ctx.newPage()
  diagnosticPage = page
  const cdp = await ctx.newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
  await ctx.route('**/api/**', route => {
    const req = route.request(), path = new URL(req.url()).pathname
    return ['GET', 'HEAD', 'OPTIONS'].includes(req.method()) || /^\/api\/v1\/auth\/web\/(login|renew|logout)$/.test(path)
      ? route.continue() : route.abort('blockedbyclient')
  })
  await page.addInitScript(observeMedia)
  await page.goto(base.origin + (reference ? '/' : '/login'))
  if (!args['storage-state']) {
    if (!process.env.RG_SUP_EMAIL || !process.env.RG_SUP_PASSWORD) throw Error('Supervisor credentials required.')
    await page.locator('input[type=email]').fill(process.env.RG_SUP_EMAIL)
    await page.locator('input[type=password]').fill(process.env.RG_SUP_PASSWORD)
    await page.locator('button[type=submit]').click()
    await page.locator('input[type=email]').waitFor({ state: 'hidden' })
  }
  const session = await page.request.get(base.origin + '/api/v1/auth/web/session')
  result.sessionStatus = session.status()
  const identity = session.ok() && await session.json()
  if (!identity || !['SUPERVISOR', 'PROJECT_MANAGER', 'PM'].includes(identity.user?.role) || identity.mustChangePassword || identity.user?.mustChangePassword) throw Error('Office session unavailable.')
  stage = 'route'

  let bound, listAttempt
  const navStart = performance.now()
  const factTimes = new Map()
  const pages = new Map(), facts = new Map(), listTimestamps = new Map(), requests = [], parsing = new Set()
  page.on('request', req => {
    const path = new URL(req.url()).pathname
    if (req.method() === 'GET' && path.startsWith('/api/')) requests.push(path)
  })
  page.on('requestfailed', req => {
    const path = new URL(req.url()).pathname
    if (!path.startsWith('/api/')) return
    result.errors.push({ endpoint: path.replace(/[a-f0-9-]{36}/gi, '{id}'), status: 0, error: req.failure()?.errorText })
  })
  page.on('response', resp => {
    const url = new URL(resp.url()), path = url.pathname
    if (!path.startsWith('/api/')) return
    if (resp.status() >= 400) result.errors.push({ endpoint: path.replace(/[a-f0-9-]{36}/gi, '{id}'), status: resp.status() })
    if (!resp.ok()) return
    const capture = async () => {
      if (path.endsWith('/projects/' + project + '/ai-videos') && url.searchParams.get('datasetId') === dataset) {
        const match = (await resp.json()).items?.find(row => row.workId === work && row.jobId === job)
        if (match) bound = match
      } else if (path.endsWith('/projects/' + project + '/ai-jobs/' + job + '/detections')) {
        const data = await resp.json()
        if (data.jobId !== job || (listAttempt && data.attemptId !== listAttempt)) throw Error('Changed job attempt.')
        listAttempt = data.attemptId
        pages.set(data.offset, data.items.map(row => row.detectionId))
        for (const row of data.items) listTimestamps.set(row.detectionId, row.timestampMs)
      } else if (path.includes('/projects/' + project + '/ai-candidates/')) {
        const row = await resp.json()
        if (row.projectId === project && row.runId === work && row.jobId === job && path.endsWith('/' + row.detectionId)) {
          facts.set(row.detectionId, row)
          if (!factTimes.has(row.detectionId)) factTimes.set(row.detectionId, performance.now() - navStart)
        }
      }
    }
    const pending = capture().catch(() => { result.captureError = true }).finally(() => parsing.delete(pending))
    parsing.add(pending)
  })
  if (reference) {
    await page.evaluate(observeRows, { reference, count })
    await page.evaluate(hash => { location.hash = hash }, '#/' + project + '/dataset/' + dataset + '/' + work)
  } else {
    await page.addInitScript(observeRows, { reference, count })
    const rolePath = identity.user.role === 'SUPERVISOR' ? '/sup' : '/pm'
    await page.goto(base.origin + rolePath + '/drone-mission/' + task + '?dataset=' + dataset + '&work=' + work + '&job=' + job, { waitUntil: 'domcontentloaded' })
  }
  const expected = reference ? 50 : count
  const rowSelector = reference ? '.analysisItemBtn' : '[data-detection-id]'
  stage = 'list-and-facts'
  await page.waitForFunction(({ rowSelector, expected, reference }) => {
    const rows = document.querySelectorAll(rowSelector)
    return rows.length === expected && (reference ? !document.body.innerText.includes('Đang sắp xếp theo thời gian') :
      [...rows].every(row => !/Chưa đọc chi tiết|Đang đọc chi tiết/.test(row.textContent)))
  }, { rowSelector, expected, reference }, { timeout: 120000 })
  await Promise.all([...parsing])
  const ids = [...pages].sort(([a], [b]) => a - b).flatMap(([, group]) => group)
  if (!bound?.currentAttemptId || !bound.sourceVideoFileId || bound.currentAttemptId !== listAttempt ||
    ids.length !== expected || new Set(ids).size !== expected || result.captureError) throw Error('Incomplete or mismatched dataset/work/attempt projection.')
  const verified = id => {
    const f = facts.get(id)
    return f?.attemptId === listAttempt && f.sourceVideoFileId === bound.sourceVideoFileId && f.frameFileId &&
      Number.isSafeInteger(f.timestampMs) && f.timestampMs >= 0 && Number.isFinite(f.confidence) && f.boundingBox &&
      [f.boundingBox.x, f.boundingBox.y, f.boundingBox.width, f.boundingBox.height].every(Number.isFinite) ? f : null
  }
  result.scope = { attempt: hash(listAttempt), source: hash(bound.sourceVideoFileId), common50: hash(ids.slice(0, 50).join('/')) }
  result.listed = ids.length
  result.verifiedFactBodies = ids.filter(verified).length
  result.render = await page.evaluate(() => window.rgRows)
  const first50 = ids.slice(0, 50)
  result.first50FactBodies = first50.filter(verified).length
  result.first50FactsReceivedMs = first50.every(verified) ? Math.max(...first50.map(id => factTimes.get(id))) : null
  result.unverifiedFacts = ids.filter(id => !verified(id)).map(id => {
    const f = facts.get(id)
    return { id: hash(id), requested: requests.some(path => path.endsWith('/ai-candidates/' + id)), bodyInScope: !!f, attemptMatches: f?.attemptId === listAttempt, sourceMatches: f?.sourceVideoFileId === bound.sourceVideoFileId,
      hasFrame: !!f?.frameFileId, hasTimestamp: Number.isSafeInteger(f?.timestampMs) && f.timestampMs >= 0, hasConfidence: Number.isFinite(f?.confidence),
      hasBox: !!f?.boundingBox && [f.boundingBox.x, f.boundingBox.y, f.boundingBox.width, f.boundingBox.height].every(Number.isFinite) }
  })
  // Mirror the reference page's stable sort, which falls back to the list timestamp if detail is absent.
  const referenceTimestamp = id => {
    const f = facts.get(id)
    const detailTime = f?.attemptId === listAttempt && f.sourceVideoFileId === bound.sourceVideoFileId ? f.timestampMs : null
    const ts = detailTime ?? listTimestamps.get(id)
    return Number.isFinite(ts) ? ts : Infinity
  }
  const referenceOrder = [...ids].sort((a, b) => referenceTimestamp(a) - referenceTimestamp(b))
  stage = 'selection-and-video'
  // Change selection first so ordinal zero is an actual switch. Target also exercises the whole-job middle and end.
  for (const ordinal of new Set(reference ? [25, 0, 49] : [25, 0, 49, Math.floor(count / 2), count - 1])) {
    const id = ids[ordinal], f = verified(id)
    const record = { ordinal, id: hash(id) }
    result.selections.push(record)
    const button = reference ? page.locator(rowSelector).nth(referenceOrder.indexOf(id)) : page.locator('[data-detection-id="' + id + '"] button').first()
    if (!f || (!reference && /Lỗi đọc chi tiết|Cần đối soát|Chưa xác định/.test(await button.innerText()))) { record.error = 'candidate-not-hydrated'; continue }
    if (await button.getAttribute(reference ? 'aria-current' : 'aria-pressed') === 'true') { record.error = 'already-selected'; continue }
    const { x, y, width, height } = f.boundingBox
    await button.scrollIntoViewIfNeeded()
    await page.evaluate(armSelection, { reference, id, timestampMs: f.timestampMs, bbox: [x, y, width, height], role: identity.user.role })
    const firstRequest = requests.length
    await button.click()
    await page.waitForFunction(() => window.rgSelection.overlayMs != null, null, { timeout: 12000 }).catch(() => {})
    Object.assign(record, await page.evaluate(() => window.rgEndSelection()), { timestampMs: f.timestampMs })
    const slice = requests.slice(firstRequest)
    record.gets = { total: slice.length, selectedFacts: slice.filter(path => path.endsWith('/ai-candidates/' + id)).length,
      candidates: slice.filter(path => path.includes('/ai-candidates/')).length, decisions: slice.filter(path => path.includes('/candidate-decisions')).length }
  }
  result.selectionFramesComplete = result.selections.every(row => row.t4Ms != null && row.overlayMs != null)
} catch (error) {
  result.failure = { stage, name: error.name, message: error.name === 'TimeoutError' ? 'Timed out waiting for browser state' : String(error.message).split('\n')[0] }
  result.partial = await diagnosticPage?.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-detection-id], .analysisItemBtn')]
    const video = document.querySelector('video')
    return { route: location.pathname.replace(/[a-f0-9-]{36}/gi, '{id}'), listed: rows.length,
      unsettled: rows.filter(row => /Chưa đọc chi tiết|Đang đọc chi tiết/.test(row.textContent)).length,
      failed: rows.filter(row => /Lỗi đọc chi tiết|Cần đối soát|Chưa xác định/.test(row.textContent)).length,
      video: video ? { readyState: video.readyState, networkState: video.networkState, seeking: video.seeking,
        paused: video.paused, error: video.error?.code ?? null } : null }
  }).catch(() => null)
  process.exitCode = 1
} finally {
  await browser.close()
  await appendFile(args.out, JSON.stringify(result) + '\n')
  console.log(JSON.stringify(result))
}
