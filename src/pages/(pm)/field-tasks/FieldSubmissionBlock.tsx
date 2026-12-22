import React, { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fieldEvidenceFileId, fieldEvidenceReference, fieldTaskReadService, type FieldSubmission } from '../../../api/services/fieldTaskReadService'
import { FIELD_MEASUREMENT_TYPES } from '../../../api/services/fieldMeasurementTypes'
import { useAuthStore } from '../../../store/authStore'
import { missingReasonText, REPAIR_ITEM_STATE_LABEL } from '../../(sup)/evidence-closeout/acceptanceLabels'
import type { FieldRead } from './FieldTaskReadDetails'

const vietnamTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})
export function fieldTime(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? vietnamTime.format(new Date(value)).replace(',', '') : 'Chưa có thông tin'
}

export function fieldGps(point?: { longitude?: number | null; latitude?: number | null } | null) {
  const lat = point?.latitude, lng = point?.longitude
  return typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
    ? `${lat.toFixed(6)}, ${lng.toFixed(6)} (WGS84)` : null
}

export const gpsText = (point?: Parameters<typeof fieldGps>[0]) => fieldGps(point) ?? 'Chưa có tọa độ'

export function fieldPhotoGps(point?: { longitude?:number|null; latitude?:number|null; accuracyMeters?:number|null } | null) {
  const accuracy = point?.accuracyMeters
  const coordinate = fieldGps(point)
  return coordinate && typeof accuracy === 'number' && Number.isFinite(accuracy)
    ? coordinate + ' · Độ chính xác ' + accuracy + ' m' : coordinate ?? 'Chưa có tọa độ'
}

export function fieldMissingReasonText(code: string) {
  if (code === 'LOCATION_UNKNOWN') return 'Chưa có xác nhận vị trí thực địa'
  const label = missingReasonText(code)
  return label === code ? 'Chưa xác định nội dung cần bổ sung' : label
}

const currentReviewLabels: Record<string, string> = {
  ACCEPT: 'Đã chấp nhận bản nộp',
  SUPPLEMENT: 'Yêu cầu bổ sung',
}

const currentResultLabels: Record<string, string> = {
  UNREPAIRED: 'Chưa sửa chữa',
  REPORTED_AWAITING_REVIEW: 'Đã báo cáo sửa chữa, chờ đánh giá',
  CONFIRMED: 'Đã xác nhận kết quả sửa chữa',
}

const currentMissingLabels: Record<string, string> = {
  REPAIR_ITEM_NOT_CURRENT: 'Hạng mục này không còn là hạng mục hiện hành.',
  CURRENT_BINDING_UNAVAILABLE: 'Chưa có thông tin liên kết hiện hành giữa nhiệm vụ và hạng mục sửa chữa.',
  NOT_CURRENT_EFFECTIVE_SUBMISSION: 'Bản nộp này không phải bản nộp có hiệu lực hiện hành.',
  CURRENT_REVIEW_MISSING: 'Chưa có đánh giá hiện hành cho bản nộp có hiệu lực.',
  CURRENT_REVIEW_NOT_ACCEPTED: 'Đánh giá hiện hành chưa chấp nhận bản nộp.',
  FINAL_CONFIRMATION_NOT_EFFECTIVE: 'Chưa có xác nhận cuối đang có hiệu lực.',
}

const currentLabel = (labels: Record<string, string>, code: string, fallback: string) =>
  Object.prototype.hasOwnProperty.call(labels, code) ? labels[code] : fallback

