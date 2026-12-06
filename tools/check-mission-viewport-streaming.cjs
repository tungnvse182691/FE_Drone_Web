const fs = require('fs'), vm = require('vm'), ts = require('typescript'), assert = require('assert/strict'), React = require('react')
function setup() {
  let slot = 0, flushes = 0, resets = 0, callback, stateWrites = 0
  const values = [], effects = [], listeners = new Map(), blockers = []
  const element = { readyState: 2, currentTime: 0, duration: 20, paused: true, seeking: false,
    clientWidth: 640, clientHeight: 400, videoWidth: 640, videoHeight: 400,
    buffered: { length: 1, start: () => 0, end: () => 5 }, playbackRate: 1,
    addEventListener(n, fn) { listeners.set(n, fn) }, removeEventListener(n) { listeners.delete(n); resets++ },
    requestVideoFrameCallback(fn) { callback = fn; return 1 }, cancelVideoFrameCallback() {},
    pause() { this.paused = true }, play() { this.paused = false; return Promise.resolve() },
  }
  const effect = (fn, deps) => { const i = slot++, old = effects[i]; if (!old || deps.some((d, j) => d !== old.deps[j])) effects[i] = { fn, deps, pending: true, cleanup: old?.cleanup } }
  const hooks = { ...React,
    useState(v) { const i = slot++; if (!(i in values)) values[i] = v; return [values[i], next => { stateWrites++; values[i] = typeof next === 'function' ? next(values[i]) : next }] },
    useRef(v) { const i = slot++; return values[i] || (values[i] = { current: v }) },
    useMemo(fn, deps) { const i = slot++, old = values[i]; if (!old || deps.some((d, j) => d !== old.deps[j])) values[i] = { deps, value: fn() }; return values[i].value },
    useEffect: effect, useLayoutEffect: effect, useImperativeHandle() {}, memo: component => component,
  }
  const mod = { exports: {} }
  const code = ts.transpileModule(fs.readFileSync('src/pages/(pm)/drone-review/MissionViewport.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React } }).outputText
  vm.runInNewContext(code, { module: mod, exports: mod.exports, navigator: { userAgent: 'Chrome/130' }, window: { setTimeout, clearTimeout },
    HTMLVideoElement: { prototype: { requestVideoFrameCallback() {} } }, AbortController, URL,
    ResizeObserver: class { observe() {} disconnect() {} }, require: n => {
      if (n === 'react') return { __esModule: true, default: hooks, ...hooks }
      if (n === 'react-dom') return { flushSync: fn => { flushes++; fn() } }
      if (n.endsWith('/authStore')) return { useAuthStore: fn => fn({ authEpoch: 1, user: { id: 'pm' } }) }
      if (n.endsWith('/client')) return { apiClient: { get: () => new Promise(() => {}) } }
      if (n.endsWith('/Icon')) return { Icon: () => null }
      if (n === './DetectionFrame') return { useDetectionFrame: () => ({}) }
      if (n === './detectionLocation') return { detectionLocation: () => '' }
      throw Error(n)
    } })
  const item = { id: 'one', code: 'ONE', sourceVideoFileId: 'video', projectId: 'p', datasetVersionId: 'ds', workId: 'w', jobId: 'j', attemptId: 'a', timestampMs: 1000, frameFileId: 'f', frameFileVersion: 'v', rawBbox: { x: 0, y: 0, width: 1, height: 1 }, bbox: {} }
  let props = { viewerMode: 'ORTHO', corridorMapContainerRef: { current: null }, detections: [item], selectedItem: item, sourceItem: item, isPlaying: false, playbackSpeed: 1, detectionSeek: null, scrubSeek: null, pauseAtDetection: false, onTimeChange() {}, onDuration() {}, setIsPlaying() {}, onSelectDetection() {}, onPlaybackDetection() {}, onBufferingChange: b => blockers.push(b) }
  function render(patch = {}) {
    props = { ...props, ...patch }; slot = 0
    const tree = mod.exports.MissionViewport(props)
    function bind(node) { if (!node || typeof node !== 'object') return; if (node.type === 'video') node.props.ref.current = element; React.Children.forEach(node.props?.children, bind) }
    bind(tree)
    for (const e of effects) if (e?.pending) { e.pending = false; e.cleanup?.(); e.cleanup = e.fn() }
    return tree
  }
  return { render, element, listeners, blockers, item, frame: seconds => callback(0, { mediaTime: seconds }), stats: () => ({ flushes, resets, stateWrites }) }
}
const h = setup(); h.render(); h.render()
const before = h.stats().flushes
for (const t of [0.1, 0.2, 0.3, 0.4]) h.frame(t)
assert.equal(h.stats().flushes - before, 0, 'unmarked frames must not synchronously commit React')
h.frame(1); assert.equal(h.stats().flushes - before, 1, 'exact detection frame remains synchronous')
h.frame(1.04); assert.equal(h.stats().flushes - before, 2, 'bbox clears on first nonmatching frame')
h.frame(1.08); assert.equal(h.stats().flushes - before, 2, 'empty overlay stays empty')
const resets = h.stats().resets
h.render({ detections: [h.item, { ...h.item, id: 'two', timestampMs: 2000 }], onTimeChange() {}, onDuration() {}, setIsPlaying() {} })
assert.equal(h.stats().resets, resets, 'append and new callback identities do not reset native media effects')
h.render({ selectedItem: { id: 'unhydrated', code: 'TWO' } })
assert.equal(h.stats().resets, resets, 'selection without source facts retains verified source')
h.listeners.get('waiting')(); assert.equal(h.blockers.at(-1), true)
h.listeners.get('progress')(); assert.equal(h.blockers.at(-1), false)
h.element.buffered.end = () => 0.2
h.listeners.get('progress')(); assert.equal(h.blockers.at(-1), true)
const auto = setup(); auto.render(); auto.render({ pauseAtDetection: true })
auto.render({ scrubSeek: { ms: 500 } })
auto.element.paused = false
auto.frame(0.999); assert.equal(auto.element.paused, false, 'nearest frame does not auto-pause')
auto.frame(1); assert.equal(auto.element.paused, true, 'exact marked frame auto-pauses')
const oldResets = auto.stats().resets
auto.render({ sourceItem: { ...auto.item, attemptId: 'different-attempt' } })
assert.ok(auto.stats().resets > oldResets, 'changed attempt invalidates video scope and listeners')
const versionResets = auto.stats().resets
auto.render({ sourceItem: { ...auto.item, attemptId: 'different-attempt', sourceVideoFileVersion: 'new-version' } })
assert.ok(auto.stats().resets > versionResets, 'changed source file version invalidates native identity')
const tree = auto.render({ sourceItem: null })
let videos = 0
function inspect(node) { if (!node || typeof node !== 'object') return; if (node.type === 'video') videos++; React.Children.forEach(node.props?.children, inspect) }
inspect(tree); assert.equal(videos, 0, 'explicit null verified source never falls back to selected source')
const hydration = setup()
hydration.render({ selectedItem: { id: 'one', code: 'ONE' } }); hydration.render({ isPlaying: true })
hydration.element.currentTime = 4
hydration.render({ selectedItem: hydration.item })
assert.equal(hydration.element.paused, false, 'same selected item hydration does not pause playback')
assert.equal(hydration.element.currentTime, 4, 'same selected item hydration does not seek playback')
hydration.render({ selectedItem: { id: 'two', code: 'TWO' }, detectionSeek: { id: 'two' }, isPlaying: false })
hydration.render({ selectedItem: { ...hydration.item, id: 'two', timestampMs: 2000 } })
assert.ok(hydration.element.currentTime >= 2.000292 && hydration.element.currentTime <= 2.0005,
  'deferred detection seek must reach a frame whose PTS rounded down to the reported millisecond')
hydration.render({ scrubSeek: { ms: 2500 } })
assert.equal(hydration.element.currentTime, 2.5, 'free scrubbing retains the exact requested time')
hydration.element.currentTime = 4
hydration.render({ selectedItem: { ...hydration.item, id: 'two', timestampMs: 2000, frameFileVersion: 'new' } })
assert.equal(hydration.element.currentTime, 4, 'later facts updates do not replay consumed seek')
const firstPage = setup()
firstPage.render({ selectedItem: null, detections: [], selectedDetectionId: '', sourceItem: { ...firstPage.item, id: '', timestampMs: undefined } })
firstPage.render({ isPlaying: true })
firstPage.element.currentTime = 4
firstPage.render({ selectedItem: { id: 'one', code: 'ONE' }, selectedDetectionId: 'one' })
firstPage.render({ selectedItem: firstPage.item })
assert.equal(firstPage.element.paused, false, 'automatic first page selection keeps an already playing source running')
assert.equal(firstPage.element.currentTime, 4, 'automatic first page selection cannot seek an already playing source')
const deep = setup()
deep.render({ selectedItem: { id: 'deep', code: 'DEEP' }, detectionSeek: { id: 'deep' } })
deep.render({ selectedItem: { ...deep.item, id: 'deep', timestampMs: 3000 } })
assert.ok(deep.element.currentTime >= 3.000292 && deep.element.currentTime <= 3.0005, 'initial deep link seeks when facts arrive before playback')
const race = setup()
const second = { ...race.item, id: 'two', timestampMs: 2000, frameFileId: 'f2' }
const third = { ...second, id: 'three', timestampMs: 3000, frameFileId: 'f3' }
const visibleBox = (tree, id) => {
  let found = false
  function visit(node) {
    if (!node || typeof node !== 'object') return
    if (node.props?.['data-video-detection'] === id) found = true
    React.Children.forEach(node.props?.children, visit)
  }
  visit(tree)
  return found
}
race.render({ detections: [race.item, second, third], isAiOverlayVisible: true })
race.render({ selectedItem: second, detectionSeek: { id: second.id } })
race.element.seeking = true
race.frame(2)
race.listeners.get('seeking')()
race.element.seeking = false
race.listeners.get('seeked')()
assert.equal(visibleBox(race.render(), second.id), true, 'target frame arriving before queued seeking event is retained')
race.render({ selectedItem: third, detectionSeek: { id: third.id } })
race.element.seeking = true
race.listeners.get('seeking')()
race.element.seeking = false
race.listeners.get('seeked')()
race.frame(2)
assert.equal(visibleBox(race.render(), second.id), false, 'superseded frame cannot appear after seeked')
race.frame(3)
assert.equal(visibleBox(race.render(), third.id), true, 'new selection confirms only its exact presented frame')
race.render({ isPlaying: true })
race.listeners.get('playing')()
race.frame(2)
assert.equal(visibleBox(race.render(), second.id), true, 'resuming playback releases the selected timestamp guard')
race.render({ isPlaying: false, selectedItem: { id: 'four', code: 'FOUR' }, detectionSeek: { id: 'four' } })
assert.equal(visibleBox(race.render(), second.id), false, 'pending selection does not render a prior candidate overlay')
const failed = setup(), failedTree = failed.render()
let nativeVideo
function findVideo(node) { if (!node || typeof node !== 'object') return; if (node.type === 'video') nativeVideo = node; React.Children.forEach(node.props?.children, findVideo) }
findVideo(failedTree)
failed.listeners.get('waiting')(); nativeVideo.props.onError()
assert.equal(failed.blockers.at(-1), false, 'native media error releases background list gate')
failed.listeners.get('waiting')(); nativeVideo.props.onEnded()
assert.equal(failed.blockers.at(-1), false, 'native media ended releases background list gate')
console.log('PASS exact-frame overlay transitions, stable append/selection/callback effects and buffer scheduling')
