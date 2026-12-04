import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, FolderOpen, Info } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Tooltip } from '../../../components/ui/Tooltip'
import { PageHeader } from '../../../components/ui/PageHeader'
import { TableCellTitle } from '../../../components/ui/DataTable'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { projectService } from '../../../api/services'
import { HubProject } from '../projects/types'
import { useAuthStore } from '../../../store/authStore'
import { calculateCoordsLengthKm } from './alignmentGeometryHelpers'

export const AlignmentApprovalList: React.FC = () => {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<HubProject[]>([])
  const epoch = useAuthStore((state) => state.authEpoch)
  const [error, setError] = useState('')
  const request = useRef(0)

  const loadData = useCallback(async () => {
    const attempt = ++request.current
    const current = () =>
      attempt === request.current && useAuthStore.getState().authEpoch === epoch
    try {
      const list = await projectService.fetchProjects()
      if (current()) {
        setProjects(list)
        setError('')
      }
    } catch {
      if (current()) setError('Không tải được danh mục dự án. Vui lòng thử lại.')
    }
  }, [epoch])

  useEffect(() => {
    void loadData()
    return () => {
      request.current++
    }
  }, [loadData])

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: 'Tổng quan', to: '/sup/dashboard' },
          { label: 'Thẩm định tim tuyến' },
        ]}
        title="Thẩm định & Phê duyệt tim tuyến"
        subtitle="Kiểm tra hình học tim tuyến, bề rộng và nhánh rẽ trước khi khóa phiên bản chính thức."
        actions={
          <ArcButton variant="secondary" size="sm" onClick={() => navigate('/sup/projects')}>
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Xem tất cả dự án</span>
          </ArcButton>
        }
      />

      {error && (
        <ErrorState
          title="Không tải được danh mục dự án"
          message={error}
          onRetry={() => {
            void loadData()
          }}
        />
      )}

      <div className="rg-holo-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="rg-table text-left">
            <thead>
              <tr>
                <th className="w-14 text-center">STT</th>
                <th>Công trình &amp; địa bàn</th>
                <th>Kỹ sư PM phụ trách</th>
                <th>Khối lượng tim tuyến</th>
                <th className="text-center">Phân đoạn lý trình</th>
                <th>Trạng thái hồ sơ</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((prj, idx) => {
                const alignState = { status: 'UNKNOWN' }
                const alignData: { coords?: [number, number][]; branches?: any[]; segments?: any[] } = {}
                const mainlineCoords = alignData.coords || []
                const branches = alignData.branches || []
                const segments = alignData.segments || []

                const mainlineLen =
                  mainlineCoords.length >= 2 ? calculateCoordsLengthKm(mainlineCoords) : 0
                const branchesLen = branches.reduce((acc: number, b: any) => {
                  const bLen =
                    (b.coords && b.coords.length >= 2 ? calculateCoordsLengthKm(b.coords) : 0) ||
                    b.lengthKm ||
                    0
                  return acc + bLen
                }, 0)
                const totalLen =
                  parseFloat((mainlineLen + branchesLen).toFixed(3)) || prj.length_km || 0

                const isPending = alignState.status === 'PENDING_APPROVAL'
                const isConfirmed = alignState.status === 'CONFIRMED'
                const mainlineSegmentsCount = segments.length
                const branchSegmentsCount = branches.reduce((acc: number, b: any) => {
                  const bCount =
                    b.segments && Array.isArray(b.segments) && b.segments.length > 0
                      ? b.segments.length
                      : b.lengthKm > 0 || (b.coords && b.coords.length >= 2)
                      ? 1
                      : 0
                  return acc + bCount
                }, 0)
                const totalSegmentsCount = mainlineSegmentsCount + branchSegmentsCount

                const branchesTooltipContent =
                  branches.length > 0 ? (
                    <div className="p-2 space-y-2 min-w-[260px] text-left">
                      <div className="text-[11px] font-bold uppercase tracking-wider border-b border-white/15 pb-1 flex items-center justify-between">
                        <span>Cơ cấu tuyến ({branches.length + 1} tuyến)</span>
                        <span className="font-mono text-[#fb923c]">
                          {totalLen >= 1 ? `${totalLen.toFixed(2)} km` : `${Math.round(totalLen * 1000)}m`}
                        </span>
                      </div>
                      <div className="space-y-1 text-xs">
                        <div className="flex justify-between gap-2">
                          <span>Trục chính</span>
                          <span className="font-mono">{mainlineSegmentsCount} đoạn</span>
                        </div>
                        {branches.map((b: any, bIdx: number) => (
                          <div key={b.id || b.code || bIdx} className="flex justify-between gap-2">
                            <span className="truncate">{b.name || `Nhánh #${bIdx + 1}`}</span>
                            <span className="font-mono text-[#fb923c]">Nhánh</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null

                return (
                  <tr key={prj.id}>
                    <td className="rg-stt-cell">{idx + 1}</td>
                    <td>
                      <TableCellTitle
                        title={prj.name}
                        meta={`${prj.code}${prj.region ? ` · ${prj.region}` : ''}`}
                        onClick={() => navigate(`/sup/projects/${prj.id}/alignment`)}
                      />
                    </td>
                    <td>
                      <div className="font-semibold text-xs text-[var(--rg-text)]">
                        {prj.pm_name}
                      </div>
                      <div className="font-mono text-[11px] text-[var(--rg-text-muted)] mt-0.5">
                        {prj.pm_email}
                      </div>
                    </td>
                    <td>
                      {totalLen > 0 ? (
                        <div>
                          <span className="font-mono font-bold text-xs text-[var(--rg-text)]">
                            {totalLen >= 1
                              ? `${totalLen.toFixed(2)} km`
                              : `${Math.round(totalLen * 1000)}m`}
                          </span>
                          {mainlineLen > 0 ? (
                            branches.length > 0 && branchesTooltipContent ? (
                              <Tooltip content={branchesTooltipContent} position="top">
                                <div className="text-[11px] text-[var(--rg-text-muted)] font-mono mt-0.5 inline-flex items-center gap-1 cursor-help">
                                  <span>
                                    Trục chính:{' '}
                                    {mainlineLen >= 1
                                      ? `${mainlineLen.toFixed(2)}km`
                                      : `${Math.round(mainlineLen * 1000)}m`}{' '}
                                    · {branches.length} nhánh
                                  </span>
                                  <Info className="w-3 h-3" />
                                </div>
                              </Tooltip>
                            ) : (
                              <div className="text-[11px] text-[var(--rg-text-muted)] font-mono mt-0.5">
                                Trục chính:{' '}
                                {mainlineLen >= 1
                                  ? `${mainlineLen.toFixed(2)}km`
                                  : `${Math.round(mainlineLen * 1000)}m`}
                              </div>
                            )
                          ) : (
                            <div className="text-[11px] text-amber-500 font-mono mt-0.5">
                              Chưa đọc hình học máy chủ
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[var(--rg-text-muted)] italic text-xs">
                          Chưa đọc hình học máy chủ
                        </span>
                      )}
                    </td>
                    <td className="text-center">
                      {totalSegmentsCount > 0 ? (
                        <span className="font-mono font-bold text-xs text-[var(--rg-text)]">
                          {totalSegmentsCount} đoạn
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-[var(--rg-text-muted)]">
                          Chưa đọc phân đoạn
                        </span>
                      )}
                    </td>
                    <td>
                      {isPending ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/35">
                          Chờ Supervisor duyệt
                        </span>
                      ) : isConfirmed ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-500 border border-emerald-500/35">
                          <Check className="w-3 h-3" />
                          Đã khóa tim tuyến
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-500 border border-amber-500/35">
                          Chưa đọc trạng thái tuyến
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <ArcButton
                        variant={isPending ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => navigate(`/sup/projects/${prj.id}/alignment`)}
                      >
                        <span>{isPending ? 'Thẩm duyệt tim tuyến' : 'Xem bản đồ GIS'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </ArcButton>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default AlignmentApprovalList
