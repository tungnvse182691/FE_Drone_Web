import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Moon, RefreshCw, Sparkles, Sun, Zap, AlertTriangle, Layers } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { ActionButton } from '@/components/arc/action-button/action-button'
import { ConfirmMorph } from '@/components/arc/confirm-morph/confirm-morph'
import { HoldToConfirm } from '@/components/arc/hold-to-confirm/hold-to-confirm'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import {
  AiProcessingIndicator,
  BackgroundRefreshPill,
  ConflictRecoveryBanner,
  CountUpNumber,
  EmptyState,
  ErrorState,
  MediaLoadingOverlay,
  NoSearchResultsState,
  OfflineBanner,
  PartialFailureBanner,
  PermissionDeniedState,
  PrerequisiteMissingState,
  ResourceNotFoundState,
  RouteSuspenseFallback,
  SelectProjectState,
  SessionBootstrapSplash,
  SessionRecoveryPanel,
  SkeletonLayout,
  StaggerReveal,
  UploadProgressBar,
  ValidationErrorAlert,
  type SkeletonVariant,
} from '../../components/ui/StateBlocks'
import { RouteErrorBoundary } from '../../components/ui/ErrorBoundaries'
import { useThemeStore } from '../../store/themeStore'
import { useToastStore } from '../../store/toastStore'
import { RoleCode } from '../../types/enums'

const SKELETON_VARIANTS: SkeletonVariant[] = ['dashboard', 'table', 'grid', 'split', 'detail']

const CrashWidget: React.FC = () => {
  const [shouldCrash, setShouldCrash] = useState(false)

  if (shouldCrash) {
    const err = new Error(
      'Simulated render failure at CrashWidget (CrashWidget.tsx:42) Bearer secret_tok_999',
    ) as Error & { correlationId?: string }
    err.correlationId = 'ERR-LAB-2026'
    throw err
  }

  return (
    <div className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-muted)] p-4 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1 min-w-0">
        <p className="text-sm font-semibold text-[var(--rg-text)]">Sandbox bảo vệ Render ErrorBoundary</p>
        <p className="text-xs text-[var(--rg-text-secondary)]">
          Kích hoạt lỗi có chủ đích kèm đường dẫn stack và Bearer token giả lập để xác minh cơ chế ẩn thông tin nhạy cảm &amp; giữ lại mã đối chiếu <code className="font-mono">ERR-LAB-2026</code>.
        </p>
      </div>
      <ArcButton
        variant="danger"
        size="sm"
        data-testid="lab-crash-btn"
        onClick={() => setShouldCrash(true)}
      >
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Giả lập sập widget</span>
      </ArcButton>
    </div>
  )
}

