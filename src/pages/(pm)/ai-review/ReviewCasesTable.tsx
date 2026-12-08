import React from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase, ViewSourceMode } from './types'
import { BatchActionBar } from './BatchActionBar'
import { CitizenTriageTable } from './CitizenTriageTable'

export interface ReviewCasesTableProps {
  viewSourceMode: ViewSourceMode
  cases: TriageCase[]
  filteredCases: TriageCase[]
  selectedCase: TriageCase
  isSupervisor?: boolean
  onSelectCase: (c: TriageCase) => void
  selectedReportIds: string[]
  onToggleSelectReport: (id: string, e?: React.MouseEvent) => void
  onSelectAllReports: () => void
  collapseMergedRows: boolean
  setCollapseMergedRows: (val: boolean) => void
  expandedMasterIds: string[]
  onToggleExpandMaster: (id: string, e: React.MouseEvent) => void
  searchQuery: string
  setSearchQuery: (val: string) => void
  sourceFilter: string
  setSourceFilter: (val: string) => void
  onOpenTriageProject: (c: TriageCase, e?: React.MouseEvent) => void
  onOpenLinkReportsModal: () => void
  onUnlinkReport: (childId: string, e: React.MouseEvent) => void
  onOpenMergeModal: (c: TriageCase) => void
  onClearSelectedReports: () => void
}

export const ReviewCasesTable: React.FC<ReviewCasesTableProps> = ({
  viewSourceMode,
  cases,
  filteredCases,
  selectedCase,
  isSupervisor = false,
  onSelectCase,
  selectedReportIds,
  onToggleSelectReport,
  onSelectAllReports,
  collapseMergedRows,
  setCollapseMergedRows,
  expandedMasterIds,
  onToggleExpandMaster,
  searchQuery,
  setSearchQuery,
  sourceFilter,
  setSourceFilter,
  onOpenTriageProject,
  onOpenLinkReportsModal,
  onUnlinkReport,
  onOpenMergeModal,
  onClearSelectedReports
}) => {
  return (
    <div className="flex-1 w-full rg-holo-card p-5 flex flex-col justify-between">
      <div className="space-y-4">
        <BatchActionBar
          selectedReportIds={selectedReportIds}
          cases={cases}
          isSupervisor={isSupervisor}
          onOpenLinkReportsModal={onOpenLinkReportsModal}
          onOpenTriageProject={onOpenTriageProject}
          onClearSelectedReports={onClearSelectedReports}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--rg-border)]">
          <div>
            <h2 className="font-display font-bold text-base text-[var(--rg-text)]">
              {isSupervisor
                ? 'Danh sách hồ sơ giám sát'
                : 'Danh sách hồ sơ tiếp nhận'}
            </h2>
            <div className="flex items-center gap-3 text-xs text-[var(--rg-text-muted)] mt-1">
              <span className="font-mono font-semibold text-[#f97316]">
                {filteredCases.length}/{cases.length} hồ sơ
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isSupervisor && <select aria-label="Nguồn tiếp nhận" value={sourceFilter}
              onChange={e => setSourceFilter(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]">
              <option value="ALL">Tất cả nguồn tiếp nhận</option>
              <option value="CITIZEN">Người dân phản ánh</option>
              <option value="PATROL">Đội tuần tra hiện trường</option>
            </select>}
            <div className="relative w-full sm:w-64">
              <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                placeholder="Tìm theo mã hồ sơ, người gửi, SĐT..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-9 pr-3 bg-[var(--surface-subtle)] rounded-lg text-xs text-[var(--foreground)] placeholder:text-[var(--text-muted)] border border-[var(--border)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>
          </div>
        </div>

        {/* Unified Table View: Supports all sources (Drone AI, Citizen, Patrol) with checkboxes and clear line labels */}
        <div className="min-w-0">
          <CitizenTriageTable
            cases={cases}
            filteredCases={filteredCases}
            selectedCase={selectedCase}
            selectedReportIds={selectedReportIds}
            collapseMergedRows={collapseMergedRows}
            expandedMasterIds={expandedMasterIds}
            isSupervisor={isSupervisor}
            onSelectCase={onSelectCase}
            onToggleSelectReport={onToggleSelectReport}
            onSelectAllReports={onSelectAllReports}
            onToggleExpandMaster={onToggleExpandMaster}
            onOpenTriageProject={onOpenTriageProject}
            onOpenMergeModal={onOpenMergeModal}
            onUnlinkReport={onUnlinkReport}
          />
        </div>
      </div>

    </div>
  )
}
