import { useState, useEffect, useCallback, useMemo } from 'react'
import { LegalHoldProject } from '../../../types/domain'
import { retentionService } from '../../../api/services/retentionService'
import { projectCatalogQuery, projectOverviewsQuery } from '../../../api/services/projectQueries'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectLegalHoldQuery } from '../../(pm)/projects/ProjectLegalHoldBadge'
import type { ProjectLegalHold } from '../../../types/domain'

export function useLegalHoldState(
  currentUser: { id?: string; full_name?: string; role?: string } | null,
  isSupervisor: boolean,
  triggerNotice: (msg: string) => void
) {
  const writeGuard = useSubmitGuard()
  const authEpoch = useAuthStore(state => state.authEpoch)
  const storeRole = useAuthStore(state => state.user?.role)
  const effectiveRole = currentUser?.role ?? storeRole
  const queryClient = useQueryClient()

  const catalogQuery = useQuery({
    ...projectCatalogQuery(authEpoch, currentUser?.id, effectiveRole),
    enabled: !!currentUser?.id,
  })
  const projectIds = useMemo(
    () => (catalogQuery.data ?? []).map((p) => p.id),
    [catalogQuery.data],
  )
  const overviewsQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, currentUser?.id, effectiveRole, projectIds),
    enabled: !!currentUser?.id && projectIds.length > 0,
  })

  const projects: LegalHoldProject[] = useMemo(() => {
    const overviews = overviewsQuery.data ?? {}
    return (catalogQuery.data ?? []).map((p) => {
      const ov = overviews[p.id]
      const ends = (ov?.warranties ?? [])
        .map((w) => w.endDate)
        .filter((d): d is string => Boolean(d))
        .sort()
      const end = ends.at(-1)
      const endMs = end ? Date.parse(end) : NaN
      const expired = Number.isFinite(endMs) && endMs < Date.now()
      return {
        project_id: p.id,
        project_code: p.code,
        project_name: p.name,
        warranty_end_date: end ? new Date(end).toLocaleDateString('vi-VN') : '—',
        warranty_end_iso: end,
        is_warranty_expired: expired,
        years_since_warranty_end: expired ? Math.floor((Date.now() - endMs) / (365.25 * 86400000)) : 0,
      }
    })
  }, [catalogQuery.data, overviewsQuery.data])

  const setLegalHoldProjects = useCallback(() => {}, [])
  const isLoading = catalogQuery.isPending || (projectIds.length > 0 && overviewsQuery.isPending)
  const readError = catalogQuery.isError
    ? ((catalogQuery.error as { response?: { status?: number } })?.response?.status === 403
        ? 'Không có quyền xem dữ liệu lưu trữ hồ sơ.'
        : 'Không tải được dữ liệu lưu trữ hồ sơ.')
    : overviewsQuery.isError
      ? ((overviewsQuery.error as { response?: { status?: number } })?.response?.status === 403
          ? 'Không có quyền xem thời hạn bảo hành của dự án.'
          : 'Không tải được tổng quan thời hạn bảo hành của dự án.')
      : ''

  const holds = useQueries({ queries: projects.map(project => projectLegalHoldQuery(authEpoch, project.project_id)) })
  const legalHoldProjects = projects.map((project, index) => {
    const query = holds[index]
    const active = query?.data?.holds.filter(hold => hold.state === 'ACTIVE')
    return { ...project, active_holds: active, is_legal_hold: !!active?.length, hold_read_error: query?.isError || query?.data?.readError }
  })

  // Modal xem chi tiết dự án & quyết định phong tỏa pháp lý
  const [selectedProjectId, setSelectedProjectForDetail] = useState<string | null>(null)
  const selectedProjectForDetail = legalHoldProjects.find(project => project.project_id === selectedProjectId) ?? null
  const [showProjectDetailModal, setShowProjectDetailModal] = useState<boolean>(false)

  const reloadData = useCallback(async () => {
    await catalogQuery.refetch()
    if (projectIds.length > 0) await overviewsQuery.refetch()
  }, [catalogQuery, overviewsQuery, projectIds.length])

  useEffect(() => {
    setSelectedProjectForDetail(null)
    setShowProjectDetailModal(false)
  }, [authEpoch, currentUser?.id])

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
