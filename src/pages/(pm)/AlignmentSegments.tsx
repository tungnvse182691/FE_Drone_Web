import './alignment/routePages.css'
import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Map } from 'lucide-react'
import 'maplibre-gl/dist/maplibre-gl.css'
import { PageModalSlot } from '../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { FormField, RgSelect, RgTextarea, StickyFormFooter } from '../../components/ui/FormControls'

import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { formatQuantity } from '../../utils/formatQuantity'
import { SupPublishedRoutes } from './alignment/SupPublishedRoutes'
import './alignment/alignmentEditor.css'
import { RouteSystemsRead } from './alignment/RouteSystemsRead'
import { ProjectMapPreviewCard } from './project-overview/ProjectMapPreviewCard'
import { AlignmentMap } from './alignment/AlignmentMap'
import './alignment/geoWorkspace.css'
import './projects/officeProjects.css'
import { confirmedRouteCoordinates, fitServerCoordinates } from './alignment/alignmentSelection'
import { segmentSetLabel } from './alignment/alignmentLabels'
import { SegmentTools } from './alignment/SegmentTools'
import { AlignmentImportModal } from './alignment/AlignmentImportModal'
import { AlignmentEditModal } from './alignment/AlignmentEditModal'
import { AlignmentAddModal } from './alignment/AlignmentAddModal'
import { AlignmentSplitModal } from './alignment/AlignmentSplitModal'
import { useAlignmentState } from './alignment/useAlignmentState'
import { getBranchLineCoords, SEGMENT_COLORS, segmentLine } from './alignment/data'
import { AlignmentApprovalList } from './alignment/AlignmentApprovalList'
import { operationsRouteGeometry } from './alignment/operationsMapGeometry'
import { useGeometrySubmission } from './alignment/useGeometrySubmission'
import { BranchPreviewForm } from './alignment/BranchPreviewForm'

export type { SegmentItem, SlabItem, AssignedProjectOption } from './alignment/types'

const alignmentControl = 'btn'
const alignmentPrimary = 'btn alignment-primary'

