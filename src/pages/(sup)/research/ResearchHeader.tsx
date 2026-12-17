import React from 'react'
import { MeasurementValidationRun } from '../../../types/domain'
import { ValidationProjectOption } from '../../../api/services/validationService'

interface ResearchHeaderProps {
  selectedProject: string
  onSelectProject: (projectId: string) => void
  projectOptions: ValidationProjectOption[]
  activeRun: MeasurementValidationRun | null
}

export const ResearchHeader: React.FC<ResearchHeaderProps> = ({
  selectedProject,
  onSelectProject,
  projectOptions,
  activeRun,
}) => {
  return (
    <div className="space-y-4">
      <header className="office-reporting-page-head">
        <div>
          <h1>Đối soát mô hình AI &amp; Thực địa</h1>
          <p>Đối soát số đo thực tế và số đo AI theo RS01–RS06, MET-12</p>
        </div>
        <label className="grid min-w-0 gap-1 text-xs">
          Dự án
          <select
            value={selectedProject}
            onChange={event => onSelectProject(event.target.value)}
            className="rg-field"
            disabled={!projectOptions.length}
          >
            {!selectedProject && <option value="" disabled>Chọn dự án</option>}
            {projectOptions.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </label>
      </header>

      {/* Model & Dataset Metadata Ribbon */}
      {activeRun && <div className="office-reporting-panel p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="opacity-70">Mô hình AI:</span>
            <span className="font-bold">{activeRun.algorithm_version}</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
              {activeRun.run_code}
            </span>
          </div>
          <div className="h-4 w-px bg-white/10 hidden sm:block" />
          <div className="flex items-center gap-1.5">
            <span className="opacity-70">Tập dữ liệu:</span>
            <span className="font-semibold">{activeRun.dataset_name}</span>
          </div>
          <div className="h-4 w-px bg-white/10 hidden sm:block" />
          <div className="flex items-center gap-1.5">
            <span className="opacity-70">Phương pháp đo:</span>
            <span className="font-semibold">{activeRun.method_name || '—'}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/15 px-2.5 py-0.5 rounded border border-emerald-500/30">
            <span className="material-symbols-outlined text-[14px]">verified</span>
            <span>{activeRun.is_mock_data ? 'Dữ liệu giả lập (Thử nghiệm)' : 'Dữ liệu thực địa (Quy chuẩn BR-44)'}</span>
          </span>
          <span className="text-[11px] opacity-65">
            Cập nhật: {activeRun.executed_at}
          </span>
        </div>
      </div>}
    </div>
  )
}
