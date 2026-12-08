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
const dependencies = {
  React, useState: initial => React.useState(state++ === 5 ? sources : initial),
  useEffect: React.useEffect, localStorage: { getItem: () => '{"sourceTaskId":"source","measurementScope":""}' },
  fastTrackStorage: () => '', fastTrackPending: () => null,
  isFieldMeasurementCode: () => false, measurementTypeLabel: () => 'Loại đo',
  parseFieldDueAt: Date.parse, fieldTimeInput: () => '',
  fastTrackCrewName: () => '', CircleAlert, CircleCheck, Send, X,
}
new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))

function render(pins) {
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
