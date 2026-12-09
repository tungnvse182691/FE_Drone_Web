import React, { useMemo } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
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

export const AcceptanceList: React.FC = () => {
  const navigate = useNavigate()
  const user = useAuthStore(state => state.user)
  const authEpoch = useAuthStore(state => state.authEpoch)
  const isSupervisorView = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisorView ? '/sup' : '/pm'

  const [params, setParams] = useSearchParams()
  const selectedStatus = params.get('status') || 'ALL'
  const selectedProject = params.get('projectId') || 'ALL'
  const selectedMode = params.get('mode') || 'ALL'
  const selectedPattern = params.get('pattern') || 'ALL'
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
  const statusOf = (err: unknown) => (err as { response?: { status?: number } } | null | undefined)?.response?.status
  const isForbidden =
    statusOf(catalog.error) === 403 ||
    statusOf(rows.error) === 403 ||
    statusOf(list.error) === 403

  // Danh mục dự án được cấp quyền từ projectCatalogQuery (đọc đủ pagination, gồm cả dự án chưa có gói nghiệm thu, không gộp dự án trùng tên)
  const projectsList = useMemo(() => {
    const items = catalog.data ?? []
    const nameCounts = new Map<string, number>()
    for (const proj of items) {
      const key = (proj.name?.trim() || proj.code || proj.id).toLowerCase()
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1)
    }
    return items.map((proj) => {
      const baseName = proj.name?.trim() || proj.code || `#${proj.id.slice(0, 8).toUpperCase()}`
      const isDup = (nameCounts.get(baseName.toLowerCase()) ?? 0) > 1
      const disambiguator = proj.code?.trim() || `#${proj.id.slice(0, 6).toUpperCase()}`
      return {
        id: proj.id,
        name: isDup ? `${baseName} (${disambiguator})` : baseName,
      }
    })
  }, [catalog.data])

  const selectedProjectName = useMemo(
    () => (selectedProject === 'ALL' ? '' : projectsList.find((p) => p.id === selectedProject)?.name || ''),
    [projectsList, selectedProject],
  )

  const projectScopedPackages = useMemo(
    () => (selectedProject === 'ALL' ? packages : packages.filter((pkg) => pkg.project_id === selectedProject)),
    [packages, selectedProject],
  )

  // Lọc dữ liệu theo điều kiện
  const filteredPackages = useMemo(() => {
    return projectScopedPackages.filter((pkg) => {
      let matchStatus = selectedStatus === 'ALL'
      if (selectedStatus === 'CLOSED') {
        matchStatus = Boolean(pkg.is_closed)
      } else if (selectedStatus === 'PASSED') {
        matchStatus = pkg.status === 'PASSED' && !pkg.is_closed
      } else if (selectedStatus !== 'ALL') {
        matchStatus = pkg.status === selectedStatus
      }

      const items = pkg.items || []
      const matchMode = selectedMode === 'ALL' || items.some((it) => it.mode === selectedMode)
      const matchPattern =
        selectedPattern === 'ALL' ||
        items.some((it) => it.execution_pattern?.code === selectedPattern)

      const q = searchQuery.trim().toLowerCase()
      const matchQuery =
        !q ||
        pkg.code.toLowerCase().includes(q) ||
        pkg.id.toLowerCase().includes(q) ||
        pkg.case_code.toLowerCase().includes(q) ||
        pkg.title.toLowerCase().includes(q) ||
        pkg.project_name.toLowerCase().includes(q) ||
        pkg.contractor_name.toLowerCase().includes(q) ||
        pkg.chainage_display.toLowerCase().includes(q) ||
        items.some(
          (it) =>
            (it.task_code && it.task_code.toLowerCase().includes(q)) ||
            it.code.toLowerCase().includes(q) ||
            (it.crew_name && it.crew_name.toLowerCase().includes(q)),
        )
      return matchStatus && matchMode && matchPattern && matchQuery
    })
  }, [projectScopedPackages, selectedStatus, selectedMode, selectedPattern, searchQuery])

  // Thống kê nhanh KPI đúng phạm vi dự án đang xem + tách rõ chờ PM và chờ Giám sát
  const stats = useMemo(() => {
    const total = projectScopedPackages.length
    const pending = projectScopedPackages.filter((p) => p.status === 'PENDING_INSPECTION').length
    const pendingPm = projectScopedPackages.filter((p) =>
      (p.items || []).some((it) => it.step === 'PM_REVIEW' || it.step === 'PM_CONFIRM'),
    ).length
    const pendingSup = projectScopedPackages.filter((p) =>
      (p.items || []).some((it) => it.step === 'SUP_CONFIRM'),
    ).length
    const rework = projectScopedPackages.filter((p) => p.status === 'REWORK_REQUIRED').length
    const closed = projectScopedPackages.filter((p) => p.is_closed).length
    const passed = projectScopedPackages.filter((p) => p.status === 'PASSED' && !p.is_closed).length
    return { total, pending, pendingPm, pendingSup, rework, closed, passed }
  }, [projectScopedPackages])

  return (
    <div className="min-w-0 space-y-6 pb-10 text-[var(--rg-text)]">
      {/* HEADER SECTION & BREADCRUMB */}
      <section className="rg-holo-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[var(--rg-text)] font-display">
              Nghiệm thu gói sửa chữa
            </h1>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#f97316]/12 border border-[#f97316]/35 text-[#f97316]">
              <Icon
                name={isSupervisorView ? 'verified_user' : 'engineering'}
                size={16}
                className="text-[#f97316]"
              />
              <span>{isSupervisorView ? 'Kỹ sư Giám sát' : 'Chỉ huy trưởng (PM)'}</span>
            </div>
          </div>
        </div>

        {list.data && (
          <div className="space-y-2 pt-1">
            <p data-testid="acceptance-kpi-scope" className="text-[11px] text-[var(--rg-text-muted)]">
              Phạm vi thống kê:{' '}
              <strong className="text-[var(--rg-text-secondary)]">
                {selectedProject === 'ALL'
                  ? `Tất cả dự án được cấp quyền (${projectsList.length} dự án)`
                  : selectedProjectName || 'Dự án đang chọn'}
              </strong>
            </p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#f97316]" />
                  <span className="text-[11px] text-[var(--rg-text-muted)] font-bold uppercase tracking-wider">Tổng số gói thi công</span>
                </div>
                <div className="text-2xl font-extrabold text-[var(--rg-text)] font-display pt-1">{stats.total}</div>
              </div>

              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  <span className="text-[11px] text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider">Chờ nghiệm thu</span>
                </div>
                <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 font-display pt-1">{stats.pending}</div>
                <div data-testid="acceptance-pending-breakdown" className="text-[11px] text-[var(--rg-text-secondary)] flex flex-wrap gap-x-2.5 gap-y-0.5">
                  <span>Chờ PM: <strong>{stats.pendingPm}</strong></span>
                  <span>Chờ Giám sát: <strong>{stats.pendingSup}</strong></span>
                </div>
              </div>

              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  <span className="text-[11px] text-rose-600 dark:text-rose-400 font-bold uppercase tracking-wider">Yêu cầu sửa lại</span>
                </div>
                <div className="text-2xl font-extrabold text-rose-600 dark:text-rose-400 font-display pt-1">{stats.rework}</div>
              </div>

              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold uppercase tracking-wider">Đã nghiệm thu xong</span>
                </div>
                <div className="flex items-baseline gap-2 pt-1">
                  <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-display">{stats.passed + stats.closed}</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* FILTER & TOOLBAR */}
      <section className="rg-holo-card rounded-2xl p-4 space-y-3">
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
                type="button"
                onClick={() => setFilter('status', tab.id)}
                aria-pressed={selectedStatus === tab.id}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                  selectedStatus === tab.id
                    ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                    : 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:border-[#f97316]/50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-stretch sm:items-center gap-2">
            <div className="relative">
              <Icon name="search" size={16} className="text-[var(--rg-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Tìm gói nghiệm thu"
                placeholder="Tìm mã nhiệm vụ, mã gói, tên gói, dự án..."
                value={searchQuery}
                onChange={(e) => setFilter('q', e.target.value)}
                className="rg-field !pl-9 h-9 w-full sm:w-64"
              />
            </div>

            <select
              aria-label="Chế độ sửa chữa"
              data-testid="acceptance-mode-filter"
              value={selectedMode}
              onChange={(e) => setFilter('mode', e.target.value)}
              className="rg-field h-9 text-xs font-semibold cursor-pointer"
            >
              <option value="ALL">Tất cả chế độ</option>
              <option value="Normal">Thông thường (Normal)</option>
              <option value="FastTrack">Xử lý nhanh (Fast Track)</option>
            </select>

            <select
              aria-label="Hình thức thực hiện"
              data-testid="acceptance-pattern-filter"
              value={selectedPattern}
              onChange={(e) => setFilter('pattern', e.target.value)}
              className="rg-field h-9 text-xs font-semibold cursor-pointer"
            >
              <option value="ALL">Tất cả hình thức</option>
              <option value="ONLINE">Trực tuyến (Online)</option>
              <option value="NORMAL_OFFLINE">Ngoại tuyến (Offline)</option>
              <option value="HYBRID">Kết hợp (Hybrid)</option>
              <option value="FULL_SIGNED">Ký ngoại tuyến (FULL_SIGNED)</option>
              <option value="MIXED">Kết hợp nguồn thời gian (MIXED)</option>
            </select>

            <div className="relative min-w-0">
              <select
                aria-label="Dự án"
                data-testid="acceptance-project-filter"
                disabled={catalog.isLoading || catalog.isError}
                value={selectedProject}
                onChange={(e) => setFilter('projectId', e.target.value)}
                className="rg-field w-full sm:max-w-64 h-9 font-semibold cursor-pointer disabled:opacity-60"
              >
                <option value="ALL">
                  {catalog.isLoading
                    ? 'Đang tải danh mục dự án...'
                    : catalog.isError
                      ? 'Lỗi tải danh mục dự án'
                      : `Tất cả dự án bảo hành (${projectsList.length})`}
                </option>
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
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-sm text-[var(--rg-text)] bg-rose-500/12 border border-rose-500/35 rounded-xl">
          <p>Không cập nhật được danh sách nghiệm thu. Đang hiển thị dữ liệu lần tải trước.</p>
          <button type="button" onClick={refetch} className="rounded-lg border border-rose-500/35 bg-[var(--rg-surface-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--rg-text)] hover:border-[#f97316]/60 cursor-pointer">Thử lại</button>
        </div>
      )}
      {isLoading ? (
        <div role="status" className="rg-holo-card flex items-center justify-center p-10 rounded-2xl text-[var(--rg-text-secondary)]">
          <Icon name="sync" size={20} className="animate-spin text-[#f97316] mr-2" />
          <span className="text-xs font-semibold">Đang tải danh sách gói nghiệm thu...</span>
        </div>
      ) : isForbidden ? (
        <div role="alert" data-testid="acceptance-forbidden" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-[var(--rg-text)] bg-amber-500/12 border border-amber-500/35 rounded-xl">
          <p>Bạn không có quyền truy cập danh sách nghiệm thu hoặc danh mục dự án này (HTTP 403).</p>
        </div>
      ) : readError && !list.data ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm text-[var(--rg-text)] bg-rose-500/12 border border-rose-500/35 rounded-xl">
          <p>Không thể tải danh sách nghiệm thu. Vui lòng thử lại.</p>
          <button type="button" onClick={refetch} className="rounded-lg border border-rose-500/35 bg-[var(--rg-surface-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--rg-text)] hover:border-[#f97316]/60 cursor-pointer">Thử lại</button>
        </div>
      ) : filteredPackages.length === 0 ? (
        <div className="rg-holo-card text-center p-10 rounded-2xl space-y-2">
          <p className="text-sm font-semibold text-[var(--rg-text)]">
            {projectScopedPackages.length === 0
              ? selectedProject === 'ALL'
                ? 'Chưa có gói nghiệm thu'
                : 'Dự án đang chọn chưa có gói nghiệm thu'
              : 'Không tìm thấy gói nghiệm thu phù hợp'}
          </p>
          {(packages.length > 0 || selectedProject !== 'ALL') && (
            <p className="text-xs text-[var(--rg-text-muted)]">Thử thay đổi bộ lọc dự án, trạng thái hoặc từ khóa tìm kiếm.</p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPackages.map((pkg) => {
            const isClosed = Boolean(pkg.is_closed)
            const isPassed = pkg.status === 'PASSED' && !isClosed
            const isRework = pkg.status === 'REWORK_REQUIRED'

            // Hạng mục đại diện cho thẻ: hạng mục đang chờ bước tiếp theo (nếu có), ngược lại hạng mục đầu
            const repItem = (pkg.items || []).find((it) => it.step !== 'ACCEPTED' && it.step !== 'CANCELLED') || (pkg.items || [])[0]
            const progressRatio = pkg.total_items > 0 ? Math.round((pkg.accepted_items / pkg.total_items) * 100) : 0
            const detailPath = `${basePath}/acceptance/${pkg.id}?${new URLSearchParams({ projectId: pkg.project_id })}`
            const openDetail = () => navigate(detailPath, { state: { acceptanceListSearch: params.toString() } })

            return (
              <div
                key={pkg.id}
                role="button"
                tabIndex={0}
                onClick={openDetail}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    openDetail()
                  }
                }}
                className="rg-holo-card p-5 cursor-pointer flex flex-col justify-between gap-4 hover:border-[#f97316]/60 transition-all group text-left"
              >
                {/* Hàng 1: Mã gói & Badges */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      {pkg.code && (
                        <span title={pkg.code} className="min-w-0 max-w-full truncate font-mono font-bold text-xs text-[#f97316] bg-[#f97316]/12 border border-[#f97316]/30 px-2.5 py-0.5 rounded-lg">
                          {pkg.code}
                        </span>
                      )}
                    </div>

                    {/* Badge trạng thái */}
                    <div className="max-w-full min-w-0">
                      {isClosed ? (
                        <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--rg-surface-subtle)] text-[var(--rg-text-secondary)] border border-[var(--rg-border)]">
                          <Icon name="lock" size={13} className="text-[#f97316]" />
                          <span>ĐÃ ĐÓNG GÓI</span>
                        </span>
                      ) : isPassed ? (
                        <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/35">
                          <Icon name="check_circle" size={13} />
                          <span>{pkg.status_label}</span>
                        </span>
                      ) : isRework ? (
                        <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-500 border border-rose-500/35">
                          <Icon name="replay" size={13} />
                          <span>{pkg.status_label}</span>
                        </span>
                      ) : (
                        <span className="inline-flex max-w-full items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/35">
                          <Icon name="schedule" size={13} />
                          <span>{pkg.status_label}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="font-display font-bold text-sm text-[var(--rg-text)] line-clamp-2 group-hover:text-[#f97316] transition-colors">
                    {pkg.title}
                  </h3>
                </div>

                {/* Ảnh Đối Chứng Trước / Sau */}
                <PackageThumbs projectId={pkg.project_id} packageId={pkg.id} itemId={repItem?.id} />

                {/* Thông tin metadata */}
                <div className="space-y-1.5 text-xs text-[var(--rg-text-secondary)] pt-2 border-t border-[var(--rg-border)]">
                  <div className="flex items-center gap-1.5">
                    <Icon name="near_me" size={14} className="text-[var(--rg-text-muted)] shrink-0" />
                    <span className="font-medium text-[var(--rg-text)] truncate">{pkg.project_name}</span>
                  </div>
                  {(pkg.items || []).length > 0 && (
                    <div className="space-y-1.5" data-testid="card-items">
                      {(pkg.items || []).slice(0, 3).map((it) => {
                        const shortTaskCode = it.task_code
                          ? it.task_code.length > 18
                            ? `${it.task_code.slice(0, 15)}…`
                            : it.task_code
                          : null
                        return (
                          <div key={it.id} className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] px-2.5 py-1.5 space-y-1 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[var(--rg-text)]">
                                {it.mode === 'Normal' ? 'Thông thường' : it.mode === 'FastTrack' ? 'Xử lý nhanh' : 'Hạng mục'}
                              </span>
                              {it.execution_pattern?.determinable && (
                                <span
                                  data-testid="card-item-pattern"
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                                    it.execution_pattern.code === 'ONLINE'
                                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                                      : it.execution_pattern.code === 'HYBRID'
                                        ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25'
                                        : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25'
                                  }`}
                                >
                                  {it.execution_pattern.shortLabel}
                                </span>
                              )}
                              {shortTaskCode && (
                                <span
                                  data-testid="card-item-task-code"
                                  title={it.task_code || undefined}
                                  className="font-mono text-[10px] font-semibold text-[#f97316] bg-[#f97316]/10 border border-[#f97316]/25 px-1.5 py-0.5 rounded"
                                >
                                  {shortTaskCode}
                                </span>
                              )}
                            </div>
                            <div className="font-medium text-[var(--rg-text-secondary)] break-words min-w-0">
                              {it.step_label}
                            </div>
                          </div>
                        )
                      })}
                      {(pkg.items || []).length > 3 && (
                        <p className="text-[11px] text-[var(--rg-text-muted)] font-medium">
                          +{(pkg.items || []).length - 3} hạng mục khác trong gói
                        </p>
                      )}
                    </div>
                  )}
                  {pkg.chainage_display?.trim() && pkg.chainage_display !== NO_DATA && <div className="flex items-center gap-1.5 font-mono text-[11px]">
                    <Icon name="location_on" size={14} className="text-[#f97316] shrink-0" />
                    <span className="text-[var(--rg-text-secondary)]">{pkg.chainage_display}</span>
                  </div>}
                  {pkg.contractor_name?.trim() && pkg.contractor_name !== NO_DATA && <div className="flex items-center gap-1.5 text-[11px]">
                    <Icon name="engineering" size={14} className="text-[var(--rg-text-muted)] shrink-0" />
                    <span className="truncate">{pkg.contractor_name}</span>
                  </div>}
                </div>

                {/* Thanh tiến độ */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--rg-text-muted)]">
                    <span>Đã nghiệm thu: {pkg.accepted_items}/{pkg.total_items} hạng mục</span>
                    <span className="font-mono font-bold text-[#f97316]">{progressRatio}%</span>
                  </div>
                  <div className="w-full bg-[var(--rg-surface-subtle)] h-1.5 rounded-full overflow-hidden border border-[var(--rg-border)]">
                    <div
                      className={`h-full rounded-full rg-bar-fill ${
                        isClosed || isPassed
                          ? 'bg-emerald-500'
                          : isRework
                          ? 'bg-rose-500'
                          : 'bg-gradient-to-r from-[#f97316] to-[#fb923c]'
                      }`}
                      style={{ width: `${progressRatio}%` }}
                    />
                  </div>
                </div>

                {/* Hàng nút hành động (whitespace-nowrap không bị rớt dòng) */}
                <div className="pt-2 border-t border-[var(--rg-border)] flex items-center justify-end">
                  {isClosed ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        openDetail()
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-[var(--rg-surface-subtle)] hover:border-[#f97316]/60 text-[var(--rg-text)] border border-[var(--rg-border)] whitespace-nowrap"
                    >
                      <Icon name="inventory_2" size={14} className="text-[var(--rg-text-muted)]" />
                      <span>Xem hồ sơ</span>
                    </button>
                  ) : isPassed ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        openDetail()
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer bg-[var(--rg-surface-subtle)] hover:border-[#f97316]/60 text-[var(--rg-text)] border border-[var(--rg-border)] whitespace-nowrap"
                      title="Tất cả hạng mục đã nghiệm thu"
                    >
                      <Icon name="inventory_2" size={14} className="text-[#f97316]" />
                      <span>Xem kết quả nghiệm thu</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        openDetail()
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer bg-[#f97316] hover:bg-[#ea580c] text-white whitespace-nowrap shadow-xs"
                    >
                      <span>Vào nghiệm thu</span>
                      <Icon name="arrow_forward" size={14} />
                    </button>
                  )}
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
