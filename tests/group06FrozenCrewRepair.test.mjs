import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = path => readFileSync(new URL('../src/pages/' + path, import.meta.url), 'utf8')

test('Q10 opens package evidence from an inline thumbnail', () => {
  const execution = source('(sup)/evidence-closeout/PackageExecutionPanel.tsx')
  assert.match(execution, /<ResultPhotoGallery/, 'Frozen package evidence cards show thumbnails before the original is opened')
})

test('Q12 keeps the current execution round visible above expandable prior rounds', () => {
  const execution = source('(sup)/evidence-closeout/PackageExecutionPanel.tsx')
  assert.doesNotMatch(execution, /Xem vòng/, 'Frozen SUP execution expands prior rounds instead of replacing the current round')
  assert.match(execution, /<details[\s\S]*?<summary>Vòng/)
})

test('Q11 uses a decision selector with an explicit ungraded state on each NORMAL row', () => {
  const approval = source('(sup)/proposal-approval/SupervisorPackageDetail.tsx')
  assert.match(approval, /<select[\s\S]*?<option value="">Chọn đánh giá<\/option>/)
})

test('Q09 task details use the operations thumbnail and expose only one Back action', () => {
  const task = source('(pm)/field-tasks/CrewTaskDetail.tsx')
  assert.match(task, /<ResultPhotoGallery[\s\S]*?previewEvidence/)
  const entry = source('(pm)/FieldTasks.tsx')
  assert.doesNotMatch(entry, /onClick=\{back\}>Danh sách nhiệm vụ/)
})

test('PM action dialogs put a readable cancel action before confirmation', () => {
  const dialog = source('(pm)/field-tasks/CrewActionDialog.tsx')
  assert.match(dialog, />Hủy<\/button>[\s\S]*?\{children\}/)
})
