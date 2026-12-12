import { displayStatus, readableTime } from './alignmentLabels'
import React from 'react'
import {
  SplitSquareVertical,
  Sliders,
  Grid
} from 'lucide-react'
import { SegmentItem, SlabItem, BranchItem } from './types'
import { SidebarSegmentsTab } from './SidebarSegmentsTab'
import { SidebarWidthProfileTab } from './SidebarWidthProfileTab'
import { SidebarSlabsTab } from './SidebarSlabsTab'
import { SidebarFooterKpis } from './SidebarFooterKpis'
import type { usePavementWorkflow } from './usePavementWorkflow'
import type { useInteractiveWidthEdit } from './useInteractiveWidthEdit'
import { AsBuiltPanel } from './AsBuiltPanel'
import { MapPublicationPanel } from './MapPublicationPanel'

export interface AlignmentSidebarProps {
  routeLabel?: string
  draftContentSaved?: boolean
  segmentCount?: number | null
  segmentCountMessage?: string
  segmentPlanning?: boolean
  segmentSetStatus?: string
  pavementWorkflow?: ReturnType<typeof usePavementWorkflow>
  stripWidthHint?: string
  rightTab: 'SEGMENTS' | 'WIDTH_PROFILE' | 'SLABS'
  onSetRightTab: (tab: 'SEGMENTS' | 'WIDTH_PROFILE' | 'SLABS') => void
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
  stripWidthMeters: number | string
  onSetStripWidthMeters: (val: number | string) => void
  slabLengthM: number | string
  onSetSlabLengthM: (val: number | string) => void
  slabThicknessCm: number | string
  onSetSlabThicknessCm: (val: number | string) => void
  onOpenSplitModal: (seg: SegmentItem) => void
  onEditSegment: (seg: SegmentItem) => void
  onDeleteSegment: (id: string) => void
  onSnapSegment: (id: string) => void
  onUpdateSegmentWidth: (id: string, width: number) => void
  onUpdateAllWidths: (width: number) => void
  slabs: SlabItem[]
  showToast: (msg: string) => void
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
  surveyWidthMeters?: number | null
  widthEdit?: ReturnType<typeof useInteractiveWidthEdit>
}

