import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgDatePicker, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { buildCoverageInput, coverageDate, coverageFormErrors, coverageConflicts } from './coverageForm'
import { HandoverAttachCard } from './HandoverAttachCard'
import { CircleAlert, ShieldCheck, Wrench } from 'lucide-react'
import { fastTrackPending } from '../../../api/services/fastTrackJournal'
import { listHandoverDocuments, readHandoverContent, readHandoverFile, type HandoverDocumentRow } from '../../../api/services/handoverUploadService'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { projectWarrantyService } from '../../../api/services/projectWarrantyService'
import { CoverageDocumentUpload } from './CoverageDocumentUpload'
import type { RoadCoverageReadFact } from '../../../api/services/fastTrackService'
import { exportError } from '../../../api/services/projectExportService'
import { formatDefectTypeLabel } from '../../../api/services/surveyService'
import type { RoadCoverageFact, RoadCoverageInputDto } from './types'

function useCoverageFile(fileId?: string) {
  const epoch = useAuthStore(s => s.authEpoch)
  return useQuery({
    queryKey: ['file-metadata', epoch, fileId],
    queryFn: ({ signal }) => readHandoverFile(fileId!, signal),
    enabled: !!fileId,
    staleTime: 60_000,
  })
}

function CoverageFilePreview({ fileId, title, onClose }: { fileId: string; title: string; onClose: () => void }) {
  const [file, setFile] = useState<{ url: string; pdf: boolean } | null>(null)
  const [error, setError] = useState('')
  const { data: metadata, error: metadataError } = useCoverageFile(fileId)
  const name = metadata?.originalName || title

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    let url = ''
    const load = async () => {
      const mime = metadata?.mediaType?.split(';')[0].trim().toLowerCase()
      if (!mime || !['application/pdf', 'image/jpeg', 'image/png'].includes(mime)) throw new Error('Định dạng tệp chưa hỗ trợ xem trước.')
      const content = await readHandoverContent(fileId, signal)
      if (mime === 'application/pdf' && !(await content.slice(0, 1024).text()).includes('%PDF-')) throw new Error('Tệp trả về không phải PDF hợp lệ.')
      if (signal.aborted) return
      url = URL.createObjectURL(new Blob([content], { type: mime }))
      setFile({ url, pdf: mime === 'application/pdf' })
    }
    if (metadata) void load().catch(e => { if (!signal.aborted) setError(exportError(e)) })
    return () => {
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [fileId, metadata])

  return (
    <div className="rg-holo-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
        <h4 className="min-w-0 break-words text-sm font-bold">{name}</h4>
        <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
          Đóng tài liệu
        </ArcButton>
      </div>
      {error || metadataError ? (
        <p role="alert" className="text-xs text-rose-400">
          {error || exportError(metadataError)}
        </p>
      ) : !file ? (
        <p role="status" className="text-xs opacity-75">
          Đang tải tài liệu…
        </p>
      ) : file.pdf ? (
        <iframe title={title} src={file.url} className="h-[72vh] w-full rounded-lg border border-white/10" />
      ) : (
        <img alt={title} src={file.url} className="mx-auto max-h-[72vh] max-w-full object-contain rounded-lg" />
      )}
    </div>
  )
}

export interface RoadCoverageConfirmModalProps {
  isOpen: boolean
  onClose: () => void
  roadCoverage: RoadCoverageFact
  onConfirm: (
    input: RoadCoverageInputDto,
    projectInfo: { projectId: string; projectName: string; fromKm: number; toKm: number }
  ) => void
  onCoverageRead: (data: RoadCoverageReadFact, etag: string) => void
  errorMessage?: string | null
  isSubmitting?: boolean
}

export const RoadCoverageConfirmModal: React.FC<RoadCoverageConfirmModalProps> = props => props.isOpen
  ? <CoverageForm key={props.roadCoverage.projectId} {...props} /> : null

