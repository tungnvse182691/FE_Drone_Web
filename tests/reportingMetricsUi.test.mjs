import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const file = new URL('../src/pages/(sup)/risk-analytics/ReportingMetricsPanel.tsx', import.meta.url)
const source = (await readFile(file, 'utf8')).replace(/^import\s+[\s\S]*?\sfrom\s+['"][^'"]+['"][^\S\n]*$/gm, '')
const { code } = await transform(source, { loader: 'tsx', format: 'cjs', jsx: 'transform' })
const module = { exports: {} }
new Function('module', 'React', 'useState', 'useEffect', 'metricLabels', code)(
  module, React, React.useState, React.useEffect, {},
)

const render = summary => renderToStaticMarkup(React.createElement(module.exports.ReportingMetricsPanel, {
  project: 'project',
  data: { filters: {}, metric: 'reportsReceived', summary, geometry: {}, items: {}, timeline: {} },
}))

test('KPI cards come from the selected project response, including a server-provided zero', () => {
  const loading = render({ loading: true })
  assert.match(loading, /Đang tải chỉ số/)
  assert.doesNotMatch(loading, /<article/)

  const error = render({ error: 'HTTP 503' })
  assert.match(error, /HTTP 503/)
  assert.doesNotMatch(error, /<article/)

  const empty = render({ value: { metrics: [], warnings: [] } })
  assert.match(empty, /Không có chỉ số tổng quan/)
  assert.doesNotMatch(empty, /<article/)

  const zero = { code: 'reportsReceived', value: 0, unit: 'count', dimensions: {}, availability: 'AVAILABLE', reasonCodes: [], sourceRefs: [] }
  const data = render({ value: { metrics: [zero], warnings: [] } })
  assert.equal((data.match(/<article/g) ?? []).length, 1)
  assert.match(data, /PHẢN ÁNH TIẾP NHẬN/)
  assert.match(data, />0<\/p>/)
})
