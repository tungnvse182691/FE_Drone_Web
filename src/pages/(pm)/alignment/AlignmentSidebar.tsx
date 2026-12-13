import React from 'react'
import {
  SplitSquareVertical,
  Sliders
} from 'lucide-react'
import { SegmentItem, BranchItem } from './types'
import { SidebarSegmentsTab } from './SidebarSegmentsTab'
import { SidebarWidthProfileTab } from './SidebarWidthProfileTab'
import type { useInteractiveWidthEdit } from './useInteractiveWidthEdit'

export interface AlignmentSidebarProps {
  routeLabel?: string
  segmentPlanning?: boolean
  rightTab: 'SEGMENTS' | 'WIDTH_PROFILE'
  onSetRightTab: (tab: 'SEGMENTS' | 'WIDTH_PROFILE') => void
  segments: SegmentItem[]
  widthSegments: SegmentItem[]
  segmentWidthProfile?: import('./widthProfileEditorHelpers').WidthInterval[]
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
  onOpenImportModal?: () => void
  mainlineLengthKm?: number
  alignmentStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'SUBMITTED' | 'REJECTED' | 'CONFIRMED'
  editingDisabled?: boolean
  isSupervisor?: boolean
  surveyWidthMeters?: number | null
  surveyWidthInput?: string
  surveyWidthError?: string
  onUpdateSurveyWidth?: (value: string) => void
  stationOriginMeters: number
  widthEdit?: ReturnType<typeof useInteractiveWidthEdit>
}

export const AlignmentSidebar: React.FC<AlignmentSidebarProps> = ({
  rightTab,
  routeLabel,
  segmentPlanning,
  segmentWidthProfile,
  onSetRightTab,
  segments,
  widthSegments,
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
  onOpenImportModal,
  mainlineLengthKm,
  alignmentStatus,
  isSupervisor,
  editingDisabled = false,
  surveyWidthMeters = null,
  surveyWidthInput = '',
  surveyWidthError = '',
  onUpdateSurveyWidth,
  widthEdit,
  stationOriginMeters,
}) => {
  return (
    <aside
      aria-label="Thiết lập tuyến và phân đoạn"
      className="rg-holo-card flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl"
    >
      {/* Sticky Tab Header — luôn hiện rõ khi cuộn danh sách phân đoạn/bề rộng/tấm */}
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2.5 flex flex-col gap-2">
        {/* Tabs: Segments vs Road Width Profile vs Slabs */}
        <div className="grid grid-cols-2 items-stretch bg-[var(--surface-subtle)] border border-[var(--border)] p-1 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => onSetRightTab('SEGMENTS')}
            className={`py-1.5 px-1 rounded-md text-xs font-semibold flex items-center justify-center gap-1 sm:whitespace-nowrap transition-all cursor-pointer ${
              rightTab === 'SEGMENTS'
                ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <SplitSquareVertical className="w-3.5 h-3.5 shrink-0" />
            <span>Phân đoạn quản lý</span>
          </button>
          <button
            type="button"
            onClick={() => onSetRightTab('WIDTH_PROFILE')}
            className={`py-1.5 px-1 rounded-md text-xs font-semibold flex items-center justify-center gap-1 sm:whitespace-nowrap transition-all cursor-pointer ${
              rightTab === 'WIDTH_PROFILE'
                ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Hình học mặt đường</span>
          </button>
        </div>
      </div>

      {/* Single Unified Scrollable Body — loại bỏ hoàn toàn double scrollbar lồng nhau */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable] p-3 flex flex-col gap-3">

        {/* TAB CONTENT: SEGMENTS */}
        {rightTab === 'SEGMENTS' && (
          <SidebarSegmentsTab
            routeLabel={routeLabel}
            segmentPlanning={segmentPlanning}
            widthProfile={segmentWidthProfile}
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
            onEditSegment={onEditSegment}
            onDeleteSegment={onDeleteSegment}
            onSnapSegment={onSnapSegment}
            branches={branches}
            selectedTargetType={selectedTargetType}
            onSelectTargetType={onSelectTargetType}
            onOpenAddBranchModal={onOpenAddBranchModal}
            onDeleteBranch={onDeleteBranch}
            onClearAllSegments={onClearAllSegments}
            onOpenImportModal={onOpenImportModal}
            mainlineLengthKm={mainlineLengthKm}
            alignmentStatus={alignmentStatus}
            isSupervisor={isSupervisor || editingDisabled}
          />
        )}

        {/* TAB CONTENT: ROAD WIDTH PROFILE */}
        {rightTab === 'WIDTH_PROFILE' && (
          <SidebarWidthProfileTab
            segments={widthSegments}
            routeLengthKm={importedLengthKm}
            routeStartKm={selectedTargetType === 'MAINLINE' ? currentKmPoints[0] : 0}
            geometryConfirmed={selectedTargetType === 'MAINLINE' && alignmentStatus === 'CONFIRMED'}
            selectedSegmentId={selectedSegmentId}
            onSelectSegment={onSelectSegment}
            onUpdateSegmentWidth={onUpdateSegmentWidth}
            onUpdateAllWidths={onUpdateAllWidths}
            isReadOnly={!['DRAFT','REJECTED'].includes(alignmentStatus || '') || isSupervisor || editingDisabled}
            surveyWidthMeters={surveyWidthMeters}
            surveyWidthInput={surveyWidthInput}
            surveyWidthError={surveyWidthError}
            onUpdateSurveyWidth={onUpdateSurveyWidth}
            widthEdit={widthEdit}
            stationOriginMeters={stationOriginMeters}
          />
        )}

      </div>
    </aside>
  )
}
