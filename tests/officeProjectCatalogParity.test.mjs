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
  '../../../components/ui/OverlayKit': 'export const AppDialog = ({children,title}) => <section role="dialog" aria-label={title}>{children}</section>',
  '../../../components/ui/StateBlocks': 'export const ErrorState = ({message}) => <p role="alert">{message}</p>',
  '../../../components/ui/FormControls': 'export const RgDatePicker = ({id}) => <input id={id}/>, RgInput = RgDatePicker, RgSelect = RgDatePicker',
  '../../../components/ui/RgFileDropzone': 'export const RgFileDropzone = ({disabled}) => <input type="file" disabled={disabled}/>',
  '../../../api/services/handoverUploadService': 'export const validateHandoverFile = file => file ? "" : "missing"',
  '../../../api/services/projectService': 'export const projectService = { pendingProjectClosure: () => undefined }',
  '../../../store/authStore': 'export const useAuthStore = {}',
  '@/components/arc/button/button': 'export const Button = ({ variant, size, loading, ...props }) => <button {...props} />',
}

const { outputFiles } = await build({
  stdin: {
    contents: `
      export * from './src/pages/(pm)/projects/ProjectGridView.tsx'
      export * from './src/pages/(pm)/projects/ProjectListFilters.tsx'
      export * from './src/pages/(pm)/projects/ProjectListHeader.tsx'
      export * from './src/pages/(pm)/projects/CreateProjectModal.tsx'
      export * from './src/pages/(pm)/project-overview/ProjectOverviewHeader.tsx'
      export * from './src/pages/(pm)/project-overview/ProjectHighlightsGrid.tsx'
    `,
    resolveDir: process.cwd(),
  },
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
const { ProjectGridView, ProjectListFilters, ProjectListHeader, CreateProjectModal, ProjectOverviewHeader, ProjectHighlightsGrid } = compiled.exports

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
    filteredProjects, isSupervisor, mapProjectId: active.id,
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

test('catalog matches PM numbered cards and SUP work rows with role-specific actions', () => {
  const header = isSupervisor => renderToStaticMarkup(createElement(ProjectListHeader, { isSupervisor, showMap: true }))
  assert.match(header(false), /Xem trên bản đồ/)
  assert.doesNotMatch(header(false), /Tạo dự án/)
  assert.match(header(true), /Tạo dự án/)
  assert.match(render([active]), /office-numbered-card.*>01<.*office-project-facts/)
  assert.match(render([active], true), /work-row.*>01<.*office-work-copy.*office-work-status/)
})

test('creation starts on information and pending reconciliation lets the user reselect the PDF', () => {
  const form = props => renderToStaticMarkup(createElement(CreateProjectModal, {
    isOpen: true, projectName: active.name, projectCode: active.code, ...props,
  }))
  const initial = form({})
  assert.match(initial, /aria-current="step">1.*Thông tin.*project-code.*project-name.*project-crs/)
  assert.match(initial, /type="submit" disabled="">Tiếp tục/)
  const waiting = form({ pendingCreate: true, receivedCreate: true })
  assert.match(waiting, /type="file"\/>/)
  assert.doesNotMatch(waiting, /project-code|Tiếp tục|Gửi lại đúng yêu cầu/)
  assert.match(waiting, /type="submit" disabled="".*Đọc lại kết quả/)
})

test('detail uses the returned lifecycle and never assumes a closure date, retention period or pending proposal', () => {
  const detail = renderToStaticMarkup(createElement(ProjectOverviewHeader, {
    project: { ...closed, repair_packages: 4 }, submissionReady: true, isSupervisor: true,
  }))
  assert.doesNotMatch(detail, /15\/01\/2026|5 năm|đề xuất phương án|Thiết lập tim tuyến/)
  assert.match(detail, /Ngày đóng.*Chưa cập nhật/)
  const metrics = renderToStaticMarkup(createElement(ProjectHighlightsGrid, {
    project: { ...active, open_defects: 0, repair_packages: undefined },
  }))
  assert.match(metrics, /Khiếm khuyết mở.*<strong>0<.*Gói sửa chữa.*Chưa có số liệu/)
})

test('PM filters stay accessible in the heading and SUP has direct search and status fields', () => {
  const renderFilters = compact => renderToStaticMarkup(createElement(ProjectListFilters, {
    compact, filterTab: 'ALL', searchQuery: '', catalogStatus: '', viewMode: 'grid',
  }))
  assert.match(renderFilters(true), /Dự án đã bàn giao.*aria-haspopup="dialog".*Bộ lọc/)
  assert.doesNotMatch(renderFilters(true), /type="search"|office-catalog-tools/)
  assert.match(renderFilters(false), /type="search".*Tình trạng dự án/)
})

test('both roles can select the mapped row and see a local calendar date without mutating it', () => {
  for (const supervisor of [false, true]) {
    const html = render([active, closed], supervisor)
    assert.match(html, /Xem Kênh Đông trên bản đồ.*aria-controls="catalog-project-map" aria-pressed="true"/)
    assert.match(html, /Xem Kênh Tây trên bản đồ.*aria-pressed="false"/)
    assert.ok(html.includes('30/12/2026'))
    assert.ok(!html.includes('2026-12-30'))
  }
})
