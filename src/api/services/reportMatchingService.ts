import { apiClient } from '../client'
import { useAuthStore } from '../../store/authStore'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { assertCaseReportMember, runReportCaseCommand } from './caseReportService'

// Contract: deploy/fe-handoff/WEB-B-READ-CONTRACTS.md §B1 — GET/POST /projects/{projectId}/reports/{reportId}/matching-location (PM).
export interface MatchingEvidence { evidenceId: string; latitude: number | null; longitude: number | null; accuracyMeters: number | null; locationSource: string | null }
export interface MatchingConfirmation { id: string; sequence: number; actorId: string; confirmedAt: string; reason: string; evidenceId: string | null; segmentIds: string[]; latitude: number | null; longitude: number | null; accuracyMeters: number | null }
export interface MatchingLocationView { reportId: string; sourceVersion: string; geometryVersion: string; status: string; confirmation: MatchingConfirmation | null; evidence: MatchingEvidence[] }
export type MatchingLocationRead = { data: MatchingLocationView } | { error: string }
export interface MatchingConfirmInput { sourceVersion: string; geometryVersion: string; evidenceId: string | null; segmentIds: string[]; reason: string }
interface PendingMatching { key: string; body: MatchingConfirmInput; fingerprint: string; receipt?: MatchingLocationView; received?: boolean; rejected?: boolean }
export interface MatchingGroupSource {
  reportId: string
  input?: MatchingConfirmInput
  previousId?: string | null
  confirmationId?: string
  error?: string
}

interface PossibleReportMatch {
  caseId: string
  reportId: string
  evidenceId: string
  submittedAt: string | null
  distanceMeters: number | null
  timeDeltaSeconds: number | null
}
interface PossibleReportMatchPage {
  source: { caseId: string; reportId: string; evidenceId: string }
  locationStatus: 'GPS_AVAILABLE' | 'GPS_MISSING'
  items: PossibleReportMatch[]
  nextCursor: string | null
}

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const root = (p: string, r: string) => `/projects/${p}/reports/${r}/matching-location`
const journal = (p: string, r: string) => `rg_report_matching_${useAuthStore.getState().user?.id}_${p}_${r}`
const groupJournal = (p: string, c: string) => `rg_report_matching_group_${useAuthStore.getState().user?.id}_${p}_${c}`

export function currentMatchingConfirmation(view?: MatchingLocationView) {
  return view?.status === 'GPS_CONFIRMED' || view?.status === 'SCOPE_CONFIRMED' ? view.confirmation : null
}

function matchesConfirmation(view: MatchingLocationView, input: MatchingConfirmInput, actorId: string) {
  const confirmation = currentMatchingConfirmation(view)
  return !!confirmation?.id && confirmation.actorId === actorId && view.geometryVersion === input.geometryVersion &&
    confirmation.reason === input.reason && confirmation.evidenceId === input.evidenceId &&
    Array.isArray(confirmation.segmentIds) && confirmation.segmentIds.length === input.segmentIds.length &&
    input.segmentIds.every(id => confirmation.segmentIds.includes(id))
}

export function matchingError(e: any): string {
  const status = e?.response?.status, code = e?.response?.data?.code
  const known: Record<string, string> = {
    candidate_stale: 'Nguồn/hình học đã đổi; đọc lại rồi xác nhận lại.',
    matching_scope_conflict: 'Segment không thuộc bộ hình học đã pin của Case.',
    matching_evidence_location_unavailable: 'Ảnh đã chọn không thuộc Report hoặc thiếu GPS đã lưu.',
    idempotency_key_reused: 'Cùng khóa nhưng nội dung khác; không đổi nội dung lệnh đang chờ.'
  }
  if (status) {
    console.warn('[Report matching]', { status, code, correlationId: e.response.data?.correlationId })
    return known[code] || 'Không đọc hoặc xác nhận được vị trí phản ánh.'
  }
  return e?.message || 'Không kết nối được máy chủ.'
}

