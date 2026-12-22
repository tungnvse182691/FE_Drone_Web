import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/repair-proposals/ProposalSourcePanel.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .+$/gm, ''), { loader: 'tsx', format: 'cjs' })

const displayCodes = { exports: {} }
const displayCodeSource = await readFile(new URL('../src/utils/shortDisplayCodes.ts', import.meta.url), 'utf8')
new Function('module', (await transform(displayCodeSource, { loader: 'ts', format: 'cjs' })).code)(displayCodes)

test('proposal source starts FIELD discovery independently and stops detail reads on close', async () => {
  const module = { exports: {} }
  let close, finishDefect, finishList
  const calls = []
  const apiClient = { get: () => new Promise(resolve => { finishDefect = resolve }) }
  const workflowCollection = (path, projectId, signal) => new Promise(resolve => {
    calls.push({ path, projectId, signal })
    finishList = resolve
  })
  const fieldTaskReadService = { read: async () => { calls.push('task') } }
  const triageGeometryService = { routes: async () => { calls.push('route'); return [] } }
  const hooks = {
    shortDisplayCodes: displayCodes.exports.shortDisplayCodes,
    useState: value => [value, () => {}],
    useCallback: callback => callback,
    useEffect: effect => { close = effect() },
    useDefectTypeNames: () => ({ names: {} }),
  }
  const React = { createElement: () => null }
  new Function('module', 'apiClient', 'workflowCollection', 'fieldTaskReadService', 'triageGeometryService', 'React', 'Icon', 'DefectSourcesPanel', ...Object.keys(hooks), code)(
    module, apiClient, workflowCollection, fieldTaskReadService, triageGeometryService, React, null, null, ...Object.values(hooks),
  )
  module.exports.ProposalSourcePanel({ projectId: 'project', defectId: 'defect' })
  assert.equal(calls[0]?.path, '/projects/project/field-inspection-tasks')
  assert.equal(calls[0].projectId, 'project')
  close()
  assert.equal(calls[0].signal?.aborted, true)
  finishDefect({ data: { id: 'defect', projectId: 'project' } })
  finishList([{ id: 'task', projectId: 'project', defectId: 'defect' }])
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(calls.length, 1)
})
