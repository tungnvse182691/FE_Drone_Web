import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/repair-proposals/RepairItemActions.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
const module = { exports: {} }
const PanelShell = ({ title }) => React.createElement('section', null, title)
new Function('module', 'React', 'useState', 'useEffect', 'useRef', 'useSubmitGuard', 'useToastStore', 'useCaseNavigationState', 'PanelShell', 'PanelButton', code)(
  module, React, React.useState, React.useEffect, React.useRef, () => ({}), () => ({}), () => {}, PanelShell, 'button',
)

const render = (items, isPM = false) => renderToStaticMarkup(React.createElement(module.exports.RepairItemActions, {
  projectId: 'project', packageId: 'package', isPM, isSupervisor: !isPM, items,
}))

test('Supervisor correction panel requires a Normal item with an effective, correctable decision', () => {
  assert.equal(render([
    { id: 'ready', mode: 'Normal', state: 'ReadyToAssign' },
    { id: 'cancelled', mode: 'Normal', state: 'Cancelled', effectiveDecisionId: 'old' },
    { id: 'fast', mode: 'FastTrack', state: 'Confirmed', effectiveDecisionId: 'fast-decision' },
    { id: 'missing', mode: 'Normal', state: 'Confirmed' },
  ]), '')
  for (const state of ['Confirmed', 'CorrectionRequired']) {
    assert.match(render([{ id: 'normal', mode: 'Normal', state, effectiveDecisionId: 'head' }]), /Xử lý ngoại lệ và hiệu chỉnh/)
  }
})

test('PM retains exception actions on items without an effective decision', () => {
  assert.match(render([{ id: 'normal', mode: 'Normal', state: 'Cancelled' }], true), /Xử lý ngoại lệ và hiệu chỉnh/)
})
