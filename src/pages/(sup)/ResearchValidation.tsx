import type { ReactNode } from 'react'
import { useState } from 'react'
import { skipToken, useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import {
  nextValidationOffsets, pm13ValidationService, validationPairKey,
  type ValidationOffsets, type ValidationRunRow,
} from '../../api/services/pm13ValidationService'
import { ErrorState, SkeletonLayout, sanitizeUiMessage } from '../../components/ui/StateBlocks'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { AiRunDetailPanel } from './research/AiRunDetailPanel'
import { ResearchHeader } from './research/ResearchHeader'
import { TrainingLabelsPanel } from './research/TrainingLabelsPanel'
import './risk-analytics/officeReporting.css'

const initialOffsets = { runOffset: 0, pairOffset: 0 }
const pageSize = 25
type SessionScope = readonly [number, string | undefined, RoleCode | undefined]

function statusOf(error: unknown) {
  return (error as { response?: { status?: number } } | null)?.response?.status
}

function readError(error: unknown) {
  switch (statusOf(error)) {
    case 400: return 'HTTP 400 · Phân trang kiểm định không hợp lệ.'
    case 401: return 'HTTP 401 · Phiên đăng nhập đã hết hạn.'
    case 403: return 'HTTP 403 · Bạn không có quyền đọc dữ liệu kiểm định của dự án này.'
    case 404: return 'HTTP 404 · Không tìm thấy dữ liệu trong phạm vi tài khoản.'
    default: {
      const status = statusOf(error)
      return status ? 'HTTP ' + status + ' · Không tải được dữ liệu kiểm định.'
        : sanitizeUiMessage(error instanceof Error ? error.message : null, 'Không tải được dữ liệu kiểm định.')
    }
  }
}

function denied(error: unknown) {
  const status = statusOf(error)
  return status === 401 || status === 403
}

function measurementLabel(type: string) {
  switch (type) {
    case 'DEPRESSION_DEPTH': return 'Độ sâu lún võng'
    case 'SLAB_FAULTING_HEIGHT': return 'Chênh cốt mép tấm'
    case 'SHOULDER_EROSION_EXTENT': return 'Xói lở lề đường'
    default: return type
  }
}

function TableSection({ title, columns, emptyText, offset, loading, hasNext, onPrevious, onNext, children }: {
  title: string
  columns: string[]
  emptyText: string
  offset: number
  loading: boolean
  hasNext: boolean
  onPrevious: () => void
  onNext: () => void
  children: ReactNode[]
}) {
  return (
    <section className="office-reporting-panel overflow-hidden" aria-label={title} aria-busy={loading}>
      <div className="office-reporting-section-head">
        <h2>{title}</h2>
        {(offset > 0 || hasNext) && <div role="group" aria-label={`Phân trang · ${title}`} className="flex flex-wrap gap-2">
          <button type="button" className="rg-btn" disabled={offset === 0} onClick={onPrevious}>Trang trước</button>
          <button type="button" className="rg-btn" disabled={!hasNext} onClick={onNext}>Trang sau</button>
        </div>}
      </div>
      {loading ? <p role="status" className="p-4 text-sm text-[var(--text-muted)]">Đang tải…</p>
        : children.length ? (
          <div className="rg-table-wrap overflow-x-auto" tabIndex={0} aria-label={title}>
            <table className="rg-table w-full text-left text-xs">
              <thead>
                <tr>
                  <th scope="col" className="w-12 text-center">STT</th>
                  {columns.map(column => <th key={column} scope="col">{column}</th>)}
                </tr>
              </thead>
              <tbody>{children}</tbody>
            </table>
          </div>
        ) : <p role="status" className="p-4 text-sm text-[var(--text-muted)]">{emptyText}</p>}
      {!!children.length && <p className="border-t border-[var(--border)] px-4 py-2 text-xs text-[var(--text-muted)]">
        {offset + 1}–{offset + children.length}
      </p>}
    </section>
  )
}

function ValidationMetrics({ run, result }: {
  run?: ValidationRunRow
  result?: Awaited<ReturnType<typeof pm13ValidationService.detail>>
}) {
  const usedCount = result?.usedCount
  const total = result ? result.usedCount + result.excludedCount : undefined
  const metrics = [
    ['Mẫu hợp lệ kiểm định', usedCount == null ? '—' : total ? usedCount + ' / ' + total : 'Chưa có mẫu'],
    ['Độ lệch trung bình (Bias)', result?.bias == null ? '—' : result.bias + ' ' + result.unit],
    ['Sai số tuyệt đối trung bình (MAE)', result?.mae == null ? '—' : result.mae + ' ' + result.unit],
    ['Căn sai số toàn phương (RMSE)', result?.rmse == null ? '—' : result.rmse + ' ' + result.unit],
  ]
  return (
    <section className="space-y-3" aria-label="Kết quả đợt kiểm định">
      {run && <div className="office-reporting-panel flex flex-wrap gap-x-5 gap-y-2 p-4 text-xs [overflow-wrap:anywhere]">
        <span>Phiên bản mô hình <strong>{run.modelVersionId}</strong></span>
        <span>Tập mẫu <strong>{run.datasetSplitId}</strong></span>
        <span>Đại lượng <strong>{measurementLabel(run.measurementType)}</strong></span>
        <span>Đơn vị <strong>{run.unit}</strong></span>
        <span>Trạng thái <strong>{run.status}</strong></span>
      </div>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div className="office-reporting-panel office-reporting-metric gap-2" key={label}>
            <h3 className="office-reporting-metric-label">{label}</h3>
            <p className="office-reporting-metric-value">{value}</p>
            {label === metrics[0][0] && result && <p className="text-xs text-[var(--text-muted)]">Số mẫu bị loại · {result.excludedCount}</p>}
          </div>
        ))}
      </div>
      {!!result?.exclusionReasons.length && <div className="office-reporting-panel p-4 text-sm">
        <h3 className="font-semibold">Lý do loại mẫu</h3>
        <ul className="mt-2 list-disc pl-5 [overflow-wrap:anywhere]">
          {result.exclusionReasons.map((reason, index) => <li key={index}>{reason}</li>)}
        </ul>
      </div>}
    </section>
  )
}

