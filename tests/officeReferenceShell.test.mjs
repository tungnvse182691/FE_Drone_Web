import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInThisContext } from 'node:vm'
import { build } from 'esbuild'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const { outputFiles } = await build({
  stdin: { contents: "export { OfficeLayout } from './src/components/layout/OfficeLayout'; export { useAuthStore } from './src/store/authStore'", resolveDir: process.cwd() },
  bundle: true, jsx: 'automatic', platform: 'node',
  external: ['react', 'react-dom', 'react-router-dom', '@tanstack/react-query', 'axios', 'lucide-react', '@radix-ui/*'],
  loader: { '.webp': 'text' },
  format: 'cjs', define: { 'import.meta.env': '{}' }, outfile: 'office-shell-render.cjs',
  plugins: [{ name: 'ignore-css', setup(build) { build.onLoad({ filter: /\.css$/ }, () => ({ contents: 'export default {}', loader: 'js' })) } }],
  write: false,
})
const compiled = { exports: {} }
const require = createRequire(import.meta.url)
runInThisContext('(function (require, module, exports) {' + outputFiles.find(file => file.path.endsWith('.cjs')).text + '\n})')(require, compiled, compiled.exports)
const { OfficeLayout, useAuthStore } = compiled.exports
const { QueryClient, QueryClientProvider } = require('@tanstack/react-query')
const { MemoryRouter } = require('react-router-dom')

for (const [role, prefix] of [['PM', 'pm']]) {
  test(`${role} shell keeps profile in sidebar footer and one scope selector`, () => {
    useAuthStore.getState().setSession({ user: { id: 'operator', role, email: 'operator@example.test', displayName: 'Operator' }, mustChangePassword: false })
    const html = renderToStaticMarkup(h(QueryClientProvider, { client: new QueryClient() }, h(MemoryRouter, { initialEntries: [`/${prefix}/dashboard`] }, h(OfficeLayout))))
    const header = html.match(/<header\b[^>]*>(.*?)<\/header>/s)?.[1] ?? ''
    const labels = Array.from(header.matchAll(/<button\b[^>]*aria-label="([^"]+)"/g), ([, label]) => label)
    assert.deepEqual(labels.map(label => label.split(/[–.]/)[0].trim()), ['Thu gọn thanh bên', 'Chọn dự án', 'Tìm nhanh', 'Đổi giao diện', 'Thông báo'])
    assert.equal((html.match(new RegExp(`<a\\b[^>]*href="/${prefix}/profile"[^>]*>`, 'g')) ?? []).length, 1)
    assert.ok(html.indexOf('<aside') < html.indexOf('<nav') && html.indexOf('<nav') < html.indexOf('<footer'))
    assert.match(html, /aria-label="Hồ sơ cá nhân/)
  })
}