export function FieldRepairProjection({ submission, showMissingDecisions = true }: {
  submission: Pick<FieldSubmission,'id'|'currentRepair'>; showMissingDecisions?: boolean
}) {
  const repair = submission.currentRepair
  if (repair === undefined) return <p>Thông tin sửa chữa hiện hành chưa được cung cấp.</p>
  if (repair === null) return <p>Chưa ghi nhận tình trạng sửa chữa hiện hành.</p>
  const effective = repair.isEffectiveSubmission === true && repair.effectiveSubmissionId === submission.id
  const missingReasons = repair.missingReasons?.filter(code =>
    showMissingDecisions || (code !== 'CURRENT_REVIEW_MISSING' && code !== 'FINAL_CONFIRMATION_NOT_EFFECTIVE'))
  return <div className="space-y-1">
    <p className="font-semibold">Tình trạng sửa chữa hiện hành</p>
    <p>{effective ? 'Bản nộp có hiệu lực' : 'Bản nộp này chưa được xác nhận là bản có hiệu lực'} · {currentLabel(REPAIR_ITEM_STATE_LABEL, repair.itemStatus, 'Chưa xác định trạng thái hạng mục')}</p>
    {effective && repair.reviewId && repair.reviewDecision && <p>Đánh giá hiện hành · {currentLabel(currentReviewLabels, repair.reviewDecision, 'Chưa xác định quyết định đánh giá')}</p>}
    {effective && repair.reviewId && repair.reviewReason && <p className="whitespace-pre-wrap">{repair.reviewReason}</p>}
    {effective && repair.reviewDecision === 'ACCEPT' && repair.finalDecisionId && repair.finalDecisionResult && <p>Kết quả hiện hành · {currentLabel(currentResultLabels, repair.finalDecisionResult, 'Chưa xác định kết quả sửa chữa')}</p>}
    {!!missingReasons?.length && <p>{showMissingDecisions && 'Thông tin hiện còn thiếu · '}{missingReasons.map(code => currentLabel(currentMissingLabels, code, 'Chưa xác định lý do thiếu thông tin.')).join(' · ')}</p>}
  </div>
}

export const photoLabels = { BEFORE: 'Ảnh trước sửa chữa', AFTER: 'Ảnh sau sửa chữa', MEASUREMENT: 'Ảnh đo đạc', UNKNOWN: 'Ảnh chưa xác định loại' }
type PhotoRole = keyof typeof photoLabels
type Evidence = NonNullable<FieldSubmission['evidence']>[number]
export function photoRole(e: {purpose?: string | null}): PhotoRole {
  const purpose = e.purpose?.toUpperCase()
  return purpose === 'BEFORE' || purpose === 'AFTER' || purpose === 'MEASUREMENT' ? purpose : 'UNKNOWN'
}

export function groupSubmissionPhotos<T extends { fileId?: string | null; purpose?: string | null }>(files: readonly T[], needsAfter = false) {
  return (Object.keys(photoLabels) as PhotoRole[]).flatMap(role => {
    const seen = new Set<string>()
    const entries = files.filter(file => {
      if (photoRole(file) !== role) return false
      if (!file.fileId) return true
      if (seen.has(file.fileId)) return false
      seen.add(file.fileId)
      return true
    })
    return entries.length || (role === 'AFTER' && needsAfter) ? [{ role, label: photoLabels[role], files: entries }] : []
  })
}

export function fieldEvidenceGroups(submission: FieldSubmission | null) {
  // The read model does not declare a required role list. AFTER is explicitly required for a repair claim.
  const needsAfter = submission?.captureType === 'REPAIR_CLAIM' && submission.repaired === true
    || !!submission?.missingReasons?.includes('AFTER_EVIDENCE_MISSING')
  return groupSubmissionPhotos(submission?.evidence || [], needsAfter)
}

export function fieldTaskKindLabel(mode?: string | null) {
  switch (mode) {
    case 'MEASURE_ONLY': return 'Đo đạc riêng'
    case 'NORMAL': case 'Normal': return 'Sửa chữa Normal'
    case 'CONDITIONAL_FT': case 'FastTrack': return 'Sửa chữa FastTrack'
    default: return 'Chưa xác định loại nhiệm vụ'
  }
}

