import { useQuery } from '@tanstack/react-query'
import { alignmentService } from '../../../api/services/alignmentService'
import { segmentSetService } from '../../../api/services/segmentSetService'
import { exportError } from '../../../api/services/projectExportService'
import type { ProposalCreateApi } from './types'

export function useProposalChainage({
  projectId, formScope, defectId, scopeRoad, sets, segmentSetId, apiForm, enabled,
}: {
  projectId: string
  formScope: string
  defectId: string
  scopeRoad: { roadSectionId: string; currentVersionId: string } | null
  sets: ReadonlyArray<{ id: string }>
  segmentSetId: string
  apiForm: { fromMeters: string; toMeters: string }
  enabled: boolean
}): ProposalCreateApi['chainage'] {
  const publishedReference = sets.length === 1 ? sets[0].id : ''
  const chainageSetId = segmentSetId || publishedReference
  const validSet = !segmentSetId || sets.some(s => s.id === segmentSetId)
  const chainageQuery = useQuery({
    queryKey: ['repair-proposal-chainage', formScope, scopeRoad?.roadSectionId, scopeRoad?.currentVersionId, chainageSetId],
    enabled: enabled && !!scopeRoad && validSet,
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!scopeRoad) throw new Error('Chưa xác định được phiên bản tuyến của khiếm khuyết.')
      const { roadSectionId, currentVersionId: routeVersionId } = scopeRoad
      let start: number | undefined
      let end: number | undefined
      if (chainageSetId) {
        // Backend publishes segment sets spanning the route version, with explicit station values.
        const { data } = await segmentSetService.read({ projectId, roadSectionId, routeVersionId }, chainageSetId, signal)
        if (data.status !== 'PUBLISHED') throw new Error('Bộ phân đoạn tham chiếu chưa được công bố hoặc đã bị thay thế.')
        const { segments } = data
        if (segments.some((s, i) => s.endStationMeters <= s.startStationMeters || (i > 0 && s.startStationMeters !== segments[i - 1].endStationMeters))) {
          throw new Error('API chi tiết bộ phân đoạn thiếu dải lý trình liên tục.')
        }
        start = segments[0]?.startStationMeters
        end = segments.at(-1)?.endStationMeters
      } else {
        const geometry = await alignmentService.readConfirmedGeometry(projectId, roadSectionId, routeVersionId, signal)
        if (geometry?.projectId !== projectId || geometry.roadSectionId !== roadSectionId || geometry.routeVersionId !== routeVersionId || !geometry.isCurrent) {
          throw new Error('API hình học trả sai phiên bản tuyến hiện hành.')
        }
        const controls = geometry.chainageCalibration?.controls
        start = controls?.[0]?.stationMeters
        end = controls?.at(-1)?.stationMeters
      }
      if (typeof start !== 'number' || typeof end !== 'number' || !Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
        throw new Error(chainageSetId ? 'API chi tiết bộ phân đoạn thiếu mốc lý trình đầu hoặc cuối hợp lệ.'
          : 'API hình học phiên bản tuyến thiếu mốc lý trình hiệu chỉnh đầu/cuối và tuyến chưa có bộ phân đoạn công bố duy nhất.')
      }
      const min = Math.max(0, start) // Both proposal modes require a nonnegative starting station.
      if (end <= min) throw new Error('Phạm vi từ máy chủ thiếu dải lý trình không âm để lập đề xuất.')
      return { min, max: end }
    },
  })
  const bounds = scopeRoad && validSet && chainageQuery.isSuccess && !chainageQuery.isFetching ? chainageQuery.data : undefined
  const chainageErrors: ProposalCreateApi['chainage']['errors'] = {}
  const from = Number(apiForm.fromMeters), to = Number(apiForm.toMeters)
  if (bounds) {
    for (const key of ['fromMeters', 'toMeters'] as const) {
      const value = apiForm[key].trim()
      if (!value) {
        if (apiForm.fromMeters || apiForm.toMeters) chainageErrors[key] = 'Nhập lý trình.'
      } else if (!Number.isFinite(Number(value)) || Number(value) < bounds.min || Number(value) > bounds.max) {
        chainageErrors[key] = 'Lý trình phải nằm trong phạm vi hợp lệ.'
      }
    }
    if (apiForm.fromMeters && apiForm.toMeters && !chainageErrors.fromMeters && !chainageErrors.toMeters && to <= from) {
      chainageErrors.toMeters = 'Lý trình đến phải lớn hơn lý trình từ.'
    }
  }
  const canSubmitChainage = !!bounds && !!apiForm.fromMeters.trim() && !!apiForm.toMeters.trim() && !chainageErrors.fromMeters && !chainageErrors.toMeters
  const chainageStatus = bounds ? '' : !defectId ? 'Chọn khiếm khuyết để xem phạm vi lý trình.'
    : !scopeRoad ? 'Chưa xác định phạm vi lý trình của phiên bản tuyến.'
    : !validSet ? 'Bộ phân đoạn tham chiếu chưa được công bố hoặc đã bị thay thế.'
    : chainageQuery.isError ? `Không đọc được phạm vi lý trình. ${exportError(chainageQuery.error)}`
    : 'Đang tải phạm vi lý trình…'
  return { bounds, status: chainageStatus, errors: chainageErrors, canSubmit: canSubmitChainage }
}
