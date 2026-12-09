import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { dutyService, type DutyClock, type DutyProject, type DutyRequest, type WeeklyDigest } from '../../../api/services/dutyService'
import { notificationTime as fmt } from './notificationLabels'
import { notificationError } from '../../../api/services/notificationService'
import { useToastStore } from '../../../store/toastStore'
import { useSearchParams } from 'react-router-dom'
import { Empty, Feedback, KV, Loading, PanelButton, PanelShell, SectionTitle } from '../../../components/ui/PanelKit'
import { RgInput, RgSelect } from '../../../components/ui/FormControls'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

const dutyLabels: Record<string, string> = {
  SupervisorEscalation: 'Yêu cầu Giám sát xử lý',
  CrewSupplement: 'Yêu cầu đội hiện trường bổ sung hồ sơ',
  ReviewBreach: 'Quá hạn đánh giá hồ sơ',
  FieldReview: 'Đánh giá hồ sơ hiện trường',
  Supervisor: 'Giám sát',
  RepairCrew: 'Đội hiện trường',
  ProjectManager: 'Chỉ huy trưởng',
  ProjectManagerReview: 'Hạn đánh giá của Chỉ huy trưởng',
  SupervisorInitialApproval: 'Hạn phê duyệt của Giám sát',
  SupervisorFinalConfirmation: 'Hạn xác nhận cuối của Giám sát',
}
const dutyLabel = (value?: string | null) => dutyLabels[value || ''] || 'Chưa xác định'
const appointableClocks = new Set(['ProjectManagerReview', 'SupervisorInitialApproval', 'SupervisorFinalConfirmation'])
type Assignee = { id: string; name: string }
const emptyProjects: DutyProject[] = []

/**
 * Trung tâm thông báo: yêu cầu tiếp nhận nghiệp vụ, chỉ định người phụ trách đồng hồ, bản tóm tắt tuần.
 * Dữ liệu 100% từ BE; BE kiểm vai trò (Giám sát chỉ định, người chịu trách nhiệm xác nhận).
 */
