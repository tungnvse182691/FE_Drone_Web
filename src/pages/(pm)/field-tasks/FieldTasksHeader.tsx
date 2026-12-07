import React, { useMemo } from 'react'
import { PageHeader } from '../../../components/ui/PageHeader'
import { CountUpNumber, StaggerReveal } from '../../../components/ui/StateBlocks'
import { Icon } from '../../../components/ui/Icon'
import { FieldTask, Project, HubProject } from '../../../types/domain'

export interface FieldTasksHeaderProps {
  isSupervisor: boolean
  isPM: boolean
  fieldTasks: FieldTask[]
  taskPageReady: boolean
  projects: (Project | HubProject)[]
  selectedProjectId: string
  onSelectProject: (projectId: string) => void
}

export const FieldTasksHeader: React.FC<FieldTasksHeaderProps> = ({
  isSupervisor,
  isPM: _isPM,
  fieldTasks,
  taskPageReady,
  projects,
  selectedProjectId,
  onSelectProject
}) => {
  const currentProject = useMemo(() => {
    return projects.find((p) => p.id === selectedProjectId)
  }, [projects, selectedProjectId])

  const taskStats = useMemo(() => {
    const assigned = fieldTasks.filter((t) => t.status === 'NewAssigned').length
    const inProgress = fieldTasks.filter((t) => t.status === 'InProgress').length
    const submitted = fieldTasks.filter((t) => t.status === 'Submitted').length
    const verified = fieldTasks.filter((t) => t.status === 'Completed').length
    return { assigned, inProgress, submitted, verified }
  }, [fieldTasks])

  const basePath = isSupervisor ? '/sup' : '/pm'
  const pageTitle = isSupervisor ? 'Nghiệm thu hiện trường' : 'Nhiệm vụ & Đo đạc hiện trường'

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: 'Trang chủ', to: `${basePath}/dashboard` },
          { label: pageTitle }
        ]}
        title={pageTitle}
        subtitle={
          currentProject
            ? `${currentProject.name} • Lý trình Km ${currentProject.start_km}–Km ${currentProject.end_km}`
            : `Phạm vi: ${projects.length} tuyến đường phụ trách`
        }
        badge={
          currentProject ? (
            <span className="font-mono text-xs px-2.5 py-0.5 rounded-full font-bold bg-orange-500/15 text-orange-400 border border-orange-500/30">
              {currentProject.code}
            </span>
          ) : undefined
        }
        actions={
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative min-w-[260px]">
              <select
                value={selectedProjectId}
                onChange={(e) => onSelectProject(e.target.value)}
                className="rg-input w-full px-3 pr-8 py-2 rounded-xl text-xs cursor-pointer appearance-none font-semibold"
                title="Lọc nhiệm vụ đo đạc theo tuyến đường dự án mà vai trò được phân công"
              >
                <option value="ALL">
                  Toàn bộ tuyến đường ({projects.length} Dự án)
                </option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} • {p.name}
                  </option>
                ))}
              </select>
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none opacity-60">
                <Icon name="expand_more" size={16} />
              </div>
            </div>

            <div className="px-3 py-1.5 rounded-lg border border-orange-500/30 bg-orange-500/10 text-orange-400 flex items-center gap-1.5 text-xs font-medium shrink-0">
              <Icon name="verified_user" size={15} />
              <span>{isSupervisor ? 'Giám sát (Nghiệm thu)' : 'Chỉ huy trưởng (PM)'}</span>
            </div>
          </div>
        }
      />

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
