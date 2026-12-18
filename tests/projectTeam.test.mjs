import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'

const RoleCode = { PROJECT_MANAGER: 'PM', SUPERVISOR: 'SUP' }
async function component(file, imports) {
  const source = await readFile(new URL('../src/pages/(pm)/project-overview/' + file + '.tsx', import.meta.url), 'utf8')
  const { code } = await transform(source, { loader: 'tsx', format: 'cjs', jsx: 'automatic' })
  const module = { exports: {} }
  const deps = { react: React, 'react/jsx-runtime': jsx, '../../../types/enums': { RoleCode }, ...imports }
  new Function('module', 'require', code)(module, id => deps[id] ?? {})
  return module.exports
}

const detail = await component('ProjectMemberDetail', {})
async function directory(viewer, active = true) {
  let operation
  const { ProjectMemberDirectory } = await component('ProjectMemberDirectory', {
    './ProjectMemberDetail': detail,
    '../../../store/authStore': { useAuthStore: () => [1, 'actor', viewer] },
    'zustand/react/shallow': { useShallow: f => f },
    '../../../api/pm12': { pm12InfiniteQueryOptions: (_, key) => { operation = key; return {} } },
    '@tanstack/react-query': {
      useQueryClient: () => ({}),
      useInfiniteQuery: ({ select }) => ({
        isSuccess: true,
        data: select({ pages: [{ items: [{ membershipId: 'm', userId: 'u', role: 'OPERATOR',
          displayName: 'Operator', status: 'ACTIVE', validFrom: '2026-12-03', validTo: null }] }] }),
      }),
    },
    axios: { isAxiosError: () => false },
    'lucide-react': { Search: () => null, UserPlus: () => null, ChevronDown: () => null },
    '@/components/arc/button/button': { Button: 'button' },
  })
  const html = renderToStaticMarkup(React.createElement(ProjectMemberDirectory, {
    projectId: 'project', projectName: 'Project', projectActive: active,
    view: viewer === 'SUP' ? 'memberships' : 'operations',
  }))
  return { html, operation }
}

test('PM uses operations, shows assignment and adds only to an active project', async () => {
  const { html, operation } = await directory('PM')
  assert.equal(operation, 'ListOperationsProjectMembers')
  assert.match(html, /<details open/)
  assert.match(html, /Xem chuyến bay/)
  assert.match(html, /Thêm thành viên/)
  assert.doesNotMatch((await directory('PM', false)).html, /Thêm thành viên/)
})

test('SUP uses membership dates and contact without operator flight or membership writes', async () => {
  const { html, operation } = await directory('SUP')
  assert.equal(operation, 'ListProjectMembers')
  assert.match(html, /<table/)
  assert.ok(html.includes('03/12/2026'))
  assert.match(html, /Liên hệ/)
  assert.doesNotMatch(html, /Thêm thành viên|Gỡ thành viên|Xem chuyến bay/)
})
