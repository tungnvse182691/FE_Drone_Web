import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('Part A: Fast Track moves scope dropdown inline with SUP status icon, removes redundant version badge & banner, and removes dispatch heading icon', async () => {
  const [policySrc, dispatchSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/fast-track/PolicySection.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/fast-track/DispatchSection.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(policySrc, /data-testid="fasttrack-scope-select"/)
  assert.match(policySrc, /data-testid="fasttrack-coverage-status-icon"/)
  assert.match(policySrc, /Đã xác nhận và còn hiệu lực/)
  assert.match(policySrc, /Chưa được SUP phê duyệt/)
  assert.match(policySrc, /Xác nhận đã hết hiệu lực/)
  assert.match(policySrc, /CircleCheck/)
  assert.match(policySrc, /TriangleAlert/)
  assert.doesNotMatch(policySrc, /ĐÃ XUẤT BẢN/)
  assert.match(policySrc, /data-testid="fasttrack-policy-toolbar"/)

  assert.doesNotMatch(dispatchSrc, /bg-orange-500\/15/)
  assert.doesNotMatch(dispatchSrc, /<Users\b/)
})

test('Part B: Repair package detail uses vertical full-width layout with item pagination, no fixed 2-col gap, no nested cards or accordions', async () => {
  const [modalSrc, sourceSrc] = await Promise.all([
    readFile(new URL('../src/pages/(pm)/repair-proposals/ProposalDetailModal.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(pm)/repair-proposals/SourceDefectPanel.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(modalSrc, /data-testid="repair-package-vertical-layout"/)
  assert.doesNotMatch(modalSrc, /xl:grid-cols-\[minmax\(0,1fr\)_minmax\(0,1\.35fr\)\]/)
  assert.match(modalSrc, /const ITEMS_PAGE_SIZE = 4/)
  assert.match(modalSrc, /selectedItemId=\{selectedDetailItemId\}/)

  assert.doesNotMatch(sourceSrc, /<details\b/)
  assert.doesNotMatch(sourceSrc, /<PanelShell[^>]*icon=/)
  assert.doesNotMatch(sourceSrc, /<SectionTitle[^>]*icon=/)
  assert.match(sourceSrc, /Thông tin đối soát/)
  assert.match(sourceSrc, /Thông tin kỹ thuật/)
})

test('Part C & D: KPI map and technical segments match height with space-based pagination and remove decorative heading icons', async () => {
  const [menuSrc, sectionSrc] = await Promise.all([
    readFile(new URL('../src/pages/(sup)/risk-analytics/ReportingMenu.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/pages/(sup)/risk-analytics/RiskDeteriorationSection.tsx', import.meta.url), 'utf8'),
  ])

  assert.match(menuSrc, /data-testid="kpi-map-segments-grid"[^>]*items-stretch/)
  assert.doesNotMatch(menuSrc, /icon:\s*'assignment'/)
  assert.doesNotMatch(menuSrc, /icon:\s*'map'/)

  assert.match(sectionSrc, /const pageSize = useFittingPageSize\(segmentListRef, 3\.5\)/)
  assert.match(sectionSrc, /data-testid="kpi-geometry-map"/)
  assert.match(sectionSrc, /data-testid="kpi-technical-segments-panel"/)
  assert.match(sectionSrc, /data-testid="kpi-segments-pagination"/)
  assert.match(sectionSrc, /mt-auto shrink-0 border-t/)
})
