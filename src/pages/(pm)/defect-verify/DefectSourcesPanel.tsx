import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { defectEvidencePath, defectSourceGps, droneSourceGps, defectSourcesService, sourceGpsText, type DefectSourceEvidence, type DefectSourceItem } from '../../../api/services/defectSourcesService'
import { readHandoverFile } from '../../../api/services/handoverUploadService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { detectionDisplayCode, formatDefectTypeLabel } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { ComparisonPhoto } from '../ai-review/ComparisonPhoto'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })
const formatTime = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : undefined
const identity = (evidence: DefectSourceEvidence) => evidence.evidenceId || evidence.fileId || evidence.contentPath

function evidenceLabel(evidence: DefectSourceEvidence) {
  switch (evidence.kind) {
    case 'REPORT_ORIGINAL': return 'Ảnh gốc'
    case 'REPORT_SUPPLEMENT': return 'Ảnh bổ sung'
    case 'AI_FRAME': return 'Ảnh phát hiện AI'
    case 'MEASUREMENT_BEFORE': return 'Ảnh trước sửa chữa'
    case 'MEASUREMENT_AFTER': return 'Ảnh sau sửa chữa'
    case 'MEASUREMENT_MEASUREMENT': return 'Ảnh đo đạc'
    case 'FIELD_OBSERVATION_BEFORE': return 'Ảnh lỗi phát sinh hiện trường (BEFORE)'
    default: return 'Minh chứng đo đạc'
  }
}

const selectionKey = (evidence: DefectSourceEvidence, source?: DefectSourceItem) => source
  ? JSON.stringify([source.sourceKind, source.sourceId, identity(evidence)])
  : JSON.stringify([evidence.taskId, evidence.submissionId, evidence.kind, identity(evidence)])

