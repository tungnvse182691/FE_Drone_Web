import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/components/layout/officeProjectRoute.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })
const module = { exports: {} }
new Function('module', code)(module)
const { officeProjectRoute, officeProjectDestination } = module.exports

test('explicit field task notification keeps its original task project and pinned record', () => {
  const search = '?projectId=workspace&taskProjectId=task-project&taskId=task&submissionId=submission&revisionId=rev'
  const route = officeProjectRoute('/pm/field-tasks', search)
  assert.equal(route.pinned, true)
  assert.equal(route.projectRef, 'task-project')
  assert.equal(new URLSearchParams(search).get('submissionId'), 'submission')
  assert.deepEqual(officeProjectDestination(route, 'another'), {
    pathname: '/pm/field-tasks', search: 'projectId=another',
  })
})

test('a historical record without project waits for its authorized readback', () => {
  const route = officeProjectRoute('/sup/acceptance/package', '?itemId=item&run=execution')
  assert.equal(route.projectRef, null)
  assert.equal(route.pinned, true)
  assert.equal(route.listPath, 'acceptance')
})

test('legacy survey filters retain their project until an explicit project switch', () => {
  const route = officeProjectRoute('/pm/surveys', '?flightProject=old&flightSearch=filter')
  assert.equal(route.projectRef, 'old')
  assert.equal(route.pinned, false)
  assert.deepEqual(officeProjectDestination(route, 'new'), {
    pathname: '/pm/surveys', search: 'projectId=new',
  })
})

test('field observations preserve their tab and clear the selected observation on project switch', () => {
  const route = officeProjectRoute('/pm/ai-inbox', '?tab=field-observations&projectId=old&observationId=obs')
  assert.equal(route.inbox, false)
  assert.equal(route.pinned, true)
  assert.deepEqual(officeProjectDestination(route, 'new'), {
    pathname: '/pm/ai-inbox', search: 'tab=field-observations&projectId=new',
  })
})

test('inbox triage, global lists, and the SUP alignment queue retain their dedicated scopes', () => {
  const triage = officeProjectRoute('/sup/cases', '?projectId=UNASSIGNED')
  assert.equal(triage.projectRef, null)
  assert.equal(triage.triage, true)
  assert.deepEqual(officeProjectDestination(officeProjectRoute('/pm/alignment', ''), 'road'), {
    pathname: '/pm/projects/road/alignment', search: '',
  })
  for (const path of ['/sup/alignment', '/sup/notifications', '/sup/drones', '/pm/projects', '/pm/personnel']) {
    assert.equal(officeProjectRoute(path, ''), null)
  }
})

test('PM and SUP report routes share the header project scope', () => {
  for (const role of ['pm', 'sup']) {
    for (const page of ['reports', 'risk-analytics']) {
      const pathname = `/${role}/${page}`
      const route = officeProjectRoute(pathname, '?projectId=old')
      assert.equal(route.projectRef, 'old')
      assert.equal(route.pinned, false)
      assert.deepEqual(officeProjectDestination(route, 'next'), { pathname, search: 'projectId=next' })
    }
  }
})

test('the stock dossier pins its project and switches projects through Kho lỗi', () => {
  const route = officeProjectRoute('/pm/defect-stock/defect-1', '?projectId=project-1')
  assert.equal(route.pinned, true)
  assert.equal(route.projectRef, 'project-1')
  assert.deepEqual(officeProjectDestination(route, 'project-2'), {
    pathname: '/pm/defect-stock', search: 'projectId=project-2',
  })
})
