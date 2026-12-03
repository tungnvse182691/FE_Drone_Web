import React, { useState, useEffect, useRef } from 'react'
import { buildCoverageInput, coverageDate, coverageFormErrors } from './coverageForm'
import { HandoverAttachCard } from './HandoverAttachCard'
import { Icon } from '../../../components/ui/Icon'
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
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, setFile] = useState<{ url: string; pdf: boolean } | null>(null)
  const [error, setError] = useState('')
  const { data: metadata, error: metadataError } = useCoverageFile(fileId)
  const name = metadata?.originalName || title

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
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
    <dialog ref={dialog} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} className="m-auto w-[min(92vw,960px)] max-h-[90vh] rounded-[14px] border border-slate-200 bg-white p-4 shadow-xl backdrop:bg-[#1A1D20]/60">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h4 className="min-w-0 break-words text-sm font-bold text-slate-800">{name}</h4>
        <button type="button" aria-label="Đóng tài liệu" onClick={onClose} className="shrink-0 rounded-lg p-1.5 hover:bg-slate-100"><Icon name="close" size={18} /></button>
      </div>
      {error || metadataError ? <p role="alert" className="text-xs text-red-700">{error || exportError(metadataError)}</p> : !file ? <p role="status" className="text-xs text-slate-600">Đang tải tài liệu…</p>
        : file.pdf ? <iframe title={title} src={file.url} className="h-[72vh] w-full rounded-lg border border-slate-200" />
        : <img alt={title} src={file.url} className="mx-auto max-h-[72vh] max-w-full object-contain" />}
    </dialog>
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
  const sources = roadCoverage.sources?.filter(s => s.kind === sourceKind && (held ? s.id === held.sourceId : s.fileId && s.provenance === 'SOURCE_NOT_EXTERNALLY_VERIFIED')) ?? []
  const source = sources.find(s => s.id === sourceId && (!held || s.version === held.sourceVersion))
  const handoverFile = useCoverageFile(handover?.fileId)
  const sourceFile = useCoverageFile(source?.fileId)
  const sourceReviewKey = scope && handover && source ? JSON.stringify([scope.obligationId, scope.scopeHash, handover.id, handover.version, sourceKind, source.id, source.version]) : ''
  const reviewed = !!sourceReviewKey && reviewedSources === sourceReviewKey
  const currentConfirmations = roadCoverage.history?.filter(h => h.scopeObligationId === scopeId && h.provenance === (held?.provenance ?? 'REAL_SOURCE') && !roadCoverage.history?.some(next => next.supersedesId === h.id)) ?? []
  const form = { scopeId, handoverId, sourceId, sourceKind, from: applicableFrom, through: applicableTo, reason, supersedesId }
  const fieldErrors = coverageFormErrors(roadCoverage, form)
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1A1D20]/60">
      <div className="bg-white rounded-[14px] max-w-lg w-full max-h-[90vh] overflow-y-auto border border-[#E2E5E9] shadow-xl overflow-hidden">
        <div className="h-[3px] w-full bg-[#C9A227]" />
        <div className="p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-[#E2E5E9]">
          <div>
            <h3 className="font-headline text-base font-bold text-[#1A1D20]">Phê Duyệt Độ Phủ Tuyến Bảo Hành</h3>
            <span className="text-[11px] text-[#64748B] block mt-0.5">Kỹ sư Giám sát / Chủ đầu tư thẩm duyệt hồ sơ bàn giao tuyến</span>
          </div>
          <button
            onClick={onClose}
            disabled={isSubmitting}
            className="text-[#64748B] hover:text-[#1A1D20] cursor-pointer p-1.5 rounded-lg hover:bg-[#F6F7F9] transition-colors"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Thông tin dự án và lý trình */}
          <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-slate-500">Phạm vi nghĩa vụ cần xác nhận:</span>
              <span className="font-bold text-slate-900">
                {scope && (!held || scope.scopeHash === held.expectedScopeHash) ? `Km ${scope.from / 1000}–${scope.to / 1000}` : '—'}
              </span>
            </div>
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-slate-500">Phạm vi nguồn:</span>
              <span className="font-mono text-slate-700 font-semibold truncate max-w-[200px]">
                {scope && (!held || scope.scopeHash === held.expectedScopeHash) ? `${scope.from}–${scope.to} m, lệch ${scope.offsetFrom}–${scope.offsetTo} m` : '—'}
              </span>
            </div>
          </div>

          {/* Căn cứ pháp lý */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-700">Căn cứ pháp lý áp dụng</label>
              <span className="text-[10px] text-slate-500">
                {roadCoverage.hasWarrantySource ? 'Hồ sơ có hợp đồng bảo hành' : 'Chưa có nguồn bảo hành'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex flex-col gap-1 p-2.5 rounded-xl border cursor-pointer transition-all ${
                  sourceKind === 'MAINTENANCE_BASIS'
                    ? 'border-[#C9A227] bg-amber-50/50 text-[#C9A227] font-bold'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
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
                  <Icon name="handyman" size={16} />
                  <span className="text-xs">Bảo dưỡng thường xuyên</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal pl-6">
                  Biên bản bàn giao &amp; quy chuẩn bảo trì tuyến
                </span>
              </label>

              <label
                className={`flex flex-col gap-1 p-2.5 rounded-xl border transition-all ${
                  !roadCoverage.hasWarrantySource
                    ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed opacity-80'
                    : sourceKind === 'WARRANTY'
                    ? 'border-[#C9A227] bg-amber-50/50 text-[#C9A227] font-bold cursor-pointer'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer'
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
                  <Icon name="verified_user" size={16} />
                  <span className="text-xs">Hợp đồng bảo hành</span>
                </div>
                <span className="text-[10px] text-slate-400 font-normal pl-6">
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
            <button type="button" disabled={isSubmitting} onClick={() => { setReload(value => value + 1); window.dispatchEvent(new Event('fasttrack-refresh')) }} className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg">Đọc lại nguồn hồ sơ</button>
            <div>
              <label className="block">Phạm vi nghĩa vụ
                <select disabled={!!held} value={scopeId} onChange={e => { setScopeId(e.target.value); setSupersedesId(''); setReviewedSources('') }} className="rg-field mt-1">
                  <option value="">Chọn phạm vi</option>
                  {held && scopeId && scope?.scopeHash !== held.expectedScopeHash && <option value={scopeId}>Nghĩa vụ đã gửi {scopeId.slice(0, 8)}</option>}
                  {roadCoverage.scopes?.filter(s => !held || s.obligationId !== scopeId || s.scopeHash === held.expectedScopeHash).map(s => <option key={s.obligationId} value={s.obligationId}>{scopeLabel(s)}</option>)}
                </select>
              </label>
              {roads.error && <p role="alert" className="mt-1 text-red-700">{exportError(roads.error)}</p>}
              {errorAt('scopeId')}
            </div>
            <div>
              <label className="block">Hồ sơ bàn giao đã chấp nhận
                <select disabled={!!held || !handovers.length} value={handoverId} onChange={e => { setHandoverId(e.target.value); setReviewedSources('') }} className="rg-field mt-1">
                  <option value="">Chọn hồ sơ bàn giao</option>
                  {held && !handover && <option value={handoverId}>Hồ sơ đã gửi {handoverId.slice(0, 8)}</option>}
                  {handovers.filter(s => !held || s.id !== handoverId || s.version === held.handoverVersion).map(s => <option key={s.id} value={s.id}>{handoverLabel(s)}{s.provenance === 'TEST_ONLY' ? ' · Thử nghiệm' : ''}</option>)}
                </select>
              </label>
              {handover?.fileId && <div className="mt-1 flex flex-wrap items-center gap-2">
                <button type="button" className="rg-btn" onClick={() => showFile(handover.fileId, handoverLabel(handover))}>Xem hồ sơ</button>
                <span className="text-slate-500">Đã xác minh lưu trữ</span>
                {handoverFile.data?.originalName && <span className="break-all">{handoverFile.data.originalName}</span>}
                {handoverFile.error && <p role="alert" className="text-red-700">{exportError(handoverFile.error)}</p>}
              </div>}
              {handoverError && <p role="alert" className="mt-1 text-red-700">Không đọc được danh mục bàn giao. {handoverError}</p>}
              {errorAt('handoverId')}
            </div>
            <div>
              <label className="block">Nguồn bảo hành / bảo trì
                <select disabled={!!held || !sources.length} value={sourceId} onChange={e => { setSourceId(e.target.value); setReviewedSources('') }} className="rg-field mt-1">
                  <option value="">Chọn căn cứ</option>
                  {held && sourceId && !source && <option value={sourceId}>Căn cứ đã gửi {sourceId.slice(0, 8)}</option>}
                  {sources.filter(s => !held || s.id !== sourceId || s.version === held.sourceVersion).map(s => <option key={s.id} value={s.id}>{sourceLabel(s)}{s.provenance === 'TEST_ONLY' ? ' · Thử nghiệm' : ''}</option>)}
                </select>
              </label>
              {source?.fileId && <div className="mt-1 flex flex-wrap items-center gap-2">
                <button type="button" className="rg-btn" onClick={() => showFile(source.fileId, sourceLabel(source))}>Xem tài liệu</button>
                <span className="text-slate-500">Đã xác minh lưu trữ</span>
                {sourceFile.data?.originalName && <span className="break-all">{sourceFile.data.originalName}</span>}
                {sourceFile.error && <p role="alert" className="text-red-700">{exportError(sourceFile.error)}</p>}
              </div>}
              {source?.warranty && <dl className="mt-2 grid gap-1 rounded-lg bg-slate-50 p-2">
                <div>Phạm vi bảo hành · {source.warranty.scope === 'PROJECT' ? 'Dự án' : source.warranty.scope === 'ROAD_SECTION' ? 'Một tuyến' : source.warranty.scope}</div>
                {source.warranty.roadSectionId && <div>Tuyến · {roadLabel(source.warranty.roadSectionId)}</div>}
                {source.warranty.handoverDocumentId && <div>Bàn giao · {handoverDocs.find(doc => doc.id === source.warranty?.handoverDocumentId)?.documentNo || source.warranty.handoverDocumentId.slice(0, 8)} · {source.warranty.handoverDate}</div>}
                {source.from && source.to && <div>Thời hạn · {source.from} – {source.to}</div>}
                <div>Trạng thái · {source.warranty.status === 'ACTIVE' ? 'Hiệu lực' : source.warranty.status}</div>
              </dl>}
              {errorAt('sourceId')}
            </div>
            {errorAt('provenance')}
            {held ? <p className="text-slate-600">Yêu cầu đã gửi · {held.provenance === 'TEST_ONLY' ? 'Thử nghiệm' : 'Nguồn thực tế'}</p>
              : <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input type="checkbox" checked={reviewed} disabled={!sourceReviewKey || !!fieldErrors.provenance || isSubmitting} onChange={e => setReviewedSources(e.target.checked ? sourceReviewKey : '')} />
                Tôi đã đối chiếu hồ sơ thực tế.
              </label>}
            <label className="block">Thay thế xác nhận đã lưu (nếu có)
              <select aria-label="Xác nhận độ phủ cần thay thế" disabled={!!held || !currentConfirmations.length} value={supersedesId} onChange={e => setSupersedesId(e.target.value)} className="rg-field mt-1">
                <option value="">Không thay thế xác nhận cũ</option>
                {held && supersedesId && !currentConfirmations.some(h => h.id === supersedesId) && <option value={supersedesId}>Xác nhận đã chọn {supersedesId.slice(0, 8)}</option>}
                {currentConfirmations.map(h => <option key={h.id} value={h.id}>Xác nhận {coverageDate(h.confirmedAtUtc)} · {h.provenance === 'TEST_ONLY' ? 'Thử nghiệm' : 'Hồ sơ đã lưu'}</option>)}
              </select>
              {errorAt('supersedesId')}
            </label>
          </div>

          {/* Thời hạn hiệu lực */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Hiệu lực từ ngày (giờ Việt Nam) *</label>
              <input
                type="date"
                required
                aria-label="Ngày bắt đầu độ phủ" disabled={!!pending}
                aria-invalid={!!fieldErrors.from}
                value={applicableFrom}
                onChange={(e) => setApplicableFrom(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 font-medium text-slate-800"
              />
              {(applicableFrom || applicableTo) && errorAt('from')}
            </div>
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700">Đến hết ngày (giờ Việt Nam) *</label>
              <input
                type="date"
                required
                aria-label="Ngày kết thúc độ phủ" disabled={!!pending}
                aria-invalid={!!fieldErrors.through}
                value={applicableTo}
                onChange={(e) => setApplicableTo(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 font-medium text-slate-800"
              />
              {(applicableFrom || applicableTo) && errorAt('through')}
            </div>
          </div>

          {/* Lý do / Ý kiến phê duyệt */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700">Ý kiến thẩm duyệt của Giám sát *</label>
            <textarea
              rows={2}
              maxLength={2000} disabled={!!pending} aria-label="Ý kiến xác nhận độ phủ"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 rounded-xl border border-slate-200 font-medium text-slate-800"
            />
            {!!reason && errorAt('reason')}
          </div>

          {/* Cảnh báo lỗi nếu phê duyệt không thành công */}
          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-start gap-2.5 animate-in fade-in duration-200">
              <Icon name="error" size={16} className="text-red-500 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">Lỗi khi phê duyệt độ phủ tuyến:</div>
                <div className="text-[11px] leading-relaxed break-words">{errorMessage}</div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E5E9]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-[#1A1D20] rounded-lg bg-white border border-[#CBD5E1] hover:bg-[#F6F7F9] cursor-pointer disabled:opacity-50 transition-colors"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={isSubmitting || (!held && (!!validation || !reviewed))}
              className="px-5 py-2 text-xs font-semibold text-white bg-[#C9A227] hover:bg-[#B38D1D] rounded-lg cursor-pointer flex items-center gap-1.5 disabled:opacity-50 transition-colors"
            >
              {isSubmitting && <Icon name="sync" size={14} className="animate-spin" />}
              <span>{isSubmitting ? 'Đang đối chiếu...' : pending ? 'Đối chiếu xác nhận đã gửi' : 'Xác nhận phê duyệt độ phủ'}</span>
            </button>
          </div>
        </form>
        {preview && <CoverageFilePreview key={preview.fileId} {...preview} onClose={() => setPreview(null)} />}
        </div>
      </div>
    </div>
  )
}
