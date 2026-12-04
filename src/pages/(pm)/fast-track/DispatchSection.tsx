import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import { DefectItem, ProjectOption, CrewTeam } from './types'
import { DispatchFilters } from './DispatchFilters'
import { DispatchTable } from './DispatchTable'
import { DispatchActionBar } from './DispatchActionBar'
import type { RepairPolicyView } from '../../../api/services/fastTrackService'

interface DispatchSectionProps {
  loading?: boolean
  readError?: string
  projects: ProjectOption[]
  selectedProjectId: string
  onProjectChange: (id: string) => void
  crews: CrewTeam[]
  filteredDefects: DefectItem[]
  crewFilter: string
  statusFilter: string
  setCrewFilter: (crew: string) => void
  setStatusFilter: (status: string) => void
  setDetailDefect: (defect: DefectItem | null) => void
  dispatchPolicies: RepairPolicyView[] | null
  policyError: string
  onOpenPolicy: () => void
  onOpenDispatch: (item: DefectItem) => void
  onOpenTask: (item: DefectItem) => void
  isSupervisor?: boolean
}

export const DispatchSection: React.FC<DispatchSectionProps> = ({
  loading, readError,
  projects,
  selectedProjectId,
  onProjectChange,
  crews,
  filteredDefects,
  crewFilter,
  statusFilter,
  setCrewFilter,
  setStatusFilter,
  setDetailDefect,
  dispatchPolicies, policyError, onOpenPolicy, onOpenDispatch, onOpenTask,
  isSupervisor = false
}) => {
  return (
    <div id="dispatch-table-section" className="bg-white rounded-[20px] p-6 shadow-2xs border border-[#E2E5E9] space-y-6">
      {/* Header Dispatch */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-[#C9A227] shadow-2xs">
            <Icon name="groups" size={22} className="text-[#C9A227]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1A1D20]">
              {isSupervisor
                ? 'Giám sát & Theo dõi khiếm khuyết xử lý nhanh'
                : 'Điều phối & Phân công đội thi công khẩn cấp'}
            </h2>
            {isSupervisor && <p className="text-xs text-slate-500">
              Theo dõi danh sách khiếm khuyết, đối soát tiêu chuẩn xử lý nhanh và kiểm tra tính hợp lệ
            </p>}
          </div>
        </div>

        {!loading && !readError && <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold shrink-0 border border-slate-200">
          <span className="w-2 h-2 rounded-full bg-[#C9A227]"></span>
          <span>{filteredDefects.length} hồ sơ trong phạm vi được phép đọc</span>
        </div>}
      </div>

      {/* Filter Bar */}
      <DispatchFilters
        projects={projects}
        selectedProjectId={selectedProjectId}
        onProjectChange={onProjectChange}
        crews={crews}
        crewFilter={crewFilter}
        setCrewFilter={setCrewFilter}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
      />

      <DispatchTable
        loading={loading}
        readError={readError}
        filteredDefects={filteredDefects}
        setDetailDefect={setDetailDefect}
        dispatchPolicies={dispatchPolicies}
        policyError={policyError}
        onOpenPolicy={onOpenPolicy}
        onOpenDispatch={onOpenDispatch}
        onOpenTask={onOpenTask}
        isSupervisor={isSupervisor}
      />

      {isSupervisor && <DispatchActionBar selectedDefectIds={[]} selectedItems={[]} setSelectedDefectIds={() => {}}
        showToast={() => {}} hasViolationItem={false} isSupervisor />}
    </div>
  )
}
