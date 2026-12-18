import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, type AiCandidateOperationsItemDto, type Pm12Session } from '../../../api/pm12'
import { defectTypeCatalog } from '../../../api/services/defectTypeCatalog'
import { verifyFlightCandidateFiles } from '../../../api/services/pm12FlightMedia'
import { candidateDecisionTag, decideFlightCandidate, flightError, flightId, flightSession, isFlightSourceNotReady, readFlightCandidateRow,
  readFlightMission, readMissionCandidate, type FlightDecision } from '../../../api/services/pm12FlightService'
import { surveyService } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { projectDefects } from '../pmDefectRecords'
import { flightText } from '../surveys/flightLabels'
import { Severity } from '../../../types/enums'

export function FlightCandidateDecision({ row, session, projectId, tag, onSourceUnavailable, updateDraft, refreshing }: {
  refreshing: boolean
  updateDraft: (dirty: boolean, busy: boolean) => void
  row: AiCandidateOperationsItemDto; session: Pm12Session; projectId: string; tag: string
  onSourceUnavailable: (error: unknown) => void
}) {
  const [decision, setDecision] = useState<FlightDecision['decision']>(row.code === 'REPAIR_PATCH' ? 'LINK' : 'CONFIRM')
  const [defect, setDefect] = useState('')
  const [classification, setClassification] = useState('')
  const [severity, setSeverity] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState('')
  const active = useRef<AbortController | null>(null)
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null)
  const client = useQueryClient()
  const catalog = useQuery({
    queryKey: ['b6-defect-types', ...session], enabled: decision === 'CONFIRM',
    retry: false, queryFn: ({ signal }) => defectTypeCatalog.read(signal),
  })
  useEffect(() => () => active.current?.abort(), [])
  useEffect(() => {
    updateDraft(!receipt && !!(reason || defect || severity || classification), busy)
    return () => updateDraft(false, false)
  }, [updateDraft, reason, defect, severity, classification, receipt, busy])
  const confirm = row.code !== 'REPAIR_PATCH'
  const severityOptions = Object.values(Severity).filter(value => ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(value))
  const typeOptions = catalog.data?.filter(item => item.code !== 'REPAIR_PATCH') ?? []
  const targets = useInfiniteQuery({
    ...pm12InfiniteQueryOptions(session, 'SearchOperationsDefects', { projectId, limit: 25, sort: 'codeAsc' }),
    enabled: decision === 'LINK',
  })
  const choices = projectDefects(projectId, targets.isError ? [] : targets.data?.pages.flatMap(page => page.items ?? [])
    .filter(item => flightId(item.defectId) && !!row.trace?.routeVersionId &&
      item.roadSectionVersionId === row.trace.routeVersionId) ?? [])
  const valid = reason.trim().length > 0 && reason.trim().length <= 1000 &&
    (decision === 'DISMISS' || (decision === 'LINK' && choices.has(defect.toLowerCase())) ||
      (confirm && decision === 'CONFIRM' && typeOptions.some(item => item.code === classification) &&
        severityOptions.some(value => value === severity) && !catalog.isError))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (refreshing || !valid || active.current || receipt || !row.missionId || !row.candidateId) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const missionId = row.missionId, candidateId = row.candidateId
    const body: FlightDecision = decision === 'CONFIRM'
      ? { decision, targetDefectId: null, reason: reason.trim(), classification: { defectTypeCode: classification, severity } }
      : decision === 'LINK'
        ? { decision, targetDefectId: defect.trim(), reason: reason.trim() }
        : { decision, targetDefectId: null, reason: reason.trim() }
    setBusy(true)
    setError('')
    try {
      const [fresh, { mission }, source] = await Promise.all([
        readFlightCandidateRow(projectId, missionId, candidateId, signal),
        readFlightMission(projectId, missionId, signal),
        readMissionCandidate(projectId, missionId, candidateId, signal),
      ])
      const trace = source?.trace
      if (!fresh || !trace || candidateDecisionTag(fresh, source, mission) !== tag || fresh.code !== row.code ||
          fresh.sourceId !== row.sourceId || fresh.version !== row.version) {
        throw new Error('Nguồn hoặc quyết định đã thay đổi. Đọc lại ứng viên trước khi gửi.')
      }
      await verifyFlightCandidateFiles(trace.frameFileId!, trace.frameFileVersion!, trace.sourceVideoFileId!, trace.sourceVideoFileVersion!, signal)
      if (body.decision === 'LINK') {
        const { defect: target } = await surveyService.getDefectById(projectId, body.targetDefectId, signal)
        if (target.roadSectionVersionId !== trace.routeVersionId) throw new Error('Khiếm khuyết đích thuộc phiên bản tuyến khác.')
      }
      signal.throwIfAborted()
      const current = flightSession(useAuthStore.getState())
      if (!current || session.some((part, index) => part !== current[index])) throw new Error('Phiên PM đã thay đổi.')
      const fingerprint = JSON.stringify([tag, body])
      if (attempt.current?.fingerprint !== fingerprint) attempt.current = { fingerprint, key: crypto.randomUUID() }
      const result = await decideFlightCandidate(projectId, fresh, body, tag, attempt.current.key, signal)
      if (!signal.aborted) {
        const message = 'Đã lưu quyết định.'
        setReceipt(message)
        useToastStore.getState().success(message)
      }
      void client.resetQueries({ queryKey: ['pm12', ...session, 'searchProjectAiCandidates'] })
      if (result.defectId) {
        void client.invalidateQueries({ queryKey: ['pm12', ...session, 'SearchOperationsDefects'] })
        void client.invalidateQueries({ predicate: ({ queryKey }) => typeof queryKey[0] === 'string' &&
          queryKey[0].includes('defect') && queryKey.includes(projectId) })
      }
    } catch (failure) {
      if (!signal.aborted) {
        if (isFlightSourceNotReady(failure)) onSourceUnavailable(failure)
        else setError(flightError(failure))
      }
    } finally {
      active.current = null
      if (!signal.aborted) setBusy(false)
    }
  }

  return <form className="space-y-3" onSubmit={event => void submit(event)}>
    {receipt ? <p role="status">{receipt}</p> : <fieldset disabled={busy || refreshing} className="grid gap-3">
      <div className="pm-flight-segment" role="group" aria-label="Quyết định thẩm định">
        {confirm && <button type="button" aria-pressed={decision === 'CONFIRM'}
          onClick={() => setDecision('CONFIRM')}>Tạo lỗi</button>}
        <button type="button" aria-pressed={decision === 'LINK'}
          onClick={() => setDecision('LINK')}>Gắn lỗi</button>
        <button type="button" aria-pressed={decision === 'DISMISS'}
          onClick={() => setDecision('DISMISS')}>Loại</button>
      </div>
      {decision === 'LINK' && <>
        <label className="grid gap-1 text-sm">Lỗi cùng phiên bản đoạn đường
          <select className="ux-input" value={defect} onChange={event => setDefect(event.target.value)} required>
            <option value="">Chọn lỗi đích</option>
            {[...choices.values()].map((item, index) => <option key={item.defectId} value={item.defectId}>
              {[flightText(item.defectCode) || 'Lỗi ' + (index + 1), flightText(item.typeName)].filter(Boolean).join(' · ')}
            </option>)}
          </select>
        </label>
        {targets.isError ? <div role="alert">{flightError(targets.error)}
          <button type="button" className="btn" onClick={() => void targets.refetch()}>Thử lại</button></div>
          : targets.isFetching ? <p role="status">Đang đọc kho lỗi…</p>
          : !choices.size && <p role="status">Chưa có lỗi phù hợp trong danh sách đã tải.</p>}
        {targets.hasNextPage && !targets.isError && <button type="button" className="btn" disabled={targets.isFetching}
          onClick={() => void targets.fetchNextPage()}>Tải thêm lỗi</button>}
      </>}
      {decision === 'CONFIRM' && <>
        <label className="grid gap-1 text-sm">Loại lỗi
          <select className="ux-input" value={classification} onChange={event => setClassification(event.target.value)} required>
            <option value="">Chọn loại lỗi</option>
            {typeOptions.map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
          </select>
        </label>
        {catalog.isPending && <p role="status">Đang tải loại lỗi…</p>}
        {catalog.isSuccess && !typeOptions.length && <p role="status">Chưa có loại lỗi phù hợp.</p>}
        {catalog.isError && <button type="button" className="btn" onClick={() => void catalog.refetch()}>Đọc lại danh mục loại lỗi</button>}
        <label className="grid gap-1 text-sm">Mức độ
          <select className="ux-input" value={severity} onChange={event => setSeverity(event.target.value)} required>
            <option value="">Chọn mức độ</option>
            {severityOptions.map(value => <option key={value} value={value}>
              {({ LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', CRITICAL: 'Nghiêm trọng' } as Record<string, string>)[value]}</option>)}
          </select>
        </label>
      </>}
      <label className="grid gap-1 text-sm">Lý do
        <textarea className="ux-input" value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} required />
      </label>
      {error && <p role="alert" className="rg-alert rg-alert-error">{error}</p>}
      <button type="submit" className="btn btn-primary justify-self-start" disabled={!valid || busy}>{busy ? 'Đang đối chiếu…' : 'Lưu quyết định'}</button>
    </fieldset>}
  </form>
}
