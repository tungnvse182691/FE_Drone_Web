import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/repair-proposals/RepairItemActions.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })
const module = { exports: {} }
const ArcButton = ({ children, ...props }) => React.createElement('button', props, children)
new Function('module', 'React', 'useState', 'useEffect', 'useRef', 'useSubmitGuard', 'useToastStore', 'useCaseNavigationState', 'ArcButton', 'PanelButton', 'AppDialog', 'proposalModeLabel', 'proposalStateLabel', 'Field', 'Feedback', code)(
  module, React, React.useState, React.useEffect, React.useRef, () => ({}), () => ({}), () => {}, ArcButton, 'button', () => null, String, String, () => null, () => null,
)

const render = (item, isPM = false) => renderToStaticMarkup(React.createElement(module.exports.RepairItemActionTrigger, {
  projectId: 'project', packageId: 'package', itemIndex: 0, isPM, isSupervisor: !isPM, item, onDone: () => {},
}))

test('Supervisor correction button requires a Normal item with an effective, correctable decision', () => {
  for (const ineligible of [
    { id: 'ready', mode: 'Normal', state: 'ReadyToAssign' },
    { id: 'cancelled', mode: 'Normal', state: 'Cancelled', effectiveDecisionId: 'old' },
    { id: 'fast', mode: 'FastTrack', state: 'Confirmed', effectiveDecisionId: 'fast-decision' },
    { id: 'missing', mode: 'Normal', state: 'Confirmed' },
  ]) {
    assert.equal(render(ineligible, false), '')
  }
  for (const state of ['Confirmed', 'CorrectionRequired']) {
    assert.match(render({ id: 'normal', mode: 'Normal', state, effectiveDecisionId: 'head' }, false), /Hiệu chỉnh quyết định/)
  }
})

test('PM retains exception actions on items without an effective decision', () => {
  assert.match(render({ id: 'normal', mode: 'Normal', state: 'Cancelled' }, true), /Xử lý ngoại lệ/)
})
