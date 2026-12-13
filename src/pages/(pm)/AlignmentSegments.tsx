import React from 'react'
import { useParams } from 'react-router-dom'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { getMapLibreStyle } from '../../utils/maplibre'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { alignmentService } from '../../api/services'
import { Icon } from '../../components/ui/Icon'
import { AppDialog } from '../../components/ui/OverlayKit'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
import { Button as ArcButton } from '@/components/arc/button/button'
import { FormField, RgTextarea, StickyFormFooter } from '../../components/ui/FormControls'

import { AlignmentHeader, alignmentControl, alignmentPrimary } from './alignment/AlignmentHeader'
import { RouteSystemsRead } from './alignment/RouteSystemsRead'
import { AlignmentMap } from './alignment/AlignmentMap'
import { confirmedRouteCoordinates, fitServerCoordinates } from './alignment/alignmentSelection'
import { segmentSetLabel } from './alignment/alignmentLabels'
import { AlignmentSidebar } from './alignment/AlignmentSidebar'
import { AlignmentModals } from './alignment/AlignmentModals'
import { useAlignmentState } from './alignment/useAlignmentState'
import { getBranchLineCoords, SEGMENT_COLORS, segmentLine } from './alignment/data'
import { AlignmentApprovalList } from './alignment/AlignmentApprovalList'
import { useGeometrySubmission } from './alignment/useGeometrySubmission'
import { AlignmentAddBranchModal } from './alignment/AlignmentAddBranchModal'
import { useInteractiveWidthEdit } from './alignment/useInteractiveWidthEdit'
import type { WidthInterval } from './alignment/widthProfileEditorHelpers'
import { formatQuantity } from '../../utils/formatQuantity'
import { CaseNavigationGuard, useCaseNavigationState } from './ai-review/CaseNavigationGuard'

export type { SegmentItem, AssignedProjectOption } from './alignment/types'

// Retain references required by invariants
void maplibregl
void getMapLibreStyle
void useAuthStore
void RoleCode
void alignmentService

export const AlignmentSegments: React.FC = () => {
  const user = useAuthStore((s) => s.user)
  const { id: urlProjectId } = useParams<{ id?: string }>()
  if (user?.role === RoleCode.SUPERVISOR && !urlProjectId) {
    return <AlignmentApprovalList />
  }
  return <CaseNavigationGuard><AlignmentSegmentsWorkspace key={urlProjectId || 'default'} /></CaseNavigationGuard>
}

