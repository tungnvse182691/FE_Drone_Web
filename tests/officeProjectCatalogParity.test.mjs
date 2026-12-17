import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { runInThisContext } from 'node:vm'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

const fixtures = {
  '../../../components/ui/PanelKit': 'export const Pill = ({ children }) => <span>{children}</span>',
  './ProjectLegalHoldBadge': 'export const ProjectLegalHoldBadge = () => null',
  '../../../components/ui/OverlayKit': 'export const AppDialog = () => null',
  '../../../api/services/projectService': 'export const projectService = { pendingProjectClosure: () => undefined }',
  '../../../store/authStore': 'export const useAuthStore = {}',
  '@/components/arc/button/button': 'export const Button = ({ variant, size, ...props }) => <button {...props} />',
}

const { outputFiles } = await build({
  entryPoints: ['src/pages/(pm)/projects/ProjectGridView.tsx'],
  bundle: true,
  jsx: 'automatic',
  platform: 'node',
  packages: 'external',
  format: 'cjs',
  write: false,
  plugins: [{
    name: 'office-project-list-fixtures',
    setup(build) {
      build.onResolve({ filter: /./ }, ({ path }) => Object.hasOwn(fixtures, path)
        ? { path, namespace: 'fixture' }
        : undefined)
      build.onLoad({ filter: /./, namespace: 'fixture' }, ({ path }) => ({
        contents: fixtures[path], loader: 'jsx', resolveDir: process.cwd(),
      }))
    },
  }],
})

const compiled = { exports: {} }
const initialize = runInThisContext('(function (require, module, exports) {' + outputFiles[0].text + '\n})')
initialize(createRequire(import.meta.url), compiled, compiled.exports)
const { ProjectGridView } = compiled.exports

const active = {
  id: 'kenh-dong', code: 'DA-102', name: 'Kênh Đông', status: 'ACTIVE',
  operationalClosure: 'UNKNOWN', status_label: 'Đang bảo hành',
  stationing_text: 'Km 0 – Km 8', length_km: 8, warranty_end_date: '2026-12-30',
}
const closed = {
  ...active, id: 'kenh-tay', code: 'DA-103', name: 'Kênh Tây',
  status: 'CLOSED', operationalClosure: 'CONFIRMED', warranty_read_error: true,
}

function render(filteredProjects, isSupervisor = false) {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(ProjectGridView, {
    filteredProjects, isSupervisor,
    onNavigateAlignment() {},
    onShowMap() {},
    onOpenCloseModal() {},
    onOpenEditModal() {},
  })))
}

test('office catalog numbers the current display order and distinguishes catalog from closure status', () => {
  const html = render([closed, active])
  assert.match(html, /STT 1.*Kênh Tây.*Đã đóng vận hành.*Không tải được.*STT 2.*Kênh Đông.*Đang bảo hành/)
  assert.doesNotMatch(html, /Chưa xác nhận đóng vận hành/)
  assert.match(render([active]), /STT 1.*Kênh Đông/)
  assert.equal(render([]), '')
})

test('office catalog uses role-specific links and keeps edit and close actions Supervisor-only', () => {
  const pm = render([active])
  assert.match(pm, /href="\/pm\/projects\/kenh-dong"/)
  assert.doesNotMatch(pm, /Sửa dự án|Đóng vận hành dự án/)

  const supervisor = render([active, closed], true)
  assert.match(supervisor, /href="\/sup\/projects\/kenh-dong"/)
  assert.match(supervisor, /Sửa dự án DA-102/)
  assert.equal((supervisor.match(/Đóng vận hành dự án/g) ?? []).length, 1)
})
