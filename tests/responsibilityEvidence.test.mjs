import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import formTools from '../tools/check-fasttrack-forms.cjs'

const { load, harness, button, change } = formTools
const contentPath = id => '/api/v1/files/' + id + '/content'

async function openTransferredItem(t, deferDetails = false) {
  const view = harness()
  let authEpoch = 1
  const cleanups = new Set()
  const react = { ...view.react, useEffect(effect, deps) {
    view.react.useEffect(() => {
      const cleanup = effect()
      if (!cleanup) return
      cleanups.add(cleanup)
      return () => { cleanups.delete(cleanup); cleanup() }
    }, deps)
  } }
  const urls = [], reads = [], details = []
  const blobUrls = {
    createObjectURL(blob) {
      const url = URL.createObjectURL(blob)
      urls.push(url)
      return url
    },
    revokeObjectURL: url => URL.revokeObjectURL(url),
  }
  t.after(() => urls.forEach(url => URL.revokeObjectURL(url)))
  const apiClient = { async get(path, options) {
    if (path === '/projects/p/lifecycle') return { data: { projectId: 'p', responsibilities: [{
      obligationId: 'picked', originProjectId: 'origin', currentProjectId: 'p', packageId: 'package', currentRepairItemId: 'item',
    }] } }
    if (deferDetails && path.includes('/repair-packages/')) return new Promise(resolve => details.push({
      path, signal: options?.signal, finish: () => resolve({ data: {} }),
    }))
    if (path.endsWith('/source-defect')) return { data: { defectId: 'defect', evidence: ['one', 'two'].map(id => ({
      evidenceId: id, contentPath: contentPath(id), sourceKind: null, capturedAt: null,
    })) } }
    if (options?.responseType === 'blob') return new Promise((resolve, reject) => reads.push({
      path, signal: options.signal, finish: () => resolve({ data: new Blob([path]) }), reject,
    }))
    return { data: {} }
  } }
  const deps = {
    react, '../../../api/client': { apiClient }, '../../../api/services/projectExportService': { exportError: error => error.message },
    '../../../api/services/defectTypeNames': { useDefectTypeNames: () => ({ names: {} }), defectTypeLabel: () => '' },
    '../../../components/ui/PanelKit': { PanelButton: 'button', KV: 'dl', Loading: 'p', Pill: 'span', SectionTitle: 'h3', Empty: 'p' },
    '../../../store/authStore': { useAuthStore: select => select({ authEpoch, user: { role: 'SUPERVISOR' } }) },
    '../../../types/enums': { RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER', SUPERVISOR: 'SUPERVISOR' } },
    './ProjectSelect': { useProjectChoice: () => ({ projectId: 'p' }) }, './RepairExportPanel': {},
  }
  const { ResponsibilityItemPanel } = load('src/pages/(pm)/repair-proposals/ResponsibilityItemPanel.tsx', deps, { URL: blobUrls, AbortController })
  view.mount(() => ResponsibilityItemPanel({ projects: [] }))
  await view.flush()
  const choose = id => change(view, 'Nghĩa vụ nhận chuyển', id)
  await choose('picked')
  return { view, reads, urls, details, choose, switchSession: () => { authEpoch++; view.render() }, open: () => button(view, 'Mở ảnh').props.onClick(), unmount: () => cleanups.forEach(fn => fn()) }
}

test('changing the transferred obligation stops all four detail reads for the old item', async t => {
  const { choose, details } = await openTransferredItem(t, true)
  assert.equal(details.length, 4)
  await choose('')
  assert.deepEqual(details.map(read => read.signal?.aborted), [true, true, true, true])
  details.forEach(read => read.finish())
})

test('changing session never restarts details using the previous session selection', async t => {
  const { details, switchSession, view } = await openTransferredItem(t, true)
  switchSession()
  await view.flush()
  assert.equal(details.length, 4)
  assert.ok(details.every(read => read.signal?.aborted))
  details.forEach(read => read.finish())
})

test('transferred evidence coalesces repeated opens and releases displayed and pending images on exit', async t => {
  const { view, open, reads, urls, unmount } = await openTransferredItem(t)
  open(); open()
  const firstReadCount = reads.length
  for (const read of reads) read.finish()
  await view.flush()
  const displayed = view.nodes().find(node => node.type === 'img').props.src
  assert.equal(await resolveObjectURL(displayed).text(), '/files/one/content')
  open()
  const pending = reads.at(-1)
  assert.equal(pending.path, '/files/two/content')
  unmount()
  pending.finish()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual({
    firstReadCount, aborted: pending.signal?.aborted ?? false, created: urls.length, retained: urls.filter(url => resolveObjectURL(url)).length,
  }, { firstReadCount: 1, aborted: true, created: 1, retained: 0 })
})

test('failed evidence stays retryable and switching obligations discards the late response', async t => {
  const { view, reads, urls, choose, open } = await openTransferredItem(t)
  open()
  reads[0].reject(new Error('HTTP 403'))
  await view.flush()
  assert.match(view.nodes().find(node => node.props?.role === 'alert').props.children, /HTTP 403/)
  open()
  await choose('')
  reads[1].finish()
  await view.flush()
  assert.deepEqual({ reads: reads.length, aborted: reads[1].signal?.aborted ?? false, created: urls.length },
    { reads: 2, aborted: true, created: 0 })
})
