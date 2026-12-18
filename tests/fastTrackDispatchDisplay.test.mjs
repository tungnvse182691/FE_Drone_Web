import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const source = await readFile(new URL('../src/pages/(pm)/fast-track/CrewResults.tsx', import.meta.url), 'utf8')
const { code } = await transform(source.replace(/^import .*$/gm, ''), { loader: 'tsx', format: 'cjs' })

function render(readOnly, view) {
  const module = { exports: {} }
  const params = new URLSearchParams({ projectId: 'project', view, canReview: 'true' })
  const result = { kind: 'FAST_TRACK', taskId: 'task', before: [{ fileId: 'before' }], after: [{ fileId: 'after' }] }
  const items = [
    { ...result, resultId: '1', resultCode: 'R1', state: 'PENDING_PM', canReview: true },
    { ...result, resultId: '2', resultCode: 'R2', state: 'ACCEPTED', canReview: false },
    { ...result, resultId: '3', resultCode: 'R3', state: 'ACCEPTED', kind: 'OBSERVATION', canReview: false },
  ]
  let criteria
  const empty = () => null
  const dependencies = {
    React, useRef: React.useRef, useState: React.useState, useSearchParams: () => [params],
    useCrewProjects: () => ({ allowed: true, catalog: {}, scope: 'session' }),
    useQuery: ({ queryFn }) => { queryFn({}); return { isSuccess: true, data: { items } } },
    crewTaskService: { resultList: (_, filters) => { criteria = filters } },
    crewInput: 'crew-input', CrewError: empty, crewTime: () => '', ArrowRight: empty,
    crewTaskUrl: () => '', crewPolicyUrl: () => '', SlidersHorizontal: empty,
    Link: ({ children, to }) => React.createElement('a', { href: to }, children),
    ResultPhotoGallery: ({ groups }) => groups.map(group => group.photos[0].photo.fileId).join('/'),
  }
  new Function('module', ...Object.keys(dependencies), code)(module, ...Object.values(dependencies))
  const html = renderToStaticMarkup(React.createElement(module.exports.CrewResults, { readOnly, basePath: readOnly ? '/sup' : '/pm' }))
  return { html, criteria }
}

test('SUP only sees accepted fast-track evidence even with a PM query string', () => {
  const { html, criteria } = render(true, 'results')
  assert.equal(criteria.canReview, false)
  assert.equal(criteria.kind, 'FAST_TRACK')
  assert.match(html, /sg-result/)
  assert.match(html, /R2/)
  assert.match(html, /before\/after/)
  assert.match(html, /\/sup\/fast-track\?.*resultId=2.*resultTaskId=task/)
  assert.doesNotMatch(html, /R1|R3|Hậu kiểm|\/pm\//)
})

test('PM can open all results and review only pending rows with permission', () => {
  const { html, criteria } = render(false, 'results')
  assert.equal(criteria.canReview, true)
  assert.equal(criteria.kind, undefined)
  assert.equal(html.match(/Hậu kiểm/g)?.length, 1)
  assert.equal(html.match(/crew-result-card/g)?.length, 3)
  assert.match(html, /\/pm\/fast-track\?.*resultId=1.*resultTaskId=task/)
  assert.equal(render(false, 'fast').criteria.kind, 'FAST_TRACK')
})
