import { useState, useEffect, useCallback, useRef } from 'react'
import { LegalHoldProject } from '../../../types/domain'
import { retentionService } from '../../../api/services/retentionService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useQueries, useQueryClient } from '@tanstack/react-query'
import { projectLegalHoldQuery } from '../../(pm)/projects/ProjectLegalHoldBadge'
import type { ProjectLegalHold } from '../../../types/domain'

export function useLegalHoldState(
  currentUser: { id?: string; full_name?: string } | null,
  isSupervisor: boolean,
  triggerNotice: (msg: string) => void
) {
  const [projects, setLegalHoldProjects] = useState<LegalHoldProject[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [readError, setReadError] = useState('')
  const writeGuard = useSubmitGuard()
  const authEpoch = useAuthStore(state => state.authEpoch)
  const queryClient = useQueryClient()
  const holds = useQueries({ queries: projects.map(project => projectLegalHoldQuery(authEpoch, project.project_id)) })
  const legalHoldProjects = projects.map((project, index) => {
    const query = holds[index]
    const active = query?.data?.holds.filter(hold => hold.state === 'ACTIVE')
    return { ...project, active_holds: active, is_legal_hold: !!active?.length, hold_read_error: query?.isError || query?.data?.readError }
  })
  const readController = useRef<AbortController | null>(null)

  // Modal xem chi tiết dự án & quyết định phong tỏa pháp lý
  const [selectedProjectId, setSelectedProjectForDetail] = useState<string | null>(null)
  const selectedProjectForDetail = legalHoldProjects.find(project => project.project_id === selectedProjectId) ?? null
  const [showProjectDetailModal, setShowProjectDetailModal] = useState<boolean>(false)

  // Tải dữ liệu bất đồng bộ từ In-Memory API Service
  const reloadData = useCallback(async () => {
    if (useAuthStore.getState().authEpoch !== authEpoch) return
    readController.current?.abort()
    const controller = new AbortController()
    readController.current = controller
    const current = () => !controller.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    try {
      setIsLoading(true)
      setReadError('')
      const rows = await retentionService.getRetentionProjects(controller.signal)
      if (current()) setLegalHoldProjects(rows)
    } catch (error: any) {
      if (current()) setReadError(error?.response?.status === 403 ? 'Không có quyền xem dữ liệu lưu trữ hồ sơ.' : 'Không tải được dữ liệu lưu trữ hồ sơ.')
    } finally {
      if (current()) setIsLoading(false)
    }
  }, [authEpoch, currentUser?.id])

  useEffect(() => {
    setLegalHoldProjects([])
    setSelectedProjectForDetail(null)
    setShowProjectDetailModal(false)
    void reloadData()
    return () => readController.current?.abort()
  }, [reloadData])

  const activeLegalHoldProject = legalHoldProjects.find((p) => p.is_legal_hold)

  // Modal Thiết lập Phong tỏa Pháp lý (Legal Hold - QT14, BR-45)
  const [projectToSetId, setProjectToSetLegalHold] = useState<string | null>(null)
  const [createHold, setCreateHold] = useState(false)
  const projectToSetLegalHold = legalHoldProjects.find(project => project.project_id === projectToSetId) ?? null
  const [showLegalHoldModal, setShowLegalHoldModal] = useState<boolean>(false)

  const handleOpenLegalHoldModal = (project: LegalHoldProject, create = false) => {
    if (!isSupervisor) {
      useToastStore.getState().warning('Chỉ tài khoản Giám sát / Chủ đầu tư mới có thẩm quyền bật/tắt Phong tỏa pháp lý.')
      return
    }
    setProjectToSetLegalHold(project.project_id)
    setCreateHold(create || !project.is_legal_hold)
    setShowLegalHoldModal(true)
  }

  const handleConfirmLegalHold = async (payload?: {
    enabled: boolean
    reason?: string
    authority?: string
    reference?: string
    hold?: ProjectLegalHold
  }) => {
    if (!projectToSetLegalHold || !isSupervisor || !writeGuard.acquire()) return false
    const projectId = projectToSetLegalHold.project_id
    const queryKey = projectLegalHoldQuery(authEpoch, projectId).queryKey

    try {
      const fresh = await retentionService.setLegalHold(projectId, payload)
      if (useAuthStore.getState().authEpoch !== authEpoch) return false
      await queryClient.cancelQueries({ queryKey, exact: true })
      if (useAuthStore.getState().authEpoch !== authEpoch) return false
      queryClient.setQueryData(queryKey, (previous: Awaited<ReturnType<typeof retentionService.readProjectHolds>> | undefined) => ({
        holds: [...(previous?.holds ?? []).filter(hold => hold.id !== fresh.id), fresh],
        readError: previous?.readError ?? false,
      }))
      void queryClient.invalidateQueries({ queryKey, exact: true })
      triggerNotice(
        fresh.state === 'ACTIVE' ? 'Đã xác nhận lệnh phong tỏa pháp lý.' : 'Đã xác nhận lệnh này được giải tỏa.'
      )
      return true
    } catch (err: unknown) {
      console.warn('Legal hold command failed', err)
      if (useAuthStore.getState().authEpoch === authEpoch) {
        const status = (err as { response?: { status?: number } }).response?.status
        if (status === 412 || status === 409) {
          await queryClient.invalidateQueries({ queryKey, exact: true })
          throw new Error('Lệnh phong tỏa đã thay đổi. Vui lòng kiểm tra lại trước khi xác nhận.')
        }
        if (status === 403) throw new Error('Bạn không có quyền cập nhật phong tỏa pháp lý.')
        if (status === 422) throw new Error('Nội dung yêu cầu chưa hợp lệ.')
        throw new Error('Chưa xác nhận được kết quả. Vui lòng kiểm tra và đối chiếu yêu cầu.')
      }
      return false
    } finally { writeGuard.release() }
  }

  const handleToggleLegalHold = async (projectId: string) => {
    const proj = legalHoldProjects.find((p) => p.project_id === projectId)
    if (proj) {
      handleOpenLegalHoldModal(proj)
    }
  }

  const handleViewProjectDetail = (p: LegalHoldProject) => {
    setSelectedProjectForDetail(p.project_id)
    setShowProjectDetailModal(true)
  }

  return {
    legalHoldProjects,
    setLegalHoldProjects,
    isLoading,
    readError,
    reloadData,
    activeLegalHoldProject,
    selectedProjectForDetail,
    setSelectedProjectForDetail,
    showProjectDetailModal,
    setShowProjectDetailModal,
    handleViewProjectDetail,
    projectToSetLegalHold,
    createHold,
    setProjectToSetLegalHold,
    showLegalHoldModal,
    setShowLegalHoldModal,
    handleOpenLegalHoldModal,
    handleConfirmLegalHold,
    handleToggleLegalHold
  }
}
