import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const paths = ['../versionEtag.ts', 'surveyActions.ts', 'surveyCreateCommands.ts']
const sources = await Promise.all(paths.map(path =>
  readFile(new URL('../src/api/services/' + path, import.meta.url), 'utf8')))
const { code } = await transform(sources.map(source => source.replace(/^import .+$/gm, '')).join('\n'), {
  loader: 'ts', format: 'esm',
})
const inputs = 'const { surveyPlanningService, RoleCode, useAuthStore, sessionStorage } = globalThis.surveyOccurrenceReadbackFixture\n'
const storage = new Map()
const plannedAt = '2026-12-03T01:00:00.000Z'
const scope = [{ routeVersionId: 'route', segmentSetId: 'set', segmentIds: ['segment'], targetBand: 'SURFACE' }]
const plan = { id: 'series', plannedAt, scope, warrantyId: 'warranty',
  occurrences: [{ id: 'occurrence', status: 'IN_PROGRESS', surveyPlanId: 'occurrence-plan' }],
}
const task = { id: 'task', scope, operatorId: 'operator', version: 'task-version' }
const journalKey = 'rg_web_survey_create_actor_project'
let taskPlanId, summaries, listReads

globalThis.surveyOccurrenceReadbackFixture = {
  RoleCode: { PROJECT_MANAGER: 'PROJECT_MANAGER' },
  useAuthStore: { getState: () => ({ authEpoch: 1, user: { id: 'actor', role: 'PROJECT_MANAGER' } }) },
  sessionStorage: {
    getItem: key => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
  },
  surveyPlanningService: {
    async detail(project, id, kind) {
      assert.equal(project, 'project')
      assert.equal(id, kind === 'TASK' ? 'task' : 'series')
      return kind === 'TASK' ? { ...task, planId: taskPlanId } : plan
    },
    async records(project, kind) {
      assert.deepEqual([project, kind], ['project', 'TASK'])
      listReads++
      return summaries
    },
  },
}
const { surveyCreateCommands } = await import('data:text/javascript;base64,' + Buffer.from(inputs + code).toString('base64'))

function reset(planId, rows = []) {
  taskPlanId = planId
  summaries = rows
  listReads = 0
  storage.set(journalKey, JSON.stringify({
    actor: 'actor', projectId: 'project', planId: 'series', taskId: 'task', occurrenceId: 'occurrence',
    phase: 'READBACK', planKey: 'plan-key', taskKey: 'task-key',
    input: { scope, plannedAt, operatorId: 'operator', warrantyId: 'warranty',
      surveyType: 'PERIODIC', recurrence: { frequency: 'WEEKLY', untilWarrantyEnd: true } },
  }))
}

test('recurring create keeps the readback journal when the task belongs to a different occurrence plan', async () => {
  reset('other-occurrence-plan')
  await assert.rejects(surveyCreateCommands.run('project'), /chưa xác nhận lượt khảo sát/)
  assert.equal(surveyCreateCommands.pending('project').phase, 'READBACK')
  assert.equal(listReads, 0)
})

test('recurring create confirms the task by matching its list summary when detail omits planId', async () => {
  reset(undefined, [{ ...task, planId: 'occurrence-plan', version: 'another-version' }])
  await assert.rejects(surveyCreateCommands.run('project'), /chưa xác nhận lượt khảo sát/)
  summaries = [{ ...task, planId: 'occurrence-plan' }]
  await surveyCreateCommands.run('project')
  assert.equal(surveyCreateCommands.pending('project').phase, 'DONE')
  assert.equal(listReads, 2)
})