export const reportMatchingService = {
  async possibleMatches(projectId: string, caseId: string, reportId: string, evidenceId: string, cursor: string | null, signal: AbortSignal) {
    const { data } = await apiClient.get<PossibleReportMatchPage>(`/projects/${projectId}/reports/${reportId}/possible-matches`, {
      params: { evidenceId, limit: 20, cursor: cursor ?? undefined }, signal,
    })
    if (data?.source?.caseId !== caseId || data.source.reportId !== reportId || data.source.evidenceId !== evidenceId ||
        !['GPS_AVAILABLE', 'GPS_MISSING'].includes(data.locationStatus) || !Array.isArray(data.items) ||
        data.items.some(item => !item?.caseId || !item.reportId || !item.evidenceId) ||
        data.nextCursor !== null && (typeof data.nextCursor !== 'string' || !data.nextCursor)) {
      throw new Error('Không xác minh được kết quả đối chiếu cho ảnh đang chọn.')
    }
    return data
  },
  async read(projectId: string, reportId: string, signal?: AbortSignal): Promise<MatchingLocationView> {
    const { data } = await apiClient.get<MatchingLocationView>(root(projectId, reportId), { signal })
    if (data?.reportId !== reportId || !Array.isArray(data.evidence) || !data.status ||
        !data.sourceVersion || !data.geometryVersion) throw new Error('Không xác minh được phiên bản vị trí phản ánh.')
    return data
  },
  async readGroupLocations(projectId: string, reportIds: readonly string[], onRead: (reportId: string, value: MatchingLocationRead) => void, signal: AbortSignal) {
    await mapConcurrent(reportIds, 2, async reportId => {
      if (signal.aborted) return
      let value: MatchingLocationRead
      try {
        value = { data: await this.read(projectId, reportId, signal) }
      } catch (error) {
        if (signal.aborted) return
        value = { error: matchingError(error) }
      }
      if (!signal.aborted) onRead(reportId, value)
    })
  },
  pending(projectId: string, reportId: string): PendingMatching | null {
    const raw = sessionStorage.getItem(journal(projectId, reportId))
    if (!raw) return null
    const p = JSON.parse(raw) as PendingMatching
    if (!p.key || !p.body || p.fingerprint !== JSON.stringify(p.body)) throw new Error('Journal xác nhận vị trí sai contract; cần đối chiếu trước khi ghi.')
    return p
  },
  discardRejected(projectId: string, reportId: string) { const p = this.pending(projectId, reportId); if (p?.rejected && !p.received && !p.receipt) sessionStorage.removeItem(journal(projectId, reportId)) },
  pendingGroup(projectId: string, caseId: string): MatchingGroupSource[] | null {
    const stored = sessionStorage.getItem(groupJournal(projectId, caseId))
    if (!stored) return null
    const sources = JSON.parse(stored) as MatchingGroupSource[]
    if (!Array.isArray(sources) || !sources.length || sources.some(item => !UUID.test(item.reportId)) ||
        new Set(sources.map(item => item.reportId)).size !== sources.length) {
      throw new Error('Không đọc được lượt xác nhận GPS đang chờ.')
    }
    return sources
  },
  async confirmGroup(projectId: string, caseId: string, reviewed?: MatchingGroupSource[]) {
    const { user, authEpoch } = useAuthStore.getState()
    if (!user || user.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM xác nhận vị trí phản ánh.')
    return runReportCaseCommand(projectId, caseId, async () => {
      const existing = this.pendingGroup(projectId, caseId)
      const sources = existing ?? reviewed
      if (!sources?.length || existing && reviewed) throw new Error('Hãy đối chiếu lượt xác nhận GPS đang chờ.')
      const key = groupJournal(projectId, caseId)
      const active = () => {
        if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên xác nhận vị trí đã thay đổi.')
      }
      const save = () => sessionStorage.setItem(key, JSON.stringify(sources))
      const views: Record<string, MatchingLocationView> = {}
      const errors: Record<string, string> = {}
      let retryable = false
      save()
      for (const source of sources) {
        active()
        const { reportId, input, confirmationId } = source
        if (!input && !confirmationId) {
          errors[reportId] = source.error || 'Chưa đủ căn cứ xác nhận GPS.'
          continue
        }
        try {
          const fresh = await this.read(projectId, reportId)
          active()
          views[reportId] = fresh
          const current = currentMatchingConfirmation(fresh)
          if (confirmationId) {
            if (current?.id !== confirmationId) throw new Error('Xác nhận vị trí hiện hành đã thay đổi.')
            await assertCaseReportMember(caseId, reportId)
            if (input && this.pending(projectId, reportId)?.receipt?.confirmation?.id === confirmationId) {
              active()
              await this.confirm(projectId, reportId, input)
            }
            continue
          }
          const pending = this.pending(projectId, reportId)
          if (pending?.rejected) throw new Error('Máy chủ đã từ chối yêu cầu này. Hãy đọc lại vị trí phản ánh.')
          if (!pending && (fresh.sourceVersion !== input!.sourceVersion || fresh.geometryVersion !== input!.geometryVersion ||
              (fresh.confirmation?.id ?? null) !== source.previousId)) {
            throw new Error('Vị trí hoặc phiên bản phản ánh đã thay đổi. Hãy kiểm tra lại ảnh.')
          }
          await assertCaseReportMember(caseId, reportId)
          active()
          const confirmed = await this.confirm(projectId, reportId, input!, verified => {
            source.confirmationId = verified.confirmation!.id
            save()
          })
          views[reportId] = confirmed
        } catch (error) {
          active()
          errors[reportId] = matchingError(error)
          const pending = this.pending(projectId, reportId)
          const { code, response } = error as { code?: string; response?: { status?: number } }
          const status = response?.status ?? 0
          retryable ||= !!pending && !pending.rejected || ['ERR_NETWORK', 'ECONNABORTED', 'ETIMEDOUT'].includes(code ?? '') ||
            status === 408 || status === 429 || status >= 500
        }
      }
      if (!retryable) sessionStorage.removeItem(key)
      return { views, errors, sources, retryable }
    })
  },
  /** POST xác nhận evidence/segment (PM). Key+body lưu trước khi gửi; retry nguyên vẹn; không đổi khóa khi chưa rõ kết quả. */
  async confirm(projectId: string, reportId: string, input: MatchingConfirmInput, onVerified?: (view: MatchingLocationView) => void): Promise<MatchingLocationView> {
    const { user, authEpoch } = useAuthStore.getState()
    if (!user || user.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM xác nhận vị trí matching.')
    const active = () => {
      if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên xác nhận vị trí đã thay đổi.')
    }
    if (!UUID.test(projectId) || !UUID.test(reportId) || input.evidenceId && !UUID.test(input.evidenceId)) throw new Error('ID không hợp lệ.')
    if (!input.sourceVersion || !input.geometryVersion || !input.reason.trim() || !input.evidenceId && !input.segmentIds.length) throw new Error('Cần phiên bản nguồn/hình học, lý do và ít nhất ảnh hoặc segment.')
    const body: MatchingConfirmInput = { sourceVersion: input.sourceVersion, geometryVersion: input.geometryVersion, evidenceId: input.evidenceId, segmentIds: input.segmentIds, reason: input.reason.trim() }
    const fingerprint = JSON.stringify(body), prev = this.pending(projectId, reportId)
    if (prev && prev.fingerprint !== fingerprint) throw new Error('Lệnh xác nhận trước chưa đối chiếu xong; không đổi key/nội dung.')
    if (prev?.rejected) throw new Error('Lệnh đã bị từ chối; đọc lại nguồn và lập ý định mới.')
    const cmd: PendingMatching = prev || { key: crypto.randomUUID(), body, fingerprint }
    const k = journal(projectId, reportId)
    sessionStorage.setItem(k, JSON.stringify(cmd))
    try {
      if (!cmd.received && !cmd.receipt) {
        const res = await apiClient.post<MatchingLocationView>(root(projectId, reportId), cmd.body, {
          headers: { 'Idempotency-Key': cmd.key }, transformRequest: [(data: unknown) => { active(); return JSON.stringify(data) }],
        })
        active()
        cmd.received = true; cmd.receipt = res.data; sessionStorage.setItem(k, JSON.stringify(cmd))
      }
      const fresh = await this.read(projectId, reportId)
      active()
      if (cmd.receipt?.reportId !== reportId || !matchesConfirmation(cmd.receipt, body, user.id) ||
          !matchesConfirmation(fresh, body, user.id) || fresh.confirmation?.id !== cmd.receipt.confirmation?.id ||
          fresh.confirmation?.sequence !== cmd.receipt.confirmation?.sequence ||
          fresh.confirmation?.latitude !== cmd.receipt.confirmation?.latitude ||
          fresh.confirmation?.longitude !== cmd.receipt.confirmation?.longitude ||
          fresh.confirmation?.accuracyMeters !== cmd.receipt.confirmation?.accuracyMeters) {
        throw new Error('Xác nhận hiện hành không khớp yêu cầu hoặc biên nhận đã gửi.')
      }
      onVerified?.(fresh)
      sessionStorage.removeItem(k)
      return fresh
    } catch (e: any) {
      const s = e?.response?.status
      if (!cmd.received && !cmd.receipt && s >= 400 && s < 500 && s !== 408 && s !== 429) { cmd.rejected = true; sessionStorage.setItem(k, JSON.stringify(cmd)) }
      throw e
    }
  }
}
