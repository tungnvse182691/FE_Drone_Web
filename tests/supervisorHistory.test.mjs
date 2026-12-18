import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { transform } from 'esbuild'

const sources = await Promise.all(['caseProgress', '(sup)/SupervisorHistory'].map(name =>
  readFile(new URL('../src/pages/' + name + '.tsx', import.meta.url), 'utf8')))
const { code } = await transform(sources.join('\n').replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })

function render(search, role = 'SUP', items = []) {
  const module = { exports: {} }
  let query
  const fixture = {
    React, useState: React.useState, useRef: React.useRef, useEffect: React.useEffect, useLayoutEffect: React.useLayoutEffect,
    useShallow: x => x, selectPm12Session: null, useAuthStore: () => [1, 'user', role],
    RoleCode: { SUPERVISOR: 'SUP' }, useLocation: () => ({ pathname: '/sup/history', search }),
    useNavigate: () => null, useSearchParams: () => [new URLSearchParams(search)],
    readOfficeProjectIds: () => new URLSearchParams(search).getAll('projectId'),
    caseSortOptions: [], createPmCursor: () => ({ offset: 0 }), resetPmCursor: cursor => cursor,
    useQuery: options => { query = options; return { data: { items }, isSuccess: true } },
    PmCursorPagination: () => null, isCaseId: value => value !== 'invalid',
    Link: ({ to, children }) => React.createElement('a', { href: typeof to === 'string' ? to : to.search }, children),
    triageService: { readCasePage: criteria => ({ items: [], ...criteria }) },
  }
  new Function('module', ...Object.keys(fixture), code)(module, ...Object.values(fixture))
  return { html: renderToStaticMarkup(React.createElement(module.exports.default)), query }
}

test('history denies PM, rejects ambiguous scope and distinguishes filtered results', () => {
  assert.equal(render('', 'PM').query, undefined)
  assert.equal(render('projectId=p&projectId=q').query.enabled, false)
  assert.match(render('').html, /Chưa có hồ sơ trên trang này/)
  assert.match(render('status=OPEN').html, /Không tìm thấy hồ sơ phù hợp/)
  assert.doesNotMatch(render('status=toString').html, /Xóa lọc/)
})

test('history preserves server filters and row scope, with no inferred report count', () => {
  const { html, query } = render('status=OPEN&q=CASE1', 'SUP', [
    { id: 'a', caseCode: 'CASE1', status: 'OPEN', projectId: 'p', reportIds: ['r1', 'r2'] },
    { id: 'b', status: 'UNASSIGNED' },
  ])
  assert.ok(query.queryKey.includes('OPEN'))
  assert.match(html, /status=OPEN&amp;q=CASE1&amp;caseId=a&amp;caseProjectId=p/)
  assert.match(html, /caseId=b&amp;caseProjectId=unassigned/)
  assert.match(html, /<td>2<\/td><td><span class="case-state"/)
  assert.match(html, /<td>—<\/td>/)
  assert.doesNotMatch(render('projectId=p', 'SUP', [{ id: 'a', projectId: 'p' }]).html, /caseProjectId/)
})