export const AlignmentSegments: React.FC = () => {
  const { state } = useLocation()
  const [operationsMapOpen, setOperationsMapOpen] = React.useState(false)
  const [selectedWidth, setSelectedWidth] = React.useState<string>()
  const [toolsOpen, setToolsOpen] = React.useState(false)
  const [submitOpen, setSubmitOpen] = React.useState(false)
  const [sourceOpen, setSourceOpen] = React.useState(false)
  const [mapExpanded, setMapExpanded] = React.useState(false)
  const {
    isSupervisor,
    basePath,
    urlProjectId,
    selectedProjectId,
    assignedProjects,
    activeProject,
    geometryRead,
    pavementWorkflow,
    stripWidthHint,
    draftWorkflow,
    markLocalDraft, markWidthDraft,
    draftContentSaved,
    alignmentStatus,
    handleSwitchProject,
    handleSubmitAlignment,
    handleClearMainline,
    showToast,
    rightTab,
    setRightTab,
    stripWidthMeters,
    setStripWidthMeters,
    slabLengthM,
    setSlabLengthM,
    slabThicknessCm,
    setSlabThicknessCm,
    branches,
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
    handleSplitSegmentSubmit,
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

  React.useEffect(() => {
    setSubmitOpen(false)
    setSourceOpen(false)
    setToolsOpen(false)
    setSelectedWidth(undefined)
  }, [selectedProjectId, geometryRead.draftId, geometryRead.versionReference])

  const submissionWorkflow = useGeometrySubmission(selectedProjectId, geometryRead, draftContentSaved, showToast)
  const reviewingSubmission = !geometryRead.roadReference && !!geometryRead.draftId && geometryRead.submission?.draftId === geometryRead.draftId
  const submitted = reviewingSubmission && geometryRead.submission?.status === 'SUBMITTED' || geometryRead.draft?.data.status === 'SUBMITTED'
  const contentLocked = !selectedProjectId || !!geometryRead.roadReference || !!geometryRead.geometry || submissionWorkflow.busy || !!submissionWorkflow.held || submitted || !!geometryRead.submission && geometryRead.submission.status !== 'REJECTED' || geometryRead.submissionLoading || !!geometryRead.submissionError || !geometryRead.submissionReady
  const viewingPublishedSet = isMainline && !segmentWorkflow.preview && segmentWorkflow.snapshot?.data.status === 'PUBLISHED'
  const missingSegmentCoordinates = segmentRows?.some(row => row.serverCoordinates && row.serverCoordinates.length < 2)
  const displayedSegments = segmentRows || (draftContentSaved && isMainline ? activeSegments.map(segment => ({ ...segment, statusText: 'BẢN NHÁP ĐÃ LƯU' })) : activeSegments)
  const tableRows = isMainline && segmentWorkflow.enabled ? segmentWorkflow.display || [] : displayedSegments
  const segmentCount = !isMainline ? activeSegments.length : segmentWorkflow.loading || segmentWorkflow.error ? null
    : segmentWorkflow.preview?.value.segments.length ?? segmentWorkflow.snapshot?.data.segments.length ?? null
  const segmentCountMessage = segmentWorkflow.loading ? 'Đang đọc…' : segmentWorkflow.error ? 'Lỗi đọc bộ phân đoạn' : 'Chưa chọn bộ phân đoạn'

  const missingDraftInput = [
    !geometryRead.context ? 'phạm vi tuyến từ máy chủ' : '',
    !draftWorkflow.form.sectionId ? 'tuyến đường trong dự án' : '',
    importState.hasUnverifiedFile || !draftWorkflow.form.profileId ? 'hồ sơ hệ tọa độ, trục và đơn vị có nguồn' : '',
    !draftWorkflow.form.origin.trim() ? 'lý trình gốc' : '',
    !draftWorkflow.form.surveyWidth.trim() ? 'bề rộng khảo sát' : '',
    !draftWorkflow.form.widths.trim() ? 'các khoảng bề rộng' : '',
    !draftWorkflow.form.reason.trim() ? 'lý do thay đổi' : ''
  ].filter(Boolean)

  const currentRoute = geometryRead.currentRoutes.find(route =>
    route.roadSectionId === geometryRead.roadReference && route.currentVersionId === geometryRead.versionReference)
  const routeAction = geometryRead.currentRoutes.length > 0 && <RgSelect
    className="w-[220px] max-w-full" hideLabel label="Tuyến hiện hành từ máy chủ"
    value={currentRoute?.roadSectionId || ''}
    options={[
      {value: '', disabled: true, label: geometryRead.roadReference ? 'Phiên bản tuyến khác' : 'Chọn tuyến hiện hành'},
      ...geometryRead.currentRoutes.map(route => ({value: route.roadSectionId, label: route.name?.trim() || route.code || 'Chưa có tên tuyến'}))
    ]}
    disabled={geometryRead.contextLoading || draftWorkflow.busy || segmentWorkflow.busy || !!segmentWorkflow.held}
    onValueChange={id => {
      const route = geometryRead.currentRoutes.find(row => row.roadSectionId === id)
      if (route) geometryRead.openGeometry(route.roadSectionId, route.currentVersionId)
    }}
  />

  const alignmentActions = <>
    {isSupervisor && geometryRead.submission?.status === 'SUBMITTED' && <button type="button" disabled={!submissionWorkflow.canReject || submissionWorkflow.busy || !!submissionWorkflow.held || draftWorkflow.busy || !!draftWorkflow.pending} onClick={submissionWorkflow.openReject} className={alignmentControl}>Từ chối</button>}

    {!isSupervisor && <button type="button" disabled={submissionWorkflow.busy || !!submissionWorkflow.held || !!submissionWorkflow.reason || draftWorkflow.busy || !!draftWorkflow.pending} title={submissionWorkflow.reason} onClick={() => setSubmitOpen(true)} className={submissionWorkflow.reason || submissionWorkflow.busy || submissionWorkflow.held || draftWorkflow.busy || draftWorkflow.pending ? alignmentControl : alignmentPrimary}>{geometryRead.submission?.status === 'REJECTED' ? 'Trình lại' : 'Trình Giám sát'}</button>}
  </>

  const recoveryActions = <>
    {submissionWorkflow.held && <button type="button" disabled={submissionWorkflow.busy || submissionWorkflow.held.rejected} onClick={()=>{void submissionWorkflow.submit(true)}} className={alignmentControl}>{submissionWorkflow.held.received?'Đọc lại hồ sơ trình':'Gửi lại đúng yêu cầu trình'}</button>}
    {submissionWorkflow.held?.rejected && <button type="button" disabled={submissionWorkflow.busy} onClick={submissionWorkflow.revise} className={alignmentControl}>Đọc lại, sửa yêu cầu trình bị từ chối</button>}

    {(geometryRead.submissionError || geometryRead.error || geometryRead.geometryError || geometryRead.draftError || geometryRead.profileError || segmentWorkflow.error) && <button type="button" disabled={geometryRead.loading || draftWorkflow.busy} onClick={() => { geometryRead.retry(); pavementWorkflow.retry(); segmentWorkflow.reload() }} className={alignmentControl}>Tải lại</button>}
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
      <RgSelect hideLabel label="Bộ phân đoạn đã lưu" className="w-full" value={segmentWorkflow.setId}
        disabled={segmentWorkflow.busy || !!segmentWorkflow.held}
        onValueChange={id => segmentWorkflow.openSet(id)}
        options={[
          { value: '', label: segmentWorkflow.sets.length ? 'Chọn bộ phân đoạn' : 'Chưa có bộ phân đoạn' },
          ...segmentWorkflow.sets.map((set, index) => ({ value: set.id, label: segmentSetLabel(set, index) })),
        ]}/>
      {!isSupervisor && (toolsOpen || !!segmentWorkflow.held) && <>
        <button type="button" disabled={segmentWorkflow.busy || !!segmentWorkflow.held} onClick={() => segmentWorkflow.openSet('')} className={alignmentControl}>Bản phân đoạn mới</button>
        <button type="button" disabled={!segmentWorkflow.editable || !segmentWorkflow.preview} onClick={() => { void segmentWorkflow.save() }} className={segmentWorkflow.editable && segmentWorkflow.preview ? alignmentPrimary : alignmentControl}>Lưu bản nháp phân đoạn</button>
        <button type="button" disabled={!segmentWorkflow.editable || !segmentWorkflow.snapshot || !!segmentWorkflow.preview} onClick={segmentWorkflow.openPublish} className={segmentWorkflow.editable && segmentWorkflow.snapshot && !segmentWorkflow.preview ? alignmentPrimary : alignmentControl}>Công bố bộ phân đoạn</button>
        {segmentWorkflow.held && <button type="button" disabled={segmentWorkflow.busy} onClick={segmentWorkflow.openHeldSet} className={alignmentControl}>Mở set của yêu cầu đang chờ</button>}
        {segmentWorkflow.held && <button type="button" disabled={segmentWorkflow.busy || segmentWorkflow.held.conflict || segmentWorkflow.held.rejected} onClick={() => { void segmentWorkflow.retry() }} className={alignmentControl}>{segmentWorkflow.held.receipt ? 'Đọc lại bộ phân đoạn đã lưu' : 'Gửi lại đúng yêu cầu phân đoạn'}</button>}
        {(segmentWorkflow.held?.conflict || segmentWorkflow.held?.rejected) && <>
          <button type="button" disabled={segmentWorkflow.busy} onClick={() => { void segmentWorkflow.review() }} className={alignmentControl}>Đọc bộ phân đoạn đối chiếu</button>
          <button type="button" disabled={segmentWorkflow.busy || !segmentWorkflow.reviewed} onClick={segmentWorkflow.revise} className={alignmentControl}>Chấp nhận hồ sơ vừa đọc, sửa ý định</button>
        </>}
      </>}
    </>

  // Nếu vai trò Supervisor truy cập danh mục menu /sup/alignment mà chưa chọn dự án: hiển thị danh sách thẩm duyệt thay vì trỏ thẳng vào 1 tuyến
  if (isSupervisor && !urlProjectId) {
    return <AlignmentApprovalList />
  }

  const selectSegment = (segment: (typeof displayedSegments)[number]) => segmentsState.handleSelectSegment(segment,
    currentBranch ? getBranchLineCoords(segment.startKm, segment.endKm, currentBranch.coords, currentBranch.lengthKm)
      : segmentLine(segment, currentCoords, currentKmPoints))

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

  const fromMap = selectedProjectId && state?.mapProjectId === selectedProjectId
  const mapParams = new URLSearchParams(fromMap && typeof state.mapSearch === 'string' ? state.mapSearch : '')
  if (selectedProjectId) mapParams.set('projectId', selectedProjectId)
  const mapPage = fromMap && basePath === '/pm' && state.mapDefects === true ? '/defects' : '/map'
  const mapHref = selectedProjectId ? basePath + mapPage + '?' + mapParams : undefined

  const routeName = currentRoute?.name?.trim() || currentRoute?.code
  const busy = draftWorkflow.busy || submissionWorkflow.busy
  const saveBlocker = draftWorkflow.saveDisabledReason || (draftWorkflow.pending || draftWorkflow.conflict ? 'Cần đối chiếu yêu cầu hoặc phiên bản cũ.' : '')
  const statusLabel = submitted ? 'Chờ Giám sát' : geometryRead.geometry ? geometryRead.geometry.isCurrent ? 'Đã xác nhận' : 'Lịch sử'
    : alignmentStatus === 'REJECTED' ? 'Đã từ chối' : draftContentSaved ? 'Đã lưu nháp' : currentCoords.length ? 'Đang chỉnh sửa' : 'Chưa có tim tuyến'
  const notices = [...new Set([
              (geometryRead.loading || geometryRead.draftLoading || geometryRead.geometryLoading) && 'Đang tải hồ sơ tuyến…',
              isSupervisor && submitted && draftWorkflow.confirmReason,
              !isSupervisor && !contentLocked && saveBlocker,
              geometryRead.contextError,
              !selectedProjectId && !geometryRead.loading && !geometryRead.error && (assignedProjects.length ? 'Chọn dự án để xem tim tuyến.' : 'Chưa có dự án được giao.'),
              !geometryRead.roadReference && !geometryRead.draftId && !geometryRead.newSectionDraft && geometryRead.currentRoutes.length > 0 && 'Chọn tuyến hiện hành để xem.',
              geometryRead.submission?.status === 'REJECTED' ? `Đã từ chối — lượt ${geometryRead.submission.currentReview?.number}: ${geometryRead.submission.currentReview?.rejectionReason}` : '',
              geometryRead.submission?.previousRejection ? `Quyết định trước — lượt ${geometryRead.submission.previousRejection.number}: ${geometryRead.submission.previousRejection.rejectionReason}` : '',
              geometryRead.submissionError, submissionWorkflow.error,
              geometryRead.geometry && !Number.isFinite(geometryRead.geometry.stationOriginMeters) ? 'Thiếu lý trình gốc từ server để dựng phân đoạn; không tự gán bằng 0.' : '',
              geometryRead.context && geometryRead.context.engineeringUtmSrid == null ? 'Dự án chưa cấu hình CRS kỹ thuật; bản nhập được giữ.' : '',
              segmentWorkflow.enabled && (segmentWorkflow.loading ? 'Đang đọc bộ phân đoạn…' : segmentWorkflow.error || segmentWorkflow.message),
              segmentWorkflow.enabled && !segmentWorkflow.loading && !segmentWorkflow.error && !viewingPublishedSet && segmentWorkflow.selectionLabel,
              segmentWorkflow.enabled && !segmentWorkflow.loading && !segmentWorkflow.error && !viewingPublishedSet && segmentWorkflow.publicationLabel,
              draftWorkflow.message, draftWorkflow.previewError,
              geometryRead.error, geometryRead.geometryError, geometryRead.draftError, geometryRead.profileError,
            ].filter((message): message is string => !!message))]
  const updateSource = (key: keyof typeof draftWorkflow.form, value: string) => {
    draftWorkflow.setForm(old => ({ ...old, [key]: value }))
    markLocalDraft()
  }
  return (
    <div className="office-projects-ui rg-geo-workspace rg-route-page alignment-page">
      <PageModalSlot presentation="dialog" size="md" isOpen={sourceOpen && !isSupervisor && !contentLocked} onClose={() => setSourceOpen(false)}
        title="Thông tin nguồn" breadcrumbs={[{label: 'Tim tuyến'}, {label:'Thông tin nguồn'}]}>
        <fieldset className="alignment-source panel" disabled={busy || !!draftWorkflow.pending}>
          <label>Tuyến đường
            <select disabled={!!geometryRead.draftId || !!geometryRead.newSectionDraft} value={draftWorkflow.form.sectionId} onChange={event => updateSource('sectionId', event.target.value)}>
              <option value="">Chọn tuyến</option>
              {geometryRead.context?.roadSections.map(row => <option key={row.roadSectionId} value={row.roadSectionId}>{row.name || row.code}</option>)}
            </select>
          </label>
          <label>Hệ tọa độ nguồn
            <select value={draftWorkflow.form.profileId} onChange={event => updateSource('profileId', event.target.value)}>
              <option value="">Chọn hồ sơ hệ tọa độ</option>
              {geometryRead.profiles.map(profile => <option key={profile.id} value={profile.id}>{profile.code} · {profile.definition?.sourceSrid} · Phiên bản {profile.revision}</option>)}
            </select>
          </label>
          <label>Lý trình gốc (m)<input type="number" step="any" value={draftWorkflow.form.origin} onChange={event => updateSource('origin',event.target.value)}/></label>
          <label>Bề rộng khảo sát (m)<input type="number" step="any" value={draftWorkflow.form.surveyWidth} onChange={event => updateSource('surveyWidth',event.target.value)}/></label>
          <RgTextarea label="Mỗi dòng ghi từ mét, đến mét, bề rộng (m)" rows={4} value={draftWorkflow.form.widths} onValueChange={value => updateSource('widths',value)}/>
          {saveBlocker && <p role="status">{saveBlocker}</p>}
          <button className={alignmentPrimary} onClick={() => setSourceOpen(false)}>Quay lại bản nháp</button>
        </fieldset>
      </PageModalSlot>
      <PageModalSlot presentation="dialog" size="md" isOpen={submitOpen && !isSupervisor && !submitted} onClose={() => setSubmitOpen(false)}
        title="Trình Giám sát" breadcrumbs={[{label: 'Tim tuyến'}, {label:'Trình Giám sát'}]}>
        <section className="panel max-w-lg p-5 grid gap-4">
          <p>{routeName || activeProject?.name} · {currentCoords.length} điểm</p>
          <p>{submissionWorkflow.reason || 'Hồ sơ đã trình sẽ khóa chỉnh sửa trong thời gian chờ Giám sát.'}</p>
          <StickyFormFooter>
            <button className={alignmentControl} onClick={() => setSubmitOpen(false)}>Hủy</button>
            <button className={alignmentPrimary} disabled={busy || !!submissionWorkflow.held || !!submissionWorkflow.reason || !!draftWorkflow.pending}
              onClick={() => { setSubmitOpen(false); void submissionWorkflow.submit() }}>Trình Giám sát</button>
          </StickyFormFooter>
        </section>
      </PageModalSlot>
      <PageModalSlot presentation="dialog" size="md"
        isOpen={!isSupervisor && draftWorkflow.reasonModalOpen}
        onClose={draftWorkflow.cancelReason}
        breadcrumbs={[
          { label: 'Tim tuyến & Phân đoạn' },
          { label: 'Lý do cập nhật' }
        ]}
        title="Lý do cập nhật"
        backLabel="Quay lại tim tuyến"
      >
        <form onSubmit={event => { event.preventDefault(); void (draftWorkflow.pending ? draftWorkflow.retryCommand() : draftWorkflow.save(true)) }} className="panel max-w-lg w-full p-6 flex flex-col gap-4">
          <RgTextarea
            autoFocus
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
      </PageModalSlot>

      <PageModalSlot presentation="dialog" size="md"
        isOpen={isSupervisor && draftWorkflow.confirmModalOpen}
        onClose={draftWorkflow.cancelConfirm}
        breadcrumbs={[
          { label: 'Tim tuyến & Phân đoạn' },
          { label: 'Xác nhận tim tuyến' }
        ]}
        title="Xác nhận tim tuyến"
        backLabel="Quay lại tim tuyến"
      >
        <form onSubmit={event => { event.preventDefault(); void draftWorkflow.confirm() }} className="panel max-w-lg w-full p-6 flex flex-col gap-4">
          <FormField label="Ngày giờ hiệu lực" hint="Múi giờ Asia/Ho_Chi_Minh (+07:00)">
            <input autoFocus type="datetime-local" disabled={draftWorkflow.busy || !!draftWorkflow.pending} value={draftWorkflow.effectiveFrom} onChange={event => { draftWorkflow.setEffectiveFrom(event.target.value); draftWorkflow.setConfirmInputError('') }} className="ux-input w-full rounded-lg p-2.5" />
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
      </PageModalSlot>

      <PageModalSlot presentation="dialog" size="md"
        isOpen={segmentWorkflow.reasonOpen && !isSupervisor}
        onClose={segmentWorkflow.closeReason}
        breadcrumbs={[
          { label: 'Tim tuyến & Phân đoạn' },
          { label: 'Công bố bộ phân đoạn' }
        ]}
        title="Công bố bộ phân đoạn"
        backLabel="Quay lại tim tuyến"
      >
        <form onSubmit={event => { event.preventDefault(); void segmentWorkflow.publish() }} className="panel max-w-lg w-full p-6 flex flex-col gap-4">
          <RgTextarea
            autoFocus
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
      </PageModalSlot>

      <PageModalSlot presentation="dialog" size="md"
        isOpen={isSupervisor && submissionWorkflow.rejectOpen}
        onClose={submissionWorkflow.closeReject}
        breadcrumbs={[
          { label: 'Tim tuyến & Phân đoạn' },
          { label: 'Từ chối hồ sơ tuyến' }
        ]}
        title="Từ chối hồ sơ tuyến"
        backLabel="Quay lại tim tuyến"
      >
        <form onSubmit={event => { event.preventDefault(); void submissionWorkflow.reject() }} className="panel max-w-lg w-full p-6 flex flex-col gap-4">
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
      </PageModalSlot>
      <AlignmentImportModal
        isOpen={!isSupervisor && !contentLocked && importState.isImportModalOpen}
        importDisabled={contentLocked || draftWorkflow.busy || !!draftWorkflow.pending}
        importPreview={importState.filePreview?.coordinates}
        onApplyImportPreview={importState.applyFilePreview}
        importStatus={importState.readMessage ? `${importState.readMessage}${missingDraftInput.length ? ` Cần nguồn được xác minh cho: ${missingDraftInput.join('; ')}.` : draftWorkflow.saveReason ? ` ${draftWorkflow.saveReason}` : ''}` : ''}
        onClose={() => importState.setIsImportModalOpen(false)}
        importTab={importState.importTab}
        onSetImportTab={importState.setImportTab}
        onLoadPreset={importState.handleLoadPreset}
        onProcessGeoJsonFile={importState.processGeoJSONFile}
        manualCoordsText={importState.manualCoordsText}
        onSetManualCoordsText={text => { importState.updateManualImportText(text); markLocalDraft() }}
        onProcessManualCoordinates={importState.processManualCoordinates}
        activeProject={activeProject}

      />
      <AlignmentEditModal colors={SEGMENT_COLORS}
        segment={isSupervisor || contentLocked ? null : segmentsState.editingSegment}
        onClose={() => segmentsState.setEditingSegment(null)}
        onChangeSegment={segmentsState.setEditingSegment}
        onSave={handleSaveEditedSegment}

      />
      <AlignmentAddModal colors={SEGMENT_COLORS}
        isOpen={!isSupervisor && !contentLocked && segmentsState.isAddSegmentModalOpen}
        onClose={() => segmentsState.setIsAddSegmentModalOpen(false)}
        newSegForm={segmentsState.newSegForm}
        onChangeNewSegForm={segmentsState.setNewSegForm}
        onCreateNewSegment={event => { segmentsState.handleCreateNewSegment(event); markWidthDraft() }}
        segmentsCount={activeSegments.length}

      />
      <AlignmentSplitModal
        segment={isSupervisor ? null : segmentsState.splitModalSegment}
        onClose={() => segmentsState.setSplitModalSegment(null)}
        customSplitKm={segmentsState.customSplitKm}
        onChangeCustomSplitKm={segmentsState.setCustomSplitKm}
        onSubmit={event => { if (segmentWorkflow.enabled && isMainline) { event.preventDefault(); segmentWorkflow.split(segmentsState.customSplitKm); segmentsState.setSplitModalSegment(null) } else { handleSplitSegmentSubmit(event); markWidthDraft() } }}
      />

      {/* MODAL TẠO TUYẾN NHÁNH MỚI */}
      <BranchPreviewForm
        isOpen={!isSupervisor && !contentLocked && isAddBranchModalOpen}
        onClose={() => setIsAddBranchModalOpen(false)}
        onAddBranch={input => { if (!contentLocked) handleAddBranch(input) }}
        currentCoords={currentCoords}
        currentKmPoints={currentKmPoints}
      />

      <header className="page-head">
        <div>
          <h1>{isSupervisor ? 'Tuyến và hình học' : 'Tim tuyến & phân đoạn'}</h1>
          <p className="text-sm text-[var(--muted)]">{routeName || activeProject?.name}</p>
        </div>
        <div className="office-line">
          {mapHref && <Link className="btn" to={mapHref}><Map size={16} aria-hidden="true" /> Bản đồ</Link>}
          {(!urlProjectId && !selectedProjectId && assignedProjects.length > 0) && <RgSelect hideLabel label="Chọn dự án phụ trách"
            value={selectedProjectId} onValueChange={handleSwitchProject}
            options={[{ value: '', label: 'Chọn dự án', disabled: true }, ...assignedProjects.map(project => ({
              value: project.id, label: project.name?.trim() || 'Chưa có thông tin tên',
            }))]} />}
        </div>
      </header>
      {isSupervisor && selectedProjectId && <SupPublishedRoutes projectId={selectedProjectId} model={geometryRead} />}
      {isSupervisor && geometryRead.submission?.status === 'SUBMITTED' && !reviewingSubmission &&
        <section className="panel rg-geo-panel rg-geo-panel-head">
          <h2>Hồ sơ trình hình học</h2>
          <span className="alignment-status">Chờ duyệt</span>
          <button className={alignmentControl} disabled={busy || !!draftWorkflow.pending || !!submissionWorkflow.held}
            onClick={() => geometryRead.openDraft(geometryRead.submission!.draftId)}>Mở bản xem trước</button>
        </section>}
      <section className="rg-geo-layout alignment-editor">
        <AlignmentMap
          routeAction={routeAction}
          expanded={mapExpanded}
          onToggleExpanded={() => setMapExpanded(open => !open)}
          widthSegments={isMainline && geometryRead.geometry ? activeSegments : displayedSegments}
          selectedWidthId={isMainline && geometryRead.geometry ? selectedWidth : undefined}
          onSelectWidth={row => {
            const route = geometryRead.geometry
            if (!isMainline || !route?.widthProfile?.length) return selectSegment(row)
            setSelectedWidth(row.id)
            const profile = route.widthProfile.map(width => ({
              sectionId: route.roadSectionId || '', fromM: width.fromOffsetMeters, toM: width.toOffsetMeters, widthM: width.widthMeters,
            }))
            const selected = profile.find(width => (route.stationOriginMeters! + width.fromM) / 1000 === row.startKm)
            const line = selected && operationsRouteGeometry(currentCoords, profile, selected).selectedLine
            if (!fitServerCoordinates(mapState.mapRef.current, line, true)) showToast('Chưa đủ tọa độ để xem khoảng bề rộng.')
          }}
          onFitRoute={() => {
            const coords = currentBranch ? currentBranch.coords : currentCoords
            if (!fitServerCoordinates(mapState.mapRef.current, coords)) showToast('Chưa có tim tuyến để định vị.')
          }}
          mapContainerRef={mapState.mapContainerRef}
          mapRef={mapState.mapRef}
          mapLayer={mapState.mapLayer}
          onSetMapLayer={mapState.setMapLayer}
          showSlabsAndJoints={mapState.showSlabsAndJoints}
          onToggleSlabsAndJoints={() => {
            const next = !mapState.showSlabsAndJoints
            mapState.setShowSlabsAndJoints(next)
            showToast(next ? 'Đã BẬT lớp Tấm bê tông, Khe co giãn & 2 Mép đường' : 'Đã TẮT lớp Tấm & Khe BTXM')
          }}
          cursorPos={mapState.cursorPos}
          rulerActive={mapState.rulerActive}
          onToggleRuler={() => {
            mapState.setRulerActive(!mapState.rulerActive)
            mapState.setRulerPoints([])
            showToast(mapState.rulerActive ? 'Đã tắt thước đo.' : 'Bật thước đo: Bấm chọn 2 điểm trên bản đồ để đo cự ly.')
          }}
          onSelectAllRoute={handleSelectAllRoute}
          selectedSegmentId={segmentsState.selectedSegmentId}
          segments={segmentRows || pavementWorkflow.previewBase?.segments || segmentsState.segments}
          importedLengthKm={importedLengthKm}
          pavementPreview={mapState.pavementPreview}
          pavementStatus={pavementWorkflow.display?.label}
          currentBranch={currentBranch}
          // Chế độ chấm điểm trên bản đồ
          isPickingOnMap={mapState.isPickingOnMap}
          pickedCoords={mapState.pickedCoords}
          detectedDivergeStation={mapState.detectedDivergeStation}
          onRemoveLastPickedCoord={mapState.removeLastPickedCoord}
          onClearAllPickedCoords={mapState.clearAllPickedCoords}
          onFinishPickingCoords={mapState.finishPickingCoords}
          onCancelPickingCoords={mapState.cancelPickingCoords}
        />

        <aside className="grid min-w-0 gap-4">
          <section className="panel alignment-dossier">
            <div className="rg-geo-panel-head"><h2>{isSupervisor && reviewingSubmission ? 'Hồ sơ trình hình học' : 'Hồ sơ tim tuyến'}</h2>
              <span className="alignment-status" data-ready={!!geometryRead.geometry?.isCurrent}>{statusLabel}</span>
            </div>
            <dl className="alignment-overview">
              <div><dt>Số điểm</dt><dd>{currentCoords.length || '—'}</dd></div>
              <div><dt>{geometryRead.geometry ? 'Chiều dài' : 'Dài ước tính'}</dt><dd>{importedLengthKm > 0 ? formatQuantity(importedLengthKm * 1000) + ' m' : '—'}</dd></div>
            </dl>
            {isSupervisor && submitted && <button className={alignmentPrimary} title={draftWorkflow.confirmReason}
              disabled={busy || !!draftWorkflow.confirmReason || !!draftWorkflow.pending || draftWorkflow.conflict}
              onClick={draftWorkflow.openConfirm}>Xác nhận tim tuyến</button>}
            {!isSupervisor && !contentLocked && <>
              <button className={alignmentPrimary} disabled={busy || !!saveBlocker} title={saveBlocker} onClick={handleSubmitAlignment}>Lưu bản nháp</button>
              <button className={alignmentControl} disabled={busy || !!draftWorkflow.pending} onClick={() => setSourceOpen(true)}>Thông tin nguồn</button>
              <button className={alignmentControl} disabled={busy || !!draftWorkflow.pending} onClick={() => { importState.setImportTab('MANUAL'); importState.setIsImportModalOpen(true) }}>Dán GeoJSON</button>
              {currentCoords.length > 0 && !busy && !draftWorkflow.pending && <HoldToConfirm label="Giữ để xóa tuyến" confirmedLabel="Đã xóa tuyến" tone="danger" duration={1000} onConfirm={handleClearMainline}/>}
            </>}
            {!isSupervisor && !geometryRead.geometry && !submitted && !!geometryRead.draftId && alignmentActions}
            {isSupervisor && submitted && alignmentActions}
            {recoveryActions}
            {notices.map(message => <p role="status" key={message}>{message}</p>)}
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
                  className={alignmentPrimary}
                >
                  Lập nháp tim tuyến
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
          </section>
          <section className="panel alignment-set">
            <div className="rg-geo-panel-head"><h2>{viewingPublishedSet ? 'Phân đoạn vận hành đã công bố' : 'Phân đoạn'}</h2>
              {segmentCount !== null && <span className="alignment-status">{segmentCount} đoạn</span>}</div>
            {segmentWorkflow.enabled && <div className="alignment-actions">{segmentActions}</div>}
            {tableRows.length ? <div className="alignment-table-scroll">
              <table className="alignment-table" aria-label="Phân đoạn tuyến">
                <thead><tr><th>Đoạn</th><th>Lý trình (m)</th><th>Bề rộng</th></tr></thead>
                <tbody>{tableRows.map((row,index) => <tr key={row.id}>
                  <th scope="row"><button aria-label={row.code} aria-pressed={segmentsState.selectedSegmentId === row.id} onClick={() => selectSegment(row)}>{index + 1}</button></th>
                  <td>{formatQuantity(row.startKm * 1000)} – {formatQuantity(row.endKm * 1000)}</td>
                  <td>{row.roadWidthM > 0 ? formatQuantity(row.roadWidthM) + ' m' : '—'}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p>{segmentWorkflow.loading || segmentWorkflow.error ? segmentCountMessage : 'Chưa có phân đoạn.'}</p>}
            <button className="btn" disabled={!selectedProjectId} aria-expanded={toolsOpen} onClick={() => setToolsOpen(!toolsOpen)}>{toolsOpen ? 'Thu gọn' : isSupervisor ? 'Chi tiết phân đoạn' : 'Lập bộ phân đoạn'}</button>
          </section>
          {toolsOpen && <SegmentTools
            routeLabel={geometryRead.context?.roadSections.find(r=>r.roadSectionId===geometryRead.roadReference)?.name || 'Chưa có thông tin tên'}
            segmentCount={segmentCount}
            segmentCountMessage={segmentCountMessage}
            stripWidthMeters={stripWidthMeters}
            onSetStripWidthMeters={setStripWidthMeters}
            rightTab={rightTab}
            onSetRightTab={setRightTab}
            segments={rightTab === 'SLABS' ? pavementWorkflow.display?.segments || activeSegments : displayedSegments}
            selectedSegmentId={segmentsState.selectedSegmentId}
            onSelectSegment={selectSegment}
            splitDistance={activeSplitDistance}
            onSetSplitDistance={handleSetSplitDistance}
            splitSortOrder={segmentsState.splitSortOrder}
            onSetSplitSortOrder={segmentsState.setSplitSortOrder}
            onApplyAutoSplit={() => { if (segmentWorkflow.enabled && isMainline) void segmentWorkflow.loadPreview(); else { handleApplyAutoSplit(); markWidthDraft() } }}
            onOpenAddSegmentModal={() => segmentsState.setIsAddSegmentModalOpen(true)}
            onSelectAllRoute={handleSelectAllRoute}
            currentCoords={currentCoords}
            currentKmPoints={currentKmPoints}
            importedLengthKm={activeLengthKm}
            slabLengthM={slabLengthM}
            onSetSlabLengthM={value => { setSlabLengthM(value); markLocalDraft() }}
            slabThicknessCm={slabThicknessCm}
            onSetSlabThicknessCm={value => { setSlabThicknessCm(value); markLocalDraft() }}
            onOpenSplitModal={(seg) => {
              segmentsState.setSplitModalSegment(seg)
              segmentsState.setCustomSplitKm((seg.startKm + seg.endKm) / 2)
            }}
            onEditSegment={(seg) => segmentsState.setEditingSegment({ ...seg })}
            onDeleteSegment={id => { handleDeleteSegment(id); markWidthDraft() }}
            onSnapSegment={id => { handleSnapSegment(id); markWidthDraft() }}
            onUpdateSegmentWidth={(id, width) => { handleUpdateSegmentWidth(id, width); markWidthDraft() }}
            onUpdateAllWidths={width => { handleUpdateAllWidths(width); markWidthDraft() }}
            slabs={segmentsState.slabs}
            showToast={message => showToast(`${message} — bản chỉnh cục bộ, chưa lưu máy chủ.`)}
            branches={branches}
            selectedTargetType={selectedTargetType}
            onSelectTargetType={setSelectedTargetType}
            onOpenAddBranchModal={() => setIsAddBranchModalOpen(true)}
            onDeleteBranch={handleDeleteBranch}
            onClearAllSegments={() => { segmentsState.handleClearAllSegments(); markWidthDraft() }}
            onClearMainline={() => { if (!contentLocked) handleClearMainline() }}
            onOpenImportModal={() => { if (!contentLocked) importState.setIsImportModalOpen(true) }}
            mainlineLengthKm={importedLengthKm}
            alignmentStatus={submitted ? 'SUBMITTED' : alignmentStatus}
            isSupervisor={isSupervisor}
            segmentPlanning={segmentWorkflow.enabled && isMainline && segmentWorkflow.editable}
            draftContentSaved={draftContentSaved && isMainline}
            segmentSetStatus={isMainline ? segmentWorkflow.preview ? 'PREVIEW' : segmentWorkflow.snapshot?.data.status : undefined}
            pavementWorkflow={pavementWorkflow}
            stripWidthHint={stripWidthHint}
            editingDisabled={submitted || (contentLocked && alignmentStatus !== 'CONFIRMED') || pavementWorkflow.busy || draftWorkflow.busy || !!draftWorkflow.pending || draftWorkflow.conflict}
          />}
        </aside>
      </section>
      {selectedProjectId && (
        <details className="panel min-w-0 rounded-xl" onToggle={event => setOperationsMapOpen(event.currentTarget.open)}>
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">Xem tuyến bảo hành và khiếm khuyết</summary>
          {operationsMapOpen && <ProjectMapPreviewCard projectId={urlProjectId || selectedProjectId} />}
        </details>
      )}

      <RouteSystemsRead projectId={selectedProjectId} />
    </div>
  )
}

export default AlignmentSegments


