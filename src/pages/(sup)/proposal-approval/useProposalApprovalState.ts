import { useState, useMemo, useEffect, useCallback, useLayoutEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { useSearchParams } from 'react-router-dom'
import { projectService } from '../../../api/services/projectService'
import { repairWorkflowService, type RepairItem } from '../../../api/services/repairWorkflowService'
import { readProposalPackages, type ProposalRead } from '../../../api/services/proposalReadModel'
import { exportError } from '../../../api/services/projectExportService'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { shortDisplayCodes } from '../../../utils/shortDisplayCodes'
import { proposalModeLabel, proposalStateLabel } from '../../(pm)/repair-proposals/proposalLabels'
import { ItemApprovalStatus, RepairItemDetail } from './types'

const NO_SOURCE = '—'

// Trạng thái hạng mục theo RepairItemState (docs/specs/17_10/02_Business-Workflows/07_NORMAL-Repair-and-Acceptance.md)
function toApprovalStatus({ mode, state }: RepairItem): ItemApprovalStatus {
  if (mode !== 'Normal') return 'NOT_APPLICABLE'
  if (state === 'AwaitingApproval') return 'PENDING'
  if (state === 'Cancelled') return 'REJECTED'
  if (state === 'CorrectionRequired') return 'REQUEST_RECONSIDER'
  if (['ReadyToAssign', 'Assigned', 'InProgress', 'Submitted', 'Reviewed', 'Confirmed'].includes(state)) return 'APPROVED'
  return 'NOT_APPLICABLE'
}

export function useProposalApprovalState(id: string | undefined) {
  const [params] = useSearchParams()
  const requestedProject = params.get('projectId')
  const requestedItem = params.get('itemId')
  const isSupervisorRole = useAuthStore((s) => s.user?.role === 'SUPERVISOR')
  const [read, setRead] = useState<ProposalRead | null>(null)
  const [defectTypes, setDefectTypes] = useState<Record<string, string>>({})
  const [scopes, setScopes] = useState<Array<{ obligationId: string; from: number; to: number; offsetFrom: number; offsetTo: number }>>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [revision, setRevision] = useState(0)
  const approveGuard = useSubmitGuard()
  const queryClient = useQueryClient()
  const mounted = useRef(false)
  const [batchResults, setBatchResults] = useState<{ id: string; label: string; outcome: string; detail?: string }[]>([])
  const [approvalError, setApprovalError] = useState('')
  const [journalRevision, refreshJournal] = useState(0)

  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  // Đọc gói + hạng mục thật từ BE (GET repair-packages, items, road-coverage, defects)
  useEffect(() => {
    const c = new AbortController()
    setRead(null)
    setLoadError('')
    if (!id) return
    setLoading(true)
    ;(async () => {
      const projects = await projectService.fetchProjectCatalog(c.signal)
      const candidates = requestedProject ? projects.filter((p) => p.id === requestedProject) : projects
      if (requestedProject && !candidates.length) throw new Error('Dự án liên kết không thuộc danh mục được phép đọc.')
      const wanted = id.trim().toLowerCase()
      for (const project of candidates) {
        const rows = await readProposalPackages([project], c.signal, false, wanted)
        const hit = rows.find((r) => r.raw.id.toLowerCase() === wanted || r.view.code.toLowerCase() === wanted)
        if (!hit) continue
        if (requestedItem && !hit.items.some(item => item.id === requestedItem)) throw new Error('Không tìm thấy hạng mục từ thông báo.')
        // Supervisor không có quyền đọc /defects (HTTP 403 đã kiểm thật): chỉ PM đọc loại khiếm khuyết, Supervisor hiện '—'
        const [defects, coverage] = await Promise.all([
          useAuthStore.getState().user?.role === 'PROJECT_MANAGER' ? repairWorkflowService.defects(project.id, c.signal) : Promise.resolve([]),
          repairWorkflowService.coverage(project.id, c.signal)
        ])
        if (c.signal.aborted) return
        setDefectTypes(Object.fromEntries(defects.map((d) => [d.id, d.defectTypeCode || ''])))
        setScopes(coverage.scopes)
        setRead(hit)
        return
      }
      throw new Error('Không tìm thấy gói sửa chữa này trong các dự án được phép đọc.')
    })()
      .catch((e) => {
        if (!c.signal.aborted) setLoadError(exportError(e))
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false)
      })
    return () => c.abort()
  }, [id, requestedProject, requestedItem, revision])

  const rawItems: RepairItem[] = read?.items.filter(item => !requestedItem || item.id === requestedItem) ?? []
  const items = useMemo<RepairItemDetail[]>(
    () => {
      const itemCodes = shortDisplayCodes(rawItems.map(item => item.id), 'ITEM')
      const defectCodes = shortDisplayCodes(rawItems.map(item => item.defectId), 'DEF')
      return rawItems.map((it) => {
        const itemScopes = scopes.filter((s) => s.obligationId === it.obligationId)
        let pending: ReturnType<typeof repairWorkflowService.pending> = null
        if (isSupervisorRole && it.mode === 'Normal' && read) {
          try {
            pending = repairWorkflowService.pending(read.view.route_id, read.raw.id, it.id, 'approve')
          } catch {
            // The approval action surfaces journal errors and does not submit a new command.
          }
        }
        return {
          approvalReadback: Boolean(pending?.received),
          id: it.id,
          item_code: itemCodes.get(it.id) ?? it.id,
          defect_code: defectCodes.get(it.defectId) ?? it.defectId,
          chainage: itemScopes.map(sc => `${sc.from}–${sc.to} m`).join('; ') || NO_SOURCE,
          lane_info: itemScopes.map(sc => `Lệch ${sc.offsetFrom}–${sc.offsetTo} m`).join('; ') || NO_SOURCE,
          defect_title: defectTypes[it.defectId] || NO_SOURCE,
          defect_measurements: NO_SOURCE,
          solution_title: proposalModeLabel(it.mode),
          solution_standard: NO_SOURCE,
          volume_display: NO_SOURCE,
          volume_sub: NO_SOURCE,
          area_m2: Number.NaN,
          status: toApprovalStatus(it),
          status_label: proposalStateLabel(it.state),
          assigned_crew: '',
          image_url: '',
          ortho_code: NO_SOURCE,
          gps_coords: NO_SOURCE,
          resolution: NO_SOURCE
        }
      })
    },
    [rawItems, scopes, defectTypes, read, isSupervisorRole, journalRevision]
  )

  // Package Data State (chỉ dữ liệu BE; thiếu nguồn thì hiện "—")
  const packageCode = read?.view.code || read?.raw.id || ''
  const packageName = read?.view.title || NO_SOURCE
  const routeDisplay = read?.view.route_name || NO_SOURCE
  const chainageDisplay = read?.view.chainage_display || NO_SOURCE
  const createdByName = read?.view.created_by_name || NO_SOURCE
  const createdAt = read?.view.created_at || NO_SOURCE
  const packageStatus = read?.view.status || ''
  const packageStatusLabel = read?.view.status_label || ''
  const activeProjectId = read?.view.route_id || ''
  const activePackageId = read?.raw.id || ''

  // Filter State
  const [filterTab, setFilterTab] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REQUEST_EVIDENCE' | 'REJECTED'>(
    'ALL'
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 5

  // Lightbox Modal for Defect Photo
  const [viewingPhotoItem, setViewingPhotoItem] = useState<RepairItemDetail | null>(null)

  // Batch Approve Modal
  const [isBatchApproveConfirmOpen, setIsBatchApproveConfirmOpen] = useState(false)

  // Toast feedback
  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])
  const setToastMessage = useCallback((msg: string | null) => {
    if (msg) useToastStore.getState().success(msg)
    else useToastStore.getState().dismiss()
  }, [])

  // Derived Statistics
  const stats = useMemo(() => {
    const total = items.length
    const approved = items.filter((i) => i.status === 'APPROVED').length
    const evidence = items.filter((i) => i.status === 'REQUEST_EVIDENCE').length
    const reconsider = items.filter((i) => i.status === 'REQUEST_RECONSIDER').length
    const rejected = items.filter((i) => i.status === 'REJECTED').length
    const pending = items.filter((i) => i.status === 'PENDING').length

    const approvedArea = items
      .filter((i) => i.status === 'APPROVED')
      .reduce((sum, item) => sum + item.area_m2, 0)
    const totalProposedArea = items.reduce((sum, item) => sum + item.area_m2, 0)
    const applicable = total - items.filter(item => item.status === 'NOT_APPLICABLE').length
    const percent = applicable > 0 ? Math.round((approved / applicable) * 1000) / 10 : 0

    return {
      total,
      applicable,
      approved,
      evidence,
      reconsider,
      rejected,
      pending,
      percent,
      approvedArea: Math.round(approvedArea * 10) / 10,
      totalProposedArea: Math.round(totalProposedArea * 10) / 10
    }
  }, [items])

  // Filtering & Pagination
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterTab === 'APPROVED' && item.status !== 'APPROVED') return false
      if (filterTab === 'PENDING' && item.status !== 'PENDING') return false
      if (filterTab === 'REQUEST_EVIDENCE' && item.status !== 'REQUEST_EVIDENCE' && item.status !== 'REQUEST_RECONSIDER')
        return false
      if (filterTab === 'REJECTED' && item.status !== 'REJECTED') return false

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase()
        const matchCode = item.item_code.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)
        const matchDefect = item.defect_code.toLowerCase().includes(q) || rawItems.some(raw => raw.id === item.id && raw.defectId.toLowerCase().includes(q))
        const matchChainage = item.chainage.toLowerCase().includes(q)
        const matchTitle = item.defect_title.toLowerCase().includes(q)
        const matchSol = item.solution_title.toLowerCase().includes(q)
        return matchCode || matchDefect || matchChainage || matchTitle || matchSol
      }

      return true
    })
  }, [items, rawItems, filterTab, searchTerm])

  const totalPages = Math.ceil(filteredItems.length / pageSize) || 1
  const displayedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredItems.slice(start, start + pageSize)
  }, [filteredItems, currentPage, pageSize])

  // Phê duyệt hạng mục Normal: POST .../items/{id}/approve qua repairWorkflowService.decide (Idempotency-Key + If-Match), rồi GET đối chiếu
  const approveOne = async (itemId: string, reasonInput: string) => {
    if (!isSupervisorRole || !activeProjectId || !activePackageId) throw new Error('Chưa đọc được gói sửa chữa từ máy chủ.')
    const held = repairWorkflowService.pending(activeProjectId, activePackageId, itemId, 'approve')
    const { authEpoch, user } = useAuthStore.getState()
    const row = await repairWorkflowService.decide(activeProjectId, activePackageId, itemId, 'approve', held?.body.reason || reasonInput)
    if (useAuthStore.getState().authEpoch === authEpoch) {
      invalidateRepairWorkflow(queryClient, authEpoch, user?.id, user?.role, activeProjectId)
    }
    return row
  }

  const [pendingApproveItemId, setPendingApproveItemId] = useState<string | null>(null)

  const executeQuickApproveItem = async (itemId: string, reasonInput: string) => {
    if (!isSupervisorRole) return showToast('Chỉ Giám sát được phê duyệt hạng mục.')
    if (!reasonInput.trim()) return showToast('Cần nhập lý do để phê duyệt.')
    if (!approveGuard.acquire()) return
    setApprovalError('')
    try {
      await approveOne(itemId, reasonInput)
      if (!mounted.current) return
      setPendingApproveItemId(null)
      showToast('Đã phê duyệt và đối chiếu hạng mục sửa chữa.')
      setRevision((n) => n + 1)
    } catch (e) {
      if (mounted.current) {
        setApprovalError(exportError(e))
        refreshJournal(n => n + 1)
      }
    } finally {
      approveGuard.release()
    }
  }

  const handleQuickApproveItem = async (itemId: string) => {
    if (!isSupervisorRole) return showToast('Chỉ Giám sát được phê duyệt hạng mục.')
    setApprovalError('')
    try {
      const held = repairWorkflowService.pending(activeProjectId, activePackageId, itemId, 'approve')
      if (held?.body.reason) {
        await executeQuickApproveItem(itemId, held.body.reason)
        return
      }
      if (rawItems.some(item => item.id === itemId && item.mode === 'Normal' && item.state === 'AwaitingApproval')) {
        setPendingApproveItemId(itemId)
      }
    } catch (e) {
      setApprovalError(exportError(e))
    }
  }

  // Chưa có endpoint BE cho yêu cầu bổ sung/xem lại/từ chối từ màn này: không giả vờ lưu
  const batchTargets = rawItems.filter(it => it.mode === 'Normal' && it.state === 'AwaitingApproval' &&
    !batchResults.some(result => result.id === it.id && result.outcome === 'Bị từ chối'))

  const handleBatchApproveAll = async (reasonInput: string) => {
    if (!isSupervisorRole) return showToast('Chỉ Giám sát được phê duyệt hạng mục.')
    const targets = batchTargets
    if (!targets.length) return showToast('Không có hạng mục Normal nào đang chờ duyệt.')
    const reason = reasonInput.trim()
    if (!reason) return showToast('Cần nhập lý do để phê duyệt.')
    if (!approveGuard.acquire()) return
    const epoch = useAuthStore.getState().authEpoch
    const isCurrent = () => mounted.current && useAuthStore.getState().authEpoch === epoch
    const results: typeof batchResults = targets.map(it => ({
      id: it.id, label: items.find(item => item.id === it.id)?.item_code || it.id, outcome: 'Chưa thực hiện',
    }))
    const confirmed = new Map<string, RepairItem>()
    try {
      for (const [index, it] of targets.entries()) {
        if (!isCurrent()) return
        try {
          const row = await approveOne(it.id, reason)
          confirmed.set(it.id, row)
          results[index] = { ...results[index], outcome: 'Đã phê duyệt' }
        } catch (e) {
          if (!isCurrent()) return
          const held = repairWorkflowService.pending(activeProjectId, activePackageId, it.id, 'approve')
          const detail = exportError(e)
          const rejected = /^HTTP (400|401|403|404|412|422)\b/.test(detail)
          results[index] = { ...results[index], outcome: held && (held.received || !rejected)
            ? 'Chưa xác định kết quả' : 'Bị từ chối', detail }
          break
        }
      }
    } finally {
      approveGuard.release()
      if (isCurrent()) {
        setBatchResults(previous => [
          ...previous.filter(result => !results.some(next => next.id === result.id)),
          ...results,
        ])
        if (confirmed.size) setRead(previous => previous && ({
          ...previous, items: previous.items.map(item => confirmed.get(item.id) ?? item),
        }))
        refreshJournal(n => n + 1)
      }
    }
  }

  return {
    loading,
    loadError,
    approvalError,
    packageCode,
    packageName,
    routeDisplay,
    chainageDisplay,
    createdByName,
    createdAt,
    packageStatus,
    packageStatusLabel,
    rawItems,
    items,
    stats,
    filterTab,
    setFilterTab,
    searchTerm,
    setSearchTerm,
    currentPage,
    setCurrentPage,
    totalPages,
    filteredItems,
    displayedItems,
    viewingPhotoItem,
    setViewingPhotoItem,
    isBatchApproveConfirmOpen,
    setIsBatchApproveConfirmOpen,
    pendingApproveItemId,
    setPendingApproveItemId,
    toastMessage: null as string | null,
    setToastMessage,
    showToast,
    handleQuickApproveItem,
    executeQuickApproveItem,
    handleBatchApproveAll,
    batchResults,
    batchPendingCount: batchTargets.length,
    activeProjectId,
    activePackageId
  }
}