export const SystemExperienceLab: React.FC = () => {
  const theme = useThemeStore((s) => s.theme)
  const setTheme = useThemeStore((s) => s.setTheme)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [nprogressActive, setNprogressActive] = useState(false)
  const [skeletonVariant, setSkeletonVariant] = useState<SkeletonVariant>('dashboard')
  const [searchQuery, setSearchQuery] = useState('QL1A-Km999')
  const [conflictDraft, setConflictDraft] = useState('')
  const [conflictReloading, setConflictReloading] = useState(false)
  const [conflictNotice, setConflictNotice] = useState('Bản ghi đã được cập nhật từ phiên khác trước khi bạn lưu.')
  const [actionCount, setActionCount] = useState(0)
  const [holdCount, setHoldCount] = useState(0)
  const [kpiCount, setKpiCount] = useState(142)

  const holoRef = useRef<HTMLDivElement | null>(null)
  const coordReadoutRef = useRef<HTMLSpanElement | null>(null)
  const coordRafRef = useRef(0)

  useEffect(() => {
    const root = document.documentElement
    if (reducedMotion) root.setAttribute('data-reduced-motion', 'true')
    else root.removeAttribute('data-reduced-motion')
    return () => {
      root.removeAttribute('data-reduced-motion')
    }
  }, [reducedMotion])

  useEffect(() => () => {
    if (coordRafRef.current) cancelAnimationFrame(coordRafRef.current)
  }, [])

  const updateHoloReadout = useCallback(() => {
    if (coordRafRef.current) return
    coordRafRef.current = requestAnimationFrame(() => {
      coordRafRef.current = 0
      const el = holoRef.current
      const out = coordReadoutRef.current
      if (!el || !out) return
      const mx = el.style.getPropertyValue('--mx') || 'chưa di chuyển'
      const my = el.style.getPropertyValue('--my') || 'chưa di chuyển'
      out.textContent = `--mx: ${mx} | --my: ${my}`
    })
  }, [])

  const handleStressToasts = () => {
    const store = useToastStore.getState()
    store.dismiss()
    store.critical('Cảnh báo đối soát bắt buộc 409/412 — không được bị đẩy mất khi hàng đợi đầy')
    store.reconcile('Đang giữ khóa đối soát bản ghi nghiệm thu trên máy chủ')
    for (let i = 1; i <= 14; i++) {
      store.show(i % 2 === 0 ? 'success' : 'info', `Thông báo thường #${i}: cập nhật trạng thái hàng đợi đồng bộ`)
    }
  }

  const handleConflictReload = () => {
    setConflictReloading(true)
    window.setTimeout(() => {
      setConflictReloading(false)
      setConflictNotice('Đã nạp bản mới nhất từ BE (ETag W/"rg-v43"). Bản nháp người dùng vẫn được giữ nguyên.')
      useToastStore.getState().info('Đã đọc lại trạng thái mới nhất từ máy chủ.')
    }, 180)
  }

  return (
    <div
      data-testid="system-experience-lab"
      className="min-h-screen bg-[var(--rg-canvas)] text-[var(--rg-text)] pb-20"
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--rg-border)] bg-[var(--rg-surface-strong)]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--rg-brand-soft)] text-[var(--accent-ink,#f97316)] border border-[var(--rg-border-strong)]">
                <Sparkles className="w-4 h-4" />
              </span>
              <h1 className="text-base sm:text-lg font-bold tracking-tight">
                RoadGuard V2 — Wave 1 System Experience Lab
              </h1>
            </div>
            <p className="text-xs text-[var(--rg-text-secondary)] mt-0.5">
              19 trạng thái &amp; thành phần tích hợp thật (DEV / Preview Lab) · Solar Orange + Holographic Infrastructure OS
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/component-lab"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-3 text-xs font-medium text-[var(--rg-text)] hover:bg-[var(--rg-surface-muted)]"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Forms &amp; Controls Lab</span>
            </Link>
            <ArcButton
              variant={theme === 'light' ? 'primary' : 'secondary'}
              size="sm"
              data-testid="lab-theme-light"
              onClick={() => setTheme('light')}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </ArcButton>
            <ArcButton
              variant={theme === 'dark' ? 'primary' : 'secondary'}
              size="sm"
              data-testid="lab-theme-dark"
              onClick={() => setTheme('dark')}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </ArcButton>
            <ArcButton
              variant={reducedMotion ? 'primary' : 'secondary'}
              size="sm"
              data-testid="lab-reduced-motion-toggle"
              onClick={() => setReducedMotion((v) => !v)}
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{reducedMotion ? 'Giảm chuyển động: BẬT' : 'Giảm chuyển động: TẮT'}</span>
            </ArcButton>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-8 min-w-0">
        {/* Section 1: Bootstrap, Route Progress & Skeletons */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">1–4. Khởi tạo phiên, Điều hướng NProgress, Skeleton 5 biến thể &amp; Đồng bộ nền</h2>
            <BackgroundRefreshPill label="Đang cập nhật dữ liệu mới..." />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rg-holo-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">1. Session Bootstrap Splash (LDRS Ring + Arc TextShimmer)</h3>
              </div>
              <SessionBootstrapSplash className="!min-h-0 !py-2" />
            </div>

            <div className="rg-holo-card p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">2. RouteSuspenseFallback + NProgress</h3>
                <ArcButton
                  variant={nprogressActive ? 'danger' : 'primary'}
                  size="sm"
                  data-testid="lab-nprogress-toggle"
                  onClick={() => setNprogressActive((v) => !v)}
                >
                  <span>{nprogressActive ? 'Dừng RouteSuspenseFallback' : 'Kích hoạt NProgress Route'}</span>
                </ArcButton>
              </div>
              <p className="text-xs text-[var(--rg-text-secondary)]">
                Thanh tiến trình <code className="font-mono">#nprogress</code> Solar Orange chỉ khởi chạy khi <code className="font-mono">RouteSuspenseFallback</code> thực sự mount và tự hoàn tất khi unmount.
              </p>
              {nprogressActive ? (
                <div className="border border-[var(--rg-border)] rounded-xl p-3 max-h-64 overflow-hidden">
                  <RouteSuspenseFallback variant="dashboard" />
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--rg-border)] p-5 text-xs text-[var(--rg-text-muted)]">
                  Bấm nút phía trên để nạp route lười và quan sát thanh <code className="font-mono">#nprogress</code> ở cạnh trên cùng.
                </div>
              )}
            </div>
          </div>

          <div className="rg-holo-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">3. SkeletonLayout — 5 biến thể dùng chung (Arc Skeleton)</h3>
              <div className="flex flex-wrap gap-1.5">
                {SKELETON_VARIANTS.map((v) => (
                  <ArcButton
                    key={v}
                    variant={skeletonVariant === v ? 'primary' : 'secondary'}
                    size="sm"
                    data-testid={`lab-skeleton-variant-${v}`}
                    onClick={() => setSkeletonVariant(v)}
                  >
                    <span>{v}</span>
                  </ArcButton>
                ))}
              </div>
            </div>
            <SkeletonLayout variant={skeletonVariant} />
          </div>
        </section>

        {/* Section 2: Action Controls, AI, Media & Progress */}
        <section className="space-y-4">
          <h2 className="text-base font-bold">5–8 &amp; 19. Nút xác nhận Arc, AI Processing (LDRS), Media/Map HUD, Progress &amp; CountUp</h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rg-holo-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">5. ActionButton, ConfirmMorph &amp; HoldToConfirm</h3>
                <div className="text-xs font-mono text-[var(--rg-text-secondary)]">
                  Xác nhận: <CountUpNumber value={kpiCount + actionCount + holdCount} className="font-bold text-[var(--accent-ink,#f97316)]" />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <ActionButton
                  label="Gửi đồng bộ"
                  pendingLabel="Đang gửi..."
                  successLabel="Đã tiếp nhận"
                  onAction={async () => {
                    await new Promise((r) => window.setTimeout(r, 260))
                    setActionCount((c) => c + 1)
                    useToastStore.getState().success('ActionButton đã hoàn tất thao tác mẫu.')
                  }}
                />
                <ConfirmMorph
                  label="Thu hồi phiên"
                  prompt="Thu hồi thiết bị này?"
                  confirmLabel="Xác nhận"
                  cancelLabel="Hủy"
                  pendingLabel="Đang xử lý..."
                  doneLabel="Đã thu hồi"
                  onConfirm={async () => {
                    await new Promise((r) => window.setTimeout(r, 220))
                  }}
                />
                <HoldToConfirm
                  label="Giữ 1s để khóa hồ sơ"
                  confirmedLabel="Đã khóa an toàn"
                  tone="danger"
                  duration={950}
                  onConfirm={() => {
                    setHoldCount((c) => c + 1)
                    useToastStore.getState().warning('HoldToConfirm đã kích hoạt khóa hồ sơ.')
                  }}
                />
                <ArcButton variant="secondary" size="sm" onClick={() => setKpiCount((k) => k + 18)}>
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Tăng CountUp</span>
                </ArcButton>
              </div>
              <div className="pt-1 flex flex-wrap gap-2">
                <StaggerReveal index={0} className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-muted)] px-3 py-2 text-xs">
                  Hạng mục Stagger #1
                </StaggerReveal>
                <StaggerReveal index={1} className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-muted)] px-3 py-2 text-xs">
                  Hạng mục Stagger #2
                </StaggerReveal>
                <StaggerReveal index={2} className="rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface-muted)] px-3 py-2 text-xs">
                  Hạng mục Stagger #3
                </StaggerReveal>
              </div>
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <h3 className="text-sm font-semibold">6–8. AI Waveform/Ring (LDRS), Media/Map HUD &amp; Upload Progress</h3>
              <AiProcessingIndicator
                variant="waveform"
                title="Đang trích xuất &amp; đối soát phân tích AI nền"
                description="Hiển thị trạng thái thật từ máy chủ (không bịa ETA hay phần trăm giả lập)."
                onCancel={() => useToastStore.getState().info('Đã gửi tín hiệu dừng hiển thị thử nghiệm.')}
              />
              <AiProcessingIndicator
                variant="ring"
                title="Worker xuất hồ sơ bất đồng bộ đang xử lý..."
                description="Trạng thái RUNNING từ hàng đợi máy chủ."
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MediaLoadingOverlay label="Đang tải bản đồ tuyến hành lang..." hint="MapLibre WMS/Vector" />
                <MediaLoadingOverlay label="Đang mở luồng video HTTP Range 206..." hint="Nạp metadata MP4" onCancel={() => {}} />
              </div>
              <UploadProgressBar label="Tiến trình tải tệp lên (determinate thật từ Axios)" value={64} max={100} />
              <UploadProgressBar label="Đang xác minh checksum SHA-256 trên máy chủ..." value={null} max={null} />
            </div>
          </div>
        </section>

        {/* Section 3: Alerts, Empty, Search & Error / Recovery */}
        <section data-testid="lab-section-errors" className="space-y-4">
          <h2 className="text-base font-bold">9–16. Alert 4 sắc thái, Empty/Search, 401/403/404/500, Offline, ErrorBoundary &amp; Đối soát 409/412</h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rg-holo-card p-5 space-y-3">
              <h3 className="text-sm font-semibold">9. Arc Alert (4 tones) &amp; ValidationErrorAlert</h3>
              <ArcAlert tone="info" title="Thông tin đồng bộ">
                <span>Dữ liệu được đối chiếu trực tiếp qua WebSession + X-CSRF-TOKEN.</span>
              </ArcAlert>
              <ArcAlert tone="success" title="Xác nhận thành công">
                <span>Hồ sơ nghiệm thu đã lưu với ETag hợp lệ trên máy chủ.</span>
              </ArcAlert>
              <ArcAlert tone="warning" title="Lưu ý giới hạn phạm vi">
                <span>Một số tệp video cũ chỉ hỗ trợ phát bản xem trước H.264.</span>
              </ArcAlert>
              <ArcAlert tone="danger" title="Lỗi xác thực yêu cầu">
                <span>Không thể gửi lại thao tác khi chưa đọc lại phiên bản mới nhất.</span>
              </ArcAlert>
              <ValidationErrorAlert messages={['Lý trình kết thúc phải lớn hơn lý trình bắt đầu.', 'Vui lòng chọn ít nhất một tuyến đường thuộc phạm vi dự án.']} />
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <h3 className="text-sm font-semibold">10–11. EmptyState, SelectProject, Prerequisite &amp; NoSearchResults</h3>
              <EmptyState
                title="Chưa có biên bản kiểm tra nào"
                description="Danh sách sẽ hiển thị khi có đợt bay khảo sát được gửi lên hệ thống."
              />
              <SelectProjectState />
              <PrerequisiteMissingState
                title="Cần khóa tim tuyến trước khi lập đợt bay"
                description="Hoàn tất bước xác nhận hình học tim tuyến trên dự án này để mở khóa tạo nhiệm vụ bay."
              />
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--rg-text-secondary)]">
                  Từ khóa tìm kiếm thử nghiệm:
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--rg-border)] bg-[var(--rg-surface)] px-3 py-1.5 text-sm text-[var(--rg-text)]"
                  />
                </label>
                <NoSearchResultsState
                  query={searchQuery}
                  onReset={() => setSearchQuery('')}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rg-holo-card p-5 space-y-4">
              <h3 className="text-sm font-semibold">12–13. Session 401/500, Permission 403, Resource 404, ErrorState &amp; Offline</h3>
              <OfflineBanner />
              <ErrorState
                title="Không thể tải chi tiết hạng mục (HTTP 502)"
                message="Máy chủ thượng nguồn tạm thời gián đoạn phản hồi."
                correlationId="REQ-2026-8419"
                hint="Nhấn Thử lại hoặc gửi mã đối chiếu cho quản trị hệ thống."
                onRetry={() => useToastStore.getState().info('Đã kích hoạt thử lại tải dữ liệu.')}
              />
              <ResourceNotFoundState
                onBack={() => useToastStore.getState().info('Điều hướng an toàn về danh sách hợp lệ.')}
              />
              <SessionRecoveryPanel
                className="!min-h-0 !py-2"
                message="Phiên làm việc hiện chưa nhận được phản hồi xác thực từ máy chủ."
                onRetry={() => useToastStore.getState().info('Đang thử khôi phục lại WebSession...')}
                onRelogin={() => useToastStore.getState().info('Chuyển về màn đăng nhập...')}
              />
              <PermissionDeniedState
                className="!min-h-0 !py-2"
                currentRole={RoleCode.SUPERVISOR}
                targetPath="/pm/dashboard"
                onReturn={() => useToastStore.getState().info('Quay về /sup/dashboard hợp lệ.')}
              />
            </div>

            <div className="rg-holo-card p-5 space-y-4">
              <h3 className="text-sm font-semibold">14–16. RouteErrorBoundary, PartialFailure &amp; Conflict 409/412 (Giữ bản nháp)</h3>
              <RouteErrorBoundary>
                <CrashWidget />
              </RouteErrorBoundary>

              <PartialFailureBanner
                message="Cảnh báo nguồn phụ: chưa nạp được thống kê nhân sự dự án A3."
                onRetry={() => useToastStore.getState().info('Đang tải lại phần dữ liệu thiếu...')}
              />

              <ConflictRecoveryBanner
                message={conflictNotice}
                etagHint='If-Match ETag: W/"rg-v42"'
                reloading={conflictReloading}
                onReload={handleConflictReload}
              />
              <div className="space-y-1.5">
                <label
                  htmlFor="lab-conflict-draft-input"
                  className="block text-xs font-medium text-[var(--rg-text-secondary)]"
                >
                  Bản nháp hiện trường (không bị xóa khi đối soát 409/412):
                </label>
                <textarea
                  id="lab-conflict-draft-input"
                  data-testid="lab-conflict-draft"
                  rows={2}
                  value={conflictDraft}
                  onChange={(e) => setConflictDraft(e.target.value)}
                  placeholder="Nhập ghi chú nghiệm thu trước khi bấm Đối soát..."
                  className="w-full rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] px-3 py-2 text-sm text-[var(--rg-text)]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Holo Spotlight & Priority Toast Stress-Test */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rg-holo-card p-5 space-y-4">
            <h2 className="text-base font-bold">17. Holographic Spotlight (--mx/--my via rAF) &amp; Table Exclusion</h2>
            <div
              ref={holoRef}
              data-testid="lab-holo-card"
              onMouseMove={updateHoloReadout}
              onPointerMove={updateHoloReadout}
              className="rg-holo-card rg-holo-interactive p-5 space-y-2 cursor-crosshair"
            >
              <p className="text-sm font-semibold text-[var(--rg-text)]">
                Thẻ tương tác Holographic Solar Orange
              </p>
              <p className="text-xs text-[var(--rg-text-secondary)]">
                Di chuột trên thẻ này để xem phản chiếu ánh sáng viền &amp; tâm điểm cập nhật bằng biến CSS nội tuyến mà không re-render React.
              </p>
              <p className="text-xs font-mono text-[var(--accent-ink,#f97316)]">
                <span ref={coordReadoutRef}>--mx: 50% | --my: 50%</span>
              </p>
            </div>

            <div className="rg-table-wrap rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface)] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--rg-surface-muted)] text-[var(--rg-text-secondary)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Vùng bảng (.rg-table-wrap)</th>
                    <th className="px-3 py-2 font-semibold">Spotlight</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-t border-[var(--rg-border)]">
                    <td className="px-3 py-2">Bảng dữ liệu mật độ cao</td>
                    <td className="px-3 py-2 text-[var(--rg-text-secondary)]">Loại trừ spotlight để giữ dễ đọc</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="rg-holo-card p-5 space-y-4">
            <h2 className="text-base font-bold">18. Global Priority-Preserving ToastStack Stress Test</h2>
            <p className="text-xs text-[var(--rg-text-secondary)] leading-relaxed">
              Nhấn nút kiểm tra tải cao để phát 1 toast <code className="font-mono">critical</code> + 1 toast <code className="font-mono">reconcile</code> trước 14 toast thường; cả hai cảnh báo ưu tiên phải luôn nằm phía trước và không bị đẩy mất.
            </p>
            <div className="flex flex-wrap gap-2">
              <ArcButton
                variant="primary"
                size="sm"
                data-testid="lab-toast-stress"
                onClick={handleStressToasts}
              >
                <span>Bơm 2 Priority + 14 Normal Toast</span>
              </ArcButton>
              <ArcButton
                variant="secondary"
                size="sm"
                onClick={() => useToastStore.getState().success('Thao tác đồng bộ thành công.')}
              >
                <span>Success</span>
              </ArcButton>
              <ArcButton
                variant="secondary"
                size="sm"
                onClick={() => useToastStore.getState().warning('Cảnh báo phiên bản dữ liệu.')}
              >
                <span>Warning</span>
              </ArcButton>
              <ArcButton
                variant="danger"
                size="sm"
                onClick={() => useToastStore.getState().error('Lỗi kết nối tới dịch vụ phụ.')}
              >
                <span>Error</span>
              </ArcButton>
              <ArcButton
                variant="ghost"
                size="sm"
                data-testid="lab-toast-dismiss"
                onClick={() => useToastStore.getState().dismiss()}
              >
                <span>Xóa tất cả Toast</span>
              </ArcButton>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

export default SystemExperienceLab
