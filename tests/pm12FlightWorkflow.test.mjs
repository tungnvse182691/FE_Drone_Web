import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { ChevronDown, Image, Map as MapIcon, Scan, Video, List } from 'lucide-react'
import test from 'node:test'
import { build, transform } from 'esbuild'
import React from 'react'

const fixture = {
  actor: { authEpoch: 1, isAuthenticated: true, user: { id: 'pm', role: 'PROJECT_MANAGER' } },
  http: {},
  pm12: {},
}
globalThis.pm12FlightFixture = fixture
const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/api/services/pm12FlightService'
    export * from './src/pages/(pm)/surveys/flightLabels'
    export * from './src/api/services/pm12FlightMedia'
    export * from './src/api/services/pm12SurveyReadService'
  ` },
  bundle: true, format: 'esm', write: false,
  plugins: [{
    name: 'pm12-flight-fixtures',
    setup(builder) {
      const modules = {
        '../client': 'export const apiClient = fixture.http',
        '../../store/authStore': 'export const useAuthStore = { getState: () => fixture.actor }',
        '../pm12': `
          export const readPm12 = (...args) => fixture.pm12.read(...args)
          export const selectPm12Session = state => state.isAuthenticated && !state.mustChangePassword
            ? [state.authEpoch, state.user.id, state.user.role] : null
        `,
        './sourceVideoService': `
          export const SOURCE_VIDEO_PURPOSE = 'SURVEY_VIDEO'
          export const sourceVideoService = { openStream: (...args) => fixture.http.openStream(...args) }
        `,
        './surveyPlanningService': `
          export const surveyPlanningService = { async missions(projects, signal) {
            return (await Promise.all(projects.flatMap(({projectId}) =>
              ['PLAN', 'TASK'].map(kind => this.readRecords(projectId, kind, signal))))).flat()
          } }
        `,
      }
      builder.onResolve({ filter: /.*/ }, args => Object.hasOwn(modules, args.path)
        ? { namespace: 'flight-fixture', path: args.path } : undefined)
      builder.onLoad({ namespace: 'flight-fixture', filter: /.*/ }, args => ({
        contents: 'const fixture = globalThis.pm12FlightFixture; ' + modules[args.path],
      }))
    },
  }],
})
const flight = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'))

const id = number => 'd0000000-0000-4000-8000-' + String(number).padStart(12, '0')
const [projectId, missionId, routeId, operatorId, legId, clipId, videoId, frameId, candidateId, sourceId, reviewId, key] =
  Array.from({ length: 12 }, (_, index) => id(index + 1))
const version = Buffer.alloc(8).toString('base64')
const candidateVersion = Buffer.alloc(32).toString('base64')
const leg = { legId, fromM: 0, toM: 3000, stripId: 'CENTER' }
const clip = { clipId, legId, videoFileId: videoId, state: 'PASSED', gpsState: 'PASSED' }
const route = {
  routeId, geometryVersion: 'mission-geometry', centerline: [[106, 10], [106.02, 10]],
  sections: [{ sectionId: id(13), roadSectionVersionId: id(14), fromM: 0, toM: 3000, widthM: 6 }],
}
const mission = {
  missionId, routeId, route, operatorId, version, state: 'ACCEPTED', legs: [leg], clips: [clip],
  pendingStripReviews: [{ reviewId, clipId, legId }], missingLegIds: [], missingIntervals: [], coverage: [],
}
const trace = {
  clipId, legId, frameFileId: frameId, frameFileVersion: version, sourceVideoFileId: videoId,
  sourceVideoFileVersion: version, routeVersionId: route.sections[0].roadSectionVersionId, geometryVersion: 'geometry',
  missionGeometryVersion: route.geometryVersion, clipGeneration: 2, timestampMs: 1100, sourceStatus: 'READY',
}
const source = { version: candidateVersion, candidateId, sourceId, code: 'POTHOLE', frameFileId: frameId, trace }
const row = { ...source, missionId, sourceStatus: 'READY', decision: 'UNDECIDED', canDecide: true }
const signal = new AbortController().signal
const dueAt = '2026-12-20T17:00:00+07:00'

test('plans contiguous ranges within 3 km and rejects gaps and over-limit routes', () => {
  assert.deepEqual(flight.flightRanges([
    { fromM: 0, toM: 2900, widthM: 3 }, { fromM: 2900, toM: 6011.2, widthM: 4 },
  ]), [{ fromM: 0, toM: 3000 }, { fromM: 3000, toM: 6000 }, { fromM: 6000, toM: 6011.2 }])
  assert.deepEqual(flight.flightRanges([{ fromM: 1, toM: 200, widthM: 4 }]), [])
  assert.deepEqual(flight.flightRanges([{ fromM: 0, toM: 600001, widthM: 4 }]), [])
  assert.deepEqual(flight.groupFlightLegs([leg, { ...leg, legId: id(77), stripId: 'LEFT_EDGE' }])[0]
    .map(item => item.stripId), ['LEFT_EDGE', 'CENTER'])
})

test('W13 requires matching W12 provenance, a current mission clip and a SHA-256 version', () => {
  assert.equal(flight.candidateDecisionTag(row, source, mission), '"' + candidateVersion + '"')
  assert.equal(flight.candidateDecisionTag(row, { ...source, trace: { ...trace, clipGeneration: 1 } }, mission), null)
  assert.equal(flight.candidateDecisionTag(row, { ...source, sourceId: id(60) }, mission), null)
  assert.equal(flight.candidateDecisionTag({ ...row, sourceStatus: 'HISTORICAL' }, source, mission), null)
  assert.equal(flight.candidateDecisionTag(row, source, { ...mission, clips: [{ ...clip, videoFileId: id(60) }] }), null)
  assert.equal(flight.candidateDecisionTag({ ...row, canDecide: false }, source, mission), null)
  assert.equal(flight.candidateDecisionTag(row, source, { ...mission, clips: [{ ...clip, gpsState: 'GPS_GAP' }] }), null)
  assert.equal(flight.candidateDecisionTag(row, source, { ...mission, route: null }), null)
  assert.equal(flight.candidateDecisionTag(row, source, { ...mission, route: { ...route, geometryVersion: 'new' } }), null)
  const otherSection = { ...trace, routeVersionId: id(60) }
  assert.equal(flight.candidateDecisionTag({ ...row, trace: otherSection }, { ...source, trace: otherSection }, mission), null)
  assert.equal(flight.candidateDecisionTag({ ...row, version }, { ...source, version }, mission), null)
  assert.deepEqual(flight.clipReviewIds(mission, clip), [reviewId])
  assert.deepEqual(flight.clipReviewIds({ ...mission, clips: [{ ...clip, clipId: id(60) }] }, clip), [])
})

test('uses the W33 snapshot and distinguishes all six PM13 AI states', () => {
  assert.equal(flight.pinnedFlightRoute(mission), route)
  assert.equal(flight.pinnedFlightRoute({ ...mission, route: undefined }), undefined)
  assert.equal(flight.pinnedFlightRoute({ ...mission, route: { ...route, routeId: id(60) } }), undefined)
  assert.deepEqual(['NOT_CONNECTED', 'WAITING_FOR_CLIPS', 'PROCESSING', 'RETRYING', 'FAILED', 'COMPLETED']
    .map(flight.flightAiLabel), ['Chưa kết nối dữ liệu AI', 'Chờ đủ đoạn quay hợp lệ', 'Đang phân tích', 'Chờ thử lại',
    'Phân tích thất bại, cần kiểm tra', 'Đã phân tích xong'])
  assert.equal(flight.flightMissionLabel('K7M3P'), 'Chuyến bay K7M3P')
  assert.equal(flight.flightMissionLabel(null), 'Chuyến bay')
})

test('candidate evidence preserves a null W12 point and distinguishes empty and unavailable sources', async () => {
  const component = await readFile(new URL('../src/pages/(pm)/drone-review/FlightCandidateEvidence.tsx', import.meta.url), 'utf8')
  const { code } = await transform(component.replace(/^import [\s\S]*? from '[^']+'\r?$/gm, ''),
    { loader: 'tsx', format: 'cjs' })
  const unavailable = { response: { status: 409, data: { code: 'source_not_ready' } } }
  const events = []
  let result = {}
  let readEvidence
  const dependencies = {
    React, ...flight, flightRouteLabel: () => 'Tuyến', flightText: value => value || '', ChevronDown, Image, Map: MapIcon, Scan, Video, lazy: React.lazy, Suspense: React.Suspense, useState: initial => [initial, () => {}],
    useEffect: effect => effect(), useId: () => 'candidate-map', useBlobUrl: () => undefined, ErrorState: () => null,
    FlightCandidateDecision: () => null, FlightClipPlayer: () => null, flightTime: () => '',
    useQuery: options => {
      if (options.queryKey[0] !== 'b6-candidate-evidence') return {}
      readEvidence = options.queryFn
      return result
    },
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  const selection = { ...row, point: { latitude: 10, longitude: 106 } }
  const render = () => module.exports.FlightCandidateEvidence({
    row: selection, rows: [selection], session: [1, 'pm', 'PROJECT_MANAGER'], projectId, mode: 'photo', showRegion: false,
    onSourceUnavailable: error => events.push(error),
  })
  const walk = node => React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(walk)] : []
  render()
  fixture.pm12.read = async operation => {
    assert.equal(operation, 'W12')
    return { items: [{ ...source, point: null }] }
  }
  fixture.http.get = async path => {
    const file = path.split('/').at(-1)
    return file === missionId ? { data: mission, headers: { etag: '"' + version + '"' } }
      : { data: { id: file, status: 'VERIFIED', version, mediaType: file === videoId ? 'video/mp4' : 'image/jpeg' } }
  }
  result = { data: await readEvidence({ signal }) }
  assert.equal(result.data.point, null)
  assert.equal(result.data.tag, '"' + candidateVersion + '"')
  assert.ok(walk(render()).every(node => node.props.children !== 'Bản đồ'))

  fixture.pm12.read = async () => ({ items: [] })
  result = { data: await readEvidence({ signal }) }
  assert.equal(result.data, null)
  assert.ok(walk(render()).some(node => node.props.children === 'Không có ứng viên phù hợp.'))
  assert.deepEqual(events, [])

  fixture.pm12.read = async () => { throw unavailable }
  await assert.rejects(readEvidence({ signal }), error => error === unavailable)
  result = { isError: true, error: unavailable }
  assert.ok(walk(render()).every(node => node.type !== dependencies.FlightCandidateDecision))
  assert.deepEqual(events, [unavailable])
})

test('Supervisor and password-change sessions never dispatch B6 details or commands', async () => {
  const actor = fixture.actor
  let calls = 0
  fixture.http.get = fixture.http.post = () => { calls += 1 }
  for (const next of [{ ...actor, user: { ...actor.user, role: 'SUPERVISOR' } }, { ...actor, mustChangePassword: true }]) {
    fixture.actor = next
    try {
      await assert.rejects(flight.readFlightMission(projectId, missionId), /Phiên PM/)
      await assert.rejects(flight.readMissionCandidate(projectId, missionId, candidateId, signal), /Phiên PM/)
      await assert.rejects(flight.readFlightCandidateRow(projectId, missionId, candidateId, signal), /Phiên PM/)
      await assert.rejects(flight.changeFlight(projectId, mission, '"' + version + '"', key, { reviewIds: [reviewId] }), /Phiên PM/)
    } finally {
      fixture.actor = actor
    }
  }
  assert.equal(calls, 0)
})

test('mission search sends the trimmed code to operations and links with the UUID', async () => {
  const component = await readFile(new URL('../src/pages/(pm)/surveys/FlightOperationsList.tsx', import.meta.url), 'utf8')
  const { code } = await transform(component.replace(/^import [\s\S]*? from '[^']+'\r?$/gm, '').replace(/^import '.*'\r?$/gm, '')
    + '\nexport { ProjectFlights, FlightListLink }', { loader: 'tsx', format: 'cjs' })
  const calls = []
  const session = [1, 'pm', 'PROJECT_MANAGER']
  const Link = () => null
  const dependencies = {
    React, ...flight, List, Plane: () => null, useNavigate: () => () => {}, Link, ChevronRight: () => null, Button: () => null, useLocation: () => ({}), window: { scrollY: 0 },
    useDeferredValue: value => value, useLayoutEffect: () => {}, useRef: current => ({ current }),
    useQuery: () => ({}), useQueryClient: () => ({}),
    pm12InfiniteQueryOptions: (...args) => { calls.push(args); return {} },
    useInfiniteQuery: () => ({ data: { pages: [{ items: [{ missionId, missionCode: 'K7M3P', projectId, needsSupplement: true }] }] } }),
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  const render = search => module.exports.ProjectFlights({
    projectId, session, params: new URLSearchParams({ missionSearch: search, missionRoute: routeId }), change: () => {},
  })
  function links(node) {
    if (!React.isValidElement(node)) return []
    if (node.type === module.exports.FlightListLink) return links(node.type(node.props))
    if (node.type === Link && node.props.to.includes(missionId)) return [node]
    return React.Children.toArray(node.props.children).flatMap(links)
  }
  assert.deepEqual(links(render('  k7m3p ')).map(link => link.props.children[0]), ['Chuyến bay K7M3P', 'Chuyến bay K7M3P'])
  render('OTHER')
  assert.deepEqual(calls, ['k7m3p', 'OTHER'].map(search => [session, 'searchProjectDroneMissions', {
    projectId, routeId, search, limit: 25, state: undefined, operatorId: undefined, aiState: undefined, needsSupplement: undefined, sort: undefined,
  }]))
})

test('W32 and both W33 actions send the scoped bodies and headers and read back the mission', async () => {
  const path = '/projects/' + projectId + '/drone-missions'
  const tag = '"' + version + '"'
  const calls = []
  let snapshot = mission
  fixture.http.get = async request => {
    calls.push(['GET', request])
    return { data: { ...snapshot, dueAt: '2026-12-20T10:00:00Z' }, headers: { etag: 'W/' + tag } }
  }
  fixture.http.post = async (request, body, { headers }) => {
    calls.push(['POST', request, body, headers])
    const fields = request.endsWith('/supplements') ? { requestedLegIds: body.legIds }
      : request.endsWith('/strip-confirmations') ? { confirmedReviewIds: body.reviewIds } : { routeId }
    return { data: { missionId, version, ...fields }, headers: { etag: tag } }
  }
  const offer = { dueAt, routeId, operatorId, geometryVersion: route.geometryVersion, planMode: 'MISSION_POSITIONS',
    legs: [leg], verificationTargets: [{ caseId: id(20), reportId: id(21), pointId: id(22) }] }
  for (const invalidDueAt of [undefined, null, '2026-12-20T17:00:00', '2026-02-30T10:00:00Z',
    '0001-01-01T00:00:00Z', '2026-12-20T17:00:00+14:01']) {
    await assert.rejects(flight.offerFlight(projectId, { ...offer, dueAt: invalidDueAt }, key), /Hạn nộp/)
  }
  assert.deepEqual(calls, [])
  assert.equal((await flight.offerFlight(projectId, offer, key)).etag, tag)
  const supplement = { legIds: [legId], reason: 'Quay bổ sung' }
  const confirmation = { reviewIds: [reviewId] }
  snapshot = { ...mission, missingLegIds: [legId], clips: [], pendingStripReviews: [] }
  await flight.changeFlight(projectId, snapshot, tag, key, supplement)
  snapshot = mission
  await flight.changeFlight(projectId, mission, tag, key, confirmation)
  assert.deepEqual(calls, [
    ['POST', path, offer, { 'Idempotency-Key': key }], ['GET', path + '/' + missionId],
    ['GET', path + '/' + missionId],
    ['POST', path + '/' + missionId + '/supplements', supplement, { 'Idempotency-Key': key, 'If-Match': tag }],
    ['GET', path + '/' + missionId],
    ['GET', path + '/' + missionId],
    ['POST', path + '/' + missionId + '/strip-confirmations', confirmation, { 'Idempotency-Key': key, 'If-Match': tag }],
    ['GET', path + '/' + missionId],
  ])
})

test('verification W32 rechecks the exact tuple and geometry before offering the flight', async () => {
  const source = await readFile(new URL('../src/pages/(pm)/create-survey/CreateFlightMission.tsx', import.meta.url), 'utf8')
  const { code } = await transform(source.replace(/^import [\s\S]*? from '[^']+'\r?$/gm, '') + '\nexport { FlightDraft }',
    { loader: 'tsx', format: 'cjs' })
  const target = { caseId: id(20), reportId: id(21), pointId: id(22) }
  const session = [1, 'pm', 'PROJECT_MANAGER']
  const route = { routeId, geometryVersion: 'reviewed', sections: [{ fromM: 0, toM: 3000, widthM: 6 }] }
  const events = []
  let freshRoute = route
  let failure
  let offerFailure
  let stateIndex = 0
  let refIndex = 0
  const state = new Map([[2, operatorId]])
  const refs = []
  const dependencies = {
    React, ...flight, useLocation: () => ({}), FlightRouteWidths: () => null, Button: () => null, FlightRouteDiagram: () => null, flightRangeLabel: () => '',
    useState: initial => {
      const index = stateIndex++
      return [state.has(index) ? state.get(index) : initial, value => state.set(index, value)]
    },
    useRef: current => {
      const index = refIndex++
      return refs[index] ?? (refs[index] = { current })
    },
    useEffect: effect => { effect() },
    useNavigate: () => () => {}, useQueryClient: () => ({ invalidateQueries: async () => {} }),
    pm12InfiniteQueryOptions: () => ({}), useInfiniteQuery: () => ({ data: { pages: [{ items: [{ userId: operatorId }] }] } }),
    verificationCaseService: { dispatchRoute: async (...scope) => {
      events.push(['validate', ...scope])
      if (failure) throw failure
      return freshRoute
    } },
    offerFlight: async (project, offer, key) => {
      events.push(['offer', project, offer, key])
      if (offerFailure) throw offerFailure
      return { mission }
    },
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  function form() {
    stateIndex = refIndex = 0
    const draft = module.exports.FlightDraft({ projectId, route, session, target, onRefreshRoute: async () => { events.push(['refresh']) } })
    return React.Children.toArray(draft.props.children).find(child => child.type === 'form')
  }
  const deadline = () => React.Children.toArray(form().props.children).flatMap(child =>
    child.type === 'label' ? React.Children.toArray(child.props.children) : []
  ).find(child => child.props?.type === 'datetime-local')
  const setDeadline = value => deadline().props.onChange({ target: { value } })
  const submit = async () => {
    form().props.onSubmit({ preventDefault() {} })
    await new Promise(resolve => setImmediate(resolve))
  }
  const validation = ['validate', session, projectId, target, routeId]
  assert.equal(deadline().props.required, true)
  await submit()
  assert.deepEqual(events, [])
  assert.equal(deadline().props['aria-invalid'], true)
  setDeadline('2026-12-20T17:00')
  failure = new Error('Point is no longer pending')
  await submit()
  assert.deepEqual(events.splice(0), [validation])
  failure = undefined
  freshRoute = { ...route, geometryVersion: 'changed' }
  await submit()
  assert.deepEqual(events.splice(0), [validation, ['refresh']])
  freshRoute = route
  state.set(3, route.geometryVersion) // PM acknowledges the refreshed geometry.
  offerFailure = new Error('Response lost')
  await submit()
  assert.equal(events.length, 2)
  assert.deepEqual(events[0], validation)
  const [name, project, offer] = events[1]
  assert.equal(name, 'offer')
  assert.equal(project, projectId)
  assert.equal(offer.routeId, routeId)
  assert.equal(offer.geometryVersion, 'reviewed')
  assert.equal(offer.dueAt, dueAt)
  assert.deepEqual(offer.verificationTargets, [target])

  assert.equal(deadline().props.disabled, true)
  const originalOffer = events[1]
  events.length = 0
  failure = new Error('The successful write may have changed the point eligibility')
  offerFailure = undefined
  await submit()
  assert.deepEqual(events.splice(0), [originalOffer])
  assert.equal(deadline().props.disabled, false)

  failure = undefined
  setDeadline('2026-12-20T18:00')
  offerFailure = { response: { status: 422, data: { code: 'invalid_due_at' } } }
  await submit()
  assert.deepEqual(events[0], validation)
  assert.notEqual(events[1][3], originalOffer[3])
  assert.equal(events[1][2].dueAt, '2026-12-20T18:00:00+07:00')
  assert.equal(deadline().props.value, '2026-12-20T18:00')
  assert.equal(deadline().props['aria-invalid'], true)
})

test('reads B6.1 timing with explicit late, on-time, and missing states and schedules only live deadlines', () => {
  const crossing = Date.parse(dueAt)
  const offered = { dueAt, isLate: false }
  const submitted = { ...offered, firstSubmittedAt: dueAt }
  const late = { ...offered, isLate: true }
  const unknown = { ...offered, isLate: null }
  assert.equal(flight.flightLateLabel(offered), 'Chưa quá hạn')
  assert.equal(flight.flightLateLabel(submitted), 'Đúng hạn')
  assert.equal(flight.flightLateLabel(late), 'Trễ hạn')
  assert.equal(flight.flightLateLabel(unknown), 'Chưa có dữ liệu')
  assert.equal(flight.flightLateLabel({}), 'Chưa có dữ liệu')
  assert.equal(flight.flightTimeLabel(null), 'Chưa có dữ liệu')
  assert.equal(flight.flightDroneLabel({ droneName: 'M32', droneId: videoId }), 'M32')
  assert.equal(flight.flightDroneLabel({ droneId: videoId }), videoId)
  assert.equal(flight.flightDroneLabel({}), 'Chưa có dữ liệu')
  assert.equal(flight.flightTimeLabel(dueAt), new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(crossing))
  assert.equal(flight.flightDeadlineRefreshInterval([submitted, late, unknown, {}], crossing - 10_000, crossing), false)
  assert.equal(flight.flightDeadlineRefreshInterval([offered], crossing - 10_000, crossing), 1000)
  assert.equal(flight.flightDeadlineRefreshInterval([offered], crossing + 5, crossing + 5), 995)
  assert.equal(flight.flightDeadlineRefreshInterval([offered], crossing + 1000, crossing + 1000), false)
  assert.equal(flight.flightDeadlineRefreshInterval([offered], crossing - 10_000, crossing + 10_000), 1)
})

test('maps W32 dueAt validation errors to the date field', () => {
  assert.equal(flight.isFlightDueAtError({ response: { status: 400, data: { errors: { '$.dueAt': ['Invalid'] } } } }), true)
  assert.equal(flight.isFlightDueAtError({ response: { status: 400, data: { errors: { DueAt: ['Required'] } } } }), true)
  assert.equal(flight.isFlightDueAtError({ response: { status: 400, data: { errors: { Legs: ['Invalid'] } } } }), false)
})

test('W13 writes the exact candidate and tag, preserving explicit null and fencing patch creation', async () => {
  const tag = '"' + candidateVersion + '"'
  const calls = []
  fixture.http.post = async (...args) => {
    const [path, body, { transformRequest, ...config }] = args
    calls.push([path, JSON.parse(transformRequest[0](body)), config])
    return { data: { candidateId, sourceId, version, defectId: null }, headers: { etag: '"' + version + '"' } }
  }
  const dismiss = { decision: 'DISMISS', reason: 'Bóng cây', targetDefectId: null }
  await flight.decideFlightCandidate(projectId, row, dismiss, tag, key)
  await assert.rejects(flight.decideFlightCandidate(projectId, row, dismiss, '"' + version + '"', key))
  await assert.rejects(flight.decideFlightCandidate(projectId, { ...row, code: 'REPAIR_PATCH' },
    { decision: 'CONFIRM', reason: 'Vết vá', targetDefectId: null, classification: { defectTypeCode: 'POTHOLE', severity: 'LOW' } }, tag, key))
  assert.deepEqual(calls, [[
    '/projects/' + projectId + '/ai-candidates/' + candidateId + '/decision', dismiss,
    { headers: { 'Idempotency-Key': key, 'If-Match': tag } },
  ]])
})

test('a changed file version blocks verified media', async () => {
  fixture.http.get = async path => {
    const file = path.split('/').at(-1)
    return { data: { id: file, status: 'VERIFIED', version: file === videoId ? 'changed' : version,
      mediaType: file === videoId ? 'video/mp4' : 'image/jpeg' } }
  }
  fixture.http.openStream = () => assert.fail('The wrong video must not be opened')
  await assert.rejects(flight.verifyFlightCandidateFiles(frameId, version, videoId, version, signal), /Tệp đã thay đổi/)
  await assert.rejects(flight.readFlightClip(videoId, signal, version), /Tệp đã thay đổi/)
})

test('S12 forwards project, search, route version and station through opaque pages and rejects cross-project rows', async () => {
  const calls = []
  const filters = { search: 'OPEN', routeVersionId: routeId, stationM: 0 }
  fixture.pm12.read = async (operation, input, readSignal) => {
    assert.equal(readSignal, signal)
    calls.push([operation, input])
    const isPlan = operation === 'ReadProjectsSurveyPlans'
    const row = { id: isPlan ? (input.cursor ? id(42) : id(41)) : id(43), projectId, version, status: 'OPEN',
      scopeSummary: [{ routeVersionId: routeId }], ...(isPlan ? {} : { operatorId }) }
    return { items: [row], nextCursor: isPlan && !input.cursor ? 'cursor.+/=' : null }
  }
  const result = await flight.readSurveyMissions([{ projectId }], filters, signal)
  assert.deepEqual(result.missions.map(record => record.recordKind), ['PLAN', 'PLAN', 'TASK'])
  assert.deepEqual(result.routeVersions, { [projectId]: [routeId] })
  assert.deepEqual(calls.map(([, input]) => input), [undefined, undefined, 'cursor.+/=']
    .map(cursor => ({ ...filters, projectId, limit: 100, cursor })))
  fixture.pm12.read = async () => ({ items: [{ id: id(41), projectId: id(60), version, status: 'OPEN' }] })
  await assert.rejects(flight.readSurveyMissions([{ projectId }], {}, signal))
})

test('S12 rejects a repeated cursor and starts a changed filter at the first page', async () => {
  const calls = []
  fixture.pm12.read = async (operation, input) => {
    calls.push([operation, input])
    return { items: [], nextCursor: input.search === 'old' ? 'repeated' : null }
  }
  await assert.rejects(flight.readSurveyMissions([{ projectId }], { search: 'old' }, signal), /Trang khảo sát bị lặp/)
  await flight.readSurveyMissions([{ projectId }], { search: 'new' }, signal)
  assert.deepEqual(calls.filter(([, input]) => input.search === 'new'), [
    ['ReadProjectsSurveyPlans', { projectId, search: 'new', limit: 100, cursor: undefined }],
    ['ReadProjectsSurveyTasks', { projectId, search: 'new', limit: 100, cursor: undefined }],
  ])
})

test('S12 cancels between pages without requesting the next cursor', async () => {
  const controller = new AbortController()
  const calls = []
  fixture.pm12.read = async (operation, input) => {
    calls.push([operation, input.cursor])
    if (operation === 'ReadProjectsSurveyPlans') controller.abort()
    return { items: [], nextCursor: input.cursor ? null : 'next' }
  }
  await assert.rejects(flight.readSurveyMissions([{ projectId }], {}, controller.signal), { name: 'AbortError' })
  assert.deepEqual(calls, [['ReadProjectsSurveyPlans', undefined]])
})

test('source_not_ready is localized and keeps its diagnostic code', () => {
  const response = { status: 409, data: { code: 'source_not_ready', detail: 'Not ready' } }
  assert.match(flight.flightError({ response }), /chưa sẵn sàng.*409.*source_not_ready/)
  assert.equal(flight.flightErrorCode({ response }), 'source_not_ready')
  assert.equal(flight.isFlightSourceNotReady({ response }), true)
  assert.equal(flight.isFlightSourceNotReady({ response: { ...response, status: 503 } }), false)
  assert.equal(flight.isFlightSourceNotReady({ response: { status: 409, data: { code: 'invalid_cursor' } } }), false)
})