export const DutyPanel: React.FC<{ projects?: DutyProject[]; projectError: string; onRetryProjects: () => void }> = ({
  projects: projectCatalog, projectError, onRetryProjects,
}) => {
  const user = useAuthStore((s) => s.user)
  const [params] = useSearchParams()
  const digestProject = params.get('digestProject')
  const digestSource = params.get('digestId')
  const linkedProject = params.get('dutyProject')
  const linkedClock = params.get('clockId')
  const isSupervisor = user?.role === RoleCode.SUPERVISOR
  const projects = projectCatalog ?? emptyProjects
  const [selectedProject, setProjectId] = useState('')
  const projectId = projects.some(project => project.projectId === selectedProject)
    ? selectedProject : selectedProject ? '' : projects[0]?.projectId || ''
  const [dutyRead, setDutyRead] = useState<{ projectId: string; requests: DutyRequest[]; clocks: DutyClock[] } | null>(null)
  const currentRead = projectId && dutyRead?.projectId === projectId ? dutyRead : null
  const requests = currentRead?.requests ?? []
  const clocks = currentRead?.clocks ?? []
  const [assignees, setAssignees] = useState<{ sup: Assignee[]; pm: Assignee[] }>({ sup: [], pm: [] })
  const [pick, setPick] = useState<Record<string, string>>({})
  const [reason, setReason] = useState<Record<string, string>>({})
  const [digestId, setDigestId] = useState('')
  const [digest, setDigest] = useState<WeeklyDigest | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const show = useToastStore(state => state.show)
  const readSucceeded = !!currentRead
  const readSequence = useRef(0)
  const mounted = useRef(false)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; readSequence.current++ } }, [])
  const activeProject = useRef(projectId)
  activeProject.current = projectId

  useEffect(() => {
    let alive = true
    if (isSupervisor) {
      Promise.all([dutyService.assignees('SUPERVISOR'), dutyService.assignees('PM')]).then(([sup, pm]) => { if (alive) setAssignees({ sup, pm }) }).catch((e) => { if (alive) setError(`Không đọc được danh sách người được chỉ định: ${notificationError(e)}`) })
    }
    return () => { alive = false }
  }, [isSupervisor])

  const load = useCallback(async () => {
    if (!projectId) return
    const read = ++readSequence.current
    const current = () => mounted.current && readSequence.current === read && activeProject.current === projectId
    setLoading(true); setError(''); setDutyRead(null)
    try {
      const [r, c] = await Promise.all([dutyService.requests(projectId), isSupervisor || linkedClock ? dutyService.clocks(projectId) : []])
      if (current()) {
        setDutyRead({ projectId, requests: r, clocks: c })
      }
    } catch (e) { if (current()) setError(notificationError(e)) }
    finally { if (current()) setLoading(false) }
  }, [projectId, isSupervisor, linkedClock])
  useEffect(() => { setDigest(null); setDigestId(''); setDutyRead(null); setPick({}); setReason({}); setLoading(false); void load() }, [load])
  useEffect(() => {
    if (!digestProject || !digestSource || !projects.some(project => project.projectId === digestProject)) return
    setProjectId(digestProject)
    let active = true
    dutyService.digest(digestProject, digestSource).then(result => {
      if (active && activeProject.current === digestProject) setDigest(result)
    }).catch(error => {
      if (active && activeProject.current === digestProject) setError(notificationError(error))
    })
    return () => { active = false }
  }, [digestProject, digestSource, projects])

  useEffect(() => {
    if (linkedProject && projects.some(item=>item.projectId===linkedProject)) setProjectId(linkedProject)
  }, [linkedProject, projects])

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    if (!guard.acquire()) return
    const current = () => mounted.current && activeProject.current === projectId
    setBusy(key); setError('')
    try { await fn(); if (current()) { show('success', done, 'amber'); if (key !== 'digest') await load() } } catch (e) { if (current()) setError(notificationError(e)) } finally { if (current()) setBusy(''); guard.release() }
  }
  const cls = 'rg-field'

  return (
    <PanelShell icon="assignment_ind" title="Yêu cầu tiếp nhận và phân công nghiệp vụ" className="!p-5 space-y-5" data-testid="duty-panel"
      actions={<>
        <div className="min-w-[12rem] max-w-full">
          <RgSelect
            hideLabel
            label="Dự án"
            placeholder="Chọn dự án"
            value={projectId}
            disabled={loading || !!busy || !projects.length}
            onValueChange={setProjectId}
            options={[
              ...(!projectId ? [{ value: '', label: 'Chọn dự án', disabled: true }] : []),
              ...projects.map((p) => ({ value: p.projectId, label: p.name || 'Chưa có tên dự án' })),
            ]}
          />
        </div>
        <PanelButton disabled={loading || !projectId} loading={loading} onClick={() => { void load() }}>{loading ? 'Đang tải…' : 'Tải lại'}</PanelButton>
      </>}>
      {projectError && <div role="alert" className="rg-alert rg-alert-error">
        <p>{projectError}</p>
        <PanelButton onClick={onRetryProjects}>Thử lại</PanelButton>
      </div>}
      {!projectCatalog && !projectError && <Loading>Đang đọc danh sách dự án…</Loading>}
      {projectCatalog?.length === 0 && <Empty>Chưa có dự án trong phạm vi được phép đọc.</Empty>}
      {!!projectCatalog?.length && !projectId && <p role="status">Dự án đã chọn không còn trong danh sách được phép đọc.</p>}
      <Feedback error={error} />

      <div data-testid="duty-requests" className="space-y-2">
        <SectionTitle icon="inbox">Yêu cầu tiếp nhận ({requests.length})</SectionTitle>
        {loading && requests.length === 0 && <Loading />}
        {readSucceeded && !loading && requests.length === 0 && <Empty icon="inbox">Chưa có yêu cầu tiếp nhận trong dự án này.</Empty>}
        {requests.map((r) => {
          const mine = !!user?.id && r.responsibleActorId === user.id &&
            r.responsibleRole === (isSupervisor ? 'Supervisor' : 'ProjectManager')
          const heldAck = dutyService.pending('ack', r.projectId, r.id)
          const heldAppointment = dutyService.pending('appointment', r.projectId, r.id)
          const canAck = readSucceeded && r.projectId === projectId && mine && !r.acknowledgedAt && !r.completedAt
          const canAppoint = readSucceeded && r.projectId === projectId && isSupervisor && r.kind === 'SupervisorEscalation' && !r.completedAt
          return (
            <div key={r.id} className="rg-row space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[var(--foreground)]">{dutyLabel(r.kind)}</span>
                <span className="text-[var(--text-muted)]">Nguồn · {dutyLabel(r.sourceKind)}</span>
                <span>trạng thái <b className="rg-pill rg-pill-info align-middle">{r.receivingState}</b></span>
                <span className="text-[var(--text-muted)]">người chịu trách nhiệm {dutyLabel(r.responsibleRole)}{mine ? ' (bạn)' : ''}</span>
              </div>
              <KV items={[
                { k: 'Yêu cầu lúc', v: fmt(r.requestedAt) },
                { k: 'Hạn', v: fmt(r.currentDueAt) },
                { k: 'Đã xác nhận', v: fmt(r.acknowledgedAt) },
                ...(r.completedAt ? [{ k: 'Hoàn tất', v: fmt(r.completedAt) }] : []),
              ]} />
              {(canAck || heldAck && readSucceeded && r.projectId===projectId) && <div className="rg-footer"><PanelButton variant="primary" disabled={!!busy} loading={busy === 'ack' + r.id} onClick={() => { void run('ack' + r.id, () => dutyService.ack(r.projectId, r.id), 'Đã xác nhận tiếp nhận yêu cầu.') }}>{busy === 'ack' + r.id ? 'Đang gửi…' : heldAck ? 'Đối soát tiếp nhận' : 'Xác nhận tiếp nhận'}</PanelButton></div>}
              {(canAppoint || isSupervisor && heldAppointment && readSucceeded && r.projectId===projectId) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2">
                  <div className="min-w-[10rem]">
                    <RgSelect
                      hideLabel
                      label="Người được chỉ định nhận yêu cầu"
                      placeholder="Chọn Giám sát"
                      value={pick[r.id] || ''}
                      disabled={!!busy}
                      onValueChange={(val) => setPick((p) => ({ ...p, [r.id]: val }))}
                      options={[
                        { value: '', label: 'Chọn Giám sát' },
                        ...assignees.sup.map((a) => ({ value: a.id, label: a.name })),
                      ]}
                    />
                  </div>
                  <div className="flex-1 min-w-[10rem]">
                    <RgInput hideLabel label="Lý do chỉ định yêu cầu" value={reason[r.id] || ''} disabled={!!busy} onChange={(e) => setReason((p) => ({ ...p, [r.id]: e.target.value }))} placeholder="Lý do" />
                  </div>
                  <PanelButton disabled={!!busy || !heldAppointment && (!pick[r.id] || !(reason[r.id] || '').trim())} onClick={() => { void run('ap' + r.id, () => dutyService.appointRequest(r.projectId, r.id, pick[r.id], reason[r.id]), 'Đã chỉ định người nhận yêu cầu.') }}>{heldAppointment ? 'Đối soát chỉ định' : 'Chỉ định'}</PanelButton>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {(isSupervisor || linkedClock) && (
        <div id="duty-clocks" data-testid="duty-clocks" className="space-y-2">
          <SectionTitle icon="timer">Thời hạn xử lý</SectionTitle>
          {readSucceeded && !loading && clocks.length === 0 && <Empty icon="timer_off">Chưa có thời hạn xử lý trong dự án này.</Empty>}
          {readSucceeded && linkedClock && !clocks.some(clock=>clock.id===linkedClock) && <Empty>Chưa đọc được thời hạn trong thông báo.</Empty>}
          {clocks.filter(c => linkedClock ? c.id===linkedClock : !c.completedAt).map((c) => {
            const heldClock=dutyService.pending('clock',c.projectId,c.id)
            const pmDuty = c.kind === 'ProjectManagerReview'
            const options = pmDuty ? assignees.pm : assignees.sup
            return (
              <div key={c.id} className="rg-row flex flex-wrap items-center gap-2">
                <span className="mr-2 min-w-0 flex-1 basis-64"><b className="text-[var(--foreground)]">{dutyLabel(c.kind)}</b> · hạn {fmt(c.currentDueAt)} · phụ trách {dutyLabel(c.appointedRole)}</span>
                {isSupervisor && readSucceeded && c.projectId === projectId && (heldClock || !c.completedAt && appointableClocks.has(c.kind)) && <>
                  <div className="min-w-[9rem]">
                    <RgSelect
                      hideLabel
                      label="Người phụ trách thời hạn"
                      placeholder={pmDuty ? 'Chọn PM' : 'Chọn Giám sát'}
                      value={pick[c.id] || ''}
                      disabled={!!busy}
                      onValueChange={(val) => setPick((p) => ({ ...p, [c.id]: val }))}
                      options={[
                        { value: '', label: pmDuty ? 'Chọn PM' : 'Chọn Giám sát' },
                        ...options.map((a) => ({ value: a.id, label: a.name })),
                      ]}
                    />
                  </div>
                  <div className="min-w-[10rem] flex-1">
                    <RgInput hideLabel label="Lý do chỉ định người phụ trách" value={reason[c.id] || ''} disabled={!!busy} onChange={(e) => setReason((p) => ({ ...p, [c.id]: e.target.value }))} placeholder="Lý do" />
                  </div>
                  <PanelButton disabled={!!busy || !heldClock && (!pick[c.id] || !(reason[c.id] || '').trim())} onClick={() => { void run('ck' + c.id, () => dutyService.appointClock(c, pick[c.id], reason[c.id]), 'Đã chỉ định người phụ trách thời hạn.') }}>{heldClock ? 'Đối soát chỉ định' : 'Chỉ định'}</PanelButton>
                </>}
              </div>
            )
          })}
        </div>
      )}

      <div id="duty-digest" data-testid="duty-digest" className="space-y-2">
        <details open={Boolean(digest || digestSource)} className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
          <summary className="cursor-pointer text-xs font-semibold text-[var(--foreground)]">
            Bản tóm tắt tuần (tra cứu theo mã nâng cao)
          </summary>
          <div className="mt-3 space-y-2.5">
            <p className="text-[11px] text-[var(--text-muted)]">
              Khi mở từ thông báo tóm tắt tuần, hệ thống tự nạp dữ liệu. Chỉ cần nhập mã thủ công khi đối soát kỹ thuật.
            </p>
            <div className="flex items-end gap-2">
              <div className="flex-1 space-y-1">
                <span className="rg-label block">Mã bản tóm tắt tuần</span>
                <RgInput hideLabel label="Mã bản tóm tắt tuần" value={digestId} disabled={!!busy} onChange={(e) => setDigestId(e.target.value)} placeholder="Nhập mã từ thông báo tóm tắt tuần" className="font-mono" />
              </div>
              <PanelButton disabled={!!busy || !projectId || !digestId.trim()} onClick={() => { void run('digest', async () => setDigest(await dutyService.digest(projectId, digestId)), 'Đã đọc bản tóm tắt tuần.') }}>Đọc</PanelButton>
            </div>
            {digest && (
              <div className="rg-subcard">
                <KV items={[
                  { k: 'Lên lịch', v: fmt(digest.scheduledAtUtc) },
                  { k: 'Khôi phục', v: fmt(digest.recoveredAtUtc) },
                  { k: 'Kỳ bù', v: digest.recoveryPeriods?.join(', ') || '—' },
                ]} />
                {(digest.pendingAtRecovery || []).length === 0 && <Empty icon="task_alt">Không có nghĩa vụ tồn đọng.</Empty>}
                {(digest.pendingAtRecovery || []).map((d) => (<p key={d.clockId} className="rounded-lg bg-[var(--surface-raised)] border border-[var(--border)] px-3 py-2">{dutyLabel(d.kind)} · hạn {fmt(d.dueAtRecoveryUtc)}</p>))}
              </div>
            )}
          </div>
        </details>
      </div>
    </PanelShell>
  )
}
