import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React, { useState } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/OfflineCoordination.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.trim().replace(/^import .+$/gm, ''), { loader: 'tsx', format: 'cjs', jsx: 'transform', tsconfigRaw: { compilerOptions: { jsx: 'react' } } })

function render(role, search = '', initialSync = false) {
  const state = { authEpoch: 1, user: { role, id: 'user' } }
  const project = { id: 'project', code: 'P', name: 'Project' }
  const row = { id: 'package-id', projectId: project.id, sourceBatchId: 'batch-id', cipherPackageJson: 'private-field' }
  const mocks = {
    React, useState, RoleCode: { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUP' },
    useAuthStore: Object.assign(selector => selector(state), { getState: () => state }),
    useSearchParams: () => [new URLSearchParams(search.includes('projectId=') ? search : 'projectId=project&' + search)],
    projectCatalogQuery: () => ({ catalog: true }),
    useQuery: options => options.catalog ? { data: [project] } : {},
    selectPm12Session: () => state,
    pm12InfiniteQueryOptions: (_, operation, scope) => {
      assert.equal(operation, 'ReadProjectsOfflinePackages')
      assert.equal(scope.projectId, project.id)
      return { queryKey: [] }
    },
    useInfiniteQuery: options => ({ data: options.select({ pages: [{ items: [row] }], pageParams: [] }) }),
    Search: () => null, RefreshCw: () => null, ChevronDown: () => null, Radio: () => null,
    OfflinePackagePrepare: () => 'prepare-action',
  }
  const mod = {}
  new Function('module', ...Object.keys(mocks), code)(mod, ...Object.values(mocks))
  return renderToStaticMarkup(React.createElement(mod.exports.OfflineCoordination, { initialSync }))
}

test('PM only sees package summaries even on legacy sync or grant links', () => {
  for (const query of ['', 'tab=sync', 'tab=grants', 'tab=devices']) {
    const html = render('PM', query, true)
    assert.match(html, /<details.*package-id.*batch-id/)
    assert.doesNotMatch(html, /prepare-action|Tra cứu hồ sơ|private-field|<table/)
  }
})

test('Supervisor has package table and scoped lookup without conflict writes', () => {
  const html = render('SUP')
  assert.match(html, /<table.*package-id.*batch-id.*prepare-action/)
  assert.doesNotMatch(html, /private-field/)
  assert.match(render('SUP', '', true), /Loại hồ sơ.*Mã hồ sơ/)
  assert.doesNotMatch(source, /\.revoke\(|OfflineSyncResults|OfflineSupervisorActions|\.list\(/)
})

test('out-of-scope projects and unsupported roles do not load package rows', () => {
  assert.doesNotMatch(render('SUP', 'projectId=other'), /package-id|prepare-action/)
  assert.doesNotMatch(render('CREW'), /package-id|prepare-action/)
})
