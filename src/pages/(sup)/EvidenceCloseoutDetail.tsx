import { useToastStore } from '../../store/toastStore'
import { projectExportService } from '../../api/services/projectExportService'
import React, { useState, useMemo, useEffect, useCallback, useLayoutEffect, useRef } from 'react'
import { useRecordProject } from '../../components/layout/OfficeProject'
import { useQueryClient } from '@tanstack/react-query'
import { useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { RepairTrackType, ItemReviewStatus, CaseItem } from './evidence-closeout/types'
import { CloseoutHeader } from './evidence-closeout/CloseoutHeader'
import { ComparisonViewer } from './evidence-closeout/ComparisonViewer'
import { TechnicalCriteriaCard } from './evidence-closeout/TechnicalCriteriaCard'
import { CloseoutModals } from './evidence-closeout/CloseoutModals'
import { DefectClosurePanel } from './evidence-closeout/DefectClosurePanel'
import { SubmissionHistoryPanel } from './evidence-closeout/SubmissionHistoryPanel'
import { acceptanceService, AcceptancePackage, AcceptanceStaleError, AcceptanceStepError, type CloseoutItemsRead } from '../../api/services/acceptanceService'
import { invalidateRepairWorkflow } from '../../api/services/repairQueryInvalidation'
import type { OfflineReviewInput } from '../../api/services/acceptanceService'
import { ReviewModalVariant } from './evidence-closeout/DeclareConstructionModal'
import { beErrorText } from './evidence-closeout/acceptanceLabels'
import { ConflictRecoveryBanner, EmptyState, ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { useRouteBreadcrumb } from '../../components/layout/BreadcrumbContext'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'

export type { RepairTrackType, ItemReviewStatus, CaseItem }

export const EvidenceCloseoutDetail: React.FC = () => {
  const { id, batchId } = useParams<{ id?: string; batchId?: string }>()
  const [params] = useSearchParams()
  const requestedItem = params.get('itemId')
  const requestedProject = params.get('projectId')
  const requestedTask = params.get('taskId')
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const packageId = batchId || id || ''
  const scope = JSON.stringify([authEpoch, user?.id, user?.role, packageId, requestedProject, requestedItem, requestedTask])
  return <CloseoutDetail key={scope} packageId={packageId} requestedProject={requestedProject} requestedItem={requestedItem} requestedTask={requestedTask} />
}

class CloseoutReadSuperseded extends Error {}

const CloseoutDetail: React.FC<{ packageId: string; requestedProject: string | null; requestedItem: string | null; requestedTask: string | null }> = ({
  packageId, requestedProject, requestedItem, requestedTask,
}) => {
  const navigate = useNavigate()
  const { state: locationState } = useLocation()
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const mounted = useRef(false)
  const readSequence = useRef(0)
  const pendingRead = useRef<AbortController | null>(null)
  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; readSequence.current++; pendingRead.current?.abort() }
  }, [])
  const isCurrentSession = useCallback(() => {
    const state = useAuthStore.getState()
    return mounted.current && state.authEpoch === authEpoch && state.user?.id === user?.id && state.user?.role === user?.role
  }, [authEpoch, user?.id, user?.role])

  // Thẩm quyền xác thực trực tiếp từ phiên đăng nhập (KHÔNG dùng widget switcher đổi role giả lập)
  const isSupervisorView = user?.role === RoleCode.SUPERVISOR
  const isPMView = user?.role === RoleCode.PROJECT_MANAGER
  const basePath = isSupervisorView ? '/sup' : '/pm'

  // Package & Items State được đồng bộ từ Async Mock API Service (Zero localStorage)
  const [currentPackage, setCurrentPackage] = useState<AcceptancePackage | null>(null)
  useRecordProject(currentPackage?.project_id)
  const [{ items: caseItems, lineageSources }, setCloseoutRead] = useState<CloseoutItemsRead>({ items: [], lineageSources: new Map() })
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const writeGuard = useSubmitGuard()
  const [selectedItemId, setSelectedItemId] = useState<string>('')

  // Tải dữ liệu thật từ BE (gói + hạng mục + bản nộp hiện hành). keepSelection: giữ hạng mục đang xem sau khi ghi.
  const [reloadTick, setReloadTick] = useState(0)
  const reload = useCallback(async (keepSelection: boolean, externalSignal?: AbortSignal): Promise<CaseItem[]> => {
    const sequence = ++readSequence.current
    pendingRead.current?.abort()
    const controller = new AbortController()
    pendingRead.current = controller
    const onExternalAbort = () => controller.abort()
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true })
    const signal = controller.signal
    const assertCurrent = () => {
      if (signal.aborted || !isCurrentSession() || sequence !== readSequence.current) throw new CloseoutReadSuperseded()
    }
    const preserveReadError = (error: unknown): never => {
      assertCurrent()
      throw error
    }
    try {
      assertCurrent()
      const detail = await acceptanceService.getAcceptancePackageById(packageId, requestedProject || undefined, assertCurrent, signal)
        .catch(preserveReadError)
      assertCurrent()
      const pkg = detail?.pkg ?? null
      if (!pkg) throw new Error('Không tìm thấy hồ sơ nghiệm thu trong phạm vi dự án được chọn.')
      if (requestedProject && pkg.project_id !== requestedProject) throw new Error('Hồ sơ nghiệm thu không thuộc dự án được chọn.')
      if (requestedItem) {
        const requested = detail?.items.find(item => item.id === requestedItem)
        if (!requested) throw new Error('Không tìm thấy hạng mục trong gói sửa chữa.')
        if (!['Submitted','Reviewed','CorrectionRequired','Confirmed'].includes(requested.state || '')) throw new Error('Hạng mục chưa đủ điều kiện nghiệm thu. Chờ Crew nộp kết quả sửa chữa.')
      }
      const read = detail ? await acceptanceService.getCloseoutItems(detail, assertCurrent, signal).catch(preserveReadError)
        : { items: [], lineageSources: new Map() }
      const { items } = read
      assertCurrent()
      if (requestedItem && !items.some(item => item.id === requestedItem)) throw new Error('Không tìm thấy hạng mục nghiệm thu trong gói sửa chữa.')
      if (requestedTask && !items.some(item => item.task_id === requestedTask && (!requestedItem || item.id === requestedItem))) throw new Error('Nhiệm vụ không khớp liên kết hạng mục nghiệm thu hiện hành.')
      const statusInfo = await acceptanceService.getCaseCloseoutStatus(packageId)
      assertCurrent()
      setCurrentPackage(pkg)
      if (pkg && keepSelection) {
        queryClient.setQueriesData<AcceptancePackage[]>({ queryKey: ['acceptance-packages', authEpoch, user?.id, user?.role] }, rows =>
          rows?.map(row => row.id === pkg.id && row.project_id === pkg.project_id ? { ...pkg, title: row.title } : row),
        )
      }
      setCloseoutRead(read)
      setIsCaseClosed(statusInfo.isCaseClosed)
      const matchedRequested = (requestedItem && items.find((it) => it.id === requestedItem)?.id)
        || (requestedTask && items.find((it) => it.task_id === requestedTask)?.id)
        || items[0]?.id
        || ''
      setSelectedItemId((prev) => (keepSelection && items.some((it) => it.id === prev) ? prev : matchedRequested))
      return items
    } finally {
      externalSignal?.removeEventListener('abort', onExternalAbort)
    }
  }, [packageId, requestedItem, requestedProject, requestedTask, isCurrentSession, queryClient, authEpoch, user?.id, user?.role])

  useEffect(() => {
    const controller = new AbortController()
    let isMounted = true
    setIsLoading(true)
    setLoadError(null)
    reload(false, controller.signal)
      .catch((err) => {
        if (!controller.signal.aborted && isMounted && isCurrentSession() && !(err instanceof CloseoutReadSuperseded)) {
          setLoadError(beErrorText(err))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && isMounted && isCurrentSession()) setIsLoading(false)
      })
    return () => {
      isMounted = false
      controller.abort()
    }
  }, [reload, reloadTick, isCurrentSession])

  const currentItem = useMemo(() => {
    if (!caseItems.length) return null
    return caseItems.find((it) => it.id === selectedItemId) || caseItems[0]
  }, [caseItems, selectedItemId])

  const acceptanceListSearch =
    typeof locationState?.acceptanceListSearch === 'string' ? locationState.acceptanceListSearch : ''
  const closeoutBreadcrumbLabel = currentPackage
    ? currentPackage.code && currentPackage.title && !currentPackage.title.toLowerCase().includes(currentPackage.code.toLowerCase())
      ? `${currentPackage.code} · ${currentPackage.title}`
      : currentPackage.code || currentPackage.title || undefined
    : !isLoading && loadError
      ? 'Không tìm thấy hồ sơ'
      : undefined
  useRouteBreadcrumb({
    currentLabel: closeoutBreadcrumbLabel,
    parentOverride: acceptanceListSearch
      ? { href: `${basePath}/acceptance${acceptanceListSearch}` }
      : undefined,
  })

  // View mode comparison: Side-by-side vs Slider
  const [viewMode, setViewMode] = useState<'side' | 'slider'>('side')
  const [sliderPosition, setSliderPosition] = useState<number>(50)

  // Modals state
  const [isReworkModalOpen, setIsReworkModalOpen] = useState(false)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [isDeclareModalOpen, setIsDeclareModalOpen] = useState(false)

  // Form yêu cầu bổ sung (PM review SUPPLEMENT): mặc định trống, không tích sẵn lỗi hay chỉ đạo mẫu
  const [reworkNotes, setReworkNotes] = useState('')
  const [reworkChecklist, setReworkChecklist] = useState({
    bond_coat: false,
    flatness_3m: false,
    temperature_slip: false,
    compaction_k98: false,
    other_defect: false
  })
  const [otherDefectText, setOtherDefectText] = useState('')
  const resetReworkForm = () => {
    setReworkNotes('')
    setReworkChecklist({ bond_coat: false, flatness_3m: false, temperature_slip: false, compaction_k98: false, other_defect: false })
    setOtherDefectText('')
  }

  // Export Form State
  const [exportFormat, setExportFormat] = useState<'PDF_A' | 'ZIP_PACKAGE'>('PDF_A')
  const [includeDroneRawTiff, setIncludeDroneRawTiff] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  // Status Success feedback
  const [isCaseClosed, setIsCaseClosed] = useState(false)
  const show = useToastStore(state => state.show)
  const [busy, setBusy] = useState(false)
  const [modalError, setModalError] = useState('')
  const [reviewVariant, setReviewVariant] = useState<ReviewModalVariant>('normal')
  // Thông báo cần đối soát bền vững (ghi thành công một phần / đã đổi dữ liệu)
  const [reconcileNote, setReconcileNote] = useState('')

  const showToast = (msg: string) => { if (isCurrentSession()) show('info', msg, 'amber') }

  // Composite Case Status Calculation
  const acceptedCount = useMemo(() => {
    return caseItems.filter((i) => i.status === 'ACCEPTED').length
  }, [caseItems])

  const allItemsAccepted = caseItems.length > 0 && acceptedCount === caseItems.filter((i) => i.status !== 'CANCELLED').length

  // Đọc lại từ BE; trả hạng mục vừa thao tác để so sánh với trạng thái BE đã lưu.
  const refreshAfterWrite = async (item: CaseItem): Promise<CaseItem | undefined> => {
    const projectId = currentPackage?.project_id
    if (projectId && useAuthStore.getState().authEpoch === authEpoch) {
      invalidateRepairWorkflow(queryClient, authEpoch, user?.id, user?.role, projectId, item.task_id)
    }
    const items = await reload(true)
    return items.find((it) => it.id === item.id)
  }
  const expectOf = (it: CaseItem) => ({ submissionId: it.submission_id, version: it.item_version })

  // Lỗi chung của thao tác ghi: stale -> tải lại; còn lại -> hiện đúng status/code/mã đối chiếu (không chỉ "Repair request failed")
  const onWriteError = async (err: unknown, prefix: string) => {
    if (!isCurrentSession() || err instanceof CloseoutReadSuperseded) return
    const message = err instanceof AcceptanceStaleError || err instanceof AcceptanceStepError ? err.message : beErrorText(err)
    setModalError(`${prefix}: ${message}`)
    if (err instanceof AcceptanceStepError || err instanceof AcceptanceStaleError) setReconcileNote(`${prefix}: ${message}`)
    try { await reload(true) } catch (e) {
      if (!isCurrentSession() || e instanceof CloseoutReadSuperseded) return
      setReconcileNote(`Không tải lại được trạng thái từ BE: ${beErrorText(e)}`)
    }
    showToast(`${prefix}. Kiểm tra trạng thái hồ sơ trước khi thử lại.`)
  }

  // PM yêu cầu bổ sung hồ sơ = review SUPPLEMENT (khác yêu cầu sửa lại/hiệu chỉnh)
  const handleSubmitRework = async () => {
    if (!currentItem) return
    if (reworkChecklist.other_defect && !otherDefectText.trim()) return
    if (!writeGuard.acquire()) return
    setBusy(true); setModalError('')
    const selectedIssues: string[] = []
    if (reworkChecklist.bond_coat) selectedIssues.push('Mép nối thảm nhựa chưa được tưới đủ nhũ tương dính bám')
    if (reworkChecklist.flatness_3m) selectedIssues.push('Độ bằng phẳng thước 3m vượt quá dung sai (> 3mm)')
    if (reworkChecklist.temperature_slip) selectedIssues.push('Thiếu phiếu cân và biên bản đo nhiệt độ thảm')
    if (reworkChecklist.compaction_k98) selectedIssues.push('Độ chặt lu lèn móng K98 chưa đạt chứng chỉ kiểm định')
    if (reworkChecklist.other_defect && otherDefectText.trim()) selectedIssues.push(otherDefectText.trim())
    const note = reworkNotes.trim()
    const combinedReason = `${selectedIssues.join('; ')}${selectedIssues.length && note ? '. Ghi chú: ' : ''}${note}`.slice(0, 2000)
    try {
      await acceptanceService.pmSupplementReview(currentItem.id, combinedReason, expectOf(currentItem))
      const fresh = await refreshAfterWrite(currentItem)
      setIsReworkModalOpen(false)
      resetReworkForm()
      setReconcileNote('')
      showToast(
        fresh?.pending_step === 'SUPPLEMENT'
          ? 'Đã yêu cầu đội hiện trường bổ sung hồ sơ.'
          : 'Đã gửi yêu cầu bổ sung. Tải lại để đối chiếu kết quả.'
      )
    } catch (err) {
      await onWriteError(err, 'Không gửi được yêu cầu bổ sung')
    } finally { writeGuard.release(); setBusy(false) }
  }

  // Giám sát xác nhận cuối (Normal): mở hộp thoại xác nhận có lý do, chỉ chạy khi BE đang ở Reviewed
  const handleAcceptItem = () => {
    if (!currentItem) return
    setModalError(''); setReviewVariant('supervisor-final'); setIsDeclareModalOpen(true)
  }

  const handlePMCloseFastTrack = () => {
    if (!currentItem) return
    setModalError(''); setReviewVariant(currentItem.be_state === 'Reviewed' ? 'fast-track' : 'fast-track-review'); setIsDeclareModalOpen(true)
  }

  const handlePMSubmitToSupervisor = () => {
    setModalError(''); setReviewVariant('normal'); setIsDeclareModalOpen(true)
  }

  // Xác nhận trong hộp thoại: gọi đúng thao tác theo vai trò/nhánh, đọc lại BE rồi mới báo kết quả
  const handleConfirmDeclaration = async (notes: string, offline?: OfflineReviewInput) => {
    if (!currentItem) return
    if (!writeGuard.acquire()) return
    setBusy(true); setModalError('')
    const expect = expectOf(currentItem)
    try {
      if (reviewVariant === 'supervisor-final') {
        await acceptanceService.supervisorFinalConfirm(currentItem.id, notes, expect)
        const fresh = await refreshAfterWrite(currentItem)
        setIsDeclareModalOpen(false); setReconcileNote('')
        showToast(fresh?.be_state === 'Confirmed' ? 'Giám sát đã xác nhận nghiệm thu.' : 'Đã gửi xác nhận. Tải lại để đối chiếu kết quả.')
      } else if (reviewVariant === 'fast-track') {
        await acceptanceService.closeFastTrackItem(currentItem.id, notes, expect)
        const fresh = await refreshAfterWrite(currentItem)
        setIsDeclareModalOpen(false); setReconcileNote('')
        showToast(fresh?.be_state === 'Confirmed' ? 'Đã nghiệm thu hạng mục xử lý nhanh.' : 'Đã gửi yêu cầu nghiệm thu. Tải lại để đối chiếu kết quả.')
      } else {
        await acceptanceService.pmAcceptReview(currentItem.id, notes, expect, offline)
        const fresh = await refreshAfterWrite(currentItem)
        setIsDeclareModalOpen(false); setReconcileNote('')
        showToast(fresh?.be_state === 'Reviewed' ? (reviewVariant === 'fast-track-review' ? 'PM đã chấp nhận hồ sơ. Có thể xác nhận hoàn thành Fast Track.' : 'PM đã chấp nhận hồ sơ. Đang chờ Giám sát xác nhận.') : 'Đã gửi đánh giá. Tải lại để đối chiếu kết quả.')
      }
    } catch (err) {
      await onWriteError(err, reviewVariant === 'supervisor-final' ? 'Không xác nhận được nghiệm thu' : reviewVariant === 'fast-track' ? 'Không đóng được Fast Track' : 'Không chấp nhận được hồ sơ')
    } finally { writeGuard.release(); setBusy(false) }
  }

  // Xuất hồ sơ nghiệm thu theo hạng mục: POST /projects/{p}/exports {kind:DOSSIER, repairItemIds:[item]} → poll SUCCEEDED → tải nội dung (BE bản mới).
  const handleTriggerExport = async () => {
    const projectId = currentPackage?.project_id
    if (!currentItem || !projectId) { showToast('Chưa xác định hạng mục/dự án để xuất hồ sơ.'); return }
    if (!writeGuard.acquire()) return
    setIsExporting(true)
    try {
      const format = exportFormat === 'PDF_A' ? 'PDF' : 'ZIP'
      const created = await projectExportService.create(projectId, { kind: 'DOSSIER', format, includeOriginalFiles: format === 'ZIP' && includeDroneRawTiff, repairItemIds: [currentItem.id] })
      let job = created
      for (let i = 0; i < 60 && !['SUCCEEDED', 'FAILED'].includes(job.status); i++) { await new Promise((r) => setTimeout(r, 2000)); job = await projectExportService.detail(projectId, created.id) }
      if (job.status === 'FAILED') throw new Error(`Máy chủ không tạo được hồ sơ xuất (${job.errorCode || 'FAILED'}).`)
      if (job.status !== 'SUCCEEDED') throw new Error('Hồ sơ xuất chưa hoàn tất sau 120 giây; xem lại ở mục "Hồ sơ xuất" của Phân tích rủi ro.')
      const file = await projectExportService.content(projectId, created.id)
      const url = URL.createObjectURL(file.blob)
      const a = document.createElement('a'); a.href = url; a.download = file.fileName; document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 10000)
      setIsExportModalOpen(false)
      showToast(`Đã tạo và tải hồ sơ nghiệm thu (${format})${job.completeness === 'PARTIAL' ? ' · dữ liệu chưa đầy đủ' : ''}.`)
    } catch (err: any) {
      showToast('Chưa tải được hồ sơ nghiệm thu. Kiểm tra kết quả xuất hồ sơ.')
    } finally { setIsExporting(false); writeGuard.release() }
  }

  if (loadError) {
    return (
      <div className="flex items-center justify-center min-h-[360px]">
        <ErrorState
          title="Không tải được hồ sơ nghiệm thu"
          message={loadError}
          onRetry={() => setReloadTick(tick => tick + 1)}
        />
      </div>
    )
  }
  if (!isLoading && !currentItem) {
    return (
      <div className="flex items-center justify-center min-h-[360px]">
        <EmptyState
          title="Không có hạng mục nghiệm thu"
          description="Không có hạng mục nghiệm thu trong CSDL cho gói này. Chọn một hạng mục từ danh sách hoặc kiểm tra quyền truy cập dự án."
        />
      </div>
    )
  }
  if (isLoading || !currentItem) {
    return <SkeletonLayout variant="detail" />
  }

  return (
    <div className="space-y-5 pb-16">
      {acceptanceService.hasPendingCloseout(currentItem.id) && (
        <ConflictRecoveryBanner
          title="Lệnh nghiệm thu đang chờ đối soát"
          message="Hệ thống đang giữ khóa bảo vệ để tránh gửi trùng lệnh nghiệm thu."
          reloadLabel="Đối soát lệnh"
          reloading={busy}
          onReload={async () => {
            if (!writeGuard.acquire()) return
            setBusy(true)
            try {
              await acceptanceService.resumeCloseout(currentItem.id)
              await refreshAfterWrite(currentItem)
              showToast('Đã đối soát lệnh nghiệm thu.')
            } catch (error) {
              await onWriteError(error, 'Chưa đối soát được lệnh nghiệm thu')
            } finally {
              writeGuard.release()
              setBusy(false)
            }
          }}
        />
      )}
      {reconcileNote && (
        <div data-testid="reconcile-note">
          <ConflictRecoveryBanner
            title="Cần đọc lại trạng thái nghiệm thu"
            message={reconcileNote}
            reloadLabel="Tải lại để đối soát"
            reloading={busy}
            onReload={async () => {
              setBusy(true)
              try {
                await reload(true)
                setReconcileNote('')
              } catch (e) {
                setReconcileNote(`Không tải lại được từ BE: ${beErrorText(e)}`)
              } finally {
                setBusy(false)
              }
            }}
          />
        </div>
      )}

      {/* Header, Identity & Case Selector */}
      <CloseoutHeader
        currentPackage={currentPackage}
        currentItem={currentItem}
        caseItems={caseItems}
        selectedItemId={selectedItemId}
        setSelectedItemId={setSelectedItemId}
        isSupervisorView={isSupervisorView}
        isPMView={isPMView}
        basePath={basePath}
        isCaseClosed={isCaseClosed}
        allItemsAccepted={allItemsAccepted}
        acceptedCount={acceptedCount}
        busy={busy}
        onOpenExportModal={() => setIsExportModalOpen(true)}
        onOpenReworkModal={() => { setModalError(''); setIsReworkModalOpen(true) }}
        onAcceptItem={handleAcceptItem}
        onPMCloseFastTrack={handlePMCloseFastTrack}
        onPMSubmitToSupervisor={handlePMSubmitToSupervisor}
        onNavigateHome={() => navigate(`${basePath}/dashboard`)}
        onNavigateProposals={() => navigate({
          pathname: `${basePath}/acceptance`,
          search: typeof locationState?.acceptanceListSearch === 'string' ? locationState.acceptanceListSearch : '',
        })}
      />

      {/* Before / After Inspection Viewer */}
      <ComparisonViewer
        currentItem={currentItem}
        viewMode={viewMode}
        setViewMode={setViewMode}
        sliderPosition={sliderPosition}
        setSliderPosition={setSliderPosition}
        isPMView={isPMView}
      />

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          {!loadError && currentPackage?.project_id && currentItem.package_id === currentPackage.id && (
            <SubmissionHistoryPanel key={currentItem.id} projectId={currentPackage.project_id} packageId={currentPackage.id} itemId={currentItem.id} source={lineageSources.get(currentItem.id)} reloadKey={[currentItem.status, currentItem.submission_id || '', currentItem.item_version || ''].join(':')} />
          )}
        </div>
        <aside aria-label="Tiêu chí và kết quả nghiệm thu" className="min-w-0 space-y-4 empty:hidden">
          <TechnicalCriteriaCard
            currentItem={currentItem}
            isSupervisorView={isSupervisorView}
            onAcceptItem={handleAcceptItem}
          />
          {isSupervisorView && !loadError && currentPackage?.project_id && currentItem.package_id === currentPackage.id && (
            <DefectClosurePanel
              key={`${authEpoch}:${currentPackage.project_id}:${currentPackage.id}:${currentItem.id}:${currentItem.status}`}
              projectId={currentPackage.project_id}
              packageId={currentPackage.id}
              itemId={currentItem.id}
            />
          )}
        </aside>
      </div>
      {/* Modals */}
      <CloseoutModals
        currentItem={currentItem}
        caseItems={caseItems}
        isReworkModalOpen={isReworkModalOpen}
        setIsReworkModalOpen={setIsReworkModalOpen}
        reworkChecklist={reworkChecklist}
        setReworkChecklist={setReworkChecklist}
        otherDefectText={otherDefectText}
        setOtherDefectText={setOtherDefectText}
        reworkNotes={reworkNotes}
        setReworkNotes={setReworkNotes}
        handleSubmitRework={handleSubmitRework}
        isExportModalOpen={isExportModalOpen}
        setIsExportModalOpen={setIsExportModalOpen}
        exportFormat={exportFormat}
        setExportFormat={setExportFormat}
        includeDroneRawTiff={includeDroneRawTiff}
        setIncludeDroneRawTiff={setIncludeDroneRawTiff}
        isExporting={isExporting}
        handleTriggerExport={handleTriggerExport}
        currentPackage={currentPackage}
        isDeclareModalOpen={isDeclareModalOpen}
        setIsDeclareModalOpen={(open) => { if (!busy) setIsDeclareModalOpen(open) }}
        onConfirmDeclaration={handleConfirmDeclaration}
        reviewVariant={reviewVariant}
        busy={busy}
        modalError={modalError}
      />
    </div>
  )
}
export default EvidenceCloseoutDetail
