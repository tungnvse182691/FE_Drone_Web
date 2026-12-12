import React, { useMemo } from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'
import type { FieldTask } from '../../../types/domain'

export interface FieldTasksHeaderProps {
  isSupervisor: boolean
  fieldTasks: FieldTask[]
  taskPageReady: boolean
}

export const FieldTasksHeader: React.FC<FieldTasksHeaderProps> = ({
  isSupervisor,
  fieldTasks,
  taskPageReady,
}) => {

  const taskStats = useMemo(() => {
    const assigned = fieldTasks.filter((t) => t.status === 'NewAssigned').length
    const inProgress = fieldTasks.filter((t) => t.status === 'InProgress').length
    const submitted = fieldTasks.filter((t) => t.status === 'Submitted').length
    const verified = fieldTasks.filter((t) => t.status === 'Completed').length
    return { assigned, inProgress, submitted, verified }
  }, [fieldTasks])

  const pageTitle = isSupervisor ? 'Nghiệm thu hiện trường' : 'Nhiệm vụ & Đo đạc hiện trường'

  return (
    <div className="space-y-4">
      <PageHeader title={pageTitle} />

      <section aria-label="Thống kê trên trang đang xem" className="rg-holo-card overflow-hidden">
        <div className="border-b border-white/10 px-4 py-2 text-xs font-semibold opacity-75">
          Thống kê trên trang đang xem
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
          {[
            { label: 'Cần thực hiện', count: taskStats.assigned, note: 'phiếu', tone: 'text-inherit' },
            { label: 'Đang đo đạc', count: taskStats.inProgress, note: 'hiện trường', tone: 'text-sky-400' },
            { label: 'Đã nộp bản đo', count: taskStats.submitted, note: 'chờ PM thẩm định', tone: 'text-orange-400' },
            { label: 'FIELD hoàn tất', count: taskStats.verified, note: 'đã review', tone: 'text-emerald-400' },
          ].map(({ label, count, note, tone }, idx) => (
            <StaggerReveal key={label} index={idx}>
              <div className="min-w-0 px-4 py-3.5">
                <dt className="text-xs font-semibold opacity-75">{label}</dt>
                <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
                  <strong className={`text-2xl font-bold tabular-nums ${tone}`}>
                    {taskPageReady ? <CountUpNumber value={count} /> : '—'}
                  </strong>
                  <span className="text-xs opacity-65">{note}</span>
                </dd>
              </div>
            </StaggerReveal>
          ))}
        </dl>
      </section>
    </div>
  )
}
export default FieldTasksHeader