function SourcePhoto({ projectId, evidence, source, inline }: {
  projectId: string; evidence: DefectSourceEvidence; source?: DefectSourceItem; inline: boolean
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const photo = useQuery({
    queryKey: ['defect-source-photo', epoch, projectId, source?.sourceId, evidence.taskId, evidence.submissionId,
      evidence.kind, evidence.evidenceId, evidence.contentPath, evidence.fileId],
    queryFn: ({ signal }) => defectSourcesService.image(defectEvidencePath(projectId, evidence, source), signal),
    enabled: !!evidence.contentPath,
    staleTime: 30_000,
    meta: { image: true },
    retry: false,
  })
  const metadata = useQuery({
    queryKey: ['file-metadata', epoch, evidence.fileId],
    queryFn: ({ signal }) => readHandoverFile(evidence.fileId!, signal),
    enabled: evidence.kind === 'AI_FRAME' && !!evidence.fileId && photo.isSuccess,
    staleTime: 30_000,
    retry: false,
  })
  const url = useBlobUrl(photo.data)
  return <div className="space-y-1">
    <ComparisonPhoto imageOnly={evidence.kind === 'AI_FRAME'} title={evidenceLabel(evidence)} url={url}
      large={inline} loading={photo.isFetching} error={photo.isError && aiApiErrorText(photo.error, 'Không tải được ảnh minh chứng')} />
    {metadata.data?.originalName && <p className="break-all text-[var(--text-muted)]">{metadata.data.originalName}</p>}
    {metadata.error && <p role="alert" className="text-[var(--danger)]">{aiApiErrorText(metadata.error, 'Không đọc được tên tệp')}</p>}
    {photo.isError && <button type="button" className="underline text-[var(--accent-ink)]" onClick={() => void photo.refetch()}>Thử lại ảnh</button>}
  </div>
}

export function DefectSourcesPanel({ projectId, defectId, compare = false, inlinePhotos = false, stockLayout = false, showReportLink = false, onDroneGps }: {
  projectId: string; defectId: string; compare?: boolean; inlinePhotos?: boolean; stockLayout?: boolean; showReportLink?: boolean; onDroneGps?: (gps?: string) => void
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const isPm = useAuthStore(state => state.user?.role === 'PROJECT_MANAGER')
  const result = useInfiniteQuery({
    queryKey: ['defect-sources', epoch, projectId, defectId],
    queryFn: ({ signal, pageParam }) => defectSourcesService.page(projectId, defectId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last, _pages, _param, prior) =>
      last.nextCursor && !prior.includes(last.nextCursor) ? last.nextCursor : undefined,
    enabled: isPm && !!projectId && !!defectId,
    staleTime: 30_000,
    retry: false,
  })
  const [selection, setSelection] = useState<{ scope: string; key: string }>()
  const scope = `${epoch}:${projectId}:${defectId}`
  const pages = result.data?.pages ?? []
  const sources = pages.flatMap(page => page.items)
  const first = pages[0]
  // Backend returns the same full measurement list with each source page.
  const measurement = first?.measurementEvidence ?? []
  const measurementGroups = new Map<string, DefectSourceEvidence[]>()
  for (const evidence of measurement) {
    const key = JSON.stringify([evidence.taskId, evidence.submissionId, evidence.kind])
    const group = measurementGroups.get(key)
    if (group) group.push(evidence)
    else measurementGroups.set(key, [evidence])
  }
  const defaultKey = compare ? sources.flatMap(source => (source.evidence ?? [])
    .filter(evidence => evidence.contentPath).map(evidence => selectionKey(evidence, source)))[0]
    ?? measurement.filter(evidence => evidence.contentPath).map(evidence => selectionKey(evidence))[0] : undefined
  const activeKey = selection?.scope === scope ? selection.key : defaultKey
  const droneGps = droneSourceGps(sources)
  useEffect(() => { onDroneGps?.(droneGps) }, [droneGps, onDroneGps])
  if (!isPm) return null
  const defectGps = first && defectSourceGps(first.location)
  const gps = defectGps || droneGps
  const repeatedCursor = result.data && pages.at(-1)?.nextCursor && result.data.pageParams.includes(pages.at(-1)!.nextCursor!)

  const evidenceGrid = (count: number) => inlinePhotos
    ? count > 1 ? 'grid gap-4 sm:grid-cols-2' : 'mx-auto w-full max-w-3xl'
    : 'space-y-1.5'
  const evidenceRow = (evidence: DefectSourceEvidence, index: number, source?: DefectSourceItem) => {
    const key = selectionKey(evidence, source)
    const evGps = sourceGpsText(evidence.gps)
    const captured = evidence.kind === 'AI_FRAME' ? undefined : formatTime(evidence.capturedAt)
    const supplement = source?.supplements?.find(item => item.id === evidence.supplementId)
    const videoTimestamp = evidence.kind === 'AI_FRAME' && typeof evidence.timestampMs === 'number' && Number.isFinite(evidence.timestampMs) && evidence.timestampMs >= 0
      ? `${(evidence.timestampMs / 1000).toLocaleString('vi-VN')} giây`
      : undefined
    const hasTechnicalIds = Boolean(evidence.evidenceId || evidence.fileId || source?.sourceId)

    if (stockLayout) {
      return <li key={identity(evidence) ?? index} className="min-w-0 py-3 first:pt-1 last:pb-0">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-4 items-start">
          <div className="min-w-0">
            {evidence.contentPath ? (
              <SourcePhoto projectId={projectId} evidence={evidence} source={source} inline />
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                Chưa có tệp ảnh minh chứng cho mục này.
              </div>
            )}
          </div>
          <div className="min-w-0 space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--rg-list-divider)]">
              <span className="font-semibold text-sm text-[var(--foreground)]">{evidenceLabel(evidence)} #{index + 1}</span>
              {source && (
                <span className="text-[11px] font-mono text-[var(--accent-ink)]">
                  {source.sourceKind === 'REPORT'
                    ? `Phản ánh ${source.sourceId.slice(0, 8).toUpperCase()}`
                    : source.sourceKind === 'FIELD_OBSERVATION'
                      ? `OBS-${source.sourceId.slice(0, 8).toUpperCase()}`
                      : detectionDisplayCode(source.sourceId)}
                </span>
              )}
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 text-xs">
              {videoTimestamp && (
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">Mốc video</dt>
                  <dd className="font-mono font-semibold text-[var(--foreground)]">{videoTimestamp}</dd>
                </div>
              )}
              {captured && (
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">Thời gian chụp</dt>
                  <dd className="font-mono text-[var(--foreground)]">{captured}</dd>
                </div>
              )}
              {evGps && (
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">{evidence.gps?.source.startsWith('DRONE_REFERENCE_') ? 'GPS Drone' : 'GPS ảnh'}</dt>
                  <dd className="font-mono font-semibold text-[var(--foreground)] select-all">
                    {evGps}{typeof evidence.gps?.accuracyMeters === 'number' ? ` (±${evidence.gps.accuracyMeters} m)` : ''}
                  </dd>
                </div>
              )}
              {supplement && formatTime(supplement.receivedAt) && (
                <div>
                  <dt className="text-[11px] text-[var(--text-muted)]">Bổ sung lúc</dt>
                  <dd className="font-mono text-[var(--foreground)]">{formatTime(supplement.receivedAt)}</dd>
                </div>
              )}
            </dl>
            {supplement?.description && (
              <p className="whitespace-pre-wrap break-words text-xs text-[var(--text-secondary)] pt-1 border-t border-[var(--border-subtle)]">
                {supplement.description}
              </p>
            )}
            {hasTechnicalIds && (
              <details className="pt-1 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                <summary className="cursor-pointer font-medium hover:text-[var(--foreground)]">Mã kỹ thuật</summary>
                <div className="mt-1.5 space-y-1 font-mono break-all select-all">
                  {source?.sourceId && <p>Source: {source.sourceId}</p>}
                  {evidence.evidenceId && <p>Evidence: {evidence.evidenceId}</p>}
                  {evidence.fileId && <p>File: {evidence.fileId}</p>}
                </div>
              </details>
            )}
          </div>
        </div>
      </li>
    }

    return <li key={identity(evidence) ?? index} className="min-w-0 space-y-1 border-t border-[var(--border-subtle)] pt-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-[var(--foreground)]">{evidenceLabel(evidence)} {index + 1}</span>
        {!inlinePhotos && evidence.contentPath && <button type="button" aria-pressed={activeKey === key}
          className="font-medium text-[var(--accent-ink)] hover:underline cursor-pointer" onClick={() => setSelection({ scope, key: activeKey === key ? '' : key })}>
          {activeKey === key ? 'Ẩn ảnh' : 'Xem ảnh'}
        </button>}
      </div>
      {supplement?.description && <p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{supplement.description}</p>}
      {supplement && formatTime(supplement.receivedAt) && <p className="text-[var(--text-muted)]">Bổ sung lúc {formatTime(supplement.receivedAt)}</p>}
      {captured && <p className="text-[var(--text-muted)]">Chụp lúc {captured}</p>}
      {videoTimestamp &&
        <p className="text-[var(--text-muted)]">Mốc video · {videoTimestamp}</p>}
      {evGps && <p className="text-[var(--text-muted)]">{evidence.gps?.source.startsWith('DRONE_REFERENCE_') ? 'GPS Drone' : 'GPS ảnh'} · {evGps}
        {typeof evidence.gps?.accuracyMeters === 'number' && ` (±${evidence.gps.accuracyMeters} m)`}</p>}
      {evidence.contentPath && (inlinePhotos || activeKey === key) &&
        <SourcePhoto projectId={projectId} evidence={evidence} source={source} inline={inlinePhotos} />}
    </li>
  }
  return <section aria-label="Nguồn phát hiện và minh chứng" className="min-w-0 space-y-2.5 text-xs">
    {!compare && <h4 className="font-semibold text-[var(--foreground)]">Nguồn phát hiện và minh chứng</h4>}
    {result.isPending && <p role="status" className="text-[var(--text-muted)]">Đang tải nguồn phát hiện…</p>}
    {result.error && <p role="alert" className="text-[var(--danger)]">
      {aiApiErrorText(result.error, 'Không đọc được nguồn phát hiện')}{' '}
      <button type="button" className="underline" onClick={() => void (result.isFetchNextPageError ? result.fetchNextPage() : result.refetch())}>Thử lại</button>
    </p>}
    {first && <p className="text-[var(--text-secondary)]">{!defectGps && droneGps ? 'GPS Drone (tham khảo)' : 'GPS khiếm khuyết'} · <span className="font-mono text-[var(--foreground)]">{gps ?? 'Chưa xác định'}</span></p>}
    {!gps && first?.location.wkt && <p className="break-words text-[var(--text-secondary)]">
      Hình học khiếm khuyết{first.location.srid ? ` (SRID ${first.location.srid})` : ''} · <span className="font-mono">{first.location.wkt}</span>
    </p>}
    {first && !sources.length && !measurement.length && <p className="text-[var(--text-muted)]">Chưa có nguồn phát hiện hoặc minh chứng.</p>}
    {sources.map(source => <article key={`${source.sourceKind}:${source.sourceId}`} className="space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
      <h5 className="font-semibold text-[var(--foreground)]">{source.sourceKind === 'REPORT'
        ? `Phản ánh ${source.sourceId.slice(0, 8).toUpperCase()}`
        : source.sourceKind === 'FIELD_OBSERVATION'
          ? `Lỗi phát sinh hiện trường · OBS-${source.sourceId.slice(0, 8).toUpperCase()}`
          : `Drone AI · ${detectionDisplayCode(source.sourceId)}`}</h5>
      {source.description && <p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{source.sourceKind === 'REPORT' || source.sourceKind === 'FIELD_OBSERVATION'
        ? source.description : formatDefectTypeLabel(source.description)}</p>}
      {source.sourceKind === 'REPORT' && formatTime(source.receivedAt) && <p className="text-[var(--text-muted)]">Tiếp nhận lúc {formatTime(source.receivedAt)}</p>}
      {showReportLink && isPm && source.sourceKind === 'REPORT' && source.caseId && source.reportId === source.sourceId && (
        <Link className="rg-link inline-block"
          to={'/pm/ai-inbox?' + new URLSearchParams({ projectId, caseId: source.caseId, reportId: source.reportId })}>
          Mở phản ánh người dân
        </Link>
      )}
      {source.evidenceStatus === 'SOURCE_NOT_READY' && <p className="text-[var(--text-muted)]">Ảnh phát hiện chưa sẵn sàng.</p>}
      {source.supplements?.filter(item => !source.evidence?.some(evidence => evidence.supplementId === item.id)).map(item =>
        <div key={item.id} className="border-t border-[var(--border-subtle)] pt-1.5">
          <p className="text-[var(--text-muted)]">Bổ sung {formatTime(item.receivedAt)}</p>
          {item.description && <p className="whitespace-pre-wrap break-words text-[var(--text-secondary)]">{item.description}</p>}
        </div>)}
      {!!source.evidence?.length && <ul className={stockLayout ? 'rg-list-divide' : evidenceGrid(source.evidence.length)}>{source.evidence.map((evidence, index) => evidenceRow(evidence, index, source))}</ul>}
    </article>)}
    {!!measurement.length && <article className="space-y-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
      <h5 className="font-semibold text-[var(--foreground)]">Minh chứng đo đạc</h5>
      {[...measurementGroups].map(([key, rows]) => <div key={key} className="space-y-1 border-t border-[var(--border-subtle)] pt-1.5">
        <p className="font-medium text-[var(--foreground)]">
          {[
            rows[0].taskId && `Nhiệm vụ ${rows[0].taskId.slice(0, 8).toUpperCase()}`,
            rows[0].submissionId && `Bản nộp ${rows[0].submissionId.slice(0, 8).toUpperCase()}`,
            evidenceLabel(rows[0]),
          ].filter(Boolean).join(' · ')}
        </p>
        <ul className={stockLayout ? 'rg-list-divide' : evidenceGrid(rows.length)}>{rows.map((evidence, index) => evidenceRow(evidence, index))}</ul>
      </div>)}
    </article>}
    {result.hasNextPage && <button type="button" className="rg-btn" disabled={result.isFetching} onClick={() => void result.fetchNextPage()}>
      {result.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm nguồn'}
    </button>}
    {repeatedCursor && <p role="alert" className="text-[var(--danger)]">Phân trang nguồn phát hiện bị lặp.</p>}
  </section>
}
