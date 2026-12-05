import React, { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { warmOfficeQuery } from '../../api/officeWarmup'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { acceptanceService, type AcceptancePackage } from '../../api/services/acceptanceService'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { repairPackageRowsQuery, type PackageRow } from '../../api/services/proposalReadModel'
import { PackageThumbs } from './evidence-closeout/PackageThumbs'
import { NO_DATA } from './evidence-closeout/acceptanceLabels'
import { Icon } from '../../components/ui/Icon'

const EMPTY_PACKAGES: AcceptancePackage[] = []

const acceptancePackagesQuery = (authEpoch: number, userId: string | undefined, role: string | undefined, rows?: PackageRow[]) => ({
  queryKey: ['acceptance-packages', authEpoch, userId, role, rows?.map(({ project, pkg, items }) =>
    [project.id, project.name, pkg.id, pkg.version, items.map(item => [item.id, item.version])])],
  queryFn: ({ signal }: { signal: AbortSignal }) => {
    const assertCurrent = () => {
      signal.throwIfAborted()
      const state = useAuthStore.getState()
      if (!state.isAuthenticated || state.authEpoch !== authEpoch ||
        state.user?.id !== userId || state.user?.role !== role) {
        throw new Error('Phiên đọc danh sách nghiệm thu đã thay đổi.')
      }
    }
    assertCurrent()
    if (!rows) throw new Error('Danh sách gói sửa chữa chưa sẵn sàng.')
    return acceptanceService.listFromRepairPackages(rows, signal).then(packages => {
      assertCurrent()
      return packages
    })
  },
  enabled: !!userId && !!rows,
  networkMode: 'always' as const,
  retry: false,
})

export async function warmOfficeMenu(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  const catalog = projectCatalogQuery(authEpoch, user?.id, user?.role)
  const projects = catalog.select!(await warmOfficeQuery(catalog, signal))
  const rows = await warmOfficeQuery(repairPackageRowsQuery(`${authEpoch}:${user?.id}:${user?.role}`, 'ALL', projects), signal)
  return warmOfficeQuery(acceptancePackagesQuery(authEpoch, user?.id, user?.role, rows), signal)
}

export const AcceptanceList: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore(state => state.user)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const isSupervisorView = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisorView ? '/sup' : '/pm'

  const [params, setParams] = useSearchParams()
  const selectedStatus = params.get('status') || 'ALL'
  const selectedProject = params.get('projectId') || 'ALL'
  const searchQuery = params.get('q') || ''
  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (!value || (key !== 'q' && value === 'ALL')) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }
  const catalog = useQuery(projectCatalogQuery(authEpoch, user?.id, user?.role))
  const rows = useQuery({
    ...repairPackageRowsQuery(`${authEpoch}:${user?.id}:${user?.role}`, 'ALL', catalog.data ?? []),
    enabled: !!catalog.data,
  })
  const list = useQuery(acceptancePackagesQuery(authEpoch, user?.id, user?.role, rows.data))
  const isLoading = catalog.isLoading || rows.isLoading || list.isLoading
  const readError = catalog.error || rows.error || list.error
  const refetch = () => {
    if (catalog.isError) void catalog.refetch()
    if (rows.isError) void rows.refetch()
    if (list.isError) void list.refetch()
  }
  const packages = list.data ?? EMPTY_PACKAGES

  // Danh sách dự án duy nhất để làm bộ lọc
  const projectsList = useMemo(() => {
    const map = new Map<string, string>()
    packages.forEach((p) => map.set(p.project_id, p.project_name))
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [packages])

  // Lọc dữ liệu theo điều kiện
  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      let matchStatus = selectedStatus === 'ALL'
      if (selectedStatus === 'CLOSED') {
        matchStatus = Boolean(pkg.is_closed)
      } else if (selectedStatus === 'PASSED') {
        matchStatus = pkg.status === 'PASSED' && !pkg.is_closed
      } else if (selectedStatus !== 'ALL') {
        matchStatus = pkg.status === selectedStatus
      }

      const matchProject = selectedProject === 'ALL' || pkg.project_id === selectedProject
      const q = searchQuery.trim().toLowerCase()
      const matchQuery =
        !q ||
        pkg.code.toLowerCase().includes(q) ||
        pkg.case_code.toLowerCase().includes(q) ||
        pkg.title.toLowerCase().includes(q) ||
        pkg.project_name.toLowerCase().includes(q) ||
        pkg.chainage_display.toLowerCase().includes(q)
      return matchStatus && matchProject && matchQuery
    })
  }, [packages, selectedStatus, selectedProject, searchQuery])

  // Thống kê nhanh KPI
  const stats = useMemo(() => {
    const total = packages.length
    const pending = packages.filter((p) => p.status === 'PENDING_INSPECTION').length
    const rework = packages.filter((p) => p.status === 'REWORK_REQUIRED').length
    const closed = packages.filter((p) => p.is_closed).length
    const passed = packages.filter((p) => p.status === 'PASSED' && !p.is_closed).length
    return { total, pending, rework, closed, passed }
  }, [packages])

  return (
    <div className="min-w-0 space-y-4 pb-8 text-[#241D19]">
      {/* HEADER SECTION & BREADCRUMB */}
      <section className="bg-white border border-brand-border rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mb-1">
              <button
                onClick={() => navigate(`${basePath}/dashboard`)}
                className="hover:text-slate-900 transition-colors cursor-pointer"
              >
                Trang chủ
              </button>
              <Icon name="chevron_right" size={14} className="text-slate-400" />
              <span className="text-slate-900 font-medium">Nghiệm thu</span>
            </nav>
            <h1 className="text-2xl font-bold text-slate-900 font-headline">
              Nghiệm thu gói sửa chữa
            </h1>
              </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#F8F9FA] border border-slate-200 text-slate-700 shadow-2xs">
              <Icon
                name={isSupervisorView ? 'verified_user' : 'engineering'}
                size={16}
                className="text-[#F47C20]"
              />
              <span>{isSupervisorView ? 'Kỹ sư Giám sát' : 'Chỉ huy trưởng (PM)'}</span>
            </div>
          </div>
        </div>

        {list.data && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* KPI 1: Tổng số */}
          <div
            className="rounded-[20px] overflow-hidden transition-shadow duration-150 relative bg-white  shadow-2xs"
            style={{
              border: '1.5px solid #E5D8B4',
              background: '#FFFFFF'
            }}
          >
            <div className="h-1 w-full" style={{ background: '#F47C20' }} />
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-2">
                <div className="relative flex items-center justify-center w-4 h-4 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F47C20]" />
                  <span className="absolute inset-0 rounded-full bg-[#F47C20]/20" />
                </div>
                <span className="text-[11px] text-slate-600 font-bold uppercase tracking-wider">Tổng số gói thi công</span>
              </div>
              <div className="text-2xl font-bold text-slate-900 font-sansation pt-1">{stats.total}</div>
            </div>
          </div>

          {/* KPI 2: Chờ nghiệm thu */}
          <div
            className="rounded-[20px] overflow-hidden transition-shadow duration-150 relative bg-white  shadow-2xs"
            style={{
              border: '1.5px solid #E3D3AC',
              background: '#FFF8EF'
            }}
          >
            <div className="h-1 w-full" style={{ background: '#D8A344' }} />
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-2">
                <div className="relative flex items-center justify-center w-4 h-4 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B45309]" />
                  <span className="absolute inset-0 rounded-full bg-[#B45309]/20" />
                </div>
                <span className="text-[11px] text-[#B45309] font-bold uppercase tracking-wider">Chờ nghiệm thu</span>
              </div>
              <div className="text-2xl font-bold text-[#B45309] font-sansation pt-1">{stats.pending}</div>
            </div>
          </div>

          {/* KPI 3: Yêu cầu sửa lại */}
          <div
            className="rounded-[20px] overflow-hidden transition-shadow duration-150 relative bg-white  shadow-2xs"
            style={{
              border: '1.5px solid #E6A8A8',
              background: '#FFF7F5'
            }}
          >
            <div className="h-1 w-full" style={{ background: '#C85B59' }} />
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-2">
                <div className="relative flex items-center justify-center w-4 h-4 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" />
                  <span className="absolute inset-0 rounded-full bg-[#B91C1C]/20" />
                </div>
                <span className="text-[11px] text-[#B91C1C] font-bold uppercase tracking-wider">Yêu cầu sửa lại</span>
              </div>
              <div className="text-2xl font-bold text-[#B91C1C] font-sansation pt-1">{stats.rework}</div>
            </div>
          </div>

          {/* KPI 4: Đã đóng gói / Đạt chuẩn */}
          <div
            className="rounded-[20px] overflow-hidden transition-shadow duration-150 relative bg-white  shadow-2xs"
            style={{
              border: '1.5px solid #A7C4B8',
              background: 'linear-gradient(180deg, #F0FDF7 0%, #ffffff 45%)'
            }}
          >
            <div className="h-1 w-full" style={{ background: 'linear-gradient(90deg, #047857 0%, #065F46 100%)' }} />
            <div className="p-4 space-y-1">
              <div className="flex items-center gap-2">
                <div className="relative flex items-center justify-center w-4 h-4 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#047857]" />
                  <span className="absolute inset-0 rounded-full bg-[#047857]/20" />
                </div>
                <span className="text-[11px] text-[#047857] font-bold uppercase tracking-wider">Đã nghiệm thu xong</span>
              </div>
              <div className="flex items-baseline gap-2 pt-1">
                <span className="text-2xl font-bold text-[#047857] font-sansation">{stats.passed + stats.closed}</span>
              </div>
            </div>
          </div>
        </div>}
      </section>

      {/* FILTER & TOOLBAR */}
      <section className="bg-white border border-brand-border rounded-xl p-4 shadow-2xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'PENDING_INSPECTION', label: 'Chờ nghiệm thu' },
              { id: 'REWORK_REQUIRED', label: 'Cần sửa lại' },
              { id: 'PASSED', label: 'Đã nghiệm thu xong' }
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter('status', tab.id)}
                aria-pressed={selectedStatus === tab.id}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
                  selectedStatus === tab.id
                    ? 'bg-[#F47C20] text-white shadow-2xs'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Project Filter */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Icon name="search" size={16} className="text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Tìm gói nghiệm thu"
                placeholder="Tìm mã gói, mã vụ việc, lý trình..."
                value={searchQuery}
                onChange={(e) => setFilter('q', e.target.value)}
                className="h-9 pl-9 pr-3 bg-[#F8F9FA] border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 w-full sm:w-56 focus:outline-none focus:border-[#F47C20]"
              />
            </div>

            <div className="relative min-w-0">
              <select
                aria-label="Dự án"
                value={selectedProject}
                onChange={(e) => setFilter('projectId', e.target.value)}
                className="w-full sm:max-w-52 h-9 px-3.5 bg-[#F8F9FA] border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-[#F47C20] cursor-pointer"
              >
                <option value="ALL">Tất cả dự án bảo hành</option>
                {projectsList.map((prj) => (
                  <option key={prj.id} value={prj.id}>
                    {prj.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </section>

      {/* LƯỚI THẺ NGHIỆM THU (GRID 3 CỘT THAY CHO BẢNG) */}
      {readError && list.data && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl">
          <p>Không cập nhật được danh sách nghiệm thu. Đang hiển thị dữ liệu lần tải trước.</p>
          <button type="button" onClick={refetch} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer">Thử lại</button>
        </div>
      )}
      {isLoading ? (
        <div role="status" className="flex items-center justify-center p-8 bg-white rounded-xl border border-brand-border text-slate-600 shadow-2xs">
          <Icon name="sync" size={20} className="animate-spin text-[#F47C20] mr-2" />
          <span className="text-xs font-semibold">Đang tải danh sách gói nghiệm thu...</span>
        </div>
      ) : readError && !list.data ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-xl">
          <p>Không thể tải danh sách nghiệm thu. Vui lòng thử lại.</p>
          <button type="button" onClick={refetch} className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold cursor-pointer">Thử lại</button>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="text-center p-8 bg-white rounded-xl border border-brand-border space-y-2 shadow-2xs">
          <p className="text-sm font-semibold text-slate-700">{packages.length === 0 ? 'Chưa có gói nghiệm thu' : 'Không tìm thấy gói nghiệm thu phù hợp'}</p>
          {packages.length > 0 && <p className="text-xs text-slate-600">Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.</p>}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPackages.map((pkg) => {
            const isClosed = Boolean(pkg.is_closed)
            const isPassed = pkg.status === 'PASSED' && !isClosed
            const isRework = pkg.status === 'REWORK_REQUIRED'

            const cfg = (() => {
              if (isClosed || isPassed) {
                return {
                  border: '#A7C4B8',
                  gradient: 'linear-gradient(90deg, #047857 0%, #065F46 100%)',
                  dot: '#047857',
                  halo: 'rgba(4, 120, 87, 0.15)',
                  bgTint: 'linear-gradient(180deg, #F0FDF7 0%, #ffffff 45%)',
                  hoverShadow: '0 12px 28px rgba(4, 120, 87, 0.15)'
                }
              }
              if (isRework) {
                return {
                  border: '#E6A8A8',
                  gradient: '#C85B59',
                  dot: '#B91C1C',
                  halo: 'rgba(185, 28, 28, 0.15)',
                  bgTint: '#FFF7F5',
                  hoverShadow: '0 12px 28px rgba(185, 28, 28, 0.15)'
                }
              }
              return {
                border: '#E3D3AC',
                gradient: '#D8A344',
                dot: '#B45309',
                halo: 'rgba(180, 83, 9, 0.15)',
                bgTint: '#FFF8EF',
                hoverShadow: '0 12px 28px rgba(180, 83, 9, 0.15)'
              }
            })()

            // Hạng mục đại diện cho thẻ: hạng mục đang chờ bước tiếp theo (nếu có), ngược lại hạng mục đầu
            const repItem = (pkg.items || []).find((it) => it.step !== 'ACCEPTED' && it.step !== 'CANCELLED') || (pkg.items || [])[0]
            const progressRatio = pkg.total_items > 0 ? Math.round((pkg.accepted_items / pkg.total_items) * 100) : 0
            const detailPath = `${basePath}/acceptance/${pkg.id}?${new URLSearchParams({ projectId: pkg.project_id })}`
            const openDetail = () => navigate(detailPath, { state: { acceptanceListSearch: params.toString() } })

            return (
              <div
                key={pkg.id}
                onClick={openDetail}
                style={{
                  border: `1.5px solid ${cfg.border}`,
                  background: cfg.bgTint,
                  transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
                }}
                className="rounded-[20px] overflow-hidden cursor-pointer flex flex-col justify-between  hover:shadow-lg relative group"
              >
                {/* 4px top gradient line */}
                <div className="h-1 w-full" style={{ background: cfg.gradient }} />

                <div className="p-5 flex flex-col justify-between flex-1 gap-4">
                  {/* Hàng 1: Mã gói & Badges */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {/* Dot 10px + Halo 4px */}
                        <div className="relative flex items-center justify-center w-4 h-4 shrink-0 mt-0.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cfg.dot }} />
                          <span className="absolute inset-0 rounded-full" style={{ backgroundColor: cfg.halo }} />
                        </div>
                        {pkg.code && <span title={pkg.code} className="min-w-0 max-w-full truncate font-mono font-bold text-sm text-slate-900">{pkg.code}</span>}
                      </div>

                      {/* Badge trạng thái */}
                      <div className="max-w-full min-w-0">
                        {isClosed ? (
                          <span className="inline-flex max-w-full items-center gap-1.5 px-[14px] py-[5px] rounded-full text-[11px] font-bold bg-[#1A1D20] text-white border border-[#2D3748]">
                            <Icon name="lock" size={13} className="text-[#F47C20]" />
                            <span>ĐÃ ĐÓNG GÓI</span>
                          </span>
                        ) : isPassed ? (
                          <span className="inline-flex max-w-full items-center gap-1.5 px-[14px] py-[5px] rounded-full text-[11px] font-bold bg-[#F0FDF7] text-[#047857] border border-[#A7C4B8]">
                            <Icon name="check_circle" size={13} />
                            <span>{pkg.status_label}</span>
                          </span>
                        ) : isRework ? (
                          <span className="inline-flex max-w-full items-center gap-1.5 px-[14px] py-[5px] rounded-full text-[11px] font-bold bg-[#FEF2F2] text-[#B91C1C] border border-[#E6A8A8]">
                            <Icon name="replay" size={13} />
                            <span>{pkg.status_label}</span>
                          </span>
                        ) : (
                          <span className="inline-flex max-w-full items-center gap-1.5 px-[14px] py-[5px] rounded-full text-[11px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#E3D3AC]">
                            <Icon name="schedule" size={13} />
                            <span>{pkg.status_label}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <h3 className="font-bold text-sm text-slate-900 line-clamp-1 group-hover:text-[#F47C20] transition-colors">
                      {pkg.title}
                    </h3>
                  </div>

                  {/* Ảnh Đối Chứng Trước / Sau */}
                  <PackageThumbs projectId={pkg.project_id} packageId={pkg.id} itemId={repItem?.id} />

                  {/* Thông tin metadata */}
                  <div className="space-y-1.5 text-xs text-slate-600 pt-1 border-t border-slate-100">
                    <div className="flex items-center gap-1.5">
                      <Icon name="near_me" size={14} className="text-slate-400 shrink-0" />
                      <span className="font-medium text-slate-800 truncate">{pkg.project_name}</span>
                    </div>
                    {(pkg.items || []).length > 0 && (
                      <div className="space-y-1" data-testid="card-items">
                        {(pkg.items || []).map((it) => (
                          <div key={it.id} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span title={it.id} className="font-semibold text-slate-800">
                              {it.mode === 'Normal' ? 'Hạng mục thông thường' : it.mode === 'FastTrack' ? 'Hạng mục điều phối nhanh' : 'Hạng mục'}
                            </span>
                            <span className="font-medium text-slate-700 break-words min-w-0">{it.step_label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {pkg.chainage_display?.trim() && pkg.chainage_display !== NO_DATA && <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <Icon name="location_on" size={14} className="text-[#F47C20] shrink-0" />
                      <span className="text-slate-700">{pkg.chainage_display}</span>
                    </div>}
                    {pkg.contractor_name?.trim() && pkg.contractor_name !== NO_DATA && <div className="flex items-center gap-1.5">
                      <Icon name="engineering" size={14} className="text-slate-400 shrink-0" />
                      <span className="truncate">{pkg.contractor_name}</span>
                    </div>}
                  </div>

                  {/* Thanh tiến độ */}
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                      <span>Đã nghiệm thu: {pkg.accepted_items}/{pkg.total_items} hạng mục</span>
                      <span className="font-mono font-bold text-slate-700">{progressRatio}%</span>
                    </div>
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden border border-slate-200/80">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isClosed || isPassed
                            ? 'bg-[#047857]'
                            : isRework
                            ? 'bg-[#B91C1C]'
                            : 'bg-[#F47C20]'
                        }`}
                        style={{ width: `${progressRatio}%` }}
                      />
                    </div>
                  </div>

                  {/* Hàng nút hành động (whitespace-nowrap không bị rớt dòng) */}
                  <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
                    {isClosed ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openDetail()
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-all cursor-pointer bg-white hover:bg-slate-50 text-slate-700 border border-[#E2E5E9] whitespace-nowrap"
                      >
                        <Icon name="inventory_2" size={14} className="text-slate-500" />
                        <span>Xem hồ sơ</span>
                      </button>
                    ) : isPassed ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openDetail()
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-all cursor-pointer bg-[#1A1D20] hover:bg-black text-[#F1E5C6] whitespace-nowrap"
                        title="Tất cả hạng mục đã nghiệm thu"
                      >
                        <Icon name="inventory_2" size={14} className="text-[#F47C20]" />
                        <span>Xem kết quả nghiệm thu</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openDetail()
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-2xs transition-all cursor-pointer bg-[#F47C20] hover:bg-[#B38E1F] text-white whitespace-nowrap"
                      >
                        <span>Vào nghiệm thu</span>
                        <Icon name="arrow_forward" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default AcceptanceList
