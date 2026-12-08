import { Activity, Bot } from 'lucide-react'
import React, { useEffect, useRef, useState } from 'react'
import { getMainScrollTop } from '../../../utils/mainScroll'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { aiRunDetailService, isAiRunTerminal, type AiRunDetail } from '../../../api/services/aiRunDetailService'
import { surveyDetailLabel } from './surveyPlanAppearance'
import { Empty, Loading, PanelButton, Pill, SectionTitle } from '../../../components/ui/PanelKit'
import { surveyListSearch } from './surveyListNavigation'
import { aiReviewMissionQuery, aiReviewPageQuery, aiReviewWorkQuery } from '../drone-review/aiReviewMissionQuery'
import { useAuthStore } from '../../../store/authStore'

const POLL_MS = 3000
const MAX_POLLS = 100 // ~5 phút; hết thì dừng và báo rõ, người dùng bấm "Đọc lại" để tiếp tục

const STATUS_TONE = (s?: string | null) => (/FAIL|ERROR/i.test(String(s)) ? 'bad' : /SUCCE/i.test(String(s)) ? 'ok' : 'info') as 'bad' | 'ok' | 'info'
const dt = (v?: string | null) => (v ? new Date(v).toLocaleString('vi-VN') : '—')

/**
 * Theo dõi các lần chạy AI của một bản nộp: đọc từ BE (GET /projects/{p}/ai-videos?datasetId=) nên công việc được BE phát hiện
 * luôn hiện lại sau khi nạp lại trang; tự đọc lại trong lúc còn QUEUED/RUNNING, dừng khi kết thúc hoặc khi rời màn.
 * workId (công việc AI) và processingJobId (job xử lý) là hai mã khác nhau, hiển thị riêng nhãn.
 */
