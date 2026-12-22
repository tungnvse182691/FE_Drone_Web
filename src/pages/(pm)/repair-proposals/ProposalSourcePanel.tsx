import { chainageAtOffset, chainageReference } from '../../../utils/proposalMapChainage'
import { shortDisplayCodes } from '../../../utils/shortDisplayCodes'
import { fieldTaskCodeLabel, fieldTaskStatusLabel } from '../../../api/services/fieldTaskService'
import React, { useCallback, useEffect, useState } from 'react'
import { apiClient } from '../../../api/client'
import { exportError } from '../../../api/services/projectExportService'
import { triageGeometryService } from '../../../api/services/triageGeometryService'
import { workflowCollection } from '../../../api/services/workflowCollection'
import { fieldTaskReadService, type FieldHistory, type FieldMeasurement } from '../../../api/services/fieldTaskReadService'
import { defectNotice, defectSeverity, defectStatus, fastTrackTime, fastTrackTypeName } from '../fast-track/defectPresentation'
import { FIELD_MEASUREMENT_TYPES } from '../../../api/services/fieldMeasurementTypes'
import { Icon } from '../../../components/ui/Icon'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { DefectSourcesPanel } from '../defect-verify/DefectSourcesPanel'

const NONE = 'Chưa có dữ liệu'
type Section<T> = { status: 'loading' | 'ready' | 'error'; data?: T; error?: string }
interface DefectFacts { id: string; defectTypeCode?: string | null; status?: string | null; severity?: string | null; segmentId?: string | null; roadSectionVersionId?: string | null; geometry?: { srid?: number; wkt?: string | null } | null }
interface TaskFacts {
  stationMeters?: number; confirmedLocation?: boolean
  taskCode?: string | null
  id: string; status?: string | null; mode?: string | null; requiredMeasurementType?: number; measurementScope?: string | null
  latestSubmissionId?: string | null; submission?: { id: string; revision: number; readiness?: string | null; measurements: FieldMeasurement[]; observedChainageMeters?: number | null } | null
  reviews: Array<{ kind: string; reason: string; at: string }>; submissionError?: string
  submissionReview?: { decision: string; reason: string }
  reviewHistory?: NonNullable<FieldHistory['details']>['reviews']
}
export interface ProposalSourceRange { fromMeters: string; toMeters: string; offsetFromMeters: string; offsetToMeters: string }

function chainageOf(scope?: string | null): string | null {
  if (!scope) return null
  try { const v = JSON.parse(scope); return v && typeof v === 'object' && v.chainage_km != null ? `Km ${v.chainage_km}` : null } catch { return null }
}

/**
 * Thông tin nguồn của Defect đang chọn khi lập đề xuất sửa chữa — chỉ dùng GET hiện có:
 *  GET /projects/{p}/defects/{id} (loại, trạng thái, mức độ, tuyến/phân đoạn, hình học),
 *  GET /projects/{p}/work-package (tên tuyến), GET /projects/{p}/field-inspection-tasks (+ chi tiết, bản nộp, lịch sử/review).
 * Không suy luận phạm vi từ vị trí Defect; không ghi đè phạm vi PM nhập.
 */