export function fieldMeasurementName(code?: number, name?: string | null) {
  return FIELD_MEASUREMENT_TYPES.find(t => code != null ? t.code === code : t.enumName.toLowerCase() === name?.toLowerCase())?.label || 'Chưa xác định'
}

const kmDisplayOptions = {
  useGrouping: false,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  roundingMode: 'trunc',
} as const
const kmDisplay = new Intl.NumberFormat('en', kmDisplayOptions)

export function fieldChainageKm(value?: number | null) {
  return typeof value === 'number' && Number.isFinite(value) ? 'Km ' + kmDisplay.format(value) : 'Chưa có lý trình'
}

export function fieldChainage(submission: FieldSubmission | null) {
  const meters = submission?.locationProof?.observedChainageMeters
  return typeof meters === 'number' && Number.isFinite(meters) && meters >= 0 ? `${meters} m` : null
}

export function fieldMeasurementPhase(purpose?: string | null) {
  switch (purpose?.replace(/_/g, '').toUpperCase()) {
    case 'PREMEASUREMENT': return 'Đo trước xử lý'
    case 'POSTREPAIR': return 'Đo sau sửa chữa'
    case 'VERIFICATION': return 'Đo xác minh'
    default: return ''
  }
}

function EvidenceGroup({ projectId, taskId, role, label, files, submission, repair }: { projectId: string; taskId: string; role: PhotoRole; label: string; files: Evidence[]; submission: FieldSubmission; repair?: { packageId: string; itemId: string } }) {
  const [choice, setChoice] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [objectUrl, setObjectUrl] = useState<{ blob: Blob; url: string } | null>(null)
  const [brokenUrl, setBrokenUrl] = useState('')
  const epoch = useAuthStore(state => state.authEpoch)
  const evidence = files[choice]
  const reference = evidence && fieldEvidenceReference(submission, evidence)
  const fileId = evidence ? fieldEvidenceFileId(submission, evidence) : null
  const checksum = reference?.checksumSha256 ?? evidence?.checksumSha256
  const photo = useQuery({
    queryKey: ['field-evidence-photo', epoch, projectId, taskId, repair?.packageId, repair?.itemId,
      submission.id, submission.revision, fileId, reference?.fileVersion, checksum],
    queryFn: ({ signal }) => fieldTaskReadService.evidenceImage(projectId, taskId, fileId!, checksum, signal, repair),
    enabled: !!fileId,
    staleTime: checksum || reference?.fileVersion ? 600_000 : 30_000,
    meta: { image: true },
    retry: false,
    refetchOnWindowFocus: false,
  })
  const blob = photo.data?.blob
  useEffect(() => {
    setExpanded(false)
    if (!blob) return
    const url = URL.createObjectURL(blob)
    setObjectUrl({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [blob])
  useEffect(() => {
    if (photo.error) console.error('Không tải được ảnh bằng chứng hiện trường', photo.error)
  }, [photo.error])
  const url = fileId && objectUrl?.blob === blob ? objectUrl?.url : undefined
  const decodeError = !!url && brokenUrl === url
  const error = decodeError ? 'Trình duyệt không thể hiển thị ảnh.' : 'Không tải được ảnh bằng chứng.'
  return <section aria-label={label} data-evidence-purpose={role} className="min-w-0 space-y-1.5">
    <h4 className="text-xs font-semibold text-[var(--foreground)]">{label}</h4>
    {(!url && photo.isError) || decodeError ? <div role="alert" className="text-xs text-[var(--danger)]">{error}{' '}
      <button type="button" disabled={photo.isFetching} className="underline" onClick={() => {
        setBrokenUrl('')
        void photo.refetch()
      }}>Thử lại</button>
    </div> : url ?
      <button type="button" aria-label={`${expanded ? 'Thu nhỏ' : 'Phóng to'} ${label.toLowerCase()}`}
        aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
        className={`relative block w-full rounded-xl overflow-hidden border border-[var(--border)] bg-slate-950 ${expanded ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}>
        <img src={url} alt={label} onError={() => setBrokenUrl(url)} className={`w-full object-contain ${expanded ? 'h-[min(65vh,32rem)]' : 'h-48'}`} />
      </button>
    : fileId ? <p role="status" className="text-xs text-[var(--text-muted)]">Đang đọc ảnh…</p>
      : <p className="text-xs text-[var(--text-muted)]">{files.length ? 'Bản nộp chưa có tệp cho ảnh này.' : `Thiếu ${label.toLowerCase()} trong bản nộp.`}</p>}
    {fieldGps(evidence?.coordinates) && <p className="break-words text-xs text-[var(--text-secondary)]">GPS ảnh · {fieldPhotoGps(evidence?.coordinates)}</p>}
    {evidence?.capturedAt && <p className="text-[11px] text-[var(--text-muted)]">Chụp lúc {fieldTime(evidence.capturedAt)}</p>}
    {files.length > 1 && <select aria-label={`Chọn ${label.toLowerCase()}`} value={choice} onChange={e => { setExpanded(false); setChoice(Number(e.target.value)) }} className="rg-field w-full text-xs">
      {files.map((file, index) => <option key={`${file.captureOriginId}:${index}`} value={index}>
        {label} {index + 1}{file.capturedAt ? ` · ${fieldTime(file.capturedAt)}` : ''}
      </option>)}
    </select>}
  </section>
}

export function FieldEvidenceList({ projectId, taskId, submission, repair }: { projectId: string; taskId: string; submission: FieldSubmission; repair?: { packageId: string; itemId: string } }) {
  const [activeRole, setActiveRole] = useState<PhotoRole | null>(null)
  const groups = fieldEvidenceGroups(submission)
  if (!groups.length) return <span className="text-[var(--text-muted)]">Bản nộp chưa có ảnh</span>

  const active = groups.find(group => group.role === activeRole)
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-1.5">
      {groups.map(group => {
        const fileCount = group.files.filter(file => !!fieldEvidenceFileId(submission, file)).length
        if (!fileCount) return <span key={group.role} className="rounded border border-dashed border-[var(--border)] px-2 py-1 text-[var(--text-muted)]">
          {group.files.length ? group.label + ' · Chưa có tệp' : 'Thiếu ' + group.label.toLowerCase()}
        </span>
        return <button type="button" key={group.role} aria-expanded={activeRole === group.role}
          onClick={() => setActiveRole(activeRole === group.role ? null : group.role)}
          className="rounded border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[var(--foreground)] hover:bg-[var(--hover-bg)] cursor-pointer transition-colors">
          {group.label} · {fileCount} ảnh
        </button>
      })}
    </div>
    {active && <EvidenceGroup key={active.role} projectId={projectId} taskId={taskId} role={active.role} label={active.label} files={active.files} submission={submission} repair={repair} />}
  </div>
}

export function FieldSubmissionPhotos({ read }: { read: FieldRead }) {
  const groups = fieldEvidenceGroups(read.submission)
  if (!read.submission) return <p className="text-xs text-[var(--text-muted)]">Chưa có bản nộp từ Crew.</p>
  const firstRow = ['BEFORE', 'AFTER']
  const renderGroup = (group: typeof groups[number]) => (
    <EvidenceGroup key={`${read.submission!.id}:${group.role}`} projectId={read.task.projectId}
      taskId={read.task.id} role={group.role} label={group.label} files={group.files} submission={read.submission!} />
  )
  return <div className="space-y-3" data-testid="field-submission-photos">
    {!groups.length && <p className="text-xs text-[var(--text-muted)]">Bản nộp chưa có ảnh bằng chứng.</p>}
    <div className={groups.filter(g => firstRow.includes(g.role)).length > 1 ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'space-y-3'}>
      {groups.filter(g => firstRow.includes(g.role)).map(renderGroup)}
    </div>
    {groups.filter(g => !firstRow.includes(g.role)).map(renderGroup)}
  </div>
}

const measurementStates: Record<string, string> = { KNOWN: 'Có giá trị', UNKNOWN: 'Chưa có giá trị' }
export function FieldSubmissionSummary({ submission, phase }: { submission: FieldSubmission | null; phase: string }) {
  if (!submission) return <p className="text-xs text-[var(--text-muted)]">Chưa có bản nộp từ Crew.</p>
  const measurements = submission.measurements || []
  const notes = measurements.filter(m => m.notes?.trim())
  const chainage = fieldChainage(submission)
  const hasSampleGps = measurements.some(m => !!fieldGps(m))
  const visibleMissingReasons = (submission.missingReasons || []).filter(reason => reason !== 'AFTER_ATTEMPT_BINDING_UNAVAILABLE')
  return <div className="p-3.5 bg-[var(--surface-raised)] rounded-xl border border-[var(--border)] space-y-2.5 text-[var(--foreground)]" data-testid="field-submission-summary">
    <h4 className="font-semibold">Bản nộp {submission.revision} · {fieldTime(submission.serverReceivedAt)}{phase && ' · ' + phase}</h4>
    {submission.currentRepair && <FieldRepairProjection submission={submission} showMissingDecisions={false} />}
    {chainage && <p className="text-[var(--text-secondary)]">Khoảng cách quan sát từ đầu tuyến: <strong className="text-[var(--foreground)]">{chainage}</strong></p>}
    {!!visibleMissingReasons.length && <ul className="list-disc pl-4 text-amber-800 dark:text-amber-300">
      {visibleMissingReasons.map(reason => <li key={reason}>{fieldMissingReasonText(reason)}</li>)}
    </ul>}
    {(notes.length > 0 || submission.unrepairedReason?.trim()) && <div className="space-y-1">
      <p className="font-semibold">Nội dung của Crew</p>
      {notes.map((m, i) => <div key={m.sampleId || i}><span className="text-[var(--text-muted)]">{fieldMeasurementName(undefined, m.type)}</span><p className="whitespace-pre-wrap break-words">{m.notes}</p></div>)}
      {submission.unrepairedReason && <div><span className="text-[var(--text-muted)]">Lý do chưa sửa</span><p className="whitespace-pre-wrap break-words">{submission.unrepairedReason}</p></div>}
    </div>}
    {!measurements.length ? <p className="text-[var(--text-muted)]">Bản nộp không có số đo.</p> : <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead><tr className="text-[var(--text-muted)]"><th>Loại đo</th><th>Giá trị</th><th>Đơn vị</th>{hasSampleGps && <th>Vị trí đo</th>}<th>Trạng thái</th></tr></thead>
        <tbody>{measurements.map((m, i) => <tr key={m.sampleId || i} className="border-t border-[var(--border-subtle)] align-top">
          <td className="py-1.5 pr-2 font-medium">{fieldMeasurementName(undefined, m.type)}</td>
          <td className="py-1.5 pr-2 font-mono">{Number.isFinite(m.value) ? m.value : '—'}</td><td className="py-1.5 pr-2">{m.unit || '—'}</td>
          {hasSampleGps && <td className="py-1.5 pr-2" data-testid="measurement-location">{fieldGps(m) ? <p className="text-[var(--text-muted)] font-mono" data-testid="measurement-gps">{fieldGps(m)}</p> : '—'}</td>}
          <td className="py-1.5">{measurementStates[m.state?.toUpperCase() || ''] || 'Chưa xác định'}{m.unknownReason && <p className="text-[var(--text-muted)]">{missingReasonText(m.unknownReason)}</p>}</td>
        </tr>)}</tbody>
      </table>
    </div>}
    {measurements.filter(m => m.locationReason && !/chưa có tọa độ quan sát/i.test(m.locationReason)).map((m,i) => <p key={m.sampleId || i} className="text-[var(--text-muted)]">{fieldMeasurementName(undefined,m.type)}: {m.locationReason}</p>)}
  </div>
}
