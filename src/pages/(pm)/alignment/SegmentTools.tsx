import React from 'react'
import { SegmentItem, BranchItem } from './types'
import { SidebarSegmentsTab } from './SidebarSegmentsTab'
import { SidebarWidthProfileTab } from './SidebarWidthProfileTab'
import { SidebarFooterKpis } from './SidebarFooterKpis'

export interface SegmentToolsProps {
  routeLabel?: string
  draftContentSaved?: boolean
  segmentCount?: number | null
  segmentCountMessage?: string
  segmentPlanning?: boolean
  segmentSetStatus?: string
  rightTab: 'SEGMENTS' | 'WIDTH_PROFILE'
  onSetRightTab: (tab: 'SEGMENTS' | 'WIDTH_PROFILE') => void
  segments: SegmentItem[]
  selectedSegmentId: string | null
  onSelectSegment: (seg: SegmentItem) => void
  splitDistance: number
  onSetSplitDistance: (val: number) => void
  splitSortOrder: 'asc' | 'desc'
  onSetSplitSortOrder: (val: 'asc' | 'desc') => void
  onApplyAutoSplit: () => void
  onOpenAddSegmentModal: () => void
  onSelectAllRoute: () => void
  currentCoords?: [number, number][]
  currentKmPoints: number[]
  importedLengthKm: number
  onOpenSplitModal: (seg: SegmentItem) => void
  onEditSegment: (seg: SegmentItem) => void
  onDeleteSegment: (id: string) => void
  onSnapSegment: (id: string) => void
  onUpdateSegmentWidth: (id: string, width: number) => void
  onUpdateAllWidths: (width: number) => void
  // Quản lý Tuyến nhánh
  branches?: BranchItem[]
  selectedTargetType?: 'MAINLINE' | string
  onSelectTargetType?: (type: 'MAINLINE' | string) => void
  onOpenAddBranchModal?: () => void
  onDeleteBranch?: (branchId: string) => void
  onClearAllSegments?: () => void
  onClearMainline?: () => void
  onOpenImportModal?: () => void
  mainlineLengthKm?: number
  alignmentStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'REJECTED' | 'CONFIRMED'
  editingDisabled?: boolean
  isSupervisor?: boolean
}

export const SegmentTools: React.FC<SegmentToolsProps> = ({
  rightTab,
  routeLabel,
  draftContentSaved = false,
  segmentCount = null, segmentCountMessage = 'Chưa chọn set',
  segmentPlanning = false, segmentSetStatus,
  onSetRightTab,
  segments,
  selectedSegmentId,
  onSelectSegment,
  splitDistance,
  onSetSplitDistance,
  splitSortOrder,
  onSetSplitSortOrder,
  onApplyAutoSplit,
  onOpenAddSegmentModal,
  onSelectAllRoute,
  currentCoords = [],
  currentKmPoints,
  importedLengthKm,
  onOpenSplitModal,
  onEditSegment,
  onDeleteSegment,
  onSnapSegment,
  onUpdateSegmentWidth,
  onUpdateAllWidths,
  branches = [],
  selectedTargetType = 'MAINLINE',
  onSelectTargetType,
  onOpenAddBranchModal,
  onDeleteBranch,
  onClearAllSegments,
  onClearMainline,
  onOpenImportModal,
  mainlineLengthKm,
  alignmentStatus,
  isSupervisor,
  editingDisabled = false
}) => {
  return (
    <div className="grid min-w-0 gap-3">
      <div className="alignment-actions">
        {([['SEGMENTS','Phân đoạn'],['WIDTH_PROFILE','Bề rộng']] as const).map(([tab,label]) =>
          <button key={tab} className="btn" aria-pressed={tab === rightTab} onClick={() => onSetRightTab(tab)}>{label}</button>)}
      </div>
      <div className="min-w-0 grid gap-3">
        {/* TAB CONTENT: SEGMENTS */}
        {rightTab === 'SEGMENTS' && (
          <SidebarSegmentsTab
            routeLabel={routeLabel}
            draftContentSaved={draftContentSaved}
            segmentPlanning={segmentPlanning}
            segmentSetStatus={segmentSetStatus}
            segments={segments}
            selectedSegmentId={selectedSegmentId}
            onSelectSegment={onSelectSegment}
            splitDistance={splitDistance}
            onSetSplitDistance={onSetSplitDistance}
            splitSortOrder={splitSortOrder}
            onSetSplitSortOrder={onSetSplitSortOrder}
            onApplyAutoSplit={onApplyAutoSplit}
            onOpenAddSegmentModal={onOpenAddSegmentModal}
            onSelectAllRoute={onSelectAllRoute}
            currentCoords={currentCoords}
            currentKmPoints={currentKmPoints}
            importedLengthKm={importedLengthKm}
            onOpenSplitModal={onOpenSplitModal}
            onEditSegment={onEditSegment}
            onDeleteSegment={onDeleteSegment}
            onSnapSegment={onSnapSegment}
            branches={branches}
            selectedTargetType={selectedTargetType}
            onSelectTargetType={onSelectTargetType}
            onOpenAddBranchModal={onOpenAddBranchModal}
            onDeleteBranch={onDeleteBranch}
            onClearAllSegments={onClearAllSegments}
            onClearMainline={onClearMainline}
            onOpenImportModal={onOpenImportModal}
            mainlineLengthKm={mainlineLengthKm}
            alignmentStatus={alignmentStatus}
            isSupervisor={isSupervisor || editingDisabled}
          />
        )}

        {/* TAB CONTENT: ROAD WIDTH PROFILE */}
        {rightTab === 'WIDTH_PROFILE' && (
          <SidebarWidthProfileTab
            segments={segments}
            selectedSegmentId={selectedSegmentId}
            onUpdateSegmentWidth={onUpdateSegmentWidth}
            onUpdateAllWidths={onUpdateAllWidths}
            isReadOnly={!['DRAFT','REJECTED'].includes(alignmentStatus || '') || isSupervisor || editingDisabled}
          />
        )}

      </div>

      {/* KPI TỔNG KẾT DƯỚI SIDEBAR */}
      <SidebarFooterKpis
        segmentCount={segmentCount}
        segmentCountMessage={segmentCountMessage}
        segments={segments}
        importedLengthKm={importedLengthKm}
        alignmentStatus={selectedTargetType === 'MAINLINE' ? alignmentStatus : 'DRAFT'}
      />
    </div>
  )
}
