import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('MANUAL-QA-13 & MANUAL-QA-21: DrawerReporterInfo embeds DrawerReportDetails with phone slot and removes external OSM link', async () => {
  const infoSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/DrawerReporterInfo.tsx', import.meta.url),
    'utf8',
  )
  const detailsSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/DrawerReportDetails.tsx', import.meta.url),
    'utf8',
  )
  const drawerSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/ReviewDetailDrawer.tsx', import.meta.url),
    'utf8',
  )

  assert.ok(infoSrc.includes('<DrawerReportDetails'), 'DrawerReporterInfo must embed DrawerReportDetails inside Thông Tin Hồ Sơ')
  assert.ok(detailsSrc.includes('data-testid="report-phone"'), 'DrawerReportDetails must render reporter phone slot')
  assert.equal(detailsSrc.includes('openstreetmap.org'), false, 'DrawerReportDetails must remove external OpenStreetMap link')
  assert.equal(detailsSrc.includes('Xem vị trí ảnh'), false, 'DrawerReportDetails must remove Xem vị trí ảnh external anchor')
  assert.equal(
    (drawerSrc.match(/<DrawerReportDetails/g) || []).length,
    1,
    'ReviewDetailDrawer should only render standalone DrawerReportDetails for LINKED cases, not duplicate it below the map',
  )
})

test('MANUAL-QA-14 & MANUAL-QA-15: RoutingMapView removes persistent map-summary debug block and tucks historical toggle into advanced details', async () => {
  const mapSrc = await readFile(
    new URL('../src/pages/(pm)/ai-review/RoutingMapView.tsx', import.meta.url),
    'utf8',
  )
  assert.equal(mapSrc.includes('data-testid="map-summary"'), false, 'Persistent technical map-summary block must be removed')
  assert.ok(mapSrc.includes('data-testid="routing-map-advanced"'), 'Historical route version checkbox must be tucked in collapsible advanced details')
  assert.ok(mapSrc.includes('không đồng nghĩa ngoài phạm vi'), 'Contextual warning for unavailable geometry must remain honest')
})
