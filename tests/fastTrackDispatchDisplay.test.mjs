import { CircleAlert, CircleCheck, Send, X } from 'lucide-react'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build, transform } from 'esbuild'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
const uiBundle = await build({
  stdin: { contents: "export { Select } from './src/components/arc/select/select'; export { shortDisplayCode } from './src/utils/shortDisplayCodes'", resolveDir: process.cwd() },
  bundle: true, write: false, format: 'cjs', platform: 'node', packages: 'external', loader: { '.css': 'empty', '.module.css': 'empty' },
})
const uiModule = { exports: {} }
new Function('module', 'exports', 'require', uiBundle.outputFiles[0].text)(uiModule, uiModule.exports, createRequire(import.meta.url))
const module = { exports: {} }
let sources
let state
let draft
let selectProps
const dependencies = {
  RepairLocationPanel: () => null,
  Select: props => { selectProps = props; return React.createElement(uiModule.exports.Select, props) }, shortDisplayCode: uiModule.exports.shortDisplayCode,
  React, useState: initial => React.useState(state++ === 5 ? sources : initial),
  useEffect: React.useEffect, localStorage: { getItem: () => JSON.stringify(draft) },
  fastTrackStorage: () => '', fastTrackPending: () => null,
  isFieldMeasurementCode: () => false, measurementTypeLabel: () => 'Loại đo',
  parseFieldDueAt: Date.parse, fieldTimeInput: () => '',
  fastTrackCrewName: () => '', CircleAlert, CircleCheck, Send, X,
}
new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))

function render(pins, fields = {}, sourceFields = {}) {
  draft = { sourceTaskId: 'source', measurementScope: '', ...fields }
  state = 0
  sources = [{ id: 'source', defectId: 'defect', pins, requiredMeasurementType: 1, ...sourceFields }]
  return renderToStaticMarkup(React.createElement(module.exports.FastTrackDispatchModal, {
    projectId: 'project', isOpen: true, selectedDefectIds: ['defect'],
    selectedItems: [{ id: 'defect', defectId: 'defect', canAssign: true }],
    crewTeams: [], dispatchNotes: '',
  }))
}

test('Fast Track dispatch only shows the four optional geometry pins when present', () => {
  const pins = { sourceKind: 'REPORTER', surveyId: null, segmentSetId: null }
  const html = render(pins)
  assert.match(html, /Nguồn surveyId/)
  assert.match(html, /Nguồn segmentSetId/)
  assert.doesNotMatch(html, /Nguồn (layoutRevisionId|slabId|mapPublicationId|crsProfileRevisionId)/)
  const withPins = render({ ...pins, layoutRevisionId: 'layout', slabId: 'slab', mapPublicationId: 'map', crsProfileRevisionId: 'crs' })
  for (const field of ['layoutRevisionId', 'slabId', 'mapPublicationId', 'crsProfileRevisionId']) {
    assert.match(withPins, new RegExp(`Nguồn ${field}`))
  }
})

test('Fast Track dispatch attaches invalid deadline and combined instructions to their fields', () => {
  const html = render({ sourceKind: 'REPORTER' }, {
    dueAt: '2020-01-01T09:00',
    measurementScope: 'x'.repeat(1001),
  })
  assert.match(html, /aria-label="Hạn hoàn thành giao việc"[^>]*aria-invalid="true" aria-describedby="fast-track-due-error"/)
  assert.match(html, /id="fast-track-due-error"[^>]*>Hạn hoàn thành phải lớn hơn/)
  assert.match(html, /aria-label="Mô tả phạm vi giao việc"[^>]*aria-invalid="true" aria-describedby="fast-track-scope-error"/)
  assert.match(html, /id="fast-track-scope-error"[^>]*>Chỉ dẫn quá dài, vui lòng rút gọn nội dung/)
})

test('dispatch uses one field for instructions and contains no supplementary directive input', () => {
  const html = render({ sourceKind: 'REPORTER' })
  assert.doesNotMatch(html, /Ghi chú chỉ đạo bổ sung|aria-label="Chỉ đạo giao việc"/)
  assert.doesNotMatch(html, /maxLength="1000"|\/1000 ký tự/i)
  const long=render({sourceKind:'REPORTER'},{measurementScope:'x'.repeat(1001)})
  assert.ok(long.includes('x'.repeat(1001)))
  assert.match(long,/Chỉ dẫn quá dài, vui lòng rút gọn nội dung/)
})


test('dispatch source label stays short without leaking instructions or machine metadata', () => {
  const html = render({ sourceKind: 'FIELD' }, { sourceTaskId: '12345678-1234-4234-8234-123456789abc' }, {
    id: '12345678-1234-4234-8234-123456789abc',
    fieldInstructions: 'Nội dung dài [Vị trí PM đề xuất v1] metadata không hiển thị',
  })
  assert.match(html, /Phiếu đo hiện trường · FIELD-12345678/)
  assert.doesNotMatch(html, /Nội dung dài|Vị trí PM đề xuất v1|metadata không hiển thị/)
  assert.equal(selectProps.options[0].value, '12345678-1234-4234-8234-123456789abc')
  assert.match(render({ sourceKind: 'SURVEY' }), /Đợt khảo sát Drone/)
})
