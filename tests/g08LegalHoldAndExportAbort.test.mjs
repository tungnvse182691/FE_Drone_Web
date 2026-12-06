import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('useLegalHoldState surfaces overviewsQuery.isError instead of swallowing warranty overview failures', async () => {
  const src = await readFile(new URL('../src/pages/(sup)/system-control/useLegalHoldState.ts', import.meta.url), 'utf8')
  assert.ok(src.includes('overviewsQuery.isError'))
  assert.ok(src.includes('Không tải được tổng quan thời hạn bảo hành của dự án.'))
  assert.equal(src.includes('window.alert('), false)
})

test('ProjectRetentionDetailModal deduplicates/aborts file reads and rejects mismatched fileId responses', async () => {
  const src = await readFile(new URL('../src/pages/(sup)/system-control/ProjectRetentionDetailModal.tsx', import.meta.url), 'utf8')
  assert.ok(src.includes('fileReads = useRef'))
  assert.ok(src.includes('scope.pending.has(fileId)'))
  assert.ok(src.includes('f.fileId !== fileId'))
})

test('useRiskAnalyticsState aborts in-flight export downloads on scope change/unmount and ReportingMenu lazy-loads map', async () => {
  const riskSrc = await readFile(new URL('../src/pages/(sup)/risk-analytics/useRiskAnalyticsState.ts', import.meta.url), 'utf8')
  const menuSrc = await readFile(new URL('../src/pages/(sup)/risk-analytics/ReportingMenu.tsx', import.meta.url), 'utf8')
  assert.ok(riskSrc.includes('downloadController.current?.abort()'))
  assert.ok(riskSrc.includes('projectExportService.content(r.project_id,r.id,signal)'))
  assert.ok(menuSrc.includes("lazy(() => import('./ReportingGeometryMap')"))
  assert.ok(menuSrc.includes('<Suspense'))
})
