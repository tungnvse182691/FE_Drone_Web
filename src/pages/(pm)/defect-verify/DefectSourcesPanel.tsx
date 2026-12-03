import { useEffect, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { defectEvidencePath, defectSourceGps, defectSourcesService, sourceGpsText, type DefectSourceEvidence, type DefectSourceItem } from '../../../api/services/defectSourcesService'
import { readHandoverFile } from '../../../api/services/handoverUploadService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { detectionDisplayCode, formatDefectTypeLabel } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { ComparisonPhoto } from '../ai-review/ComparisonPhoto'

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' })
const formatTime = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? dateTime.format(new Date(value)) : undefined
const identity = (evidence: DefectSourceEvidence) => evidence.evidenceId || evidence.fileId || evidence.contentPath

function evidenceLabel(evidence: DefectSourceEvidence) {
  switch (evidence.kind) {
    case 'REPORT_ORIGINAL': return 'Ảnh gốc'
    case 'REPORT_SUPPLEMENT': return 'Ảnh bổ sung'
    case 'AI_FRAME': return 'Ảnh phát hiện AI'
    default: return 'Minh chứng đo đạc'
  }
}

function SourcePhoto({ projectId, evidence, source }: {
  projectId: string; evidence: DefectSourceEvidence; source?: DefectSourceItem
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const photo = useQuery({
    queryKey: ['defect-source-photo', epoch, projectId, evidence.contentPath, evidence.fileId],
    queryFn: ({ signal }) => defectSourcesService.image(defectEvidencePath(projectId, evidence, source), signal),
    enabled: !!evidence.contentPath,
    staleTime: 30_000,
    gcTime: 30_000,
    retry: false,
  })
  const metadata = useQuery({
    queryKey: ['file-metadata', epoch, evidence.fileId],
    queryFn: ({ signal }) => readHandoverFile(evidence.fileId!, signal),
    enabled: evidence.kind === 'AI_FRAME' && !!evidence.fileId && photo.isSuccess,
    staleTime: 30_000,
    retry: false,
  })
  const [image, setImage] = useState<{ blob: Blob; url: string }>()
  useEffect(() => {
    const blob = photo.data
    if (!blob) return
    const url = URL.createObjectURL(blob)
    setImage({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [photo.data])
  return <div className="space-y-1">
    <ComparisonPhoto title={evidenceLabel(evidence)} url={image?.blob === photo.data ? image?.url : undefined}
      loading={photo.isFetching} error={photo.isError && aiApiErrorText(photo.error, 'Không tải được ảnh minh chứng')} />
    {metadata.data?.originalName && <p className="break-all text-slate-500">{metadata.data.originalName}</p>}
    {metadata.error && <p role="alert" className="text-rose-700">{aiApiErrorText(metadata.error, 'Không đọc được tên tệp')}</p>}
    {photo.isError && <button type="button" className="underline" onClick={() => void photo.refetch()}>Thử lại ảnh</button>}
  </div>
}

export function DefectSourcesPanel({ projectId, defectId, compare = false }: {
  projectId: string; defectId: string; compare?: boolean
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
  if (!isPm) return null
  const scope = `${epoch}:${projectId}:${defectId}`
  const pages = result.data?.pages ?? []
  const sources = pages.flatMap(page => page.items)
  const first = pages[0]
  const measurement = first?.measurementEvidence ?? []
  const defaultKey = compare ? sources.flatMap(source => (source.evidence ?? [])
    .filter(evidence => evidence.contentPath).map(evidence => `${source.sourceId}:${identity(evidence)}`))[0]
    ?? measurement.filter(evidence => evidence.contentPath).map(evidence => `measurement:${identity(evidence)}`)[0] : undefined
  const activeKey = selection?.scope === scope ? selection.key : defaultKey
  const gps = first && defectSourceGps(first.location)
  const repeatedCursor = result.data && pages.at(-1)?.nextCursor && result.data.pageParams.includes(pages.at(-1)!.nextCursor!)

  const evidenceRow = (evidence: DefectSourceEvidence, index: number, source?: DefectSourceItem) => {
    const key = `${source?.sourceId ?? 'measurement'}:${identity(evidence)}`
    const gps = sourceGpsText(evidence.gps)
    const captured = formatTime(evidence.capturedAt)
    const supplement = source?.supplements?.find(item => item.id === evidence.supplementId)
    return <li key={identity(evidence) ?? index} className="space-y-1 border-t border-slate-100 pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{evidenceLabel(evidence)} {index + 1}</span>
        {evidence.contentPath && <button type="button" aria-pressed={activeKey === key}
          className="underline" onClick={() => setSelection({ scope, key: activeKey === key ? '' : key })}>
          {activeKey === key ? 'Ẩn ảnh' : 'Xem ảnh'}
        </button>}
      </div>
      {supplement?.description && <p className="whitespace-pre-wrap break-words">{supplement.description}</p>}
      {supplement && formatTime(supplement.receivedAt) && <p>Bổ sung lúc {formatTime(supplement.receivedAt)}</p>}
      {captured && <p>Chụp lúc {captured}</p>}
      {typeof evidence.timestampMs === 'number' && <p>Mốc video · {(evidence.timestampMs / 1000).toLocaleString('vi-VN')} giây</p>}
      {gps && <p>{evidence.gps?.source.startsWith('DRONE_REFERENCE_') ? 'GPS Drone' : 'GPS ảnh'} · {gps}
        {typeof evidence.gps?.accuracyMeters === 'number' && ` (±${evidence.gps.accuracyMeters} m)`}</p>}
      {activeKey === key && <SourcePhoto projectId={projectId} evidence={evidence} source={source} />}
    </li>
  }
  return <section aria-label="Nguồn phát hiện và minh chứng" className="min-w-0 space-y-2 text-xs">
    {!compare && <h4 className="font-semibold">Nguồn phát hiện và minh chứng</h4>}
    {result.isPending && <p role="status">Đang tải nguồn phát hiện…</p>}
    {result.error && <p role="alert" className="text-rose-700">
      {aiApiErrorText(result.error, 'Không đọc được nguồn phát hiện')}{' '}
      <button type="button" className="underline" onClick={() => void (result.isFetchNextPageError ? result.fetchNextPage() : result.refetch())}>Thử lại</button>
    </p>}
    {gps && <p>GPS khiếm khuyết · {gps}</p>}
    {!gps && first?.location.wkt && <p className="break-words">
      Hình học khiếm khuyết{first.location.srid ? ` (SRID ${first.location.srid})` : ''} · {first.location.wkt}
    </p>}
    {first && !sources.length && !measurement.length && <p>Chưa có nguồn phát hiện hoặc minh chứng.</p>}
    {sources.map(source => <article key={`${source.sourceKind}:${source.sourceId}`} className="space-y-1 rounded-lg border border-slate-200 p-2">
      <h5 className="font-semibold">{source.sourceKind === 'REPORT'
        ? `Phản ánh ${source.sourceId.slice(0, 8).toUpperCase()}`
        : `Drone AI · ${detectionDisplayCode(source.sourceId)}`}</h5>
      {source.description && <p className="whitespace-pre-wrap break-words">{source.sourceKind === 'REPORT'
        ? source.description : formatDefectTypeLabel(source.description)}</p>}
      {formatTime(source.receivedAt) && <p>Tiếp nhận lúc {formatTime(source.receivedAt)}</p>}
      {formatTime(source.detectedAt) && <p>Phát hiện lúc {formatTime(source.detectedAt)}</p>}
      {source.evidenceStatus === 'SOURCE_NOT_READY' && <p>Ảnh phát hiện chưa sẵn sàng.</p>}
      {source.supplements?.filter(item => !source.evidence?.some(evidence => evidence.supplementId === item.id)).map(item =>
        <div key={item.id} className="border-t border-slate-100 pt-1">
          <p>Bổ sung {formatTime(item.receivedAt)}</p>
          {item.description && <p className="whitespace-pre-wrap break-words">{item.description}</p>}
        </div>)}
      {!!source.evidence?.length && <ul className="space-y-1">{source.evidence.map((evidence, index) => evidenceRow(evidence, index, source))}</ul>}
    </article>)}
    {!!measurement.length && <article className="space-y-1 rounded-lg border border-slate-200 p-2">
      <h5 className="font-semibold">Minh chứng đo đạc</h5>
      <ul className="space-y-1">{measurement.map((evidence, index) => evidenceRow(evidence, index))}</ul>
    </article>}
    {result.hasNextPage && <button type="button" className="rg-btn" disabled={result.isFetching} onClick={() => void result.fetchNextPage()}>
      {result.isFetchingNextPage ? 'Đang tải…' : 'Xem thêm nguồn'}
    </button>}
    {repeatedCursor && <p role="alert" className="text-rose-700">Phân trang nguồn phát hiện bị lặp.</p>}
  </section>
}
