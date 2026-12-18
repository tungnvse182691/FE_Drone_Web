import { displayStatus, readableTime } from './alignmentLabels'
import React from 'react'
import { SegmentItem, SlabItem, BranchItem } from './types'
import { SidebarSegmentsTab } from './SidebarSegmentsTab'
import { SidebarWidthProfileTab } from './SidebarWidthProfileTab'
import { SidebarSlabsTab } from './SidebarSlabsTab'
import { SidebarFooterKpis } from './SidebarFooterKpis'
import type { usePavementWorkflow } from './usePavementWorkflow'
import { AsBuiltPanel } from './AsBuiltPanel'
import { MapPublicationPanel } from './MapPublicationPanel'

export interface SegmentToolsProps {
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
}

export const SegmentTools: React.FC<SegmentToolsProps> = ({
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
  editingDisabled = false
}) => {
  return (
    <div className="grid min-w-0 gap-3">
      <div className="alignment-actions">
        {([['SEGMENTS','Phân đoạn'],['WIDTH_PROFILE','Bề rộng'],['SLABS','Tấm BTXM']] as const).map(([tab,label]) =>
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
          {pavementWorkflow.layoutDiscoveryMessage && <p role="status" className="text-xs text-stone-600">{pavementWorkflow.layoutDiscoveryMessage}</p>}
          {pavementWorkflow.listError && <button type="button" onClick={pavementWorkflow.retry} className="btn text-xs">Thử lại danh sách cấu hình</button>}
          {pavementWorkflow.prerequisiteFailed && <button type="button" onClick={pavementWorkflow.retry} className="btn text-xs">Đọc lại điều kiện lưu tấm/khe</button>}
          {stripWidthHint && <p role="status" className="text-xs text-stone-600">{stripWidthHint}</p>}
          {pavementWorkflow.layouts?.length > 0 && <label className="block text-xs text-stone-600">Cấu hình đang xem<select aria-label="Cấu hình đang xem" value={pavementWorkflow.layoutId} disabled={pavementWorkflow.busy || pavementWorkflow.asBuilt.active || !!pavementWorkflow.asBuilt.pending} onChange={event => pavementWorkflow.openLayout(event.target.value)} className="ux-field max-w-full"><option value="">Chọn cấu hình theo loại và thời gian lưu</option>{pavementWorkflow.layouts.map((row, index) => <option key={row.layoutId} value={row.layoutId}>{displayStatus(row.kind)} {index + 1} · {pavementWorkflow.layoutDescriptions[row.layoutId] || 'Đang đọc kích thước…'} · {readableTime(row.createdAt)}</option>)}</select></label>}

          {pavementWorkflow.layoutDescriptionError && <p role="alert" className="text-xs text-stone-600">{pavementWorkflow.layoutDescriptionError}</p>}
          {!isSupervisor && !pavementWorkflow.asBuilt.active && !pavementWorkflow.asBuilt.pending && pavementWorkflow.snapshot?.kind !== 'AS_BUILT' && <button type="button" disabled={pavementWorkflow.busy || (!pavementWorkflow.pending && !!pavementWorkflow.disabledReason)} title={pavementWorkflow.disabledReason} onClick={() => { void pavementWorkflow.save() }} className="px-3 py-2 rounded-lg border border-[color-mix(in_srgb,var(--brand)_35%,var(--line))] text-[var(--brand)] bg-[var(--tint)] hover:bg-[var(--tint)] text-xs font-semibold disabled:opacity-50">{pavementWorkflow.busy ? 'Đang lưu/đọc lại…' : pavementWorkflow.actionLabel}</button>}
          {(pavementWorkflow.message || pavementWorkflow.disabledReason || pavementWorkflow.scopeMessage) && <p role="status" className="text-xs text-stone-600">{[pavementWorkflow.message, !isSupervisor && (pavementWorkflow.disabledReason || pavementWorkflow.scopeMessage)].filter(Boolean).join(' ')}</p>}
          <MapPublicationPanel workflow={pavementWorkflow} readOnly={!!isSupervisor} />
          <AsBuiltPanel workflow={pavementWorkflow} readOnly={!!isSupervisor} />
        </>}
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