export const ProposalSourcePanel: React.FC<{ projectId: string; defectId: string; defectCode: string; segmentSetLabel?: string; range?: ProposalSourceRange; hidePmRange?: boolean; fastTrackUi?: boolean; transferred?: boolean }> = ({ projectId, defectId, segmentSetLabel, range, hidePmRange, fastTrackUi = false, transferred = false }) => {
  const none = fastTrackUi ? 'Chưa có thông tin' : NONE
  const { names: typeNames } = useDefectTypeNames()
  const [defect, setDefect] = useState<Section<DefectFacts>>({ status: 'loading' })
  const [route, setRoute] = useState<Section<string | null>>({ status: 'loading' })
  const [tasks, setTasks] = useState<Section<TaskFacts[]>>({ status: 'loading' })
  const [retry, setRetry] = useState(0)

  const load = useCallback(async (signal: AbortSignal) => {
    setDefect({ status: 'loading' }); setRoute({ status: 'loading' }); setTasks({ status: 'loading' })
    void apiClient.get<DefectFacts & { projectId?: string }>(`/projects/${projectId}/defects/${defectId}`, { signal })
      .then(({ data }) => {
        if (signal.aborted) return
        if (data?.id !== defectId || data.projectId !== projectId) throw new Error('BE trả Defect sai mã/dự án.')
        setDefect({ status: 'ready', data })
        return triageGeometryService.routes(projectId, signal)
          .then(routes => {
            if (signal.aborted) return
            const route = routes.find(row => row.currentVersionId === data.roadSectionVersionId)
            setRoute({ status: 'ready', data: route?.name?.trim() || null })
          })
          .catch(e => { if (!signal.aborted) setRoute({ status: 'error', error: exportError(e) }) })
      })
      .catch(e => {
        if (signal.aborted) return
        setDefect({ status: 'error', error: exportError(e) })
        setRoute({ status: 'error', error: 'Cần đọc được Defect trước.' })
      })
    try {
      const rows = await workflowCollection<{ id: string; projectId: string; defectIds?: string[] | null; defectId?: string }>(`/projects/${projectId}/field-inspection-tasks`, projectId, signal)
      const mine = rows.filter((t) => t.defectId === defectId || t.defectIds?.includes(defectId))
      const facts: TaskFacts[] = []
      for (const t of mine) {
        if (signal.aborted) return
        const read = await fieldTaskReadService.read(projectId, t.id, signal)
        const task = read.task as unknown as TaskFacts & { latestSubmissionId?: string | null }
        if (read.task.projectId !== projectId || read.task.defectId !== defectId) throw new Error('Nhiệm vụ đo không khớp khiếm khuyết.')
        const sub = read.submission
        const reviews = read.history.details?.reviews
        const reviewHistory = Array.isArray(reviews) ? reviews : undefined
        const submissionReview = sub
          ? reviewHistory?.filter(review => review.submissionId === sub.id)
            .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt)).at(-1)
          : undefined
        let stationMeters: number | undefined
        const confirmedLocation = submissionReview?.decision === 'CONFIRM'
        if (sub && sub.taskId === read.task.id && sub.id === read.task.latestSubmissionId && typeof sub.locationProof?.observedChainageMeters === 'number') {
          try {
            const roads = await triageGeometryService.routes(projectId, signal)
            const road = roads.find(r => r.currentVersionId === read.task.routeVersionId)
            const currentDefect = (await apiClient.get<DefectFacts>(`/projects/${projectId}/defects/${defectId}`, {signal})).data
            if (road && currentDefect.roadSectionVersionId === read.task.routeVersionId) {
              const geometry = (await apiClient.get(`/projects/${projectId}/road-sections/${road.roadSectionId}/versions/${read.task.routeVersionId}/geometry`, {signal})).data
              if (geometry.projectId===projectId && geometry.routeVersionId===read.task.routeVersionId && (geometry.crsProfileRevisionId ?? null)===(read.task.crsProfileRevisionId ?? null)) stationMeters=chainageAtOffset(chainageReference(geometry),sub.locationProof.observedChainageMeters).stationMeters
            }
          } catch { /* Keep the sourced offset visible if station conversion is unavailable. */ }
        }
        facts.push({stationMeters,confirmedLocation,
          id: t.id, taskCode: read.task.taskCode, status: task.status, mode: task.mode, requiredMeasurementType: task.requiredMeasurementType, measurementScope: task.measurementScope, latestSubmissionId: task.latestSubmissionId,
          submission: sub ? { id: sub.id, revision: sub.revision, readiness: sub.readiness, measurements: sub.measurements ?? [], observedChainageMeters: sub.locationProof === null ? null : sub.locationProof?.observedChainageMeters } : null,
          reviews: read.history.events.filter((ev) => /REVIEW/i.test(ev.kind)).map((ev) => ({ kind: ev.kind, reason: ev.reason, at: ev.occurredAt })),
          submissionReview, reviewHistory,
        })
      }
      if (!signal.aborted) setTasks({ status: 'ready', data: facts.sort((a,b)=>Number(!!b.confirmedLocation)-Number(!!a.confirmedLocation)) })
    } catch (e) { if (!signal.aborted) setTasks({ status: 'error', error: exportError(e) }) }
  }, [projectId, defectId, fastTrackUi])

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load, retry])

  const err = (label: string, s: Section<unknown>) => s.status === 'error' && (
    <p role="alert" className="text-rose-700">{fastTrackUi ? (label === 'Defect' && /403|access_forbidden/.test(s.error || '') ? 'Bạn không có quyền xem hồ sơ khiếm khuyết này.' : `Không đọc được ${label === 'Defect' ? 'hồ sơ khiếm khuyết' : label}: ${defectNotice(s.error, label === 'Defect' ? 'defect' : 'read')}`) : <>Không đọc được {label}: {s.error}</>} <button type="button" onClick={() => setRetry((n) => n + 1)} className="underline font-semibold">Thử lại</button></p>
  )
  const row = (k: string, v: React.ReactNode) => <div className="flex justify-between gap-3"><span className="text-slate-500">{k}</span><span className="font-semibold text-slate-800 text-right break-words min-w-0">{v}</span></div>
  const d = defect.data
  const taskCodeLabels = shortDisplayCodes(tasks.data?.flatMap(task => task.taskCode ? [task.taskCode] : []) ?? [], 'TASK')
  const FieldSection = fastTrackUi ? 'details' : 'section'

  return (
    <aside data-testid="proposal-source-panel" aria-label="Thông tin nguồn của khiếm khuyết" className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
      <h4 className="flex items-center gap-1.5 font-bold text-slate-800 uppercase text-[11px]"><Icon name="troubleshoot" size={14} className="text-brand-gold" />Thông tin nguồn của khiếm khuyết</h4>
      <section className="space-y-1" data-testid="source-defect">
        {!fastTrackUi && <p className="font-semibold text-slate-600">Khiếm khuyết</p>}
        {defect.status === 'loading' && <p role="status" className="text-slate-500">{fastTrackUi ? 'Đang đọc hồ sơ khiếm khuyết…' : 'Đang đọc Defect…'}</p>}
        {err('Defect', defect)}
        {d && <>
          {row('Loại', fastTrackTypeName(d.defectTypeCode, typeNames))}
          {row(fastTrackUi ? 'Trạng thái khiếm khuyết' : 'Trạng thái', d.status?.toUpperCase() === 'OPEN' ? 'Đang mở' : defectStatus(d.status))}
          {d.severity && row('Mức độ', defectSeverity(d.severity))}
        </>}
      </section>
      <section className="space-y-1" data-testid="source-location">
        <p className="font-semibold text-slate-600">Vị trí khiếm khuyết</p>
        {route.status === 'loading' && defect.status !== 'error' && <p role="status" className="text-slate-500">Đang đọc tuyến…</p>}
        {(!fastTrackUi || defect.status !== 'error') && err('tuyến', route)}
        {fastTrackUi && defect.status === 'error' && <p className="text-slate-500">Chưa thể hiển thị vị trí khi chưa đọc được hồ sơ khiếm khuyết.</p>}
        {d && <>
          {route.status === 'ready' && route.data && row('Tuyến', route.data)}
          {d.segmentId?.trim() && row('Phân đoạn', 'Có tham chiếu · Chưa có thông tin tên')}
          {d.geometry?.wkt?.trim() && row('Hình học khiếm khuyết', fastTrackUi ? d.geometry.wkt : `${d.geometry.wkt}${d.geometry.srid ? ` (SRID ${d.geometry.srid})` : ''}`)}
        </>}
      </section>
      {!hidePmRange && <section className="space-y-1" data-testid="source-pm-range">
        <p className="font-semibold text-slate-600">Phạm vi đề xuất sửa chữa</p>
        {segmentSetLabel && row('Bộ phân đoạn tham chiếu', segmentSetLabel)}
        {range && (range.fromMeters || range.toMeters) && row('Lý trình', `${range.fromMeters || '—'} → ${range.toMeters || '—'} m`)}
        {range && (range.offsetFromMeters || range.offsetToMeters) && row('Độ lệch ngang', `${range.offsetFromMeters || '—'} → ${range.offsetToMeters || '—'} m`)}
      </section>}
      {!transferred && <DefectSourcesPanel projectId={projectId} defectId={defectId} />}
      <FieldSection className="space-y-2" data-testid="source-field">
        {fastTrackUi ? <summary className="font-semibold text-slate-600 cursor-pointer">Đo hiện trường</summary> : <p className="font-semibold text-slate-600">Đo hiện trường</p>}
        {tasks.status === 'loading' && <p role="status" className="text-slate-500">Đang đọc nhiệm vụ đo…</p>}
        {err(fastTrackUi ? 'nhiệm vụ đo hiện trường' : 'nhiệm vụ đo FIELD', tasks)}
        {tasks.status === 'ready' && !tasks.data?.length && <p className="text-slate-600">{fastTrackUi ? 'Chưa có nhiệm vụ đo hiện trường cho khiếm khuyết này.' : `${NONE} — Defect này chưa có nhiệm vụ đo FIELD.`}</p>}
      {tasks.data?.map((t) => {
          const known = (t.submission?.measurements || []).filter((m) => m.state === 'KNOWN' && m.value != null)
          const assignedChainage = chainageOf(t.measurementScope)
          const observedChainage = t.submission?.observedChainageMeters
          return (
            <div key={t.id} title={t.taskCode || undefined} className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2 space-y-1">
              {row('Nhiệm vụ', [(t.taskCode && taskCodeLabels.get(t.taskCode)) || fieldTaskCodeLabel(t.taskCode), t.mode === 'CONDITIONAL_FT' ? 'Xử lý nhanh có điều kiện' : t.mode === 'NORMAL' ? 'Thông thường' : t.mode ? defectStatus(t.mode) : 'Nhiệm vụ hiện trường', fieldTaskStatusLabel(t.status)].filter(Boolean).join(' · '))}
              {typeof t.requiredMeasurementType === 'number' && row('Loại đo yêu cầu', FIELD_MEASUREMENT_TYPES.find(m => m.code === t.requiredMeasurementType)?.label || none)}
              {assignedChainage && row('Lý trình giao trong nhiệm vụ', assignedChainage)}
              {typeof observedChainage === 'number' && Number.isFinite(observedChainage) && row('Khoảng dọc từ đầu tuyến Crew khai báo', `${observedChainage} m`)}
              {typeof t.stationMeters==='number' && row(t.confirmedLocation ? 'Lý trình từ số đo đã được duyệt' : 'Lý trình từ vị trí Crew khai báo', `${t.stationMeters} m`)}
              {row('Bản nộp', t.submission ? `Phiên bản ${t.submission.revision}${t.submission.readiness ? ' · ' + defectStatus(t.submission.readiness) : ''}` : 'Chưa nộp kết quả đo')}
              {!!known.length && row('Giá trị đo', known.map((m) => `${(FIELD_MEASUREMENT_TYPES.find(t => t.enumName === m.type)?.label || none)}: ${m.value} ${m.unit || ''}`.trim()).join('; '))}
              {!fastTrackUi && t.submissionReview && row('Kết quả duyệt bản nộp', [defectStatus(t.submissionReview.decision), t.submissionReview.reason].filter(Boolean).join(' — '))}
              {fastTrackUi && !!t.reviewHistory?.length && <details>
                <summary className="cursor-pointer font-semibold text-slate-600">Lịch sử duyệt nhiệm vụ</summary>
                <ul className="space-y-1 pt-1">{t.reviewHistory.map(review => (
                  <li key={review.id} className="break-words">
                    {fastTrackTime(review.occurredAt)} · {defectStatus(review.decision)}
                    {review.submissionId === t.submission?.id && ' · Bản nộp đang xem'}
                    {review.reason && <p className="whitespace-pre-wrap">{review.reason}</p>}
                  </li>
                ))}</ul>
              </details>}
              {fastTrackUi && t.submissionReview && row('Kết quả duyệt bản nộp', [defectStatus(t.submissionReview.decision), t.submissionReview.reason].filter(Boolean).join(' — '))}
            </div>
          )
        })}
      </FieldSection>
    </aside>
  )
}