function ProjectValidation({ projectId, scope }: { projectId: string; scope: SessionScope }) {
  const [runPage, setRunPage] = useState<ValidationOffsets>(initialOffsets)
  const [pairPage, setPairPage] = useState<ValidationOffsets>(initialOffsets)
  const [selectedRunId, setSelectedRunId] = useState<string>()
  const [selectedPairKey, setSelectedPairKey] = useState<string>()

  function catalogOptions(offsets: ValidationOffsets) {
    return {
      queryKey: ['pm13-validation-catalog', ...scope, projectId, offsets] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => pm13ValidationService.list(projectId, offsets, signal, pageSize),
      retry: false,
      staleTime: 0,
      gcTime: 0,
    }
  }

  // Both sections share the first request. Each subsequent click moves only its own observer.
  const runs = useQuery(catalogOptions(runPage))
  const pairs = useQuery(catalogOptions(pairPage))
  const catalogError = runs.error ?? pairs.error
  const catalogDenied = denied(runs.error) ? runs.error : denied(pairs.error) ? pairs.error : null
  const runRows = runs.isSuccess ? runs.data.runs : []
  const pairRows = pairs.isSuccess ? pairs.data.pairs : []
  const activeRun = runRows.find(row => row.runId === selectedRunId)
  const activePair = pairRows.find(row => validationPairKey(row) === selectedPairKey)

  const runId = activeRun?.runId
  const detail = useQuery({
    queryKey: ['pm13-validation-result', ...scope, projectId, runId],
    queryFn: runId && !catalogDenied ? ({ signal }) => pm13ValidationService.detail(runId, signal) : skipToken,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })

  if (catalogDenied || denied(detail.error)) {
    return <ErrorState title="Không tải được dữ liệu kiểm định" message={readError(catalogDenied ?? detail.error)} />
  }

  const currentOffsets = { runOffset: runPage.runOffset, pairOffset: pairPage.pairOffset }
  const nextRun = nextValidationOffsets(currentOffsets, 'runs', runs.data?.nextRunOffset ?? null)
  const nextPair = nextValidationOffsets(currentOffsets, 'pairs', pairs.data?.nextPairOffset ?? null)
  const result = detail.isSuccess && detail.data.unit === activeRun?.unit ? detail.data : undefined

  return <>
    {catalogError && <ErrorState
      title="Không tải được danh sách kiểm định" message={readError(catalogError)}
      onRetry={() => {
        if (runs.isError) void runs.refetch({ cancelRefetch: false })
        if (pairs.isError) void pairs.refetch({ cancelRefetch: false })
      }}
    />}
    <ValidationMetrics run={activeRun} result={result} />
    {activeRun && detail.isSuccess && !result && <ErrorState title="Đơn vị kết quả kiểm định không khớp"
      message="Kết quả trả về dùng đơn vị khác với đợt kiểm định đã chọn." onRetry={() => void detail.refetch()} />}
    {activeRun && detail.isLoading && <p role="status" className="text-sm">Đang tải kết quả đợt kiểm định…</p>}
    {detail.isError && <ErrorState title="Không tải được kết quả đợt kiểm định" message={readError(detail.error)} onRetry={() => void detail.refetch()} />}

    <TableSection title="Bảng đối soát cặp mẫu thực địa và AI"
      columns={['Mẫu', 'Phiên bản đoạn đường', 'Đại lượng', 'Đơn vị thực địa', 'Đơn vị AI']}
      emptyText={pairs.isError ? 'Không tải được trang cặp mẫu.' : 'Chưa có cặp mẫu đối soát.'}
      loading={pairs.isPending} offset={pairPage.pairOffset} hasNext={pairs.isSuccess && !!nextPair}
      onPrevious={() => {
        setPairPage({ ...currentOffsets, pairOffset: Math.max(0, currentOffsets.pairOffset - pageSize) })
        setSelectedPairKey(undefined)
      }}
      onNext={() => { if (nextPair) { setPairPage(nextPair); setSelectedPairKey(undefined) } }}>
      {pairRows.map((pair, index) => {
        const key = validationPairKey(pair)
        return (
          <tr key={key} className={activePair === pair ? 'bg-[var(--surface-subtle)]' : undefined}>
            <td className="text-center tabular-nums">{pairPage.pairOffset + index + 1}</td>
            <td><button type="button" className="rg-btn text-left" aria-pressed={activePair === pair}
              aria-label={'Chọn cặp mẫu ' + pair.sampleId + ', dòng ' + (pairPage.pairOffset + index + 1)}
              onClick={() => setSelectedPairKey(key)}>{pair.sampleId}</button></td>
            <td className="font-mono">{pair.roadSectionVersionId}</td>
            <td>{measurementLabel(pair.measurementType)}</td>
            <td>{pair.unit}</td>
            <td>{pair.derivedUnit}</td>
          </tr>
        )
      })}
    </TableSection>
    {activePair && <section aria-label="Cặp mẫu đã chọn" className="office-reporting-panel p-4 text-sm [overflow-wrap:anywhere]">
      <h2 className="office-reporting-subtitle">{activePair.sampleId} · {measurementLabel(activePair.measurementType)}</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <div><dt className="text-[var(--text-muted)]">Phiên bản đoạn đường</dt><dd>{activePair.roadSectionVersionId}</dd></div>
        <div><dt className="text-[var(--text-muted)]">Thực địa ({activePair.unit})</dt><dd>{activePair.groundTruthId}</dd></div>
        <div><dt className="text-[var(--text-muted)]">Trích xuất AI ({activePair.derivedUnit})</dt><dd>{activePair.derivedMeasurementId}</dd></div>
      </dl>
    </section>}

    <TableSection title="Lịch sử các đợt kiểm định"
      columns={['Mã đợt', 'Phiên bản mô hình', 'Tập mẫu', 'Đại lượng', 'Đơn vị', 'Trạng thái']}
      emptyText={runs.isError ? 'Không tải được trang đợt kiểm định.' : 'Chưa có đợt kiểm định.'}
      loading={runs.isPending} offset={runPage.runOffset} hasNext={runs.isSuccess && !!nextRun}
      onPrevious={() => {
        setRunPage({ ...currentOffsets, runOffset: Math.max(0, currentOffsets.runOffset - pageSize) })
        setSelectedRunId(undefined)
      }}
      onNext={() => { if (nextRun) { setRunPage(nextRun); setSelectedRunId(undefined) } }}>
      {runRows.map((run, index) => (
        <tr key={run.runId} className={activeRun === run ? 'bg-[var(--surface-subtle)]' : undefined}>
          <td className="text-center tabular-nums">{runPage.runOffset + index + 1}</td>
          <td><button type="button" className="rg-btn font-mono" aria-pressed={activeRun === run}
            onClick={() => setSelectedRunId(run.runId)}>{run.runId}</button></td>
          <td className="font-mono">{run.modelVersionId}</td>
          <td>{run.datasetSplitId}</td>
          <td>{measurementLabel(run.measurementType)}</td>
          <td>{run.unit}</td>
          <td>{run.status}</td>
        </tr>
      ))}
    </TableSection>

    <AiRunDetailPanel projectId={projectId} />
    {scope[2] === RoleCode.PROJECT_MANAGER && <TrainingLabelsPanel projectId={projectId} />}
  </>
}

