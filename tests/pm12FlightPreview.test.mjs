import assert from 'node:assert/strict'
import { after, beforeEach, test } from 'node:test'
import { build } from 'esbuild'

const fileId = 'd0000000-0000-4000-8000-000000000007'
const otherFile = 'd0000000-0000-4000-8000-000000000008'
const previewPath = '/files/' + fileId + '/preview'
const contentPath = '/api/v1' + previewPath + '/content'
const session = [3, 'pm', 'PROJECT_MANAGER']
const fixture = { http: { defaults: { baseURL: '/api/v1' } } }
globalThis.flightPreviewFixture = fixture
const originalFetch = globalThis.fetch
globalThis.window = { location: { origin: 'https://web.example.test' } }
after(() => {
  globalThis.fetch = originalFetch
  delete globalThis.window
  delete globalThis.flightPreviewFixture
})

const modules = {
  '../client': 'export const apiClient = fixture.http',
  '../../store/authStore': `
    export const useAuthStore = Object.assign(selector => selector(fixture.actor), { getState: () => fixture.actor })
  `,
  '../pm12': `
    export const selectPm12Session = state => state.isAuthenticated && !state.mustChangePassword
      && state.status !== 'logging-out' ? [state.authEpoch, state.user.id, state.user.role] : null
    export const readPm12 = () => { throw new Error('Unexpected PM12 read') }
  `,
  '@tanstack/react-query': `
    export const useQuery = options => { fixture.queryOptions = options; return fixture.query }
    export const useQueryClient = () => fixture.queryClient
  `,
  react: `
    export const useRef = current => ({ current })
    export const useState = value => [value, () => {}]
    export const useEffect = () => {}
  `,
  'react/jsx-runtime': `
    export const jsx = (type, props, key) => ({ type, props, key })
    export const jsxs = jsx
  `,
  'lucide-react': 'export const Play = "Play"; export const Pause = "Pause"',
}
const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/api/services/pm12FlightMedia'
    export { FlightClipPlayer } from './src/pages/(pm)/drone-review/FlightClipPlayer'
  ` },
  bundle: true, format: 'esm', write: false, jsx: 'automatic',
  plugins: [{
    name: 'preview-fixtures',
    setup(builder) {
      builder.onResolve({ filter: /.*/ }, ({ path }) => {
        for (const name of Object.keys(modules)) {
          if (path === name || path.endsWith('/' + name.replace(/^(\.\.\/)+/, ''))) {
            return { namespace: 'preview-fixture', path: name }
          }
        }
      })
      builder.onLoad({ namespace: 'preview-fixture', filter: /.*/ }, ({ path }) => ({
        contents: 'const fixture = globalThis.flightPreviewFixture; ' + modules[path],
      }))
    },
  }],
})
const { FlightClipPlayer, readFlightClip } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const metadata = (status, overrides = {}) => ({ data: {
  sourceVideoFileId: fileId, status,
  ...(status === 'READY' && { contentPath, mediaType: 'video/mp4', sizeBytes: 900 }),
  ...overrides,
} })
const mp4 = () => new Response(new Uint8Array([0]), {
  status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 0-0/900' },
})

let signal
let requests
beforeEach(() => {
  signal = new AbortController().signal
  requests = []
  fixture.http.defaults.baseURL = '/api/v1'
  fixture.actor = {
    authEpoch: session[0], isAuthenticated: true, user: { id: session[1], role: session[2] },
    recoverSession: async () => { requests.push('renew') },
  }
  fixture.http.get = async (path, options) => {
    assert.equal(path, previewPath)
    assert.equal(options.signal, signal)
    requests.push('get')
    return metadata('READY')
  }
  fixture.http.post = async () => assert.fail('Unexpected mutation')
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'https://web.example.test' + contentPath)
    assert.equal(options.signal, signal)
    assert.equal(options.credentials, 'include')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.redirect, 'error')
    assert.deepEqual(options.headers, { Range: 'bytes=0-0' })
    requests.push('range')
    return mp4()
  }
  fixture.query = { data: undefined, refetch: async () => {
    fixture.query.data = await fixture.queryOptions.queryFn({ signal })
  } }
})

const render = (data, props = {}) => {
  fixture.query.data = data
  const component = FlightClipPlayer({ fileId, session, ...props })
  return component.type(component.props)
}

function find(tree, type) {
  if (!tree?.props) return undefined
  if (tree.type === type) return tree
  const children = tree.props.children
  return [children].flat(Infinity).map(child => find(child, type)).find(Boolean)
}

test('PENDING, PROCESSING, ABSENT and FAILED expose no playable URL or raw request', async () => {
  for (const status of ['PENDING', 'PROCESSING', 'ABSENT', 'FAILED']) {
    fixture.http.get = async path => {
      assert.equal(path, previewPath)
      return metadata(status, { contentPath })
    }
    const read = await readFlightClip(fileId, signal)
    assert.deepEqual(read, { status })
    assert.equal(find(render(read), 'video'), undefined)
  }
  assert.deepEqual(requests, [])
})

test('READY uses authenticated preview Range and retains playback controls', async () => {
  const result = await readFlightClip(fileId, signal)
  const video = find(render(result), 'video')
  assert.equal(video.props.src, 'https://web.example.test' + contentPath)
  assert.equal(video.props.crossOrigin, 'use-credentials')
  assert.equal(video.props.preload, 'metadata')
  assert.equal(find(render(result), 'input').props.type, 'range')
  assert.deepEqual(requests, ['get', 'range'])
})

test('malformed, raw, foreign, and tokenized content paths are rejected before a Range request', async () => {
  for (const overrides of [
    { contentPath: 'https://other.example.test' + contentPath },
    { contentPath: '/api/v1/files/' + fileId + '/content' },
    { contentPath: contentPath + '?token=invalid' },
    { sourceVideoFileId: otherFile },
  ]) {
    fixture.http.get = async () => metadata('READY', overrides)
    await assert.rejects(readFlightClip(fileId, signal))
  }
  assert.deepEqual(requests, [])
})

test('409 preview_not_ready and 416 trigger a fresh status read', async () => {
  for (const status of [409, 416]) {
    let reads = 0
    fixture.http.get = async () => metadata(++reads === 1 ? 'READY' : 'PROCESSING')
    globalThis.fetch = async () => new Response(JSON.stringify({ code: 'preview_not_ready' }), { status })
    assert.deepEqual(await readFlightClip(fileId, signal), { status: 'PROCESSING' })
    assert.equal(reads, 2)
  }
})

test('an expired content session is renewed once, and a replacement session cannot receive the URL', async () => {
  globalThis.fetch = async () => {
    requests.push('range')
    return requests.includes('renew') ? mp4() : new Response(null, { status: 401 })
  }
  assert.equal((await readFlightClip(fileId, signal)).status, 'READY')
  assert.deepEqual(requests, ['get', 'range', 'renew', 'range'])

  requests.length = 0
  fixture.actor.recoverSession = async () => { fixture.actor.authEpoch++ }
  await assert.rejects(readFlightClip(fileId, signal), /Phiên đã thay đổi/)
  assert.deepEqual(requests, ['get', 'range'])
  assert.equal(FlightClipPlayer({ fileId, session }), null)
})

test('403 and 404 close playback, and file changes key a new player', async () => {
  for (const status of [403, 404]) {
    globalThis.fetch = async () => new Response(null, { status })
    await assert.rejects(readFlightClip(fileId, signal), new RegExp('HTTP ' + status))
  }
  const failed = render({ status: 'READY', stream: { url: contentPath } })
  assert.ok(find(failed, 'video'))
  fixture.query.isError = true
  assert.equal(find(render(fixture.query.data), 'video'), undefined)
  assert.notEqual(FlightClipPlayer({ fileId, session }).key, FlightClipPlayer({ fileId: otherFile, session }).key)
})

test('W33 retries FAILED once through the shared client and then reads status', async () => {
  fixture.http.post = async (path, body, { signal: retrySignal }) => {
    assert.equal(path, previewPath + '/retry')
    assert.equal(body, undefined)
    assert.ok(retrySignal instanceof AbortSignal)
    requests.push('post')
    return metadata('PENDING')
  }
  fixture.http.get = async path => {
    assert.equal(path, previewPath)
    requests.push('get')
    return metadata('PROCESSING')
  }
  const action = find(render({ status: 'FAILED' }), 'button').props.onClick
  action()
  action()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(requests, ['post', 'get'])
  assert.deepEqual(fixture.query.data, { status: 'PROCESSING' })
  assert.equal(find(render({ status: 'FAILED' }, { version: 'pinned' }), 'button'), undefined)
})

test('polling backs off only while generating and uses an uncached, cancellable query', () => {
  render({ status: 'PENDING' })
  const { refetchInterval, gcTime, retry, queryKey } = fixture.queryOptions
  const delay = (status, dataUpdateCount, queryStatus = 'success') =>
    refetchInterval({ state: { data: { status }, dataUpdateCount, status: queryStatus } })
  assert.equal(delay('PENDING', 1), 2_000)
  assert.equal(delay('PROCESSING', 2), 4_000)
  assert.equal(delay('PROCESSING', 10), 15_000)
  assert.equal(delay('PROCESSING', 10, 'error'), false)
  for (const status of ['ABSENT', 'FAILED', 'READY']) assert.equal(delay(status, 1), false)
  assert.deepEqual(queryKey, ['b6-clip', ...session, fileId, undefined])
  assert.equal(gcTime, 0)
  assert.equal(retry, false)
})

test('ABSENT rechecks an active W33 mission and drops a replaced clip without probing it', async () => {
  const mission = { state: { data: { mission: { clips: [{ videoFileId: fileId }] } } } }
  fixture.queryClient = {
    getQueryCache: () => ({ findAll(filters) {
      assert.deepEqual(filters.queryKey, ['b6-mission', ...session])
      assert.equal(filters.type, 'active')
      assert.equal(filters.predicate(mission), true)
      return [mission]
    } }),
    async refetchQueries(filters) {
      assert.equal(filters.predicate(mission), true)
      requests.push('mission')
      mission.state.data.mission.clips[0].videoFileId = otherFile
    },
  }
  fixture.http.get = async () => { requests.push('get'); return metadata('ABSENT') }
  render(undefined)
  assert.deepEqual(await fixture.queryOptions.queryFn({ signal }), { status: 'ABSENT' })
  assert.deepEqual(requests, ['get', 'mission'])
})

test('a cancelled preview never probes content', async () => {
  const controller = new AbortController()
  fixture.http.get = async () => { controller.abort(); return metadata('READY') }
  await assert.rejects(readFlightClip(fileId, controller.signal))
  assert.deepEqual(requests, [])
})

test('cross-origin one-byte MP4 preview tolerates hidden Content-Range but rejects invalid probes', async () => {
  for (const [length, range, valid] of [['1', null, true], ['2', null, false], ['1', 'bytes 1-1/900', false]]) {
    globalThis.fetch = async () => {
      const response = new Response(new Uint8Array(Number(length)), {
        status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Length': length, ...(range && { 'Content-Range': range }) },
      })
      return Object.defineProperty(response, 'type', { value: 'cors' })
    }
    if (valid) assert.equal((await readFlightClip(fileId, signal)).status, 'READY')
    else await assert.rejects(readFlightClip(fileId, signal), /HTTP 206/)
  }
})
