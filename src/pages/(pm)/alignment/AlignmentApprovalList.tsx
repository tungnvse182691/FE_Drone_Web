import React, { useMemo } from 'react'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Check, FolderOpen, XCircle } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../../components/ui/PageHeader'
import { TableCellTitle } from '../../../components/ui/DataTable'
import { TruncatedText } from '../../../components/ui/TruncatedText'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import {
  applyProjectOverviewToHub,
  projectCatalogQuery,
  projectOverviewsQuery,
} from '../../../api/services/projectQueries'
import { projectSubmissionQuery } from '../projects/projectSubmissionQuery'
import { useAuthStore } from '../../../store/authStore'

export const AlignmentApprovalList: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore((state) => state.user)
  const epoch = useAuthStore((state) => state.authEpoch)

  const catalogQuery = useQuery({
    ...projectCatalogQuery(epoch, user?.id, user?.role),
    enabled: !!user,
  })
  const projectIds = useMemo(
    () => (catalogQuery.data ?? []).map((p) => p.id),
    [catalogQuery.data],
  )
  const overviewsQuery = useQuery({
    ...projectOverviewsQuery(epoch, user?.id, user?.role, projectIds),
    enabled: !!user && projectIds.length > 0,
  })
  const projects = useMemo(() => {
    const overviews = overviewsQuery.data ?? {}
    return (catalogQuery.data ?? []).map((base) =>
      applyProjectOverviewToHub(base, overviews[base.id]),
    )
  }, [catalogQuery.data, overviewsQuery.data])

  const submissions = useQueries({
    queries: projects.map((project) => ({
      ...projectSubmissionQuery(epoch, project.id),
      enabled: !!user,
    })),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Thẩm định & Phê duyệt tim tuyến"
        subtitle="Kiểm tra hình học tim tuyến, bề rộng và nhánh rẽ trước khi khóa phiên bản chính thức."
        actions={
          <ArcButton variant="secondary" size="sm" onClick={() => navigate('/sup/projects')}>
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Xem tất cả dự án</span>
          </ArcButton>
        }
      />

      {catalogQuery.isError && !catalogQuery.data && (
        <ErrorState
          title="Không tải được danh mục dự án"
          message="Không tải được danh mục dự án. Vui lòng thử lại."
          onRetry={() => {
            void catalogQuery.refetch()
            void overviewsQuery.refetch()
          }}
        />
      )}

      {catalogQuery.isLoading ? (
        <SkeletonLayout variant="table" />
      ) : (
        <div className="rg-holo-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="rg-table text-left">
              <thead>
                <tr>
                  <th className="w-14 text-center">STT</th>
                  <th>Công trình &amp; địa bàn</th>
                  <th>Kỹ sư PM phụ trách</th>
                  <th>Khối lượng tim tuyến</th>
                  <th className="text-center whitespace-nowrap">Số tuyến</th>
                  <th className="whitespace-nowrap">Trạng thái hồ sơ</th>
                  <th className="text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((prj, idx) => {
                  const subQuery = submissions[idx]
                  const sub = subQuery?.isSuccess ? subQuery.data : undefined
                  const ov = overviewsQuery.data?.[prj.id]
                  const routesCount = Array.isArray(ov?.routes) ? ov.routes.length : undefined
                  const totalLen = Number.isFinite(prj.length_km) ? prj.length_km! : 0
                  const status = sub?.status
                  const isPending = status === 'SUBMITTED'
                  const isConfirmed = status === 'CONFIRMED'
                  const isRejected = status === 'REJECTED'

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
                      <td className="min-w-0 max-w-[200px]">
                        <TruncatedText
                          text={prj.pm_name}
                          compactName
                          className="font-semibold text-xs text-[var(--rg-text)]"
                        />
                        {prj.pm_email && (
                          <div className="font-mono text-[11px] text-[var(--rg-text-muted)] mt-0.5 truncate">
                            {prj.pm_email}
                          </div>
                        )}
                      </td>
                      <td>
                        {totalLen > 0 ? (
                          <span className="font-mono font-bold text-xs text-[var(--rg-text)]">
                            {totalLen >= 1
                              ? `${totalLen.toFixed(2)} km`
                              : `${Math.round(totalLen * 1000)}m`}
                          </span>
                        ) : (
                          <span className="text-[var(--rg-text-muted)] italic text-xs">
                            {overviewsQuery.isPending ? 'Đang đọc tổng quan...' : 'Chưa có hình học'}
                          </span>
                        )}
                      </td>
                      <td className="text-center">
                        {typeof routesCount === 'number' && routesCount > 0 ? (
                          <span className="font-mono font-bold text-xs text-[var(--rg-text)]">
                            {routesCount} tuyến
                          </span>
                        ) : (
                          <span className="font-mono text-xs text-[var(--rg-text-muted)]">
                            {routesCount === 0 ? '0 tuyến' : '—'}
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        {subQuery?.isPending ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 bg-[var(--rg-surface-subtle)] text-[var(--rg-text-muted)] border border-[var(--rg-border)]">
                            Đang kiểm tra...
                          </span>
                        ) : subQuery?.isError ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 bg-rose-500/15 text-rose-500 border border-rose-500/35">
                            Lỗi đọc hồ sơ
                          </span>
                        ) : isPending ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 bg-[#f97316]/15 text-[#f97316] border border-[#f97316]/35">
                            Chờ Supervisor duyệt
                          </span>
                        ) : isConfirmed ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35">
                            <Check className="w-3 h-3 shrink-0" />
                            <span>Đã khóa tim tuyến</span>
                          </span>
                        ) : isRejected ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 bg-rose-500/15 text-rose-500 border border-rose-500/35">
                            <XCircle className="w-3 h-3 shrink-0" />
                            <span>Yêu cầu chỉnh sửa</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap shrink-0 bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/35">
                            Chưa nộp hồ sơ tuyến
                          </span>
                        )}
                      </td>
                      <td className="text-right whitespace-nowrap">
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
      )}
    </div>
  )
}

export default AlignmentApprovalList
