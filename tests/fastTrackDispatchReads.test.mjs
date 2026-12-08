import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/api/services/fastTrackService.ts', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'ts', format: 'cjs' })

test('Fast Track reads each transferred item once per dispatch load and checks the source crew binding', async () => {
  const detailReads = []
  const taskReads = []
  let assignmentId = 'assignment'
  const item = {
    id: 'item', defectId: 'defect', obligationId: 'obligation', version: '1',
    state: 'Assigned', mode: 'FastTrack', checklistVersion: 'checklist',
    currentBinding: { taskId: 'task', assignmentId: 'assignment', policyRevisionId: 'revision' },
  }
  const controller = new AbortController()
  const dependencies = {
    '../../store/authStore': { useAuthStore: { getState: () => ({ user: { role: 'PROJECT_MANAGER' } }) } },
    './repairWorkflowService': { repairWorkflowService: {
      packages: async () => [], defects: async () => [],
      transferredIn: async () => [{ originProjectId: 'origin', packageId: 'package', currentRepairItemId: item.id }],
      detail: async (...args) => { detailReads.push(args); return item },
    } },
    '../client': { apiClient: { get: async () => ({ data: { defectTypeCode: 'CRACK' } }) } },
    './workflowCollection': { workflowCollection: async (...args) => {
      taskReads.push(args)
      return [{ id: 'task', projectId: 'origin', defectId: item.defectId, assignmentId, taskCode: 'FIELD-1', assignedToUserId: 'crew' }]
    } },
    './fastTrackJournal': { fastTrackPending: () => null },
  }
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name] ?? {})
  const { fastTrackService } = module.exports
  const [first] = await fastTrackService.getDefects('receiving', controller.signal)
  assert.equal(first.assignedCrewId, 'crew')
  assert.equal(first.fieldTaskCode, 'FIELD-1')
  assert.equal(first.policyRevisionId, 'revision')
  assert.deepEqual(detailReads, [['receiving', 'package', 'item', controller.signal]])
  assert.deepEqual(taskReads, [['/projects/origin/field-inspection-tasks', 'origin', controller.signal]])

  assignmentId = 'old-assignment'
  const [second] = await fastTrackService.getDefects('receiving', controller.signal)
  assert.equal(second.crewReadState, 'error')
  assert.equal(second.assignedCrewId, undefined)
  assert.equal(detailReads.length, 2)
  assert.equal(taskReads.length, 2)
})

test('Fast Track assignment stops after a session change during source preparation', async () => {
  let authEpoch = 1
  let journalCalls = 0
  const dependencies = {
    '../../store/authStore': {
      useAuthStore: { getState: () => ({ authEpoch, user: { role: 'PROJECT_MANAGER' } }) },
    },
    './fastTrackJournal': {
      fastTrackPending: () => null,
      fastTrackCommand: () => { journalCalls++ },
    },
    './fastTrackFormSources': {
      fastTrackFormSources: {
        readDefect: async () => { throw new Error('Must not read the defect under the new session') },
      },
    },
  }
  const module = { exports: {} }
  new Function('module', 'require', code)(module, name => dependencies[name] ?? {})
  const { fastTrackService } = module.exports
  let releaseCrews
  fastTrackService.getCrews = () => new Promise(resolve => { releaseCrews = resolve })
  const assignment = fastTrackService.executeDispatch({
    projectId: 'project',
    items: [{ itemId: 'item', packageId: 'package', defectId: 'defect' }],
    crewName: 'crew', notes: 'Kiểm tra hiện trường.',
  })

  authEpoch++
  releaseCrews([{ id: 'crew' }])
  await assert.rejects(assignment, /Phiên Fast Track đã thay đổi/)
  assert.equal(journalCalls, 0)
})