export function ResearchValidation() {
  const [params, setParams] = useSearchParams()
  const selection = params.get('projectId') ?? ''
  const role = useAuthStore(s => s.user?.role)
  const userId = useAuthStore(s => s.user?.id)
  const epoch = useAuthStore(s => s.authEpoch)
  const authenticated = useAuthStore(s => s.isAuthenticated)
  const allowed = authenticated && !!userId && (role === RoleCode.PROJECT_MANAGER || role === RoleCode.SUPERVISOR)
  const projects = useQuery({ ...projectCatalogQuery(epoch, userId, role), enabled: allowed, retry: false })
  const options = projects.isSuccess ? projects.data : []
  const selectedProject = selection
    ? options.find(project => project.id.toLowerCase() === selection.toLowerCase())
    : options[0]

  return (
    <div className="min-w-0 space-y-5 pb-16 text-[var(--foreground)]">
      <ResearchHeader selectedProject={selectedProject?.id ?? ''} projectOptions={options} onSelectProject={id => {
        setParams(current => {
          const next = new URLSearchParams(current)
          next.set('projectId', id)
          return next
        })
      }} />
      {!allowed && <ErrorState title="Không có quyền truy cập" message="Màn kiểm định dành cho Chỉ huy trưởng và Giám sát." />}
      {allowed && projects.isLoading && <SkeletonLayout variant="dashboard" />}
      {allowed && projects.isError && <ErrorState title="Không tải được danh mục dự án kiểm định"
        message={readError(projects.error)} onRetry={() => void projects.refetch()} />}
      {allowed && projects.isSuccess && !selectedProject && (selection
        ? <ErrorState title="Dự án nằm ngoài phạm vi tài khoản" message="Chọn dự án được cấp quyền để xem dữ liệu kiểm định." />
        : <p role="status" className="text-sm">Chưa có dự án trong phạm vi tài khoản.</p>)}
      {allowed && selectedProject && <ProjectValidation key={JSON.stringify([epoch, userId, role, selectedProject.id])}
        projectId={selectedProject.id} scope={[epoch, userId, role]} />}
    </div>
  )
}

export default ResearchValidation
