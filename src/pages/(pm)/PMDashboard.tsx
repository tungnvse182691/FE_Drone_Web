import React, { useMemo, useState } from 'react'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { Icon } from '../../components/ui/Icon'
import { dashboardRepairBatch, dashboardService } from '../../api/services/dashboardService'
import { repairPlanningQuery, repairPackageCatalogQuery, repairPackageItemsQuery } from '../../api/services/proposalReadModel'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from '../../store/authStore'
import { useQuery } from '@tanstack/react-query'
import { OperationalClocksWidget } from './dashboard/OperationalClocksWidget'
import { useCaseReporterInfo } from './ai-review/useCaseReporterInfo'
import { caseListQuery, caseProjectQuery } from '../../api/services/caseInboxQueries'
import { hasCitizenIntake } from '../../utils/citizenIntake'
import type { TriageCase } from '../../types/domain'

const selectCitizenCases = ({ items, partial }: { items: TriageCase[]; partial: boolean }) => ({
  items: items.filter(hasCitizenIntake), partial,
})

export const PMDashboard: React.FC = () => {
  const navigate = useNavigate()
  const { user, authEpoch } = useAuthStore()
  const [expandedInbox, setExpandedInbox] = useState(false)
  const [expandedRepairs, setExpandedRepairs] = useState(false)

  const scope = ['pm-dashboard', authEpoch, user?.id, user?.role] as const
  const surveyCount = useQuery({
    queryKey: [...scope, 'surveys'], enabled: !!user,
    queryFn: ({ signal }) => dashboardService.getSurveyPlanCount(signal),
  })
  const caseActor = `${authEpoch}:${user?.id}:${user?.role}`
  const caseProjects = useQuery({ ...caseProjectQuery(caseActor), enabled: !!user })
  const caseList = useQuery({
    ...caseListQuery(caseActor, 'ALL', 'ALL', caseProjects.data),
    enabled: !!caseProjects.data,
    select: selectCitizenCases,
  })
  const caseError = caseProjects.isError || caseList.isError || caseList.data?.partial
  const retryCases = () => caseProjects.isError ? caseProjects.refetch() : caseList.refetch()
  const repairCatalog = useQuery({
    ...repairPackageCatalogQuery(caseActor, 'ALL', caseProjects.data ?? []),
    enabled: !!caseProjects.data,
  })
  const visiblePackages = useMemo(() => repairCatalog.data?.slice(0, 3) ?? [], [repairCatalog.data])
  const additionalPackages = useMemo(() => expandedRepairs ? repairCatalog.data?.slice(3) ?? [] : [], [repairCatalog.data, expandedRepairs])
  const repairItems = useQuery(repairPackageItemsQuery(caseActor, 'ALL', caseProjects.data ?? [], visiblePackages))
  const repairPlanning = useQuery(repairPlanningQuery(caseActor, 'ALL', caseProjects.data ?? [], visiblePackages))
  const additionalItems = useQuery(repairPackageItemsQuery(caseActor, 'ALL', caseProjects.data ?? [], additionalPackages))
  const additionalPlanning = useQuery(repairPlanningQuery(caseActor, 'ALL', caseProjects.data ?? [], additionalPackages))
  const repairError = caseProjects.isError || repairCatalog.isError || repairItems.isError || additionalItems.isError
  const retryRepairs = () => caseProjects.isError ? caseProjects.refetch()
    : repairCatalog.isError ? repairCatalog.refetch()
    : repairItems.isError ? repairItems.refetch() : additionalItems.refetch()
  const clockList = useQuery({
    queryKey: [...scope, 'clocks'], enabled: !!user,
    queryFn: ({ signal }) => dashboardService.getClocks(signal),
  })
  const aiCount = useQuery({
    queryKey: [...scope, 'pending-ai-count'],
    enabled: !!user,
    queryFn: ({ signal }) => dashboardService.getPendingAIDefectCount(signal),
  })
  // Helper render badge theo phong cách A+
  const renderSeverityBadge = (severity: string) => {
    if (severity === 'CRITICAL') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
          Đặc biệt khẩn cấp
        </span>
      )
    }
    if (severity === 'HIGH') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
          Nghiêm trọng
        </span>
      )
    }
    return <StatusBadge status={severity} />
  }

  const renderBatchStatusBadge = (status: string, label: string) => {
    if (status === 'APPROVED' || status === 'DECIDED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#D1FAE5] text-[#047857] border border-[#A7F3D0]">
          {label}
        </span>
      )
    }
    if (status === 'IN_PROGRESS' || status === 'ASSIGNED') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E0E7FF] text-[#4338CA] border border-[#C7D2FE]">
          {label}
        </span>
      )
    }
    return <StatusBadge status={status} label={label} />
  }

  const visibleCases = useMemo(() => caseList.data?.items.slice(0, expandedInbox ? undefined : 3), [caseList.data, expandedInbox])
  const citizenCases = useCaseReporterInfo(authEpoch, visibleCases, caseList.dataUpdatedAt) ?? []
  const citizenCaseCount = caseList.data?.partial ? undefined : caseList.data?.items.length
  const repairCount = repairCatalog.data?.length
  return (
    <div className="pm-dashboard min-w-0 space-y-5 break-words">
      {/* KPI layout uses shared Warm Minimalism tokens. */}


      {/* Header & Main Actions */}
      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4 pb-2 border-b border-brand-border">
        <div>
          <h1 className="text-2xl font-bold text-brand-dark tracking-tight">Tổng Quan Chỉ Huy Trưởng (PM)</h1>
          <p className="text-xs text-slate-500 mt-1">
            Điều hành khảo sát bay chụp, thẩm định hư hỏng do trí tuệ nhân tạo phát hiện và điều phối đợt sửa chữa theo tiêu chuẩn kỹ thuật
          </p>
        </div>
        <div className="flex flex-col sm:flex-row sm:flex-wrap xl:flex-nowrap gap-3 shrink-0">
          <Button
            variant="outline"
            onClick={() => navigate('/pm/surveys/create')}
            className="border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
            icon={<Icon name="flight_takeoff" className="text-slate-600" size={18} />}
          >
            Lập Kế Hoạch Bay
          </Button>
          {/* Nút CTA chính duy nhất với màu vàng đồng thương hiệu */}
          <Button
            variant="primary"
            onClick={() => navigate('/pm/proposals')}
            icon={<Icon name="add_circle" className="text-white" size={18} />}
          >
            Gom Đợt Sửa Chữa Mới
          </Button>
        </div>
      </div>

      {/* KPI Cards (4 thẻ phong cách A+, số lớn 36px, thanh gradient 4px, viền màu riêng, hover nổi 4px) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Đợt bay khảo sát */}
        <div
          onClick={() => navigate('/pm/surveys')}
          className="pm-kpi-card pm-kpi-card-1 flex items-center justify-between"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.04em] block">
              Đợt Bay Khảo Sát
            </span>
            <div className="text-[36px] leading-[42px] font-extrabold text-[#1A1D20] pm-kpi-value transition-transform duration-250 origin-left">
              {surveyCount.data ?? '—'}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-0.5">
              {surveyCount.isError ? (
                <button type="button" className="underline" onClick={event => { event.stopPropagation(); void surveyCount.refetch() }}>Không tải được kế hoạch · Thử lại</button>
              ) : surveyCount.isPending ? (
                <span role="status">Đang tải kế hoạch…</span>
              ) : (
                <><Icon name="check_circle" className="text-emerald-600" size={13} /><span>Đã số hóa bản đồ trực ảnh</span></>
              )}
            </div>
          </div>
          <div className="w-[48px] h-[48px] rounded-[12px] bg-[#F1F5F9] text-[#475569] flex items-center justify-center transition-transform duration-250 pm-kpi-icon shrink-0">
            <Icon name="flight_takeoff" size={24} />
          </div>
        </div>

        {/* KPI 2: Lỗi trí tuệ nhân tạo cần thẩm định */}
        <div
          onClick={() => navigate('/pm/surveys')}
          className="pm-kpi-card pm-kpi-card-2 flex items-center justify-between"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.04em] block">
              Lỗi trí tuệ nhân tạo cần thẩm định
            </span>
            <div className="text-[36px] leading-[42px] font-extrabold text-[#1A1D20] pm-kpi-value transition-transform duration-250 origin-left">
              {aiCount.data ?? '—'}
            </div>
            <div className="text-[11px] text-amber-700 font-medium flex items-center gap-1 pt-0.5">
              {aiCount.isError ? (
                <button type="button" className="underline" onClick={event => { event.stopPropagation(); void aiCount.refetch() }}>Không tải được phát hiện · Thử lại</button>
              ) : aiCount.isPending ? (
                <span role="status">Đang tải phát hiện…</span>
              ) : (
                <><Icon name="pending" size={13} className="text-amber-600" /><span>Cần xác minh khung nhận diện</span></>
              )}
            </div>
          </div>
          <div className="w-[48px] h-[48px] rounded-[12px] bg-[#FEF3C7] text-[#D97706] flex items-center justify-center transition-transform duration-250 pm-kpi-icon shrink-0">
            <Icon name="inbox" size={24} />
          </div>
        </div>

        {/* KPI 3: Phản ánh dân cần kết luận (chuẩn PM-11, Triage do Supervisor thực hiện) */}
        <div
          onClick={() => navigate('/pm/ai-inbox')}
          className="pm-kpi-card pm-kpi-card-3 flex items-center justify-between"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.04em] block">
              Phản Ánh Cần Kết Luận
            </span>
            <div className="text-[36px] leading-[42px] font-extrabold text-[#1A1D20] pm-kpi-value transition-transform duration-250 origin-left">
              {citizenCaseCount ?? '—'}
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1 pt-0.5">
              <Icon name="check_circle" className="text-sky-600" size={13} />
              <span>Đã gán dự án • Chờ kết luận (PM-11)</span>
            </div>
          </div>
          <div className="w-[48px] h-[48px] rounded-[12px] bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center transition-transform duration-250 pm-kpi-icon shrink-0">
            <Icon name="groups" size={24} />
          </div>
        </div>

        {/* KPI 4: Đợt sửa chữa đang chạy */}
        <div
          onClick={() => navigate('/pm/proposals')}
          className="pm-kpi-card pm-kpi-card-4 flex items-center justify-between"
        >
          <div className="space-y-1 min-w-0">
            <span className="text-[11px] font-semibold text-[#6B7280] uppercase tracking-[0.04em] block">
              Đợt Sửa Chữa Đang Chạy
            </span>
            <div className="text-[36px] leading-[42px] font-extrabold text-[#1A1D20] pm-kpi-value transition-transform duration-250 origin-left">
              {repairCount ?? '—'}
            </div>
            <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1 pt-0.5">
              <Icon name="build" size={13} className="text-emerald-600" />
              <span>Theo dõi tiến độ hồ sơ</span>
            </div>
          </div>
          <div className="w-[48px] h-[48px] rounded-[12px] bg-[#D1FAE5] text-[#059669] flex items-center justify-center transition-transform duration-250 pm-kpi-icon shrink-0">
            <Icon name="inventory_2" size={24} />
          </div>
        </div>
      </div>

      {/* Main Content Grid: Hộp Thư Tiếp Nhận & Danh Sách Đợt Sửa Chữa (Bo góc 16px, viền #E2E5E9) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start min-w-0">
        {/* Panel 1: Hộp thư tiếp nhận & Thẩm định */}
        <div className="min-w-0 bg-white rounded-[16px] border border-[#E2E5E9] shadow-xs overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-[#E2E5E9] flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
                <Icon name="inbox" size={20} />
              </div>
              <div>
                <h3 className="font-bold text-base text-brand-dark">Hộp Thư Tiếp Nhận &amp; Thẩm Định</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tiếp nhận phản ánh từ công dân qua ứng dụng dịch vụ đường bộ để phân loại và xử lý trùng lặp
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              {caseList.data && <span className="px-3 py-1 text-xs font-bold rounded-md bg-white text-brand-dark shadow-2xs">
                Người dân ({citizenCaseCount})
              </span>}

              {/* Nút Xem tất cả */}
              <button
                type="button"
                onClick={() => navigate('/pm/ai-inbox')}
                className="inline-flex flex-wrap items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-brand-dark hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <span>Xem tất cả</span>
                <Icon name="arrow_forward" size={15} />
              </button>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="divide-y divide-slate-100">
              {!caseError && caseList.isPending && <p role="status" className="p-3 text-xs text-slate-500">Đang tải phản ánh…</p>}
              {caseError && (
                <div role="alert" className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">Không tải được phản ánh. <button type="button" className="underline" onClick={() => void retryCases()}>Thử lại</button></div>
              )}
              {caseList.isSuccess && citizenCases.length === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">Không có ca người dân trong CSDL.</div>
              )}
              {citizenCases.map((item) => (
                <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/50 px-1 rounded-lg transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.image_url && <img
                      src={item.image_url}
                      alt=""
                      loading="lazy"
                      className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    />}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-brand-dark flex items-center gap-2">
                        <span className="font-mono text-xs">{item.code}</span>
                        {renderSeverityBadge(item.severity)}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {item.reporter_name} • {item.stationing} • {item.defect_title}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/pm/ai-inbox')}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-[#E2E5E9] hover:border-slate-400 hover:bg-slate-50 rounded-[10px] transition-colors cursor-pointer"
                  >
                    <Icon name="checklist" size={15} className="text-slate-500" />
                    <span>Xử Lý</span>
                  </button>
                </div>
              ))}
            </div>
            {(citizenCaseCount ?? 0) > 3 && <button type="button" aria-expanded={expandedInbox} onClick={() => setExpandedInbox(previous => !previous)} className="mt-3 text-xs font-semibold text-slate-600 underline cursor-pointer">{expandedInbox ? 'Thu gọn' : 'Xem thêm'}</button>}
          </div>
        </div>

        <OperationalClocksWidget clocks={clockList.data?.items ?? []} loading={clockList.isPending} error={clockList.isError ? "Vui lòng thử lại." : undefined} onRetry={() => clockList.refetch()} truncated={clockList.data?.truncated} onChanged={() => clockList.refetch()} />

        {/* Panel 2: Đợt Sửa Chữa Đang Xử Lý (Bo góc 16px, viền #E2E5E9) */}
        <div className="min-w-0 lg:col-span-2 bg-white rounded-[16px] border border-[#E2E5E9] shadow-xs overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-[#E2E5E9] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center text-emerald-700 shrink-0">
                <Icon name="inventory_2" size={20} />
              </div>
              <div>
                <h3 className="font-bold text-base text-brand-dark">Hồ Sơ Đợt Sửa Chữa Đang Xử Lý</h3>
                <p className="text-xs text-slate-500 mt-0.5">Theo dõi trạng thái trình duyệt và khối lượng kỹ thuật thi công</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/pm/proposals')}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-brand-dark hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <span>Xem tất cả</span>
              <Icon name="arrow_forward" size={15} />
            </button>
          </div>

          <div className="p-4 sm:p-5">
            <div className="space-y-3">
              {(repairCatalog.isPending || repairItems.isLoading || additionalItems.isLoading) && !repairError && <p role="status" className="p-3 text-xs text-slate-500">Đang tải đợt sửa chữa…</p>}
              {repairError && (
                <div role="alert" className="p-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">Không tải được đợt sửa chữa. <button type="button" className="underline" onClick={() => void retryRepairs()}>Thử lại</button></div>
              )}
              {repairCatalog.isSuccess && repairCount === 0 && (
                <div className="p-4 text-center text-xs text-slate-500">Không có đợt sửa chữa trong CSDL.</div>
              )}
              {[...(repairItems.data ?? []), ...(additionalItems.data ?? [])].map((row, index) => {
                const batch = dashboardRepairBatch(row)
                const planning = index < (repairItems.data?.length ?? 0) ? repairPlanning : additionalPlanning
                const plan = planning.data?.find(({ projectId, packageId }) => projectId === row.project.id && packageId === row.pkg.id)
                return (
                <div key={batch.id} className="p-4 bg-slate-50/70 rounded-xl border border-slate-200/80 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-center hover:border-slate-300 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0 xl:col-span-2">
                    <div className="flex items-center gap-2">
                      <Icon name="description" className="text-slate-500" size={18} />
                      <span className="font-semibold text-sm text-brand-dark font-mono break-all">{batch.id}</span>
                    </div>
                    {renderBatchStatusBadge(batch.status, batch.status_label)}
                  </div>
                  <div className="text-xs text-slate-700 font-medium min-w-0 break-words">
                    {plan?.planningError || planning.isError ? (
                      <span role="alert">Không đọc được kế hoạch từ máy chủ. <button type="button" className="underline" onClick={() => void planning.refetch()}>Thử lại</button></span>
                    ) : plan ? plan.planning?.name?.trim() || 'Chưa có tên kế hoạch' : <span role="status">Đang tải kế hoạch gói…</span>}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>Quy mô kỹ thuật:</span>
                    <span className="font-semibold text-slate-800 font-mono text-[11px]">
                      {batch.defect_count} điểm nứt lún • {batch.item_count} hạng mục TCVN
                    </span>
                  </div>
                  <button
                    type="button"
                    className="w-full xl:col-start-3 xl:row-start-1 xl:row-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs border border-slate-300 hover:border-slate-400 font-medium bg-white text-slate-700 rounded-[10px] transition-colors cursor-pointer"
                    onClick={() => navigate(`/pm/proposals?repairPackageId=${encodeURIComponent(batch.id)}`)}
                  >
                    <Icon name="open_in_new" size={15} className="text-slate-500" />
                    <span>
                      {batch.status === 'DISPATCHED'
                        ? 'Xem Tiến Độ Thi Công'
                        : batch.status === 'SUBMITTED'
                        ? 'Xem Hồ Sơ Chờ Duyệt'
                        : 'Xem Chi Tiết Đợt Sửa Chữa'}
                    </span>
                  </button>
                </div>
              )})}
            </div>
            {(repairCount ?? 0) > 3 && <button type="button" aria-expanded={expandedRepairs} onClick={() => setExpandedRepairs(previous => !previous)} className="mt-3 text-xs font-semibold text-slate-600 underline cursor-pointer">{expandedRepairs ? 'Thu gọn' : 'Xem thêm'}</button>}
          </div>
        </div>
      </div>
    </div>
  )
}

export default PMDashboard
