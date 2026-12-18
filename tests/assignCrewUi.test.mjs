import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/pages/(pm)/AssignCrew.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })

function mount(query) {
  const navigation = []
  const module = { exports: {} }
  const useSearchParams = () => [new URLSearchParams(query), next => navigation.push(next.toString())]
  const CrewPackageAssignment = () => React.createElement('form', { id: 'dispatch-package' })
  new Function('module', 'React', 'useSearchParams', 'CrewPackageAssignment', code)(module, React, useSearchParams, CrewPackageAssignment)
  return { tree: module.exports.AssignCrew(), navigation }
}

test('standard package deep links open the W28 review screen', () => {
  const { tree, navigation } = mount('projectId=p&packageId=k')
  assert.match(renderToStaticMarkup(tree), /dispatch-package/)
  assert.deepEqual(navigation, [])
})

for (const [link, destination] of [
  ['projectId=p&packageId=k&itemId=i&crewId=x', 'projectId=p&packageId=k'],
  ['projectId=p&view=legacy', 'projectId=p'],
  ['packageId=k&itemId=i', ''],
]) {
  test('legacy link requires explicit review before whole-package assignment · ' + link, () => {
    const { tree, navigation } = mount(link)
    const html = renderToStaticMarkup(tree)
    assert.match(html, /Không thể giao riêng từng hạng mục/)
    assert.doesNotMatch(html, /<form|type="submit"/)
    assert.deepEqual(navigation, [])
    const findButton = node => React.isValidElement(node) && (node.type === 'button'
      ? node : React.Children.toArray(node.props.children).map(findButton).find(Boolean))
    findButton(tree).props.onClick()
    assert.deepEqual(navigation, [destination])
  })
}

const packageSource = await readFile(new URL('../src/pages/(pm)/field-tasks/CrewPackageAssignment.tsx', import.meta.url), 'utf8')
const packageBuild = await transform(packageSource.replace(/^import .*$/gm, '') + '\nexport { PackageForm }', { loader: 'tsx', format: 'cjs' })

function packageDialog({ state = 'APPROVED', feasible = true, crewId = 'crew', etag = 'v1', plan = 'plan' } = {}) {
  const data = {
    package: { data: { packageId: 'k', routeId: 'r', state, planRevisionId: 'plan', items: [{ defectId: 'd', feasible }] }, etag },
    routes: [{ routeId: 'r', locked: false }], route: { routeId: 'r', sourceCurrent: true },
    crews: [{ userId: 'crew' }], policy: { ready: true, current: { revisionId: 'revision' } },
  }
  const deps = {
    React, useQueryClient: () => ({}), useNavigate: () => {}, useCrewCommand: () => ({ busy: false }),
    useQuery: ({ queryKey }) => ({ data: data[queryKey[3]], isSuccess: true }),
    useState: initial => [typeof initial === 'function' ? 'future' : { crewId, plan, policy: 'revision' }],
    parseFieldDueAt: () => Date.now() + 86400000, businessLabel: id => id, routeName: () => 'Route',
    CrewError: () => null, Route: () => null, ClipboardList: () => null, crewInput: 'crew-input',
    CrewActionDialog: ({ children }) => children(), CrewDialogActions: 'footer',
  }
  const module = { exports: {} }
  new Function('module', ...Object.keys(deps), packageBuild.code)(module, ...Object.values(deps))
  return renderToStaticMarkup(React.createElement(module.exports.PackageForm, { projectId: 'p', packageId: 'k', scope: 'pm' }))
}

test('W28 is unavailable for an unapproved package or any infeasible item', () => {
  assert.doesNotMatch(packageDialog({ state: 'SUBMITTED' }), /<form/)
  assert.doesNotMatch(packageDialog({ feasible: false }), /<form/)
})

test('W28 requires current crew, matching plan revision and ETag', () => {
  const blocked = /<button[^>]*disabled/
  assert.doesNotMatch(packageDialog(), blocked)
  assert.match(packageDialog(), /Xác nhận giao/)
  for (const stale of [{ crewId: 'other' }, { plan: 'old' }, { etag: null }]) assert.match(packageDialog(stale), blocked)
})
