import { SurveyOccurrenceSchedule } from './SurveyOccurrenceSchedule'
import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { Icon } from '../../../components/ui/Icon'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { SurveyRecordActions } from './SurveyRecordActions'
import type { DatasetDetail } from '../../../api/services/surveyDatasetService'
import { taskActions } from './surveyActionAvailability'
import { SurveyDatasetPanel } from './SurveyDatasetPanel'
import { SurveyCompleteCard } from './SurveyCompleteCard'
import { SurveyPlanCompleteCard } from './SurveyPlanCompleteCard'
import { SupSourceVideo } from './SupSourceVideo'
import {
  surveyStatusLabel,
  surveyFlightScheduleLabel,
  surveyPlannedAtLabel,
  surveyTypeLabel,
  type SurveyRecord,
  type SurveyPresentation,
} from '../../../api/services/surveyPlanningService'
import type { SurveyMissionItem } from '../../../api/services/surveyService'
import { useToastStore } from '../../../store/toastStore'
import { surveyCalendarPlacement } from './surveyCalendarDates'

function TaskCode({ id, code }: { id: string; code: string }) {
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-2">
      <code title={id} className="min-w-0 break-all font-mono font-semibold text-[var(--accent-ink)]">
        {code}
      </code>
      <CopyButton value={code} label={`Sao chép mã nhiệm vụ ${code}`} variant="outline" />
    </span>
  )
}