export const AlignmentSidebar: React.FC<AlignmentSidebarProps> = ({
  rightTab,
  routeLabel,
  draftContentSaved = false,
  segmentCount = null, segmentCountMessage = 'Chưa chọn set',
  pavementWorkflow, stripWidthHint,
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
  stripWidthMeters,
  onSetStripWidthMeters,
  slabLengthM,
  onSetSlabLengthM,
  slabThicknessCm,
  onSetSlabThicknessCm,
  onOpenSplitModal,
  onEditSegment,
  onDeleteSegment,
  onSnapSegment,
  onUpdateSegmentWidth,
  onUpdateAllWidths,
  slabs,
  showToast,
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
  editingDisabled = false,
  surveyWidthMeters = null,
  widthEdit,
}) => {
  return (
    <aside
      aria-label="Thiết lập tuyến và phân đoạn"
      className="rg-holo-card flex min-h-0 min-w-0 flex-col overflow-hidden rounded-xl"
    >
      {/* Sticky Tab Header — luôn hiện rõ khi cuộn danh sách phân đoạn/bề rộng/tấm */}
      <div className="shrink-0 border-b border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2.5 flex flex-col gap-2">
        {/* Tabs: Segments vs Road Width Profile vs Slabs */}
        <div className="grid grid-cols-3 items-center bg-[var(--surface-subtle)] border border-[var(--border)] p-1 rounded-lg gap-1">
          <button
            type="button"
            onClick={() => onSetRightTab('SEGMENTS')}
            className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
              rightTab === 'SEGMENTS'
                ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <SplitSquareVertical className="w-3.5 h-3.5 shrink-0" />
            <span>Phân đoạn{typeof segmentCount === 'number' ? ` (${segmentCount})` : ''}</span>
          </button>
          <button
            type="button"
            onClick={() => onSetRightTab('WIDTH_PROFILE')}
            className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
              rightTab === 'WIDTH_PROFILE'
                ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Bề rộng (m)</span>
          </button>
          <button
            type="button"
            onClick={() => onSetRightTab('SLABS')}
            className={`py-1.5 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-all cursor-pointer ${
              rightTab === 'SLABS'
                ? '[background:var(--cta-bg)] text-[var(--cta-fg)] shadow-2xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
            }`}
          >
            <Grid className="w-3.5 h-3.5 shrink-0" />
            <span>Tấm BTXM</span>
          </button>
        </div>
        {segmentCount == null && segmentCountMessage && (
          <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
            <span>Trạng thái bộ phân đoạn</span>
            <span className="font-mono font-semibold text-[var(--accent-ink)]">{segmentCountMessage}</span>
          </div>
        )}
      </div>

      {/* Single Unified Scrollable Body — loại bỏ hoàn toàn double scrollbar lồng nhau */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable] p-3 flex flex-col gap-3">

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
            slabLengthM={slabLengthM}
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
            surveyWidthMeters={surveyWidthMeters}
            widthEdit={widthEdit}
          />
        )}

        {/* TAB CONTENT: SLABS CONFIG */}
        {rightTab === 'SLABS' && (
          <>
          <fieldset disabled={isSupervisor || editingDisabled || pavementWorkflow?.asBuilt.active || pavementWorkflow?.snapshot?.kind === 'AS_BUILT'} className="min-w-0 border-0 p-0 m-0">
          <SidebarSlabsTab
            asBuiltDraft={!!pavementWorkflow?.asBuilt.preview}
            layoutKind={pavementWorkflow?.asBuilt.preview ? 'AS_BUILT' : pavementWorkflow?.snapshot?.kind}
            serverSnapshot={!!pavementWorkflow?.display}
            stripWidthMeters={stripWidthMeters}
            onSetStripWidthMeters={onSetStripWidthMeters}
            segments={segments}
            selectedSegmentId={selectedSegmentId}
            slabLengthM={slabLengthM}
            onSetSlabLengthM={onSetSlabLengthM}
            slabThicknessCm={slabThicknessCm}
            onSetSlabThicknessCm={onSetSlabThicknessCm}
            slabs={slabs}
            showToast={showToast}
          />
          </fieldset>
          </>
        )}
        {rightTab === 'SLABS' && pavementWorkflow && <>
          {pavementWorkflow.layoutDiscoveryMessage && <p role="status" className="text-xs text-slate-600">{pavementWorkflow.layoutDiscoveryMessage}</p>}
          {pavementWorkflow.listError && <button type="button" onClick={pavementWorkflow.retry} className="rg-btn text-xs">Thử lại danh sách cấu hình</button>}
          {pavementWorkflow.prerequisiteFailed && <button type="button" onClick={pavementWorkflow.retry} className="rg-btn text-xs">Đọc lại điều kiện lưu tấm/khe</button>}
          {stripWidthHint && <p role="status" className="text-xs text-slate-600">{stripWidthHint}</p>}
          {pavementWorkflow.layouts?.length > 0 && <label className="block text-xs text-slate-600">Cấu hình đang xem<select aria-label="Cấu hình đang xem" value={pavementWorkflow.layoutId} disabled={pavementWorkflow.busy || pavementWorkflow.asBuilt.active || !!pavementWorkflow.asBuilt.pending} onChange={event => pavementWorkflow.openLayout(event.target.value)} className="rg-field max-w-full"><option value="">Chọn cấu hình theo loại và thời gian lưu</option>{pavementWorkflow.layouts.map((row, index) => <option key={row.layoutId} value={row.layoutId}>{displayStatus(row.kind)} {index + 1} · {pavementWorkflow.layoutDescriptions[row.layoutId] || 'Đang đọc kích thước…'} · {readableTime(row.createdAt)}</option>)}</select></label>}

          {pavementWorkflow.layoutDescriptionError && <p role="alert" className="text-xs text-slate-600">{pavementWorkflow.layoutDescriptionError}</p>}
          {!isSupervisor && !pavementWorkflow.asBuilt.active && !pavementWorkflow.asBuilt.pending && pavementWorkflow.snapshot?.kind !== 'AS_BUILT' && <button type="button" disabled={pavementWorkflow.busy || (!pavementWorkflow.pending && !!pavementWorkflow.disabledReason)} title={pavementWorkflow.disabledReason} onClick={() => { void pavementWorkflow.save() }} className="px-3 py-2 rounded-lg border border-[var(--accent-border)] text-[var(--accent-ink)] bg-[var(--accent-subtle)] hover:bg-[var(--active-bg)] text-xs font-semibold disabled:opacity-50">{pavementWorkflow.busy ? 'Đang lưu/đọc lại…' : pavementWorkflow.actionLabel}</button>}
          {(pavementWorkflow.message || pavementWorkflow.disabledReason || pavementWorkflow.scopeMessage) && <p role="status" className="text-xs text-slate-600">{[pavementWorkflow.message, !isSupervisor && (pavementWorkflow.disabledReason || pavementWorkflow.scopeMessage)].filter(Boolean).join(' ')}</p>}
          <MapPublicationPanel workflow={pavementWorkflow} readOnly={!!isSupervisor} />
          <AsBuiltPanel workflow={pavementWorkflow} readOnly={!!isSupervisor} />
        </>}

        {/* KPI TỔNG KẾT DƯỚI SIDEBAR */}
        <div className="pt-1">
          <SidebarFooterKpis
            segmentCount={segmentCount}
            segmentCountMessage={segmentCountMessage}
            segments={segments}
            importedLengthKm={importedLengthKm}
            alignmentStatus={selectedTargetType === 'MAINLINE' ? alignmentStatus : 'DRAFT'}
          />
        </div>
      </div>
    </aside>
  )
}