export const AiRunTracker: React.FC<{
  projectId: string; taskId: string; datasetId: string
  refreshKey: number; gpsPassedKey: string; highlightRunId?: string
  onViewJob: (jobId: string) => void
}> = ({ projectId, taskId, datasetId, refreshKey, gpsPassedKey, highlightRunId, onViewJob }) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams] = useSearchParams()
  const [runs, setRuns] = useState<AiRunDetail[] | null>(null)
  const [error, setError] = useState('')
  const [stalled, setStalled] = useState(false)
  const [manual, setManual] = useState(0)
  const preparing = useRef(false)

  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    let polls = 0
    const ctl = new AbortController()
    const load = async () => {
      try {
        const rows = await aiRunDetailService.listForDataset(projectId, taskId, datasetId, ctl.signal)
        if (!alive) return
        setRuns(rows); setError('')
        if (rows.some((r) => !isAiRunTerminal(r.status))) {
          if (polls >= MAX_POLLS) { setStalled(true); return }
          polls += 1; setStalled(false)
          timer = setTimeout(() => { void load() }, POLL_MS)
        } else setStalled(false)
      } catch (e) {
        if (alive && !ctl.signal.aborted) { setRuns(null); setError('Không đọc được các lần xử lý AI của bản nộp.') }
      }
    }
    setRuns(null); setError(''); setStalled(false); void load()
    return () => { alive = false; ctl.abort(); if (timer) clearTimeout(timer) }
  }, [projectId, taskId, datasetId, refreshKey, gpsPassedKey, manual])

  const open = (r: AiRunDetail) => navigate(
    `/pm/surveys/${taskId}?work=${encodeURIComponent(r.workId!)}&job=${encodeURIComponent(r.processingJobId!)}&dataset=${encodeURIComponent(datasetId)}${r.firstDetectionId ? `&det=${encodeURIComponent(r.firstDetectionId)}` : ''}`,
    { state: { surveyListSearch: surveyListSearch(searchParams).toString(), surveyListY: getMainScrollTop() } },
  )

  const prepareReview = async (run: AiRunDetail) => {
    if (preparing.current || !run.workId || !run.processingJobId) return
    const { authEpoch, user, isAuthenticated, mustChangePassword } = useAuthStore.getState()
    if (!isAuthenticated || !user || mustChangePassword) return
    const actor = { authEpoch, userId: user.id, role: user.role }
    const scope = { authEpoch, datasetId, workId: run.workId, jobId: run.processingJobId }
    preparing.current = true
    try {
      await queryClient.prefetchQuery(aiReviewMissionQuery(actor, taskId, datasetId))
      const mission = queryClient.getQueryData(aiReviewMissionQuery(actor, taskId, datasetId).queryKey)
      if (!mission || mission.project_id !== projectId) return
      await queryClient.prefetchQuery(aiReviewWorkQuery(actor, mission, scope))
      const work = queryClient.getQueryData(aiReviewWorkQuery(actor, mission, scope).queryKey)
      if (work) {
        await queryClient.prefetchQuery(aiReviewPageQuery(actor, mission, scope, work, 0))
      }
    } catch {
      // Opening the review runs the foreground readers and displays any error.
    } finally {
      preparing.current = false
    }
  }

  return (
    <div className="space-y-2" data-testid="ai-run-tracker">
      <SectionTitle icon={<Activity aria-hidden="true" size={16} className="text-[var(--accent-ink)] shrink-0" />}>Các lần chạy AI của bản nộp này</SectionTitle>
      {error && <p role="alert" className="rg-alert rg-alert-error text-xs">{error} <button type="button" className="underline ml-2" onClick={() => setManual((n) => n + 1)}>Thử lại</button></p>}
      {runs === null && !error && <Loading>Đang đọc các lần chạy AI…</Loading>}
      {runs && runs.length === 0 && !error && <Empty icon={<Bot aria-hidden="true" size={18} className="text-[var(--accent-ink)] shrink-0" />}>Bản nộp này chưa có lần chạy AI.</Empty>}
      {stalled && <p role="note" className="rg-alert rg-alert-warn text-xs">Đã ngừng tự đọc lại sau {Math.round((MAX_POLLS * POLL_MS) / 60000)} phút mà lần chạy vẫn chưa kết thúc. <button type="button" className="underline ml-2" onClick={() => setManual((n) => n + 1)}>Đọc lại</button></p>}
      {runs?.map((r) => (
        <div key={r.id} data-testid="ai-run-row" data-run-id={r.id} data-status={r.status || ''} className={`rg-row space-y-1.5 ${highlightRunId === r.id ? '!border-[var(--accent)]' : ''}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={STATUS_TONE(r.status)}>{surveyDetailLabel(r.status)}</Pill>
            <span className="text-[11px] text-[var(--text-muted)]">{surveyDetailLabel(r.stage)}{r.datasetVersionNo ? ` · bản nộp ${r.datasetVersionNo}` : ''} · {dt(r.createdAt)}</span>
            {highlightRunId === r.id && <span className="rg-pill rg-pill-info">Vừa tạo</span>}
          </div>
          {/^FAIL/i.test(String(r.status)) && <p role="alert" className="text-xs text-[var(--danger)] break-words">Lần xử lý AI thất bại.</p>}
          {!isAiRunTerminal(r.status) && <p className="text-[11px] text-[var(--text-muted)]">Đang chờ hệ thống xử lý, tự đọc lại sau mỗi {POLL_MS / 1000} giây…</p>}
          <div className="rg-footer">
            {r.processingJobId && <PanelButton onClick={() => onViewJob(r.processingJobId!)}>Xem xử lý</PanelButton>}
            {/^SUCCE/i.test(String(r.status)) && <PanelButton variant="primary"
              onPointerEnter={() => void prepareReview(r)} onFocus={() => void prepareReview(r)}
              onClick={() => open(r)}>Mở kết quả thẩm định</PanelButton>}
          </div>
        </div>
      ))}
    </div>
  )
}