export function SurveyRecordDetailModal({
  projectName,
  record,
  description,
  loading,
  error,
  onRetry,
  onClose,
  onChanged,
  target,
  onOpenRelated,
  planTasks,
  taskCodes,
  linkedPlan,
  refreshingAfterChange,
}: {
  projectName: string
  record: SurveyRecord | null
  description: SurveyPresentation | null
  loading: boolean
  error: string
  onRetry: () => void
  onClose: () => void
  onChanged?: () => void
  target?: SurveyMissionItem | null
  onOpenRelated?: (id: string) => void
  planTasks?: { id: string; status: string }[]
  taskCodes: ReadonlyMap<string, string>
  linkedPlan?: SurveyMissionItem
  refreshingAfterChange: boolean
}) {
  const [selectedDataset, setSelectedDataset] = React.useState<DatasetDetail | null>(null)
  const [supplementRequest, requestSupplement] = React.useState<{ taskId: string; count: number } | null>(null)
  const isPM = useAuthStore((s) => s.user?.role) === RoleCode.PROJECT_MANAGER
  const isSup = useAuthStore((s) => s.user?.role) === RoleCode.SUPERVISOR
  const isPlan = (record?.recordKind ?? target?.serverRecordKind) === 'PLAN'
  const showToast = useToastStore((s) => s.show)
  const isTask = (record?.recordKind ?? target?.serverRecordKind) === 'TASK'
  const ownSchedule = surveyFlightScheduleLabel(record?.plannedAt, record?.plannedEndAt)
  const planSchedule = isTask && linkedPlan && surveyFlightScheduleLabel(linkedPlan.plannedStartAt, linkedPlan.plannedEndAt)
  const showPlanSchedule = planSchedule && (!ownSchedule || surveyCalendarPlacement(linkedPlan?.plannedStartAt, linkedPlan?.plannedEndAt, []).kind === 'TIMED')
  const goldHeader = isPlan || isTask
  const displayProjectName = isTask
    ? target?.projectDisplayName?.trim() || 'Chưa có thông tin tên'
    : projectName
  const readError =
    goldHeader && error
      ? isPlan
        ? 'Không đọc được chi tiết kế hoạch khảo sát.'
        : 'Không đọc được chi tiết nhiệm vụ khảo sát.'
      : error

  React.useEffect(() => {
    if (goldHeader && readError) showToast('error', readError, 'amber')
  }, [goldHeader, readError, showToast])

  const modalTitle = isPlan
    ? 'Chi tiết kế hoạch khảo sát'
    : isTask
      ? 'Chi tiết nhiệm vụ khảo sát'
      : 'Chi tiết khảo sát'

  return (
    <PageModalSlot
      isOpen
      onClose={onClose}
      breadcrumbs={[
        { label: 'Đợt bay Drone', onClick: onClose },
        { label: modalTitle },
      ]}
      title={modalTitle}
      subtitle={displayProjectName}
      backLabel="Đợt bay Drone"
    >
      <div className="rg-holo-card p-6 space-y-5">
        {loading && !record && <SkeletonLayout variant="detail" />}
        {loading && record && (
          <p role="status" className="text-xs text-[var(--text-secondary)] flex items-center gap-2">
            <Icon name="sync" size={16} className="animate-spin" />
            Đang tải chi tiết khảo sát…
          </p>
        )}
        {readError && (
          <ErrorState
            title="Không đọc được chi tiết khảo sát"
            message={readError}
            onRetry={onRetry}
          />
        )}
        {record && (
          <div className="space-y-5" inert={refreshingAfterChange} aria-busy={refreshingAfterChange && loading}>
            <div className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[var(--foreground)]">{displayProjectName}</p>
                <p className="text-[11px] text-[var(--text-muted)] mt-1 flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${record.recordKind === 'PLAN' ? 'bg-sky-50 text-sky-800 border-sky-200' : 'bg-teal-50 text-teal-800 border-teal-200'}`}>
                    {record.recordKind === 'PLAN' ? 'KẾ HOẠCH' : 'NHIỆM VỤ'}
                  </span>
                  {(record.parentTaskId || target?.parent_task_id) && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold border bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200">
                      Bổ sung
                    </span>
                  )}
                  {isPlan && <span className="font-mono">{`KH-${record.id.slice(0, 8).toUpperCase()}`}</span>}
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-full text-xs font-bold border bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)]">
                {surveyStatusLabel(record.status)}
              </span>
            </div>

            {isTask && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[var(--text-secondary)]">Mã nhiệm vụ</span>
                <TaskCode id={record.id} code={taskCodes.get(record.id) ?? record.id} />
              </div>
            )}

            {isSup && isTask && <SupSourceVideo record={record} />}

            {record.recordKind === 'PLAN' && !!planTasks?.length && (
              <section className="rounded-xl border border-[var(--border)] p-4 space-y-2" aria-label="Mã nhiệm vụ trong kế hoạch">
                <h4 className="text-xs font-bold text-[var(--foreground)]">Mã nhiệm vụ trong kế hoạch</h4>
                <ul className="divide-y divide-[var(--row-border)]">
                  {planTasks.map(task => (
                    <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1 text-xs">
                      <TaskCode id={task.id} code={taskCodes.get(task.id) ?? task.id} />
                      <span className="text-[var(--text-secondary)]">{surveyStatusLabel(task.status)}</span>
                      {onOpenRelated && (
                        <button
                          type="button"
                          className="ml-auto py-2 underline text-[var(--accent-ink)]"
                          onClick={() => onOpenRelated(task.id)}
                        >
                          Xem nhiệm vụ
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3">
              {(isTask || ownSchedule) && (
                <div className="rounded-xl border border-[var(--border)] p-4 min-w-0">
                  <p className="text-[11px] text-[var(--text-muted)] flex gap-2 items-center">
                    <Icon name="calendar_month" size={16} className="text-[var(--accent-ink)]" />
                    {showPlanSchedule ? 'Lịch bay dự kiến theo kế hoạch' : 'Lịch bay dự kiến'}
                  </p>
                  <p className="mt-2 text-sm font-bold text-[var(--foreground)]">
                    {showPlanSchedule ? planSchedule : ownSchedule || 'Chưa xác định lịch bay'}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--text-muted)]">Giờ Việt Nam</p>
                </div>
              )}
              {record.recordKind === 'PLAN' && (
                <div className="rounded-xl border border-[var(--border)] p-4 min-w-0">
                  <p className="text-[11px] text-[var(--text-muted)] flex gap-2 items-center">
                    <Icon name="person" size={16} className="text-[var(--accent-ink)]" />
                    Người điều khiển thiết bị bay
                  </p>
                  <p className="mt-2 break-words text-sm font-bold text-[var(--foreground)]">
                    {target?.pilot_name || 'Chưa có nhiệm vụ nào được giao'}
                  </p>
                </div>
              )}
              {record.recordKind === 'TASK' && (
                <div className="rounded-xl border border-[var(--border)] p-4 min-w-0">
                  <p className="text-[11px] text-[var(--text-muted)] flex gap-2 items-center">
                    <Icon name="event" size={16} className="text-[var(--accent-ink)]" />
                    Hạn hoàn thành
                  </p>
                  <p className="mt-2 text-sm font-bold text-[var(--foreground)]">
                    {record.dueAt ? surveyPlannedAtLabel(record.dueAt) : 'Không đặt hạn'}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--text-muted)]">Giờ Việt Nam</p>
                </div>
              )}
              <div className="rounded-xl border border-[var(--border)] p-4 min-w-0">
                <p className="text-[11px] text-[var(--text-muted)] flex gap-2 items-center">
                  <Icon name="category" size={16} className="text-[var(--accent-ink)]" />
                  Loại khảo sát
                </p>
                <p className="mt-2 text-sm font-bold text-[var(--foreground)]">
                  {surveyTypeLabel(record.surveyType)}
                  {(record.parentTaskId || target?.parent_task_id) ? ' · Bổ sung theo nhiệm vụ gốc' : ''}
                </p>
              </div>
              {record.recordKind === 'TASK' && (
                <div className="rounded-xl border border-[var(--border)] p-4 min-w-0">
                  <p className="text-[11px] text-[var(--text-muted)] flex gap-2 items-center">
                    <Icon name="person" size={16} className="text-[var(--accent-ink)]" />
                    Người điều khiển thiết bị bay
                  </p>
                  <p className="mt-2 break-words text-sm font-bold text-[var(--foreground)]">
                    {loading && !description ? 'Đang tải thông tin người được giao…' : description?.operatorName || 'Chưa có thông tin tên'}
                  </p>
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">Phi công thiết bị bay</p>
                </div>
              )}
            </div>

            {onOpenRelated && (() => {
              const links: { roleLabel: string; summary?: string; schedule?: string; actionLabel: string; id: string }[] = []
              if (record.recordKind === 'TASK') {
                const plan = record.planId || linkedPlan?.id || target?.plan_id
                if (plan) {
                  const planTitle = linkedPlan?.title?.trim()
                  links.push({
                    roleLabel: 'Kế hoạch khảo sát của nhiệm vụ',
                    summary: planTitle && planTitle !== plan ? planTitle : undefined,
                    schedule: planSchedule || undefined,
                    actionLabel: 'Xem kế hoạch khảo sát',
                    id: plan,
                  })
                }
                const parent = record.parentTaskId || target?.parent_task_id
                if (parent) {
                  const parentCode = taskCodes.get(parent)
                  links.push({
                    roleLabel: 'Nhiệm vụ khảo sát gốc',
                    summary: parentCode && parentCode !== parent ? parentCode : undefined,
                    actionLabel: 'Xem nhiệm vụ gốc',
                    id: parent,
                  })
                }
                const child = record.supplementTaskId || target?.supplement_task_id
                if (child) {
                  const childCode = taskCodes.get(child)
                  links.push({
                    roleLabel: 'Nhiệm vụ khảo sát bổ sung',
                    summary: childCode && childCode !== child ? childCode : undefined,
                    actionLabel: 'Xem nhiệm vụ bổ sung',
                    id: child,
                  })
                }
              }
              const heading = links.length === 1 && links[0].actionLabel === 'Xem kế hoạch khảo sát'
                ? 'Kế hoạch khảo sát liên quan'
                : 'Bản ghi liên quan'
              return links.length ? (
                <section
                  data-testid="survey-related-records"
                  className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-4 space-y-2.5"
                  aria-label={heading}
                >
                  <h4 className="text-xs font-bold text-[var(--foreground)] flex gap-2 items-center">
                    <Icon name="account_tree" size={16} className="text-[var(--accent-ink)]" />
                    {heading}
                  </h4>
                  <ul className="divide-y divide-[var(--row-border)]">
                    {links.map(l => (
                      <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5 first:pt-0 last:pb-0 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-[var(--foreground)] break-words">
                            {l.summary || l.roleLabel}
                          </p>
                          {(l.summary || l.schedule) && (
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {[l.summary ? l.roleLabel : null, l.schedule].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenRelated(l.id)}
                          className="shrink-0 text-xs font-semibold underline text-[var(--accent-ink)] hover:opacity-80 cursor-pointer"
                        >
                          {l.actionLabel}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null
            })()}

            {description?.scopes.map((s, i) => (
              <section key={i} className="bg-[var(--surface-subtle)] border border-[var(--border)] rounded-xl p-4 space-y-2">
                <h4 className="text-xs font-bold text-[var(--foreground)] flex gap-2 items-center">
                  <Icon name="route" size={16} className="text-[var(--accent-ink)]" />
                  Phạm vi khảo sát
                </h4>
                <p className="text-xs font-semibold text-[var(--foreground)] break-words">
                  {isTask ? s.routeDisplayName?.trim() || 'Chưa có thông tin tên' : s.routeName}
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-[var(--text-secondary)]">
                  <span>{s.band}</span>
                  <span className="font-mono">{s.ranges}</span>
                </div>
                {s.historical && (
                  <span className="inline-block text-[10px] rounded-full border border-[var(--warning-border)] bg-[var(--warning-subtle)] text-[var(--warning)] px-2 py-1">
                    Bộ phân đoạn lịch sử
                  </span>
                )}
              </section>
            ))}

            {record.recordKind === 'PLAN' && !!record.occurrences?.length && (
              <SurveyOccurrenceSchedule key={record.id} record={record} editable={isPM} onDone={() => onChanged?.()} />
            )}

            {isPM && isTask && <SurveyDatasetPanel key={record.id} record={record} description={description} onSelectedDataset={setSelectedDataset}
              onRequestSupplement={taskActions(record.status, record.supplementTaskId).includes('supplement') ? () => requestSupplement(current => ({ taskId: record.id, count: (current?.count ?? 0) + 1 })) : undefined} />}

            {isPM && (
              <div className="flex flex-wrap items-start gap-2 [&>section]:w-full empty:hidden">
                {!record.occurrences?.length && (
                  <SurveyRecordActions key={record.id} record={record} description={description} selectedDataset={selectedDataset?.surveyTaskId === record.id ? selectedDataset : null}
                    supplementRequest={supplementRequest?.taskId === record.id ? supplementRequest.count : 0} onDone={() => onChanged?.()} onOpenRelated={onOpenRelated} />
                )}
                {isPlan && (
                  <SurveyPlanCompleteCard key={`complete-plan:${record.id}`} record={record} planTasks={planTasks || []} onDone={() => onChanged?.()} />
                )}
                {isTask && (
                  <SurveyCompleteCard key={`complete-task:${record.id}`} record={record} onDone={() => onChanged?.()} />
                )}
              </div>
            )}
          </div>
        )}
        <div className="border-t border-[var(--border)] pt-4 flex justify-end">
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Đóng lại
          </ArcButton>
        </div>
      </div>
    </PageModalSlot>
  )
}
