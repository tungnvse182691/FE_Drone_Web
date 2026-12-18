import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8')

test('SUP alignment avoids probing optional singletons on mount', () => {
  const page = read('pages/(pm)/alignment/AlignmentApprovalList.tsx')
  assert.match(page, /projectSubmissionQuery\(epoch, project.id\),[^}]*enabled: false/)
  assert.match(page, /subQuery.refetch\(\)/)
  assert.match(page, /isPending && !subQuery.isFetching/)
})
test('dispatch shares the protected SUP layout on both routes', () => {
  const router = read('App.tsx').split('<SupLayout />')[1].split('</Route>')[0]
  for (const path of ['cases/:caseId?', 'ai-inbox']) assert.ok(router.includes('path="'+path+'" element={<DispatchPage />}'))
  assert.doesNotMatch(read('features/dispatch/DispatchPage.tsx'), /DispatchShell/)
})
test('attribution leaves MapLibre credit to the built-in control', () => {
  const map = read('utils/maplibre.ts')
  assert.doesNotMatch(map, /attribution:.*\| MapLibre/)
  assert.match(map, /map.areTilesLoaded\(\)/)
})