const AlignmentSegmentsWorkspace: React.FC = () => {
  const [inspectorOpen, setInspectorOpen] = React.useState(true)
  const {
    isSupervisor,
    basePath,
    urlProjectId,
    selectedProjectId,
    localDraftDirty,
    activeProject,
    geometryRead,
    draftWorkflow,
    markLocalDraft, markWidthDraft,
    draftContentSaved,
    alignmentStatus,
    handleSubmitAlignment,
    discardImport,
    showToast,
    rightTab,
    setRightTab,
    branches,
    branchesTotalLengthKm,
    totalProjectLengthKm,
    branchesCount,
    selectedTargetType,
    setSelectedTargetType,
    isAddBranchModalOpen,
    setIsAddBranchModalOpen,
    handleAddBranch,
    isMainline,
    currentBranch,
    activeSegments,
    activeLengthKm,
    activeSplitDistance,
    segmentWorkflow,
    segmentRows,
    handleSetSplitDistance,
    handleApplyAutoSplit,
    handleUpdateSegmentWidth,
    handleUpdateAllWidths,
    handleSnapSegment,
    handleSaveEditedSegment,
    handleDeleteSegment,
    handleDeleteBranch,
    currentCoords,
    currentKmPoints,
    importedLengthKm,
    segmentsState,
    mapState,
    importState
  } = useAlignmentState()

  const submissionWorkflow = useGeometrySubmission(selectedProjectId, geometryRead, draftContentSaved, showToast)
  useCaseNavigationState((localDraftDirty && (!draftContentSaved || branches.length > 0)) || !!segmentWorkflow.preview, draftWorkflow.busy || segmentWorkflow.busy || submissionWorkflow.busy)
  const alignmentProjectLabel =
    urlProjectId && activeProject?.id === urlProjectId
      ? activeProject.code?.trim() ||
        (activeProject.name && activeProject.name !== 'Chưa có dự án' ? activeProject.name.trim() : '')
      : ''
  useRouteBreadcrumb(
    urlProjectId && alignmentProjectLabel
      ? { dynamicLabels: { project: alignmentProjectLabel } }
      : null,
  )
  const submitted = geometryRead.submission?.status === 'SUBMITTED' || geometryRead.draft?.data.status === 'SUBMITTED'
  const contentLocked = !!geometryRead.geometry || submissionWorkflow.busy || !!submissionWorkflow.held || submitted || !!geometryRead.submission && !['CONFIRMED', 'REJECTED'].includes(geometryRead.submission.status) || geometryRead.submissionLoading || !!geometryRead.submissionError || !geometryRead.submissionReady

  const effectiveAlignmentStatus = submitted ? 'SUBMITTED' : alignmentStatus
  const parsedOrigin = Number(draftWorkflow.form.origin)
  const stationOriginMeters = Number.isFinite(parsedOrigin)
    ? parsedOrigin
    : (geometryRead.draft?.data.stationOriginMeters ?? geometryRead.geometry?.stationOriginMeters ?? 0)
  const parsedSurveyWidth = Number(draftWorkflow.form.surveyWidth)
  const surveyWidthMeters =
    Number.isFinite(parsedSurveyWidth) && parsedSurveyWidth > 0
      ? parsedSurveyWidth
      : (geometryRead.draft?.data.surveyWidthMeters ?? geometryRead.geometry?.surveyWidthMeters ?? null)

  const canEditWidth =
    !isSupervisor &&
    isMainline &&
    !contentLocked &&
    !draftWorkflow.busy &&
    !draftWorkflow.pending &&
    !draftWorkflow.conflict &&
    ['DRAFT', 'REJECTED'].includes(effectiveAlignmentStatus) &&
    currentCoords.length >= 2 &&
    importedLengthKm > 0

  const handleApplyInteractiveWidthProfile = (intervals: WidthInterval[], formattedText: string) => {
    if (!canEditWidth) return
    draftWorkflow.setForm((old) => ({ ...old, widths: formattedText }))
    const nextSegments = intervals.map((interval, idx) => ({
      id: `width-interval-${idx}-${interval.fromOffsetMeters}-${interval.toOffsetMeters}`,
      code: `Khoảng bề rộng ${idx + 1}`,
      startKm: (stationOriginMeters + interval.fromOffsetMeters) / 1000,
      endKm: (stationOriginMeters + interval.toOffsetMeters) / 1000,
      lengthKm: (interval.toOffsetMeters - interval.fromOffsetMeters) / 1000,
      fromOffsetMeters: interval.fromOffsetMeters,
      toOffsetMeters: interval.toOffsetMeters,
      roadWidthM: interval.widthMeters,
      laneCount: Number.NaN,
      surfaceMaterial: '',
      status: 'VALID' as const,
      statusText: 'BẢN CHỈNH CHƯA LƯU',
      color: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
    }))
    segmentsState.setSelectedSegmentId(null)
    segmentsState.setSegments(nextSegments)
    mapState.syncMap(nextSegments, null)
    markWidthDraft()
  }

  const [surveyWidthError, setSurveyWidthError] = React.useState('')

  const widthEdit = useInteractiveWidthEdit({
    mapRef: mapState.mapRef,
    canEditWidth,
    coords: currentCoords,
    kmPoints: currentKmPoints,
    stationOriginMeters,
    totalLengthMeters: importedLengthKm * 1000,
    surveyWidthMeters,
    currentWidthsText: draftWorkflow.form.widths,
    onApplyWidthProfile: handleApplyInteractiveWidthProfile,
    showToast,
  })

  const handleUpdateSurveyWidth = (rawValue: string) => {
    if (!canEditWidth) return
    draftWorkflow.setForm((old) => ({ ...old, surveyWidth: rawValue }))
    const trimmed = rawValue.trim()
    if (!trimmed) {
      setSurveyWidthError('Vui lòng nhập bề rộng khảo sát (> 0 m).')
      return
    }
    const val = Number(trimmed)
    if (!Number.isFinite(val) || val <= 0) {
      setSurveyWidthError('Bề rộng khảo sát phải là số lớn hơn 0 m.')
      return
    }
    const maxRoadWidth = widthEdit.currentIntervals.reduce(
      (max, item) => (Number.isFinite(item.widthMeters) && item.widthMeters > max ? item.widthMeters : max),
      0,
    )
    if (maxRoadWidth > 0 && val < maxRoadWidth - 1e-6) {
      setSurveyWidthError(
        `Bề rộng khảo sát (${formatQuantity(val)} m) không được nhỏ hơn bề rộng mặt đường lớn nhất hiện tại (${formatQuantity(maxRoadWidth)} m).`,
      )
      return
    }
    setSurveyWidthError('')
    markLocalDraft()
  }
  const missingSegmentCoordinates = segmentRows?.some(row => row.serverCoordinates && row.serverCoordinates.length < 2)
  const displayedSegments = isMainline ? segmentRows ?? [] : activeSegments

  const missingDraftInput = [
    !geometryRead.context ? 'phạm vi tuyến từ máy chủ' : '',
    !draftWorkflow.form.sectionId ? 'tuyến đường trong dự án' : '',
    importState.hasUnverifiedFile || !draftWorkflow.form.profileId ? 'hồ sơ hệ tọa độ, trục và đơn vị có nguồn' : '',
    !draftWorkflow.form.origin.trim() ? 'lý trình gốc' : '',
    !draftWorkflow.form.surveyWidth.trim() ? 'bề rộng khảo sát' : '',
    !draftWorkflow.form.widths.trim() ? 'các khoảng bề rộng' : '',
    !draftWorkflow.form.reason.trim() ? 'lý do thay đổi' : ''
  ].filter(Boolean)

  const canImportRoute = !isSupervisor && !contentLocked && !geometryRead.draftId &&
    !importState.hasUnverifiedFile && currentCoords.length === 0 && !draftWorkflow.busy && !draftWorkflow.pending
  const viewingCurrentRoute = geometryRead.currentRoutes.some(route =>
    route.roadSectionId === geometryRead.roadReference && route.currentVersionId === geometryRead.versionReference)
  const routeAction = (geometryRead.currentRoutes.length > 1 || (geometryRead.currentRoutes.length === 1 && !viewingCurrentRoute)) && <select aria-label="Tuyến hiện hành từ máy chủ" value={viewingCurrentRoute ? `${geometryRead.roadReference}:${geometryRead.versionReference}` : ''} disabled={geometryRead.contextLoading || draftWorkflow.busy || segmentWorkflow.busy || !!segmentWorkflow.held} onChange={event => { const route = geometryRead.currentRoutes.find(route => `${route.roadSectionId}:${route.currentVersionId}` === event.target.value); if (route) geometryRead.openGeometry(route.roadSectionId, route.currentVersionId) }} className={alignmentControl}>
      <option value="">{geometryRead.roadReference ? geometryRead.geometry?.isCurrent === false ? 'Đang xem phiên bản tuyến lịch sử' : 'Đang xem phiên bản tuyến khác' : 'Chọn tuyến hiện hành để xem'}</option>
      {geometryRead.currentRoutes.map(route => <option key={route.roadSectionId} value={`${route.roadSectionId}:${route.currentVersionId}`}>{route.name?.trim() ? route.name : 'Chưa có thông tin tên'}</option>)}
    </select>

  const submitBlockerId = React.useId()
  const submitBlocker = submissionWorkflow.held || draftWorkflow.pending || draftWorkflow.conflict
    ? 'Đọc lại và đối chiếu yêu cầu trước khi trình.'
    : draftWorkflow.busy ? 'Đang lưu hoặc đọc lại bản nháp.'
    : draftWorkflow.hydrateReadError ? 'Chọn Đọc lại bản đã lưu trước khi trình.'
    : submissionWorkflow.reason
  const showSubmitBlocker = !isSupervisor && ['DRAFT', 'REJECTED'].includes(effectiveAlignmentStatus) && !!submitBlocker

  const submitLabel = geometryRead.submission?.status === 'REJECTED' ? 'Trình lại' : 'Trình Giám sát'
  const alignmentActions = <>
    {isSupervisor && geometryRead.submission?.status === 'SUBMITTED' && <button type="button" disabled={!submissionWorkflow.canReject || submissionWorkflow.busy || !!submissionWorkflow.held || draftWorkflow.busy || !!draftWorkflow.pending} onClick={submissionWorkflow.openReject} className={alignmentControl}>Từ chối</button>}

    {!isSupervisor && <button type="button" disabled={!!submitBlocker || submissionWorkflow.busy} aria-describedby={showSubmitBlocker ? submitBlockerId : undefined} onClick={submissionWorkflow.openSubmit} className={submitBlocker || submissionWorkflow.busy ? alignmentControl : alignmentPrimary}>{submitLabel}</button>}
  </>

  const recoveryActions = <>
    {submissionWorkflow.held && <button type="button" disabled={submissionWorkflow.busy || submissionWorkflow.held.rejected} onClick={()=>{void submissionWorkflow.submit(true)}} className={alignmentControl}>{submissionWorkflow.held.received?'Đọc lại hồ sơ trình':'Gửi lại đúng yêu cầu trình'}</button>}
    {submissionWorkflow.held?.rejected && <button type="button" disabled={submissionWorkflow.busy} onClick={submissionWorkflow.revise} className={alignmentControl}>Đọc lại, sửa yêu cầu trình bị từ chối</button>}

    {(geometryRead.submissionError || geometryRead.error || geometryRead.geometryError || geometryRead.draftError || geometryRead.profileError || segmentWorkflow.error) && <button type="button" disabled={geometryRead.loading || draftWorkflow.busy} onClick={() => { geometryRead.retry(); segmentWorkflow.reload() }} className={alignmentControl}>Tải lại</button>}
    {isSupervisor && draftWorkflow.reviewNeedsRetry && geometryRead.draft?.data.status === 'SUBMITTED' && <button type="button" disabled={draftWorkflow.busy || !!draftWorkflow.pending || draftWorkflow.conflict} onClick={draftWorkflow.retryPreview} className={alignmentControl}>Thử lại xem xét hồ sơ</button>}
    {draftWorkflow.hydrateReadError && <button type="button" disabled={draftWorkflow.busy || geometryRead.draftLoading} onClick={draftWorkflow.retryHydrate} className={alignmentControl}>Đọc lại bản đã lưu</button>}
    {draftWorkflow.pending && <button type="button" disabled={draftWorkflow.busy || draftWorkflow.conflict} onClick={() => { void draftWorkflow.retryCommand() }} className={alignmentControl}>{draftWorkflow.pending.receipt ? 'Đọc lại kết quả' : 'Gửi lại đúng yêu cầu'}</button>}
    {draftWorkflow.pending?.rejected && <button type="button" disabled={draftWorkflow.busy} onClick={draftWorkflow.reviseRejected} className={alignmentControl}>Sửa bản nhập</button>}
    {draftWorkflow.conflict && <>
      <button type="button" disabled={draftWorkflow.busy} onClick={() => { void draftWorkflow.reviewConflict() }} className={alignmentControl}>Đọc hồ sơ đối chiếu</button>
      <button type="button" disabled={!draftWorkflow.freshVersion || draftWorkflow.busy || geometryRead.draftLoading || !geometryRead.context || draftWorkflow.pending?.duplicate} onClick={draftWorkflow.acceptVersion} className={alignmentControl}>Giữ bản nhập, dùng phiên bản vừa đọc</button>
    </>}
  </>

  const segmentActions = segmentWorkflow.enabled && <>
      <select aria-label="Bộ phân đoạn đã lưu" value={segmentWorkflow.setId} disabled={segmentWorkflow.busy || !!segmentWorkflow.held} onChange={event => segmentWorkflow.openSet(event.target.value)} className={alignmentControl}>
        <option value="">{segmentWorkflow.sets.length ? 'Chọn bộ phân đoạn / bản mới' : 'Chưa có bộ phân đoạn trong cơ sở dữ liệu'}</option>
        {segmentWorkflow.sets.map((set, index) => <option key={set.id} value={set.id} >{segmentSetLabel(set, index)}</option>)}
      </select>
      <details hidden><summary>Chi tiết kỹ thuật</summary><pre className="max-h-48 overflow-auto whitespace-pre-wrap">{JSON.stringify({segmentSetId:segmentWorkflow.setId,sets:segmentWorkflow.sets},null,2)}</pre></details>
      {!isSupervisor && <>
        <button type="button" disabled={segmentWorkflow.busy || !!segmentWorkflow.held} onClick={() => segmentWorkflow.openSet('')} className={alignmentControl}>Bản phân đoạn mới</button>
        <button type="button" disabled={!segmentWorkflow.editable || !segmentWorkflow.preview} onClick={() => { void segmentWorkflow.save() }} className={segmentWorkflow.editable && segmentWorkflow.preview ? alignmentPrimary : alignmentControl}>Lưu bản nháp phân đoạn</button>
        <button type="button" disabled={!segmentWorkflow.editable || !segmentWorkflow.snapshot || !!segmentWorkflow.preview} onClick={segmentWorkflow.openPublish} className={segmentWorkflow.editable && segmentWorkflow.snapshot && !segmentWorkflow.preview ? alignmentPrimary : alignmentControl}>Công bố bộ phân đoạn</button>
        {segmentWorkflow.held && <button type="button" disabled={segmentWorkflow.busy} onClick={segmentWorkflow.openHeldSet} className={alignmentControl}>Mở set của yêu cầu đang chờ</button>}
        {segmentWorkflow.held && <button type="button" disabled={segmentWorkflow.busy || segmentWorkflow.held.conflict || segmentWorkflow.held.rejected} onClick={() => { void segmentWorkflow.retry() }} className={alignmentControl}>{segmentWorkflow.held.receipt ? 'GET lại segment set đã lưu' : 'Gửi lại đúng yêu cầu phân đoạn'}</button>}
        {(segmentWorkflow.held?.conflict || segmentWorkflow.held?.rejected) && <>
          <button type="button" disabled={segmentWorkflow.busy} onClick={() => { void segmentWorkflow.review() }} className={alignmentControl}>Đọc segment set đối chiếu</button>
          <button type="button" disabled={segmentWorkflow.busy || !segmentWorkflow.reviewed} onClick={segmentWorkflow.revise} className={alignmentControl}>Chấp nhận hồ sơ vừa đọc, sửa ý định</button>
        </>}
      </>}
    </>

  const handleSelectAllRoute = () => {
    if (isMainline) {
      segmentsState.handleSelectAllRoute(confirmedRouteCoordinates(geometryRead.geometry))
    } else if (currentBranch) {
      segmentsState.setSelectedSegmentId('ALL')
      if (currentBranch.coords && currentBranch.coords.length > 0) {
        fitServerCoordinates(mapState.mapRef.current, currentBranch.coords)
      }
      showToast(`Đang chọn Toàn tuyến nhánh: [${currentBranch.code}] ${currentBranch.name}`)
    }
  }

  return (
    <div className="space-y-4">
      <AppDialog
        open={!isSupervisor && submissionWorkflow.submitOpen}
        onOpenChange={open => { if (!open) submissionWorkflow.closeSubmit() }}
        title={submitLabel}
        description="Gửi bản nháp tim tuyến đã lưu cho Giám sát thẩm duyệt."
        size="sm"
        preventClose={submissionWorkflow.busy}
        footer={<>
          <ArcButton type="button" variant="secondary" size="sm" disabled={submissionWorkflow.busy} onClick={submissionWorkflow.closeSubmit}>Hủy</ArcButton>
          <ArcButton type="button" size="sm" loading={submissionWorkflow.busy}
            disabled={submissionWorkflow.busy || !!submissionWorkflow.held?.rejected || (!submissionWorkflow.held && !!submitBlocker)}
            onClick={() => { void submissionWorkflow.submit(!!submissionWorkflow.held) }}>
            {submissionWorkflow.held?.received ? 'Đọc lại kết quả' : submissionWorkflow.held ? 'Gửi lại đúng yêu cầu' : 'Xác nhận trình'}
          </ArcButton>
        </>}
      >
        {(submissionWorkflow.error || (!submissionWorkflow.held && submitBlocker)) &&
          <p role="alert" className="text-xs text-[var(--danger)]">{submissionWorkflow.error || submitBlocker}</p>}
      </AppDialog>
      <AppDialog
        open={draftWorkflow.reasonModalOpen}
        onOpenChange={open => { if (!open) draftWorkflow.cancelReason() }}
        title="Lý do cập nhật"
        size="sm"
        preventClose={draftWorkflow.busy}
      >
        <form onSubmit={event => { event.preventDefault(); void (draftWorkflow.pending ? draftWorkflow.retryCommand() : draftWorkflow.save(true)) }} className="space-y-4">
          <RgTextarea
            label="Lý do cập nhật"
            rows={3}
            disabled={draftWorkflow.busy || !!draftWorkflow.pending}
            value={draftWorkflow.form.reason}
            onValueChange={(val) => draftWorkflow.setForm(old => ({ ...old, reason: val }))}
          />
          {draftWorkflow.reasonError && <p role="alert" className="text-xs text-[var(--danger)]">{draftWorkflow.reasonError}</p>}
          {draftWorkflow.message && <p role="status" className="text-xs text-[var(--text-secondary)]">{draftWorkflow.message}</p>}
          <StickyFormFooter>
            <ArcButton type="button" variant="secondary" size="sm" disabled={draftWorkflow.busy} onClick={draftWorkflow.cancelReason}>Hủy</ArcButton>
            <ArcButton type="submit" size="sm" loading={draftWorkflow.busy} disabled={draftWorkflow.busy || draftWorkflow.conflict || !!draftWorkflow.pending?.rejected}>
              {draftWorkflow.busy ? 'Đang lưu…' : draftWorkflow.pending ? draftWorkflow.pending.receipt ? 'Đọc lại kết quả' : 'Gửi lại đúng yêu cầu' : 'Lưu'}
            </ArcButton>
          </StickyFormFooter>
        </form>
      </AppDialog>

      <AppDialog
        open={isSupervisor && draftWorkflow.confirmModalOpen}
        onOpenChange={open => { if (!open) draftWorkflow.cancelConfirm() }}
        title="Xác nhận tim tuyến"
        size="sm"
        preventClose={draftWorkflow.busy}
      >
        <form onSubmit={event => { event.preventDefault(); void draftWorkflow.confirm() }} className="space-y-4">
          <FormField label="Ngày giờ hiệu lực" hint="Múi giờ Asia/Ho_Chi_Minh (+07:00)">
            <input type="datetime-local" disabled={draftWorkflow.busy || !!draftWorkflow.pending} value={draftWorkflow.effectiveFrom} onChange={event => { draftWorkflow.setEffectiveFrom(event.target.value); draftWorkflow.setConfirmInputError('') }} className="rg-input w-full rounded-lg p-2.5" />
          </FormField>
          <RgTextarea
            label="Lý do xác nhận"
            rows={3}
            disabled={draftWorkflow.busy || !!draftWorkflow.pending}
            value={draftWorkflow.reason}
            onValueChange={(val) => { draftWorkflow.setReason(val); draftWorkflow.setConfirmInputError('') }}
          />
          {draftWorkflow.confirmInputError && <p role="alert" className="text-xs text-[var(--danger)]">{draftWorkflow.confirmInputError}</p>}
          <StickyFormFooter>
            <ArcButton type="button" variant="secondary" size="sm" disabled={draftWorkflow.busy} onClick={draftWorkflow.cancelConfirm}>Hủy</ArcButton>
            <ArcButton type="submit" size="sm" loading={draftWorkflow.busy} disabled={draftWorkflow.busy || !!draftWorkflow.pending || !!draftWorkflow.conflict}>
              {draftWorkflow.busy ? 'Đang xác nhận…' : 'Xác nhận'}
            </ArcButton>
          </StickyFormFooter>
        </form>
      </AppDialog>

      <AppDialog
        open={segmentWorkflow.reasonOpen && !isSupervisor}
        onOpenChange={open => { if (!open) segmentWorkflow.closeReason() }}
        title="Công bố bộ phân đoạn"
        size="sm"
        preventClose={segmentWorkflow.busy}
      >
        <form onSubmit={event => { event.preventDefault(); void segmentWorkflow.publish() }} className="space-y-4">
          <RgTextarea
            label="Lý do công bố"
            rows={3}
            disabled={segmentWorkflow.busy}
            value={segmentWorkflow.reason}
            onValueChange={segmentWorkflow.setReason}
          />
          {segmentWorkflow.message && <p role="status" className="text-xs text-[var(--text-secondary)]">{segmentWorkflow.message}</p>}
          <StickyFormFooter>
            <ArcButton type="button" variant="secondary" size="sm" disabled={segmentWorkflow.busy} onClick={segmentWorkflow.closeReason}>Hủy</ArcButton>
            <ArcButton type="submit" size="sm" loading={segmentWorkflow.busy} disabled={segmentWorkflow.busy || !!segmentWorkflow.held}>Công bố</ArcButton>
          </StickyFormFooter>
        </form>
      </AppDialog>

      <AppDialog
        open={submissionWorkflow.rejectOpen}
        onOpenChange={open => { if (!open) submissionWorkflow.closeReject() }}
        title="Từ chối hồ sơ tuyến"
        size="sm"
        preventClose={submissionWorkflow.busy}
      >
        <form onSubmit={event => { event.preventDefault(); void submissionWorkflow.reject() }} className="space-y-4">
          <RgTextarea
            label="Lý do từ chối (tối đa 2.000 ký tự)"
            required
            maxLength={2000}
            value={submissionWorkflow.rejectReason}
            disabled={submissionWorkflow.busy || !!submissionWorkflow.held}
            onValueChange={submissionWorkflow.setRejectReason}
          />
          {(submissionWorkflow.rejectError || submissionWorkflow.error) && <p role="alert" className="text-xs text-[var(--danger)]">{submissionWorkflow.rejectError || submissionWorkflow.error}</p>}
          <StickyFormFooter>
            <ArcButton type="button" variant="secondary" size="sm" disabled={submissionWorkflow.busy} onClick={submissionWorkflow.closeReject}>Đóng</ArcButton>
            <ArcButton type="submit" variant="danger" size="sm" loading={submissionWorkflow.busy} disabled={submissionWorkflow.busy || !!submissionWorkflow.held || !submissionWorkflow.canReject}>Từ chối</ArcButton>
          </StickyFormFooter>
        </form>
      </AppDialog>
      {/* MODALS */}
      <fieldset disabled={contentLocked && alignmentStatus !== 'CONFIRMED'} className="border-0 p-0 m-0 min-w-0">
      <AlignmentModals
        isImportModalOpen={!contentLocked && importState.isImportModalOpen}
        importDisabled={contentLocked || draftWorkflow.busy || !!draftWorkflow.pending}
        importStatus={importState.readMessage ? `${importState.readMessage}${missingDraftInput.length ? ` Cần nguồn được xác minh cho: ${missingDraftInput.join('; ')}.` : draftWorkflow.saveReason ? ` ${draftWorkflow.saveReason}` : ''}` : ''}
        onCloseImportModal={() => importState.setIsImportModalOpen(false)}
        importTab={importState.importTab}
        onSetImportTab={importState.setImportTab}
        onLoadPreset={importState.handleLoadPreset}
        onProcessGeoJsonFile={importState.processGeoJSONFile}
        manualCoordsText={importState.manualCoordsText}
        onSetManualCoordsText={text => { importState.setManualCoordsText(text); markLocalDraft() }}
        onProcessManualCoordinates={importState.processManualCoordinates}
        activeProject={activeProject}

        editingSegment={contentLocked ? null : segmentsState.editingSegment}
        onCloseEditSegment={() => segmentsState.setEditingSegment(null)}
        onChangeEditingSegment={segmentsState.setEditingSegment}
        onSaveEditedSegment={handleSaveEditedSegment}

        isAddSegmentModalOpen={!contentLocked && segmentsState.isAddSegmentModalOpen}
        onCloseAddSegmentModal={() => segmentsState.setIsAddSegmentModalOpen(false)}
        newSegForm={segmentsState.newSegForm}
        onChangeNewSegForm={segmentsState.setNewSegForm}
        onCreateNewSegment={event => { segmentsState.handleCreateNewSegment(event); markWidthDraft() }}
        segmentsCount={activeSegments.length}

      />

      {/* MODAL TẠO TUYẾN NHÁNH MỚI */}
      <AlignmentAddBranchModal
        isOpen={!contentLocked && isAddBranchModalOpen}
        onClose={() => setIsAddBranchModalOpen(false)}
        onAddBranch={input => { if (!contentLocked) handleAddBranch(input) }}
        mainlineLengthKm={importedLengthKm}
        stationOriginKm={activeProject.stationOriginKm}
        currentCoords={currentCoords}
        currentKmPoints={currentKmPoints}
      />

      </fieldset>
      {/* TOP HEADER */}
      <AlignmentHeader
        basePath={basePath}
        routeAction={routeAction}
        alignmentActions={alignmentActions}
        segmentActions={segmentActions}
        recoveryActions={recoveryActions}
        loading={geometryRead.loading || geometryRead.draftLoading || geometryRead.geometryLoading}
        submitBlocker={showSubmitBlocker ? { id: submitBlockerId, message: submitBlocker } : undefined}
        notices={[
          geometryRead.contextError,
          !geometryRead.roadReference && (geometryRead.currentRoutes || []).length > 1 ? 'Có nhiều tuyến hiện hành; chọn rõ tuyến cần xem.' : '',
          geometryRead.submission?.status === 'REJECTED' ? `Đã từ chối — lượt ${geometryRead.submission.currentReview?.number}: ${geometryRead.submission.currentReview?.rejectionReason}` : '',
          geometryRead.submission?.previousRejection ? `Quyết định trước — lượt ${geometryRead.submission.previousRejection.number}: ${geometryRead.submission.previousRejection.rejectionReason}` : '',
          geometryRead.submissionError, submissionWorkflow.error,
          geometryRead.geometry && !Number.isFinite(geometryRead.geometry.stationOriginMeters) ? 'Thiếu lý trình gốc từ server để dựng phân đoạn; không tự gán bằng 0.' : '',
          geometryRead.context && geometryRead.context.engineeringUtmSrid == null ? 'Dự án chưa cấu hình CRS kỹ thuật; bản nhập được giữ.' : '',
          segmentWorkflow.enabled && (segmentWorkflow.loading ? 'Đang đọc bộ phân đoạn…' : segmentWorkflow.error || segmentWorkflow.message),
          segmentWorkflow.enabled && !segmentWorkflow.loading && !segmentWorkflow.error && segmentWorkflow.selectionLabel,
          draftWorkflow.message, draftWorkflow.previewError,
          geometryRead.error, geometryRead.geometryError, geometryRead.draftError, geometryRead.profileError,
        ]}
        serverDraftStatus={geometryRead.draft?.data.status}
        alignmentStatus={submitted ? 'SUBMITTED' : alignmentStatus}
        importedLengthKm={importedLengthKm}
        branchesTotalLengthKm={branchesTotalLengthKm}
        totalProjectLengthKm={totalProjectLengthKm}
        branchesCount={branchesCount}
        currentCoords={currentCoords}
        isSupervisor={isSupervisor}
        onOpenImportModal={canImportRoute ? () => importState.setIsImportModalOpen(true) : undefined}
        onDiscardImport={contentLocked || !discardImport ? undefined : () => {
          if (!discardImport()) return
          widthEdit.resetWidthEdit()
          setSurveyWidthError('')
        }}
        onSubmitAlignment={handleSubmitAlignment}
        onLockAlignment={draftWorkflow.openConfirm}
        commandBusy={draftWorkflow.busy || submissionWorkflow.busy}
        saveDisabledReason={(submissionWorkflow.held ? 'Yêu cầu trước đang chờ đối chiếu. Nếu máy chủ đã từ chối rõ ràng, hãy chủ động đọc lại/sửa yêu cầu trước khi sửa tiếp.' : contentLocked ? 'Hồ sơ đã khóa hoặc chưa tải được điều kiện chỉnh sửa.' : '') || draftWorkflow.saveDisabledReason || (draftWorkflow.pending || draftWorkflow.conflict ? 'Cần đối chiếu yêu cầu/phiên bản cũ.' : '')}
        confirmDisabledReason={draftWorkflow.confirmReason || (draftWorkflow.pending || draftWorkflow.conflict ? 'Cần đối chiếu yêu cầu/phiên bản cũ.' : '')}
      />
      {((segmentWorkflow.enabled && missingSegmentCoordinates) ||
        (geometryRead.newDraftAllowed && geometryRead.geometry?.isCurrent && !draftWorkflow.pending && !submissionWorkflow.held) ||
        geometryRead.newDraftError ||
        geometryRead.newSectionDraft) && (
        <div className="flex flex-wrap items-center gap-2">
          {segmentWorkflow.enabled && missingSegmentCoordinates && (
            <p role="status" className="text-xs text-[var(--accent-ink)]">Một số phân đoạn chưa có tọa độ phù hợp để vẽ trên bản đồ.</p>
          )}
          {geometryRead.newDraftAllowed && geometryRead.geometry?.isCurrent && !draftWorkflow.pending && !submissionWorkflow.held && (
            <button
              type="button"
              disabled={geometryRead.newDraftBusy || draftWorkflow.busy}
              onClick={() => { void geometryRead.openNewSectionDraft(geometryRead.roadReference) }}
              className="px-3 py-1.5 border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-ink)] rounded-lg text-xs font-semibold hover:bg-[var(--active-bg)] transition-colors"
            >
              Lập bản nháp mới
            </button>
          )}
          {geometryRead.newDraftError && <p role="alert" className="text-xs text-rose-600">{geometryRead.newDraftError}</p>}
          {geometryRead.newSectionDraft && (
            <p role="status" className="text-xs text-[var(--text-secondary)]">
              Bản nhập riêng cho đoạn đường {geometryRead.context?.roadSections.find(r=>r.roadSectionId===geometryRead.newSectionDraft)?.code||'đang kiểm tra'}. Tuyến hiện hành vẫn chỉ đọc, chưa thay đổi. Nhập dữ liệu nguồn rồi bấm Lưu bản nháp.{!geometryRead.newDraftTargetValid?' Reference tuyến đã thay đổi; hãy đọc lại trước khi lưu.':''}
            </p>
          )}
        </div>
      )}

      {/* WORKSPACE GRID: MAP-FIRST + COLLAPSIBLE INSPECTOR */}
      <section className={`grid grid-cols-1 gap-4 xl:h-[max(34rem,calc(100dvh_-_var(--rg-header-offset,4rem)_-_8.5rem))] ${inspectorOpen ? 'xl:grid-cols-[minmax(0,1fr)_390px]' : 'xl:grid-cols-1'} xl:grid-rows-[minmax(0,1fr)]`}>
        <AlignmentMap
          mapContainerRef={mapState.mapContainerRef}
          mapRef={mapState.mapRef}
          mapLayer={mapState.mapLayer}
          onSetMapLayer={mapState.setMapLayer}
          cursorPos={mapState.cursorPos}
          rulerActive={mapState.rulerActive}
          onToggleRuler={() => {
            if (widthEdit.active) widthEdit.cancelWidthEdit()
            mapState.setRulerActive(!mapState.rulerActive)
            mapState.setRulerPoints([])
            showToast(mapState.rulerActive ? 'Đã tắt thước đo.' : 'Bật thước đo: Bấm chọn 2 điểm trên bản đồ để đo cự ly.')
          }}
          onSelectAllRoute={handleSelectAllRoute}
          selectedSegmentId={segmentsState.selectedSegmentId}
          segments={rightTab === 'SEGMENTS' ? displayedSegments : activeSegments}
          importedLengthKm={importedLengthKm}
          branches={branches}
          selectedTargetType={selectedTargetType}
          currentBranch={currentBranch}
          // Chế độ chấm điểm trên bản đồ
          isPickingOnMap={mapState.isPickingOnMap}
          pickedCoords={mapState.pickedCoords}
          detectedDivergeStation={mapState.detectedDivergeStation}
          onRemoveLastPickedCoord={mapState.removeLastPickedCoord}
          onClearAllPickedCoords={mapState.clearAllPickedCoords}
          onFinishPickingCoords={mapState.finishPickingCoords}
          onCancelPickingCoords={mapState.cancelPickingCoords}
          inspectorOpen={inspectorOpen}
          onToggleInspector={() => setInspectorOpen((open) => !open)}
          widthEdit={widthEdit}
          stationOriginMeters={stationOriginMeters}
          surveyWidthMeters={surveyWidthMeters}
        />

        {inspectorOpen && <AlignmentSidebar
          routeLabel={geometryRead.context?.roadSections.find(r=>r.roadSectionId===geometryRead.roadReference)?.name || 'Chưa có thông tin tên'}
          rightTab={rightTab}
          onSetRightTab={setRightTab}
          segments={displayedSegments}
          widthSegments={activeSegments}
          segmentWidthProfile={segmentRows ? geometryRead.geometry?.widthProfile ?? [] : undefined}
          selectedSegmentId={segmentsState.selectedSegmentId}
          onSelectSegment={segment => segmentsState.handleSelectSegment(segment,
            currentBranch ? getBranchLineCoords(segment.startKm, segment.endKm, currentBranch.coords, currentBranch.lengthKm)
              : segmentLine(segment, currentCoords, currentKmPoints))}
          splitDistance={activeSplitDistance}
          onSetSplitDistance={handleSetSplitDistance}
          splitSortOrder={segmentsState.splitSortOrder}
          onSetSplitSortOrder={segmentsState.setSplitSortOrder}
          onApplyAutoSplit={() => { if (isMainline) void segmentWorkflow.loadPreview(); else { handleApplyAutoSplit(); markWidthDraft() } }}
          onOpenAddSegmentModal={() => segmentsState.setIsAddSegmentModalOpen(true)}
          onSelectAllRoute={handleSelectAllRoute}
          currentCoords={currentCoords}
          currentKmPoints={currentKmPoints}
          importedLengthKm={activeLengthKm}
          onEditSegment={(seg) => segmentsState.setEditingSegment({ ...seg })}
          onDeleteSegment={id => { handleDeleteSegment(id); markWidthDraft() }}
          onSnapSegment={id => { handleSnapSegment(id); markWidthDraft() }}
          onUpdateSegmentWidth={(id, width) => {
            if (!canEditWidth) return
            if (surveyWidthMeters && width > surveyWidthMeters + 1e-6) {
              showToast(`Bề rộng (${formatQuantity(width)} m) vượt bề rộng khảo sát (${formatQuantity(surveyWidthMeters)} m).`)
              return
            }
            handleUpdateSegmentWidth(id, width)
            markWidthDraft()
          }}
          onUpdateAllWidths={width => {
            if (!canEditWidth) return
            if (surveyWidthMeters && width > surveyWidthMeters + 1e-6) {
              showToast(`Bề rộng (${formatQuantity(width)} m) vượt bề rộng khảo sát (${formatQuantity(surveyWidthMeters)} m).`)
              return
            }
            handleUpdateAllWidths(width)
            markWidthDraft()
          }}
          branches={branches}
          selectedTargetType={selectedTargetType}
          onSelectTargetType={setSelectedTargetType}
          onOpenAddBranchModal={() => setIsAddBranchModalOpen(true)}
          onDeleteBranch={handleDeleteBranch}
          onClearAllSegments={() => { segmentsState.handleClearAllSegments(); markWidthDraft() }}
          mainlineLengthKm={importedLengthKm}
          alignmentStatus={submitted ? 'SUBMITTED' : alignmentStatus}
          isSupervisor={isSupervisor}
          segmentPlanning={segmentWorkflow.enabled && isMainline && segmentWorkflow.editable}
          editingDisabled={submitted || (contentLocked && alignmentStatus !== 'CONFIRMED') || draftWorkflow.busy || !!draftWorkflow.pending || draftWorkflow.conflict}
          surveyWidthMeters={surveyWidthMeters}
          surveyWidthInput={draftWorkflow.form.surveyWidth}
          surveyWidthError={surveyWidthError}
          onUpdateSurveyWidth={handleUpdateSurveyWidth}
          widthEdit={widthEdit}
        />}
      </section>
      <RouteSystemsRead projectId={selectedProjectId} />
    </div>
  )
}

export default AlignmentSegments


