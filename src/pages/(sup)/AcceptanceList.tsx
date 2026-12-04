import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Archive,
  ArrowRight,
  CheckCircle2,
  Clock3,
  HardHat,
  MapPin,
  Navigation,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageHeader } from '../../components/ui/PageHeader'
import {
  CountUpNumber,
  EmptyState,
  ErrorState,
  SkeletonLayout,
  StaggerReveal,
} from '../../components/ui/StateBlocks'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { acceptanceService, AcceptancePackage } from '../../api/services/acceptanceService'
import { PackageThumbs } from './evidence-closeout/PackageThumbs'

export const AcceptanceList: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const isSupervisorView = user?.role === RoleCode.SUPERVISOR
  const basePath = isSupervisorView ? '/sup' : '/pm'

  const [packages, setPackages] = useState<AcceptancePackage[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL')
  const [selectedProject, setSelectedProject] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    const fetchPackages = async () => {
      try {
        setIsLoading(true)
        setLoadError(null)
        const data = await acceptanceService.getAcceptancePackages()
        if (isMounted) setPackages(data)
      } catch (err) {
        console.error('Lỗi khi tải danh sách nghiệm thu:', err)
        const r = err as {
          response?: { status?: number; data?: { detail?: string; title?: string } }
          message?: string
        }
        if (isMounted) {
          setLoadError(
            (r.response?.status ? `HTTP ${r.response.status}: ` : '') +
              (r.response?.data?.detail ||
                r.response?.data?.title ||
                r.message ||
                'Lỗi không xác định'),
          )
        }
      } finally {
        if (isMounted) setIsLoading(false)
      }
    }
    fetchPackages()
    return () => {
      isMounted = false
    }
  }, [])

  const projectsList = useMemo(() => {
    const map = new Map<string, string>()
    packages.forEach((p) => map.set(p.project_id, p.project_name))
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }))
  }, [packages])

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

  const stats = useMemo(() => {
    const total = packages.length
    const pending = packages.filter((p) => p.status === 'PENDING_INSPECTION').length
    const rework = packages.filter((p) => p.status === 'REWORK_REQUIRED').length
    const closed = packages.filter((p) => p.is_closed).length
    const passed = packages.filter((p) => p.status === 'PASSED' && !p.is_closed).length
    return { total, pending, rework, closed, passed }
  }, [packages])

  return (
    <div className="space-y-6 pb-16">
      <PageHeader
        breadcrumbs={[
          { label: 'Tổng quan', to: `${basePath}/dashboard` },
          { label: 'Nghiệm thu chất lượng' },
        ]}
        title="Hồ sơ nghiệm thu & đối chứng"
        subtitle="Kiểm tra ảnh trước/sau thi công và xác nhận hoàn thành hạng mục."
        badge={
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#f97316]/15 border border-[#f97316]/35 text-[#f97316]">
            {isSupervisorView ? (
              <ShieldCheck className="w-3.5 h-3.5" />
            ) : (
              <HardHat className="w-3.5 h-3.5" />
            )}
            <span>{isSupervisorView ? 'Kỹ sư Giám sát' : 'Chỉ huy trưởng (PM)'}</span>
          </span>
        }
      />

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Tổng số gói thi công', value: stats.total, dot: 'bg-[#f97316]', text: 'text-[var(--rg-text)]' },
          { label: 'Chờ nghiệm thu', value: stats.pending, dot: 'bg-amber-500', text: 'text-amber-400' },
          { label: 'Yêu cầu sửa lại', value: stats.rework, dot: 'bg-rose-500', text: 'text-rose-400' },
          {
            label: 'Đã nghiệm thu xong',
            value: stats.passed + stats.closed,
            dot: 'bg-emerald-500',
            text: 'text-emerald-400',
          },
        ].map((kpi, idx) => (
          <StaggerReveal key={kpi.label} index={idx}>
            <div className="rg-holo-card p-5 space-y-2">
              <div className="flex items-center gap-2">
                <span className={`w-2.5 h-2.5 rounded-full ${kpi.dot}`} />
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--rg-text-muted)]">
                  {kpi.label}
                </span>
              </div>
              <div className={`font-display text-3xl font-extrabold ${kpi.text}`}>
                <CountUpNumber value={kpi.value} />
              </div>
            </div>
          </StaggerReveal>
        ))}
      </div>

      {/* Filters */}
      <section className="rg-holo-card p-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {[
              { id: 'ALL', label: 'Tất cả' },
              { id: 'PENDING_INSPECTION', label: 'Chờ nghiệm thu' },
              { id: 'REWORK_REQUIRED', label: 'Cần sửa lại' },
              { id: 'PASSED', label: 'Đã nghiệm thu xong' },
            ].map((tab) => {
              const active = selectedStatus === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSelectedStatus(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                    active
                      ? 'bg-[#f97316] text-white border-[#ea580c] shadow-xs'
                      : 'bg-[var(--rg-surface-subtle)] border-[var(--rg-border)] text-[var(--rg-text-secondary)] hover:border-[#f97316]/50'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--rg-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Tìm mã gói, mã vụ việc, lý trình..."
                aria-label="Tìm kiếm gói nghiệm thu"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="rg-field !pl-9 w-full sm:w-64"
              />
            </div>

            <select
              aria-label="Lọc theo dự án"
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="rg-field w-full sm:w-auto font-semibold"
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
      </section>

      {loadError && (
        <ErrorState
          title="Không tải được danh sách nghiệm thu"
          message={loadError}
        />
      )}

      {isLoading ? (
        <SkeletonLayout variant="grid" />
      ) : filteredPackages.length === 0 ? (
        <EmptyState
          title="Không tìm thấy gói nghiệm thu phù hợp"
          description="Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPackages.map((pkg, idx) => {
            const isClosed = Boolean(pkg.is_closed)
            const isPassed = pkg.status === 'PASSED' && !isClosed
            const isRework = pkg.status === 'REWORK_REQUIRED'
            const repItem =
              (pkg.items || []).find((it) => it.step !== 'ACCEPTED' && it.step !== 'CANCELLED') ||
              (pkg.items || [])[0]
            const progressRatio =
              pkg.total_items > 0 ? Math.round((pkg.accepted_items / pkg.total_items) * 100) : 0

            return (
              <StaggerReveal key={pkg.id} index={idx}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => navigate(`${basePath}/acceptance/${pkg.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      navigate(`${basePath}/acceptance/${pkg.id}`)
                    }
                  }}
                  className="rg-holo-card p-5 cursor-pointer flex flex-col justify-between gap-4 h-full hover:border-[#f97316]/60 transition-all group text-left"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span className="font-mono font-bold text-xs text-[#f97316] bg-[#f97316]/12 border border-[#f97316]/30 px-2.5 py-0.5 rounded-lg">
                        {pkg.code || 'Chưa có mã gói'}
                      </span>

                      {isClosed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-secondary)]">
                          ĐÃ ĐÓNG GÓI
                        </span>
                      ) : isPassed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 border border-emerald-500/35 text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>{pkg.status_label}</span>
                        </span>
                      ) : isRework ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 border border-rose-500/35 text-rose-400">
                          <RefreshCw className="w-3 h-3" />
                          <span>{pkg.status_label}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 border border-amber-500/35 text-amber-400">
                          <Clock3 className="w-3 h-3" />
                          <span>{pkg.status_label}</span>
                        </span>
                      )}
                    </div>

                    <h3 className="font-display font-bold text-sm text-[var(--rg-text)] group-hover:text-[#f97316] transition-colors line-clamp-2">
                      {pkg.title}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2" onClick={(e) => e.stopPropagation()}>
                    <PackageThumbs
                      projectId={pkg.project_id}
                      packageId={pkg.id}
                      itemId={repItem?.id}
                    />
                  </div>

                  <div className="space-y-1.5 text-xs text-[var(--rg-text-secondary)] pt-2 border-t border-[var(--rg-border)]">
                    <div className="flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-[var(--rg-text-muted)] shrink-0" />
                      <span className="font-medium text-[var(--rg-text)] truncate">
                        {pkg.project_name}
                      </span>
                    </div>
                    {(pkg.items || []).length > 0 && (
                      <div className="space-y-1" data-testid="card-items">
                        {(pkg.items || []).map((it) => (
                          <div key={it.id} className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="font-mono font-semibold text-[#f97316]">
                              {it.code}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-muted)]">
                              {it.mode}
                            </span>
                            <span className="text-[var(--rg-text-secondary)] break-words">
                              {it.step_label}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 font-mono text-[11px]">
                      <MapPin className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
                      <span>{pkg.chainage_display}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <HardHat className="w-3.5 h-3.5 text-[var(--rg-text-muted)] shrink-0" />
                      <span className="truncate">{pkg.contractor_name}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-[var(--rg-text-muted)]">
                      <span>
                        Đã nghiệm thu: {pkg.accepted_items}/{pkg.total_items} hạng mục
                      </span>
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

                  <div
                    className="pt-2 border-t border-[var(--rg-border)] flex justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ArcButton
                      variant={isClosed || isPassed ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={() => navigate(`${basePath}/acceptance/${pkg.id}`)}
                    >
                      {isClosed || isPassed ? <Archive className="w-3.5 h-3.5" /> : null}
                      <span>
                        {isClosed
                          ? 'Xem hồ sơ'
                          : isPassed
                          ? 'Xem kết quả'
                          : 'Vào nghiệm thu'}
                      </span>
                      {!isClosed && !isPassed && <ArrowRight className="w-3.5 h-3.5" />}
                    </ArcButton>
                  </div>
                </div>
              </StaggerReveal>
            )
          })}
        </div>
      )}
    </div>
  )
}

export default AcceptanceList