const CoverageForm: React.FC<RoadCoverageConfirmModalProps> = ({
  onClose,
  roadCoverage,
  onConfirm,
  onCoverageRead,
  errorMessage,
  isSubmitting = false
}) => {
  const pending=fastTrackPending(roadCoverage.projectId,'coverage')
  const held = pending?.body as RoadCoverageInputDto | undefined
  const [sourceKind, setSourceKind] = useState(held?.sourceKind ?? (roadCoverage.hasWarrantySource ? 'WARRANTY' : 'MAINTENANCE_BASIS'))
  const [scopeId, setScopeId] = useState(held?.scopeObligationId ?? roadCoverage.scopeObligationId)
  const [handoverId, setHandoverId] = useState(held?.handoverDocumentId ?? '')
  const [sourceId, setSourceId] = useState(held?.sourceId ?? '')
  const [supersedesId, setSupersedesId] = useState(held?.supersedesId ?? '')
  const [applicableFrom, setApplicableFrom] = useState(coverageDate(held?.applicableFromUtc ?? roadCoverage.applicableFromUtc))
  const [applicableTo, setApplicableTo] = useState(coverageDate(held?.applicableToUtc ?? roadCoverage.applicableToUtc, true))
  const [reason, setReason] = useState(held?.reason ?? '')
  const [reviewedSources, setReviewedSources] = useState('')
  const [preview, setPreview] = useState<{ fileId: string; title: string } | null>(null)
  const [handoverDocs, setHandoverDocs] = useState<HandoverDocumentRow[]>([])
  const [handoverError, setHandoverError] = useState('')
  const [reload, setReload] = useState(0)
  const handoverKey = JSON.stringify(roadCoverage.sources?.filter(s => s.kind === 'HANDOVER').map(s => [s.id, s.fileId, s.version]) ?? [])
  const projectId = roadCoverage.projectId

  const epoch = useAuthStore(s => s.authEpoch)
  const roads = useQuery({
    queryKey: ['coverage-roads', epoch, projectId],
    queryFn: ({ signal }) => projectWarrantyService.readWorkPackage(projectId, signal),
    enabled: !!roadCoverage.scopes?.length || !!roadCoverage.hasWarrantySource,
    staleTime: 60_000,
  })
  const roadLabel = (id: string) => {
    const road = roads.data?.roads.find(row => row.roadSectionId === id)
    return road ? [road.code, road.name].filter(Boolean).join(' · ') : id.slice(0, 8)
  }

  useEffect(() => {
    const controller = new AbortController()
    setHandoverDocs([])
    setHandoverError('')
    if (handoverKey !== '[]') {
      listHandoverDocuments(projectId, controller.signal)
        .then(rows => { if (!controller.signal.aborted) setHandoverDocs(rows) })
        .catch(e => { if (!controller.signal.aborted) setHandoverError(exportError(e)) })
    }
    return () => controller.abort()
  }, [projectId, handoverKey, reload])

  const scope = roadCoverage.scopes?.find(s => s.obligationId === scopeId)
  const handovers = roadCoverage.sources?.filter(s => s.kind === 'HANDOVER') ?? []
  const handover = handovers.find(s => s.id === handoverId && (!held || s.version === held.handoverVersion))
  const sources = roadCoverage.sources?.filter(s => s.kind === sourceKind && (held ? s.id === held.sourceId : s.fileId && ['SOURCE_NOT_EXTERNALLY_VERIFIED', 'REAL_SOURCE'].includes(s.provenance || ''))) ?? []
  const source = sources.find(s => s.id === sourceId && (!held || s.version === held.sourceVersion))
  const handoverFile = useCoverageFile(handover?.fileId)
  const sourceFile = useCoverageFile(source?.fileId)
  const sourceReviewKey = scope && handover && source ? JSON.stringify([scope.obligationId, scope.scopeHash, handover.id, handover.version, sourceKind, source.id, source.version]) : ''
  const reviewed = !!sourceReviewKey && reviewedSources === sourceReviewKey
  const currentConfirmations = roadCoverage.history?.filter(h => h.scopeObligationId === scopeId && h.provenance === (held?.provenance ?? 'REAL_SOURCE') && !roadCoverage.history?.some(next => next.supersedesId === h.id)) ?? []
  const form = { scopeId, handoverId, sourceId, sourceKind, from: applicableFrom, through: applicableTo, reason, supersedesId }
  const fieldErrors = coverageFormErrors(roadCoverage, form)
  const conflicts = coverageConflicts(roadCoverage, form)
  const validation=Object.values(fieldErrors)[0] || ''
  const errorAt=(field:keyof typeof fieldErrors)=>!pending && fieldErrors[field] ? <p role="alert" className="text-red-700 text-[11px] mt-1">{fieldErrors[field]}</p>:null
  const showFile = (fileId: string | undefined, title: string) => { if (fileId) setPreview({ fileId, title }) }
  const scopeLabel = (row: NonNullable<RoadCoverageFact['scopes']>[number]) => {
    return [row.packageName || (row.packageId && `Gói ${row.packageId.slice(0, 8)}`),
      row.defectId && `DEF-${row.defectId.slice(0, 8).toUpperCase()}`,
      row.defectTypeCode && formatDefectTypeLabel(row.defectTypeCode),
      roadLabel(row.roadSectionId),
      `Km ${row.from / 1000}–${row.to / 1000}, lệch ${row.offsetFrom}–${row.offsetTo} m`,
      !row.packageId && `Nghĩa vụ ${row.obligationId.slice(0, 8)}`].filter(Boolean).join(' · ')
  }
  const handoverLabel = (row: NonNullable<RoadCoverageFact['sources']>[number]) => {
    const doc = handoverDocs.find(d => d.id === row.id && d.fileId === row.fileId)
    const date = doc?.handoverDate || row.from
    return [doc?.documentNo || `Hồ sơ ${row.id.slice(0, 8)}`, date?.split('-').reverse().join('/')].filter(Boolean).join(' · ')
  }
  const sourceLabel = (row: NonNullable<RoadCoverageFact['sources']>[number]) =>
    `${row.kind === 'WARRANTY' ? 'Hồ sơ bảo hành' : 'Tài liệu bảo trì'} · ${row.id.slice(0, 8)}`

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    if(held){onConfirm(held,{projectId,projectName:roadCoverage.projectName,fromKm:roadCoverage.fromKm,toKm:roadCoverage.toKm});return}
    if(validation || !scope || !reviewed)return
    onConfirm(buildCoverageInput(roadCoverage, form), {projectId,projectName:roadCoverage.projectName,fromKm:scope.from/1000,toKm:scope.to/1000})
  }

  return (
    <PageModalSlot
      isOpen
      onClose={onClose}
      breadcrumbs={[
        { label: 'Xử lý nhanh' },
        { label: 'Phê duyệt độ phủ tuyến bảo hành' }
      ]}
      title="Phê duyệt độ phủ tuyến bảo hành"
      subtitle="Kỹ sư Giám sát / Chủ đầu tư thẩm duyệt hồ sơ bàn giao tuyến"
      backLabel="Quay lại xử lý nhanh"
    >
      {preview && <CoverageFilePreview key={preview.fileId} {...preview} onClose={() => setPreview(null)} />}
      <div className={`rg-holo-card overflow-hidden ${preview ? 'mt-4' : ''}`}>
        <div className="h-[3px] w-full bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#ea580c]" />
        <div className="p-6 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {!pending && conflicts.length>0 && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[var(--foreground)]">Có {conflicts.length} xác nhận chưa bị thay thế bao phủ phạm vi này và giao thời hạn đã chọn. Có nguy cơ nhiều xác nhận cùng áp dụng. Kiểm tra lịch sử trước khi xác nhận; không tự thay thế hồ sơ của nghĩa vụ khác.</p>}
          {/* Thông tin dự án và lý trình */}
          <div className="bg-[var(--surface-subtle)] p-3.5 rounded-xl border border-[var(--border)] space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-[var(--text-secondary)]">Phạm vi nghĩa vụ cần xác nhận:</span>
              <span className="font-bold text-[var(--accent-ink)]">
                {scope && (!held || scope.scopeHash === held.expectedScopeHash) ? `Km ${scope.from / 1000}–${scope.to / 1000}` : '—'}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-[var(--text-secondary)]">Phạm vi sửa chữa cần xác nhận:</span>
              <span className="font-mono font-semibold truncate max-w-[200px]">
                {scope && (!held || scope.scopeHash === held.expectedScopeHash) ? `${scope.from}–${scope.to} m, lệch ${scope.offsetFrom}–${scope.offsetTo} m` : '—'}
              </span>
            </div>
          </div>

          {/* Căn cứ pháp lý */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold">Căn cứ pháp lý áp dụng</label>
              <span className="text-[10px] text-[var(--text-muted)]">
                {roadCoverage.hasWarrantySource ? 'Hồ sơ có hợp đồng bảo hành' : 'Chưa có nguồn bảo hành'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label
                className={`flex flex-col gap-1 p-2.5 rounded-xl border cursor-pointer transition-all ${
                  sourceKind === 'MAINTENANCE_BASIS'
                    ? 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent-ink)] font-bold'
                    : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="sourceKind"
                    disabled={!!pending}
                    checked={sourceKind === 'MAINTENANCE_BASIS'}
                    onChange={() => { setSourceKind('MAINTENANCE_BASIS'); setSourceId(''); setReviewedSources('') }}
                    className="sr-only"
                  />
                  <Wrench aria-hidden size={16} />
                  <span className="text-xs">Bảo dưỡng thường xuyên</span>
                </div>
                <span className="text-[10px] opacity-80 font-normal pl-6">
                  Biên bản bàn giao &amp; quy chuẩn bảo trì tuyến
                </span>
              </label>

              <label
                className={`flex flex-col gap-1 p-2.5 rounded-xl border transition-all ${
                  !roadCoverage.hasWarrantySource
                    ? 'border-[var(--border)] bg-[var(--surface-subtle)] opacity-50 cursor-not-allowed'
                    : sourceKind === 'WARRANTY'
                    ? 'border-[var(--accent)] bg-[var(--accent-subtle)] text-[var(--accent-ink)] font-bold cursor-pointer'
                    : 'border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="sourceKind"
                    disabled={!!pending || !roadCoverage.hasWarrantySource}
                    checked={sourceKind === 'WARRANTY'}
                    onChange={() => {
                      if (roadCoverage.hasWarrantySource) { setSourceKind('WARRANTY'); setSourceId(''); setReviewedSources('') }
                    }}
                    className="sr-only"
                  />
                  <ShieldCheck aria-hidden size={16} />
                  <span className="text-xs">Hợp đồng bảo hành</span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)] font-normal pl-6">
                  {roadCoverage.hasWarrantySource ? 'Theo điều khoản bảo hành công trình' : 'Chưa có hợp đồng bảo hành trong CSDL'}
                </span>
              </label>
            </div>
          </div>

          <div className="space-y-3">
            {!held && !handovers.length && <HandoverAttachCard projectId={projectId}/>}
            {!held && sourceKind === 'MAINTENANCE_BASIS' && <CoverageDocumentUpload projectId={projectId}
              onUploaded={({ id, coverage, etag }) => {
                onCoverageRead(coverage, etag)
                setSourceId(id)
                setReviewedSources('')
              }} />}
            <button type="button" disabled={isSubmitting} onClick={() => { setReload(value => value + 1); window.dispatchEvent(new Event('fasttrack-refresh')) }} className="px-3 py-2 bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] border border-[var(--border)] rounded-lg cursor-pointer transition-colors">Đọc lại nguồn hồ sơ</button>
            <div>
              <RgSelect
                label="Phạm vi nghĩa vụ"
                placeholder="Chọn phạm vi"
                disabled={!!held}
                value={scopeId}
                onValueChange={val => { setScopeId(val); setSupersedesId(''); setReviewedSources('') }}
                options={[
                  { value: '', label: 'Chọn phạm vi' },
                  ...(held && scopeId && scope?.scopeHash !== held.expectedScopeHash ? [{ value: scopeId, label: `Nghĩa vụ đã gửi ${scopeId.slice(0, 8)}` }] : []),
                  ...(roadCoverage.scopes?.filter(s => !held || s.obligationId !== scopeId || s.scopeHash === held.expectedScopeHash).map(s => ({ value: s.obligationId, label: scopeLabel(s) })) ?? []),
                ]}
              />
              {roads.error && <p role="alert" className="mt-1 text-[var(--danger)]">{exportError(roads.error)}</p>}
              {errorAt('scopeId')}
            </div>
            <div>
              <RgSelect
                label="Hồ sơ bàn giao đã chấp nhận"
                placeholder="Chọn hồ sơ bàn giao"
                disabled={!!held || !handovers.length}
                value={handoverId}
                onValueChange={val => { setHandoverId(val); setReviewedSources('') }}
                options={[
                  { value: '', label: 'Chọn hồ sơ bàn giao' },
                  ...(held && !handover ? [{ value: handoverId, label: `Hồ sơ đã gửi ${handoverId.slice(0, 8)}` }] : []),
                  ...handovers.filter(s => !held || s.id !== handoverId || s.version === held.handoverVersion).map(s => ({
                    value: s.id,
                    label: `${handoverLabel(s)}${s.provenance === 'TEST_ONLY' ? ' · Thử nghiệm' : ''}`,
                  })),
                ]}
              />
              {handover?.fileId && <div className="mt-1 flex flex-wrap items-center gap-2">
                <button type="button" className="rg-btn" onClick={() => showFile(handover.fileId, handoverLabel(handover))}>Xem hồ sơ</button>
                <span className="text-[var(--text-muted)]">Đã xác minh lưu trữ</span>
                {handoverFile.data?.originalName && <span className="break-all">{handoverFile.data.originalName}</span>}
                {handoverFile.error && <p role="alert" className="text-[var(--danger)]">{exportError(handoverFile.error)}</p>}
              </div>}
              {handoverError && <p role="alert" className="mt-1 text-[var(--danger)]">Không đọc được danh mục bàn giao. {handoverError}</p>}
              {errorAt('handoverId')}
            </div>
            <div>
              <RgSelect
                label={sourceKind === 'WARRANTY' ? 'Hồ sơ bảo hành' : 'Tài liệu căn cứ bảo trì'}
                placeholder="Chọn căn cứ"
                disabled={!!held || !sources.length}
                value={sourceId}
                onValueChange={val => { setSourceId(val); setReviewedSources('') }}
                options={[
                  { value: '', label: 'Chọn căn cứ' },
                  ...(held && sourceId && !source ? [{ value: sourceId, label: `Căn cứ đã gửi ${sourceId.slice(0, 8)}` }] : []),
                  ...sources.filter(s => !held || s.id !== sourceId || s.version === held.sourceVersion).map(s => ({
                    value: s.id,
                    label: `${sourceLabel(s)}${s.provenance === 'TEST_ONLY' ? ' · Thử nghiệm' : ''}`,
                  })),
                ]}
              />
              {source?.fileId && <div className="mt-1 flex flex-wrap items-center gap-2">
                <button type="button" className="rg-btn" onClick={() => showFile(source.fileId, sourceLabel(source))}>Xem tài liệu</button>
                <span className="text-[var(--text-muted)]">Đã xác minh lưu trữ</span>
                {sourceFile.data?.originalName && <span className="break-all">{sourceFile.data.originalName}</span>}
                {sourceFile.error && <p role="alert" className="text-[var(--danger)]">{exportError(sourceFile.error)}</p>}
              </div>}
              {source?.warranty && <dl className="mt-2 grid gap-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] p-2">
                <div>Phạm vi bảo hành · {source.warranty.scope === 'PROJECT' ? 'Dự án' : source.warranty.scope === 'ROAD_SECTION' ? 'Một tuyến' : source.warranty.scope}</div>
                {source.warranty.roadSectionId && <div>Tuyến · {roadLabel(source.warranty.roadSectionId)}</div>}
                {source.warranty.handoverDocumentId && <div>Bàn giao · {handoverDocs.find(doc => doc.id === source.warranty?.handoverDocumentId)?.documentNo || source.warranty.handoverDocumentId.slice(0, 8)} · {source.warranty.handoverDate}</div>}
                {source.from && source.to && <div>Thời hạn · {source.from} – {source.to}</div>}
                <div>Trạng thái · {source.warranty.status === 'ACTIVE' ? 'Hiệu lực' : source.warranty.status}</div>
              </dl>}
              {errorAt('sourceId')}
              {fieldErrors.sourceId && source?.warranty && <p className="mt-1 text-[var(--text-secondary)]">Chọn hồ sơ bảo hành đúng tuyến và hồ sơ bàn giao; bổ sung hoặc cập nhật hồ sơ qua nghiệp vụ bảo hành của dự án.</p>}
              {!held && !sources.length && <p className="mt-2 text-[var(--text-secondary)]">{sourceKind === 'MAINTENANCE_BASIS'
                ? 'Chưa có tài liệu căn cứ bảo trì đủ điều kiện trong nguồn đọc. Tải PDF căn cứ bảo trì ở trên và chờ xác minh hoàn tất; hồ sơ bàn giao không tự thay thế căn cứ bảo trì.'
                : 'Chưa có hồ sơ bảo hành đủ điều kiện trong nguồn đọc. Kiểm tra hồ sơ bảo hành của dự án: trạng thái hiệu lực, tệp nguồn, tuyến, hồ sơ bàn giao và thời hạn.'}</p>}
            </div>
            {errorAt('provenance')}
            {held ? <p className="text-[var(--text-secondary)]">Yêu cầu đã gửi · {held.provenance === 'TEST_ONLY' ? 'Thử nghiệm' : 'Nguồn thực tế'}</p>
              : (
                <RgCheckbox
                  checked={reviewed}
                  disabled={!sourceReviewKey || !!fieldErrors.provenance || isSubmitting}
                  onCheckedChange={checked => setReviewedSources(checked ? sourceReviewKey : '')}
                  label="Tôi đã đối chiếu hồ sơ thực tế."
                />
              )}
            {(currentConfirmations.length > 0 || !!held?.supersedesId) && <div>
              <RgSelect
                label="Thay thế xác nhận đã lưu (nếu có)"
                aria-label="Xác nhận độ phủ cần thay thế"
                placeholder="Không thay thế xác nhận cũ"
                disabled={!!held || !currentConfirmations.length}
                value={supersedesId}
                onValueChange={setSupersedesId}
                options={[
                  { value: '', label: 'Không thay thế xác nhận cũ' },
                  ...(held && supersedesId && !currentConfirmations.some(h => h.id === supersedesId) ? [{ value: supersedesId, label: `Xác nhận đã chọn ${supersedesId.slice(0, 8)}` }] : []),
                  ...currentConfirmations.map(h => ({
                    value: h.id,
                    label: `Xác nhận ${coverageDate(h.confirmedAtUtc)} · ${coverageDate(h.applicableFromUtc)}–${coverageDate(h.applicableToUtc, true)} · ${h.sourceKind === 'WARRANTY' ? 'Bảo hành' : 'Bảo trì'}${h.actorDisplay ? ' · ' + h.actorDisplay : ''}`,
                  })),
                ]}
              />
              {errorAt('supersedesId')}
            </div>}
          </div>

          {/* Thời hạn hiệu lực */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="font-bold text-[var(--foreground)] block">Hiệu lực từ ngày (giờ Việt Nam) *</span>
              <RgDatePicker
                hideLabel
                label="Ngày bắt đầu độ phủ"
                required
                disabled={!!pending}
                value={applicableFrom}
                onValueChange={setApplicableFrom}
              />
              {(applicableFrom || applicableTo) && errorAt('from')}
            </div>
            <div className="space-y-1.5">
              <span className="font-bold text-[var(--foreground)] block">Đến hết ngày (giờ Việt Nam) *</span>
              <RgDatePicker
                hideLabel
                label="Ngày kết thúc độ phủ"
                required
                disabled={!!pending}
                value={applicableTo}
                onValueChange={setApplicableTo}
              />
              {(applicableFrom || applicableTo) && errorAt('through')}
            </div>
          </div>

          {/* Lý do / Ý kiến phê duyệt */}
          <div className="space-y-1.5">
            <RgTextarea
              label="Ý kiến thẩm duyệt của Giám sát"
              required
              rows={2}
              maxLength={2000}
              disabled={!!pending}
              aria-label="Ý kiến xác nhận độ phủ"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            {!!reason && errorAt('reason')}
          </div>

          {/* Cảnh báo lỗi nếu phê duyệt không thành công */}
          {errorMessage && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-xl text-rose-600 dark:text-rose-400 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
              <CircleAlert aria-hidden size={16} className="text-[var(--danger)] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">Lỗi khi phê duyệt độ phủ tuyến:</div>
                <div className="text-[11px] leading-relaxed break-words">{errorMessage}</div>
              </div>
            </div>
          )}

          <StickyFormFooter>
            <ArcButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Hủy
            </ArcButton>
            <ArcButton
              type="submit"
              size="sm"
              loading={isSubmitting}
              disabled={isSubmitting || (!held && (!!validation || !reviewed))}
            >
              {isSubmitting ? 'Đang đối chiếu...' : pending ? 'Đối chiếu xác nhận đã gửi' : 'Xác nhận phê duyệt độ phủ'}
            </ArcButton>
          </StickyFormFooter>
        </form>
        </div>
      </div>
    </PageModalSlot>
  )
}
