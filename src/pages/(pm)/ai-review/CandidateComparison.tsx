import { useQuery } from '@tanstack/react-query'
import { surveyService, formatDefectTypeLabel, type CandidateMatchItemDto } from '../../../api/services/surveyService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { useAuthStore } from '../../../store/authStore'
import { severityLabel } from '../../../utils/severity'
import { drawerStatus } from './drawerPresentation'
import { ComparisonPhoto } from './ComparisonPhoto'

const reasonLabels: Record<string, string> = {
  ASSIGNED_SEGMENT: 'Cùng phân đoạn',
  NEIGHBOR_SEGMENT: 'Phân đoạn lân cận',
  HISTORICAL_LINK: 'Có liên kết trước đó',
  GPS_MISSING: 'Thiếu GPS nguồn',
  GPS_UNCONFIRMED: 'GPS nguồn chưa xác nhận',
  SCOPE_CONFIRMED: 'Đã xác nhận phạm vi phân đoạn',
  MATCHING_LOCATION_STALE: 'Vị trí cần xác nhận lại',
}

function defectGps(geometry?: { srid: number; wkt: string | null } | null) {
  if (geometry?.srid !== 4326 || !geometry.wkt) return
  const point = /^POINT\s*\(\s*([+-]?[\d.eE]+)\s+([+-]?[\d.eE]+)\s*\)$/i.exec(geometry.wkt)
  if (!point) return
  const [lng, lat] = point.slice(1).map(Number)
  if (Number.isFinite(lng) && Math.abs(lng) <= 180 && Number.isFinite(lat) && Math.abs(lat) <= 90) return `${lat}, ${lng}`
}

export function CandidateComparison({ projectId, match, sourcePhoto }: {
  projectId: string
  match: CandidateMatchItemDto
  sourcePhoto: { url?: string; loading?: boolean; error?: string | false }
}) {
  const epoch = useAuthStore(state => state.authEpoch)
  const detail = useQuery({
    queryKey: ['candidate-compare-detail', epoch, projectId, match.defectId, match.version],
    queryFn: async ({ signal }) => {
      const { defect } = await surveyService.getDefectById(projectId, match.defectId, signal)
      if (defect.id !== match.defectId || defect.projectId !== projectId) throw new Error('Hồ sơ trả về không khớp khiếm khuyết đã chọn.')
      return defect
    },
    staleTime: 30_000,
    retry: false,
  })
  const defect = detail.data
  const gps = defectGps(defect?.geometry)
  const segment = defect?.segmentId ?? match.segmentId
  const distance = match.distanceMeters
  const showDistance = typeof distance === 'number' && Number.isFinite(distance) && distance >= 0
    && (!match.distanceStatus || match.distanceStatus === 'MEASURED')

  return <div aria-label="Đối chiếu khiếm khuyết" className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 p-2 text-xs">
    <section className="min-w-0 space-y-2">
      <h4 className="font-semibold">Nguồn đang thẩm định</h4>
      <ComparisonPhoto key={sourcePhoto.url} title="Ảnh nguồn đang thẩm định" {...sourcePhoto} />
    </section>
    <section className="min-w-0 space-y-2">
      <h4 className="font-semibold">DEF-{match.defectId.slice(0, 8).toUpperCase()}</h4>
      {defect && <p className="text-slate-500">API chi tiết khiếm khuyết chưa cung cấp nguồn ảnh.</p>}
      {detail.isFetching && <p role="status">Đang tải chi tiết…</p>}
      {detail.error && <p role="alert" className="text-rose-700">{aiApiErrorText(detail.error, 'Không tải được khiếm khuyết')} <button type="button" className="underline" onClick={() => void detail.refetch()}>Thử lại</button></p>}
      {defect?.defectTypeCode && <p>Loại: {formatDefectTypeLabel(defect.defectTypeCode)}</p>}
      {defect?.severity && <p>Mức độ: {severityLabel(defect.severity)}</p>}
      {defect?.status && <p>Trạng thái: {drawerStatus(defect.status)}</p>}
      {gps && <p>GPS khiếm khuyết: {gps}</p>}
      {segment && <p>Phân đoạn: {segment.slice(0, 8).toUpperCase()}</p>}
      {showDistance && <p>Khoảng cách: {distance.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} m</p>}
      {match.priorityGroup != null && <p>Nhóm ưu tiên {match.priorityGroup}</p>}
      {!!match.reasonCodes?.length && <p>Lý do: {match.reasonCodes.map(code => reasonLabels[code] ?? code).join(' · ')}</p>}
    </section>
  </div>
}
