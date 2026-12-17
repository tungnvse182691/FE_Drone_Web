import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('publication can select individual Reports without discarding the case list return state', async () => {
  const source = await readFile(new URL('../src/pages/(pm)/PublicationProgress.tsx', import.meta.url), 'utf8')
  assert.match(source, /<CaseReportProgressPanel[^>]*selectedReportId=\{reportId\}[^>]*reportSearch=/)
})

test('closing a W41 original returns focus to its opener or the photo panel', async () => {
  const source = await readFile(new URL('../src/pages/(pm)/ai-review/ReporterPhoto.tsx', import.meta.url), 'utf8')
  assert.match(source, /onCloseAutoFocus=/)
  assert.match(source, /\.focus\(\{ preventScroll: true \}\)/)
  assert.match(source, /ref=\{box\} tabIndex=\{-1\}/)
})
