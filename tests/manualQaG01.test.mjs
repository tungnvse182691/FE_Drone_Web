import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-01: branch preview disclaimer is shown only when viewing a local branch (!isMain) or inside AlignmentAddBranchModal', async () => {
  const segmentsTabSrc = await readFile(
    new URL('../src/pages/(pm)/alignment/SidebarSegmentsTab.tsx', import.meta.url),
    'utf8',
  )
  const addBranchSrc = await readFile(
    new URL('../src/pages/(pm)/alignment/AlignmentAddBranchModal.tsx', import.meta.url),
    'utf8',
  )

  assert.ok(
    segmentsTabSrc.includes('{!isMain && ('),
    'SidebarSegmentsTab must gate branch preview disclaimer on !isMain (selectedTargetType !== MAINLINE)',
  )
  assert.equal(
    segmentsTabSrc.includes('(onOpenAddBranchModal || branches.length > 0)'),
    false,
    'SidebarSegmentsTab must not render branch preview disclaimer on MAINLINE',
  )
  assert.ok(
    segmentsTabSrc.includes('Nhánh hiện chỉ xem trước cục bộ, chưa lưu máy chủ.'),
    'SidebarSegmentsTab must retain honest branch preview warning when viewing a local branch',
  )
  assert.ok(
    addBranchSrc.includes('Chỉ xem trước cục bộ (chưa lưu máy chủ)'),
    'AlignmentAddBranchModal must retain honest branch preview warning',
  )
})

test('MANUAL-QA-03: Sidebar footer displays exact company identity without old taglines and wraps cleanly', async () => {
  const sidebarSrc = await readFile(
    new URL('../src/components/layout/Sidebar.tsx', import.meta.url),
    'utf8',
  )

  const expectedName = 'CÔNG TY TNHH XÂY DỰNG BÊ TÔNG HOÀNG HẢI'
  assert.ok(sidebarSrc.includes(expectedName), 'Sidebar footer must contain exact company name')
  assert.ok(
    sidebarSrc.includes(`title="${expectedName}"`),
    'Collapsed Sidebar HH badge must have exact company name as tooltip title',
  )
  assert.equal(
    sidebarSrc.includes('Hoàng Hải Infrastructure OS'),
    false,
    'Sidebar footer must remove old Hoàng Hải Infrastructure OS string',
  )
  assert.equal(
    sidebarSrc.includes('TCVN 8819:2011 · Zero Money'),
    false,
    'Sidebar footer must remove old TCVN 8819:2011 · Zero Money tagline',
  )
  assert.equal(
    sidebarSrc.includes('Hoàng Hải RoadGuard · TCVN 8819:2011'),
    false,
    'Sidebar collapsed badge must remove old tooltip title',
  )
  assert.ok(
    sidebarSrc.includes('whitespace-normal break-words'),
    'Sidebar footer company name must wrap naturally instead of truncating',
  )
})
