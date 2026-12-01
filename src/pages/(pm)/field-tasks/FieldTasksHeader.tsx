import React, { useMemo } from 'react'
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

  // Thống kê nhanh các trạng thái đo đạc
  const taskStats = useMemo(() => {
    const assigned = fieldTasks.filter((t) => t.status === 'NewAssigned').length
    const inProgress = fieldTasks.filter((t) => t.status === 'InProgress').length
    const submitted = fieldTasks.filter((t) => t.status === 'Submitted').length
    const verified = fieldTasks.filter((t) => t.status === 'Completed').length
    return { assigned, inProgress, submitted, verified }
  }, [fieldTasks])

  return (
    <div className="space-y-4">
      {/* 1. BREADCRUMB */}
      <nav aria-label="Đường dẫn trang" className="flex items-center space-x-2 text-xs text-slate-500 font-medium">
        <a href={isSupervisor ? '#/sup/dashboard' : '#/pm/dashboard'} className="hover:text-[#C9A227] transition-colors flex items-center gap-1">
          <Icon name="home" size={14} />
          <span>Trang chủ</span>
        </a>
        <Icon name="chevron_right" size={14} className="text-slate-400" />
        <span className="font-semibold text-slate-800">
          {isSupervisor ? 'Nghiệm thu hiện trường' : 'Nhiệm vụ & Đo đạc hiện trường'}
        </span>
      </nav>

      {/* 2. HEADER SECTION (WITH PROJECT / ROUTE SELECTOR) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 rounded-[20px] border border-[#E2E5E9] shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              {isSupervisor ? 'Nghiệm Thu Hiện Trường' : 'Nhiệm Vụ & Đo Đạc Hiện Trường'}
            </h1>
            {currentProject && (
              <span className="font-mono text-xs px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-900 border border-amber-300">
                {currentProject.code}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            {currentProject ? (
              <>
                Dự án: <strong className="text-slate-800 font-semibold">{currentProject.name}</strong> • Lý trình Km {currentProject.start_km} - Km {currentProject.end_km} • Tiếp nhận kết quả đo thực địa & quản lý phiếu giao việc đo đạc.
              </>
            ) : (
              <>
                Phạm vi: <strong className="text-slate-800 font-semibold">Toàn bộ dự án & tuyến đường phụ trách ({projects.length} tuyến)</strong> • Tiếp nhận kết quả đo thực địa & quản lý phiếu giao việc đo đạc.
              </>
            )}
          </p>
        </div>

        {/* Project Selector & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          {/* Bộ chọn tuyến đường / dự án */}
          <div className="relative min-w-[270px]">
            <select
              value={selectedProjectId}
              onChange={(e) => onSelectProject(e.target.value)}
              className="w-full px-3 pr-8 py-2 bg-slate-50 hover:bg-slate-100 text-slate-900 rounded-xl border border-slate-300 focus:outline-none focus:border-[#C9A227] text-xs cursor-pointer appearance-none font-semibold transition-all shadow-2xs"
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
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
              <Icon name="expand_more" size={16} />
            </div>
          </div>

          {/* Action & Role Pill */}
          <div className="flex items-center gap-2">
            <div
              className={`px-3 py-1.5 rounded-lg border flex items-center gap-1.5 text-xs font-medium ${
                isSupervisor
                  ? 'bg-purple-50 text-purple-700 border-purple-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              <Icon name="verified_user" size={15} className={isSupervisor ? 'text-purple-600' : 'text-amber-600'} />
              <span>
                {isSupervisor ? 'Giám sát (Nghiệm thu)' : 'Chỉ huy trưởng (PM)'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <section aria-label="Thống kê trên trang đang xem" className="overflow-hidden rounded-xl border border-brand-border bg-white">
        <h2 className="border-b border-brand-border px-4 py-2 text-xs font-semibold text-[#645B55]">Thống kê trên trang đang xem</h2>
        <dl className="grid grid-cols-2 divide-x divide-brand-border sm:grid-cols-4">
          {[
            { label: 'Cần thực hiện', count: taskStats.assigned, note: 'phiếu', tone: 'text-[#241D19]' },
            { label: 'Đang đo đạc', count: taskStats.inProgress, note: 'hiện trường', tone: 'text-[#8C441D]' },
            { label: 'Đã nộp bản đo', count: taskStats.submitted, note: 'chờ PM thẩm định', tone: 'text-[#A94109]' },
            { label: 'FIELD hoàn tất', count: taskStats.verified, note: 'đã review (Defect xét riêng)', tone: 'text-emerald-700' },
          ].map(({ label, count, note, tone }) => (
            <div key={label} className="min-w-0 px-4 py-3">
              <dt className="text-xs font-semibold text-[#645B55]">{label}</dt>
              <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
                <strong className={`text-2xl font-bold tabular-nums ${tone}`}>{taskPageReady ? count : '—'}</strong>
                <span className="text-xs text-[#645B55]">{note}</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
export default FieldTasksHeader
