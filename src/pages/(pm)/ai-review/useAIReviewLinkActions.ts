import React, { useState, useRef } from 'react'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { TriageCase } from './types'
import { triageService, getCaseSessionKey, type ReportLinkSelection } from '../../../api/services/triageService'

export interface UseAIReviewLinkActionsProps {
  cases: TriageCase[]
  setCases: React.Dispatch<React.SetStateAction<TriageCase[]>>
  selectedCaseId: string
  listScope: string
  applyCaseReadback: (value: TriageCase) => void
  onReportsLinked: (master: TriageCase) => void
  showToast: (msg: string) => void
  filteredCases: TriageCase[]
}

export const useAIReviewLinkActions = ({
  cases,
  showToast,
  setCases,
  selectedCaseId,
  listScope,
  applyCaseReadback,
  onReportsLinked,
  filteredCases
}: UseAIReviewLinkActionsProps) => {
  // Multi-select cho bảng tiếp nhận phản ánh người dân (Link Reports)
  const [selectedReportIds, setSelectedReportIds] = useState<string[]>([])

  // Modal Liên kết báo trùng (Link Reports - PA04)
  const [isLinkReportsModalOpen, setIsLinkReportsModalOpen] = useState<boolean>(false)
  const [linkMasterCaseId, setLinkMasterCaseId] = useState<string>('')
  const [linkAuditNotes, setLinkAuditNotes] = useState<string>('')

  // Multi-select for Citizen Reports Table
  const handleToggleSelectReport = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (!cases.some(item => item.id === id && item.case_status !== 'LINKED')) return
    setSelectedReportIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleSelectAllReports = () => {
    const currentIds = filteredCases.filter(c => c.case_status !== 'LINKED').map(c => c.id)
    if (currentIds.every(id => selectedReportIds.includes(id))) {
      setSelectedReportIds([])
    } else {
      setSelectedReportIds(currentIds)
    }
  }

  const readbackScope = `${getCaseSessionKey()}:${selectedCaseId}:${listScope}`
  const latestReadback = useRef({ scope: readbackScope })
  if (latestReadback.current.scope !== readbackScope) latestReadback.current = { scope: readbackScope }
  const linking = useRef(false)
  const canLink = () => useAuthStore.getState().user?.role === RoleCode.PROJECT_MANAGER
  const handleOpenLinkReportsModal = () => {
    if (!canLink()) return
    const master = cases.find(c => c.id === selectedReportIds[0] && c.case_status !== 'LINKED')
    if (!master?.project_id) { showToast('Chọn hồ sơ chính đã được phân công vào dự án.'); return }
    setLinkMasterCaseId(master.id)
    setLinkAuditNotes('')
    setIsLinkReportsModalOpen(true)
  }
  const handleConfirmLinkReports = async (reports: readonly ReportLinkSelection[]) => {
    if (!canLink() || linking.current || !selectedReportIds.includes(linkMasterCaseId)) return
    const session = getCaseSessionKey(), context = latestReadback.current
    linking.current = true
    try {
      const { master } = await triageService.linkDuplicateReports(linkMasterCaseId, reports, linkAuditNotes)
      if (session !== getCaseSessionKey() || latestReadback.current !== context) return
      setSelectedReportIds([])
      setIsLinkReportsModalOpen(false)
      onReportsLinked(master)
      showToast('Đã xác nhận liên kết phản ánh vào hồ sơ chính.')
    } catch (error: any) {
      if (session === getCaseSessionKey() && latestReadback.current === context) showToast(error.response?.data?.detail || error.message)
    } finally { linking.current = false }
  }

  // Tách hồ sơ con khỏi hồ sơ Master (Unlink - Tuân thủ BR-30, BR-31, API-023)
  const handleUnlinkReport = async (secondaryIdentifier: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    const session = getCaseSessionKey(), context = latestReadback.current
    const masterId = selectedCaseId
    if (!masterId) throw new Error('Chưa xác định được Case để tách Report.')
    await triageService.splitReport(masterId, secondaryIdentifier, 'PM yêu cầu tách Report đã chọn khỏi Case')
    const updated = await triageService.getCaseById(masterId)
    if (!updated) throw new Error('Đã gửi lệnh tách nhưng chưa đọc lại được Case nguồn.')
    const refreshed = await triageService.getCases()
    if (session !== getCaseSessionKey() || latestReadback.current !== context) throw new Error('Hồ sơ/phiên đã thay đổi; bỏ phản hồi tách cũ.')
    setCases(refreshed)
    applyCaseReadback(updated)

  }

  return {
    selectedReportIds,
    setSelectedReportIds,
    isLinkReportsModalOpen,
    setIsLinkReportsModalOpen,
    linkMasterCaseId,
    setLinkMasterCaseId,
    linkAuditNotes,
    setLinkAuditNotes,
    handleToggleSelectReport,
    handleSelectAllReports,
    handleOpenLinkReportsModal,
    handleConfirmLinkReports,
    handleUnlinkReport
  }
}
