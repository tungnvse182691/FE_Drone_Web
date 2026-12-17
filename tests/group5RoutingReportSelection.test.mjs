import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const read = path => readFile(new URL('../src/pages/(pm)/' + path, import.meta.url), 'utf8')

test('SUP routing can select a sibling Report without leaving the case or adding a Back step', async () => {
  const queue = await read('ai-review/OperationsCaseInbox.tsx')
  const reports = await read('ai-review/CaseReportProgressPanel.tsx')
  assert.ok(queue.includes('selectedReportId={reportId}'), 'routing must render the Report picker')
  assert.ok(queue.includes("next.set('reportId', id)"), 'the chosen Report must become the W07 route target')
  assert.ok(reports.includes('state={state} replace'), 'selection must preserve Back state and replace the detail URL')
})

test('PM queue keeps readiness inline and stages additional criteria in a modal', async () => {
  const queue = await read('ai-review/OperationsCaseInbox.tsx')
  assert.ok(queue.includes('aria-label="Mức sẵn sàng của điểm"'))
  assert.ok(queue.includes('title="Lọc hàng chờ xác minh"'), 'the advanced filters must open in a dialog')
  assert.ok(queue.includes('Áp dụng'), 'filter edits should apply together')
})

test('SUP routing keeps the dossier heading and Report picker outside the keyed W07 view', async () => {
  const view = await read('ai-review/OperationsCaseDetail.tsx')
  assert.match(view, /<CaseHeading[^>]+title="[^"]+"[^>]*>\s*\{reportPicker\}\s*<RoutingReportDetail key=\{reportId\}/)
})

test('the selected Report keeps its keyboard focus target after navigation', async () => {
  const reports = await read('ai-review/CaseReportProgressPanel.tsx')
  assert.doesNotMatch(reports, /reportSearch && row\.reportId !== selectedReportId/)
  assert.match(reports, /<Link[^>]*aria-current=\{isSelected/)
})

test('the Report picker presents paged sequence, Report content, progress and an action', async () => {
  const reports = await read('ai-review/CaseReportProgressPanel.tsx')
  assert.match(reports, /<table className="case-list-table">/)
  assert.match(reports, /cursor\.offset \+ index \+ 1/)
  assert.match(reports, /row\.description/)
  assert.match(reports, /<ReportProgress progress=\{row.progress\}/)
})
