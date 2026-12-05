import { fastTrackCrewName } from './defectPresentation'
import React from 'react'
import { RgSelect } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { ProjectOption, CrewTeam } from './types'

export interface DispatchFiltersProps {
  projects: ProjectOption[]
  selectedProjectId: string
  onProjectChange: (projectId: string) => void
  crews: CrewTeam[]
  crewFilter: string
  setCrewFilter: (crew: string) => void
  statusFilter: string
  setStatusFilter: (status: string) => void
}

export const DispatchFilters: React.FC<DispatchFiltersProps> = ({
  projects,
  selectedProjectId,
  onProjectChange,
  crews,
  crewFilter,
  setCrewFilter,
  statusFilter,
  setStatusFilter
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5 p-4 bg-[var(--surface-raised)] rounded-[20px] border border-[var(--border)] shadow-2xs">
      {/* Dự án bảo hành (100% CSDL thật qua GET /api/v1/projects) */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
          Dự án bảo hành áp dụng
        </span>
        <RgSelect
          hideLabel
          label="Dự án bảo hành áp dụng"
          placeholder={projects.length ? 'Chọn dự án' : 'Chưa có dự án để chọn'}
          value={selectedProjectId}
          disabled={projects.length === 0}
          onValueChange={onProjectChange}
          options={[
            ...(!selectedProjectId ? [{ value: '', label: projects.length ? 'Chọn dự án' : 'Chưa có dự án để chọn', disabled: true }] : []),
            ...projects.map((p) => ({
              value: p.id,
              label: p.name || 'Chưa có thông tin tên',
            })),
          ]}
        />
      </div>

      {/* Nhân sự / Tổ đội phụ trách (100% CSDL thật qua GET /api/v1/projects/{id}/members) */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
          Đội hiện trường phụ trách
        </span>
        <RgSelect
          hideLabel
          label="Đội hiện trường phụ trách"
          value={crewFilter}
          onValueChange={setCrewFilter}
          options={[
            { value: 'ALL', label: 'Tất cả nhân sự / tổ đội' },
            ...crews.map((c) => ({
              value: c.name,
              label: fastTrackCrewName(c.name),
            })),
          ]}
        />
      </div>

      {/* Bộ lọc trạng thái khiếu nại / xử lý */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-bold text-[var(--text-secondary)] uppercase tracking-wider">
          Trạng thái xử lý nhanh
        </span>
        <RgSelect
          hideLabel
          label="Trạng thái xử lý nhanh"
          value={statusFilter}
          onValueChange={setStatusFilter}
          options={[
            { value: 'ALL', label: 'Tất cả trạng thái khiếm khuyết' },
            { value: 'ELIGIBLE', label: 'Đã đủ điều kiện thi công theo nguồn' },
            { value: 'VIOLATION', label: 'Chưa sẵn sàng giao việc / cần bổ sung' },
          ]}
        />
      </div>

      <div className="flex items-end">
        <button
          onClick={() => {
            setCrewFilter('ALL')
            setStatusFilter('ALL')
          }}
          type="button"
          className="w-full py-2 px-3.5 bg-[var(--surface-subtle)] hover:bg-[var(--hover-bg)] text-[var(--foreground)] text-xs font-bold rounded-xl border border-[var(--border)] flex items-center justify-center gap-1.5 cursor-pointer transition-colors shadow-2xs"
        >
          <Icon name="refresh" size={14} className="text-[var(--text-muted)]" />
          <span>Đặt lại bộ lọc</span>
        </button>
      </div>
    </div>
  )
}
