import React, { useEffect, useState } from 'react'
import { geometryImpactService, type GeometryImpactView } from '../../../api/services/geometryImpactService'
import { fieldTaskActions } from '../../../api/services/fieldTaskActions'
import { exportError } from '../../../api/services/projectExportService'
import { Feedback, Field, Loading, PanelButton } from '../../../components/ui/PanelKit'
import { RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useFieldActionCrews } from './useFieldActionCrews'

type Action = 'VERIFY' | 'CONTINUE' | 'STOP' | 'REASSIGN'
const ACTION_LABEL: Record<Action, string> = { VERIFY: 'Xác minh lại vị trí', CONTINUE: 'Tiếp tục nhiệm vụ', STOP: 'Dừng nhiệm vụ', REASSIGN: 'Giao lại cho Crew khác' }

/** PM quyết định xử lý nhiệm vụ đo khi hình học tuyến thay đổi (BE: location-impact-decisions). Danh sách ảnh hưởng đọc từ BE. */
export const FieldTaskImpactPanel: React.FC<{ projectId: string; taskId: string; started: boolean; onDone: () => void }> = ({ projectId, taskId, started, onDone }) => {
  const [impacts, setImpacts] = useState<GeometryImpactView[] | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [impactId, setImpactId] = useState('')
  const [action, setAction] = useState<Action>('VERIFY')
  const [crewId, setCrewId] = useState('')
  const [portion, setPortion] = useState<'NONE' | 'PARTIAL' | 'CAPTURED_INTAKE' | 'UNKNOWN'>('NONE')
  const [summary, setSummary] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const crews = useFieldActionCrews(projectId, expanded && action === 'REASSIGN')

  useEffect(() => {
    let alive = true
    geometryImpactService.list(projectId)
      .then((rows) => { if (alive) setImpacts(rows) })
      .catch((e) => {
        if (!alive) return
        console.error('Không đọc được ảnh hưởng hình học', e)
        setError('Không đọc được đánh giá ảnh hưởng hình học.')
      })
    return () => { alive = false }
  }, [projectId])

  const submit = async () => {
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      await fieldTaskActions.locationImpact(projectId, taskId, { impactId, action, reason, assignedToUserId: crewId || undefined, handover: started ? { performedPortionState: portion, summary } : undefined })
      setMessage(`Đã gửi quyết định: ${ACTION_LABEL[action]}.`); setReason(''); setExpanded(false); onDone()
    } catch (e) { setError(exportError(e)) } finally { setBusy(false); guard.release() }
  }
  const needHandover = started && (action === 'REASSIGN' || action === 'STOP')

  if (impacts?.length === 0 && !error) return null

  return (
    <div className="space-y-2" data-testid="field-task-impact-panel">
      {impacts === null && !error && <Loading>Đang tải…</Loading>}
      {impacts && impacts.length > 0 && (
        <>
          <PanelButton onClick={() => setExpanded(true)}>Xử lý thay đổi hình học tuyến</PanelButton>
          <AppDialog open={expanded} onOpenChange={setExpanded} preventClose={busy}
            title="Quyết định khi hình học tuyến thay đổi"
            footer={<>
              <PanelButton disabled={busy} onClick={() => setExpanded(false)}>Hủy</PanelButton>
              <PanelButton variant="primary" loading={busy} disabled={busy || !impactId || !reason.trim() || (action === 'REASSIGN' && (!crews.isSuccess || !crewId)) || (needHandover && !summary.trim())} onClick={() => { void submit() }}>{busy ? 'Đang gửi…' : 'Gửi quyết định'}</PanelButton>
            </>}>
          <div className="rg-grid">
            <Field label="Đánh giá ảnh hưởng hình học" span="col-span-12 md:col-span-6">
              <RgSelect
                hideLabel
                label="Đánh giá ảnh hưởng hình học"
                placeholder="Chọn đánh giá ảnh hưởng"
                value={impactId}
                disabled={busy}
                onValueChange={setImpactId}
                options={[
                  { value: '', label: 'Chọn đánh giá ảnh hưởng' },
                  ...impacts.map((i) => ({
                    value: i.id,
                    label: `#${i.id.slice(0, 8)} · ghi nhận ${new Date(i.recordedAt).toLocaleString('vi-VN')} · ${i.references?.length ?? 0} đối tượng`,
                  })),
                ]}
              />
            </Field>
            <Field label="Quyết định ảnh hưởng hình học" span="col-span-12 md:col-span-6">
              <RgSelect
                hideLabel
                label="Quyết định ảnh hưởng hình học"
                value={action}
                disabled={busy}
                onValueChange={(value) => setAction(value as Action)}
                options={(Object.keys(ACTION_LABEL) as Action[]).map((a) => ({ value: a, label: ACTION_LABEL[a] }))}
              />
            </Field>
            {action === 'REASSIGN' && (
              <Field label="Crew nhận việc sau thay đổi hình học">
                <RgSelect
                  hideLabel
                  label="Crew nhận việc sau thay đổi hình học"
                  placeholder={crews.isError ? 'Không tải được đội thi công' : crews.isPending ? 'Đang tải đội thi công…' : 'Chọn Crew nhận việc'}
                  value={crewId}
                  disabled={busy}
                  onValueChange={setCrewId}
                  options={[
                    { value: '', label: crews.isError ? 'Không tải được đội thi công' : crews.isPending ? 'Đang tải đội thi công…' : 'Chọn Crew nhận việc' },
                    ...(crews.data?.map((c) => ({ value: c.id, label: c.name })) ?? []),
                  ]}
                />
                {crews.isError && (
                  <p role="alert" className="text-xs text-rose-600 dark:text-rose-400 mt-1">
                    Không tải được danh sách đội thi công.{' '}
                    <button type="button" className="underline cursor-pointer" onClick={() => void crews.refetch()}>Thử lại</button>
                  </p>
                )}
              </Field>
            )}
            {needHandover && (
              <>
                <Field label="Phần việc đã thực hiện (ảnh hưởng hình học)" span="col-span-12 md:col-span-5">
                  <RgSelect
                    hideLabel
                    label="Phần việc đã thực hiện (ảnh hưởng hình học)"
                    value={portion}
                    disabled={busy}
                    onValueChange={(value) => setPortion(value as typeof portion)}
                    options={[
                      { value: 'NONE', label: 'Chưa làm gì' },
                      { value: 'PARTIAL', label: 'Đã làm một phần' },
                      { value: 'CAPTURED_INTAKE', label: 'Đã ghi nhận số liệu/nộp' },
                      { value: 'UNKNOWN', label: 'Không rõ' },
                    ]}
                  />
                </Field>
                <Field label="Tóm tắt bàn giao (ảnh hưởng hình học)" span="col-span-12 md:col-span-7"><RgTextarea hideLabel label="Tóm tắt bàn giao (ảnh hưởng hình học)" rows={2} maxLength={2000} disabled={busy} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Tóm tắt phần việc đã làm để bàn giao" /></Field>
              </>
            )}
            <Field label="Lý do quyết định ảnh hưởng hình học"><RgTextarea hideLabel label="Lý do quyết định ảnh hưởng hình học" rows={2} maxLength={2000} disabled={busy} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Lý do" /></Field>
          </div>
            <Feedback error={error} />
          </AppDialog>
        </>
      )}
      <Feedback error={expanded ? undefined : error} message={message} />
    </div>
  )
}
