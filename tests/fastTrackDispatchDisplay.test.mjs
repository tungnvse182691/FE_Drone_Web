import { CircleAlert, CircleCheck, Send, X } from 'lucide-react'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
const module = { exports: {} }
let sources
let state
let draft
const dependencies = {
  React, useState: initial => React.useState(state++ === 5 ? sources : initial),
  useEffect: React.useEffect, localStorage: { getItem: () => JSON.stringify(draft) },
  fastTrackStorage: () => '', fastTrackPending: () => null,
  isFieldMeasurementCode: () => false, measurementTypeLabel: () => 'Loại đo',
  parseFieldDueAt: Date.parse, fieldTimeInput: () => '',
  fastTrackCrewName: () => '', CircleAlert, CircleCheck, Send, X,
}
new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))

function render(pins, fields = {}) {
  draft = { sourceTaskId: 'source', measurementScope: '', ...fields }
  state = 0
  sources = [{ id: 'source', defectId: 'defect', pins, requiredMeasurementType: 1 }]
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
  assert.match(html, /id="fast-track-scope-error"[^>]*>Tổng phạm vi và chỉ dẫn vượt 1.000 ký tự/)
})

test('dispatch uses one field for instructions and contains no supplementary directive input', () => {
  const html = render({ sourceKind: 'REPORTER' })
  assert.doesNotMatch(html, /Ghi chú chỉ đạo bổ sung|aria-label="Chỉ đạo giao việc"/)
  assert.match(html, /maxLength="1000"/i)
})
