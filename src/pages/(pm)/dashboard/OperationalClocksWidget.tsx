import React, { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  PlaneTakeoff,
  Ruler,
  Timer,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { H6ClockItem, dashboardService } from '../../../api/services/dashboardService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'

interface OperationalClocksWidgetProps {
  clocks: H6ClockItem[]
  /** Đang tải đồng hồ SLA từ BE. */
  loading?: boolean
  /** Lỗi tải clock từ BE (hiển thị thay vì dữ liệu giả). */
  error?: string
  /** BE còn trang tiếp theo chưa nạp hết. */
  truncated?: boolean
  /** Gọi khi người dùng bấm thử lại tải clock. */
  onRetry?: () => void
  /** Gọi sau khi gia hạn thành công để nạp lại dữ liệu. */
  onChanged?: () => void
}

const formatRealtimeDeadline = (dueAtStr: string, now: Date) => {
  const due = new Date(dueAtStr)
  const diffMs = due.getTime() - now.getTime()
  const isOverdue = diffMs <= 0
  const absDiff = Math.abs(diffMs)

  const days = Math.floor(absDiff / (1000 * 60 * 60 * 24))
  const hours = Math.floor((absDiff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))
  const minutes = Math.floor((absDiff % (1000 * 60 * 60)) / (1000 * 60))
  const seconds = Math.floor((absDiff % (1000 * 60)) / 1000)

  let timeString = ''

  if (isOverdue) {
    if (days > 0) timeString = `${days} ngày ${hours} giờ`
    else if (hours > 0) timeString = `${hours} giờ ${minutes} phút ${seconds}s`
    else if (minutes > 0) timeString = `${minutes} phút ${seconds}s`
    else timeString = `${seconds}s`

    return {
      isOverdue: true,
      label: `Quá hạn ${timeString}`,
      isUrgent: true,
    }
  }

  const isUrgent = days === 0 && hours === 0 && minutes < 30

  if (days > 0) timeString = `${days} ngày ${hours} giờ`
  else if (hours > 0) timeString = `${hours} giờ ${minutes} phút`
  else if (minutes >= 30) timeString = `${minutes} phút`
  else if (minutes > 0) timeString = `${minutes} phút ${seconds}s`
  else timeString = `${seconds}s`

  return {
    isOverdue: false,
    label: `Còn ${timeString}`,
    isUrgent,
  }
}

export const OperationalClocksWidget: React.FC<OperationalClocksWidgetProps> = ({
  clocks,
  loading = false,
  error,
  truncated,
  onRetry,
  onChanged,
}) => {
  const [expanded, setExpanded] = useState(false)
  const navigate = useNavigate()
  const [extendingClock, setExtendingClock] = useState<H6ClockItem | null>(null)
  const [extensionHours, setExtensionHours] = useState<number>(4)
  const [extensionReason, setExtensionReason] = useState<string>('')
  const [extensionSuccess, setExtensionSuccess] = useState<boolean>(false)
  const [extensionError, setExtensionError] = useState<string | null>(null)
  const [extensionSubmitting, setExtensionSubmitting] = useState<boolean>(false)
  const extensionGuard = useSubmitGuard()

  const [now, setNow] = useState<Date>(() => new Date())
  const extensionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const needsSecondTick = useMemo(() => {
    if (!clocks.length) return false
    const currentMs = Date.now()
    return clocks.some((c) => {
      const dueMs = Date.parse(c.currentDueAt)
      if (!Number.isFinite(dueMs)) return false
      const diffMs = dueMs - currentMs
      // Chỉ tick mỗi giây khi hiển thị thực sự có thành phần giây (< 30 phút tới hạn hoặc quá hạn < 24 giờ)
      return diffMs <= 30 * 60 * 1000 && diffMs >= -24 * 60 * 60 * 1000
    })
  }, [clocks])

  useEffect(() => {
    if (!clocks.length) return
    const intervalMs = needsSecondTick ? 1000 : 30_000
    const timer = setInterval(() => {
      setNow(new Date())
    }, intervalMs)
    return () => clearInterval(timer)
  }, [clocks.length, needsSecondTick])

  useEffect(
    () => () => {
      if (extensionTimerRef.current) clearTimeout(extensionTimerRef.current)
    },
    [],
  )

  const evaluatedClocks = clocks.map((c) => {
    const deadline = formatRealtimeDeadline(c.currentDueAt, now)
    return {
      ...c,
      dynamicOverdue: deadline.isOverdue,
      dynamicLabel: deadline.label,
    }
  })

  const overdueCount = evaluatedClocks.filter((c) => c.dynamicOverdue).length

  const getKindInfo = (kind: string) => {
    switch (kind) {
      case 'SURVEY_VERIFICATION':
        return {
          label: 'Thẩm định đợt bay',
          icon: <PlaneTakeoff className="w-4 h-4" />,
          color: 'text-[var(--brand)] bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] border-transparent',
        }
      case 'FIELD_INSPECTION':
        return {
          label: 'Đo đạc hiện trường',
          icon: <Ruler className="w-4 h-4" />,
          color: 'text-[var(--info)] bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] border-transparent',
        }
      case 'CONSTRUCTION_DECLARATION':
        return {
          label: 'Khai báo hoàn công',
          icon: <CheckCircle2 className="w-4 h-4" />,
          color: 'text-[var(--good)] bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] border-transparent',
        }
      default:
        return {
          label: 'Nhiệm vụ nghiệp vụ',
          icon: <ClipboardList className="w-4 h-4" />,
          color: 'text-[var(--rg-text-secondary)] bg-[var(--rg-surface-subtle)] border-[var(--rg-border)]',
        }
    }
  }

  const handleRequestExtension = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!extendingClock || !extensionGuard.acquire()) return
    setExtensionError(null)
    setExtensionSubmitting(true)
    try {
      await dashboardService.extendClock(extendingClock, extensionHours, extensionReason)
      setExtensionSuccess(true)
      onChanged?.()
      if (extensionTimerRef.current) clearTimeout(extensionTimerRef.current)
      extensionTimerRef.current = setTimeout(() => {
        setExtensionSuccess(false)
        setExtendingClock(null)
        setExtensionReason('')
      }, 1400)
    } catch (err) {
      const r = err as {
        response?: { status?: number; data?: { detail?: string; title?: string } }
        message?: string
      }
      const detail =
        r.response?.data?.detail || r.response?.data?.title || r.message || 'Lỗi không xác định'
      setExtensionError(r.response?.status ? `HTTP ${r.response.status}: ${detail}` : detail)
    } finally {
      setExtensionSubmitting(false)
      extensionGuard.release()
    }
  }

  return (
    <div className="min-w-0 operations-panel overflow-hidden h-full flex flex-col">
      <div className="px-5 py-4 border-b border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] text-[var(--rg-text-secondary)] flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-bold text-sm text-[var(--rg-text)]">
              Đồng hồ thời hạn nhiệm vụ (SLA)
            </h3>
            <p className="text-xs text-[var(--rg-text-muted)] mt-0.5">
              Theo dõi hạn chót nghĩa vụ hợp đồng theo thời gian thực
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loading && !error ? (
            overdueCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] text-[var(--bad)] border border-transparent">
                <span className="w-2 h-2 rounded-full bg-[var(--bad)]" />
                {overdueCount} quá hạn SLA
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] text-[var(--good)] border border-transparent">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đúng hạn toàn bộ
              </span>
            )
          ) : loading ? (
            <span className="text-xs font-medium text-[var(--rg-text-muted)]">Đang tải thời hạn...</span>
          ) : null}
        </div>
      </div>

      <div className="divide-y divide-[var(--rg-border)] p-4 flex-1">
        {error && (
          <ErrorState
            title="Không tải được thời hạn xử lý"
            message={error}
            onRetry={() => (onRetry ?? onChanged)?.()}
          />
        )}
        {!error && loading && evaluatedClocks.length === 0 && (
          <div className="py-8 text-center text-xs text-[var(--rg-text-muted)]">
            Đang tải đồng hồ thời hạn SLA từ máy chủ...
          </div>
        )}
        {!error && !loading && evaluatedClocks.length === 0 && (
          <EmptyState
            embedded
            title="Không có đồng hồ thời hạn"
            description="Hiện không có nhiệm vụ giới hạn SLA đang mở."
          />
        )}
        {truncated && (
          <div className="pb-2 text-[11px] text-[var(--warn)] font-medium">
            Còn thêm đồng hồ chưa nạp hết từ máy chủ.
          </div>
        )}

        {evaluatedClocks.slice(0, expanded ? undefined : 3).map((clock) => {
          const kindInfo = getKindInfo(clock.kind)
          return (
            <div
              key={clock.id}
              className={`py-3 px-2 rounded-xl transition-colors flex flex-wrap items-center justify-between gap-3 ${
                clock.dynamicOverdue ? 'bg-[color-mix(in_srgb,var(--bad)_5%,var(--surface))]' : ''
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${kindInfo.color}`}
                >
                  {kindInfo.icon}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[var(--brand)] bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] px-2 py-0.5 rounded border border-transparent">
                      {clock.targetCode}
                    </span>
                    <span className="text-xs font-medium text-[var(--rg-text-muted)]">
                      {kindInfo.label}
                    </span>
                    {clock.dynamicOverdue ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] text-[var(--bad)] border border-transparent">
                        <AlertTriangle className="w-3 h-3" />
                        <span className="font-mono">{clock.dynamicLabel}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] text-[var(--warn)] border border-transparent">
                        <Timer className="w-3 h-3" />
                        <span className="font-mono">{clock.dynamicLabel}</span>
                      </span>
                    )}
                  </div>
                  <h4 className="text-sm font-semibold text-[var(--rg-text)] mt-1 break-words">
                    {clock.title}
                  </h4>
                  <div className="text-xs text-[var(--rg-text-muted)] mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      Hạn xử lý:{' '}
                      <span className="font-mono text-[var(--rg-text-secondary)]">
                        {new Date(clock.currentDueAt).toLocaleString('vi-VN')}
                      </span>
                    </span>
                    <span>
                      Vai trò:{' '}
                      <span className="font-medium text-[var(--rg-text-secondary)]">
                        {clock.appointedRole.trim() || 'Chưa xác định'}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <ArcButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setExtensionError(null)
                    setExtensionSuccess(false)
                    setExtendingClock(clock)
                  }}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Xin gia hạn</span>
                </ArcButton>

                {clock.targetPath && (
                  <ArcButton
                    variant={clock.dynamicOverdue ? 'danger' : 'primary'}
                    size="sm"
                    onClick={() => navigate(clock.targetPath)}
                  >
                    <span>Xử lý ngay</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </ArcButton>
                )}
              </div>
            </div>
          )
        })}

        {evaluatedClocks.length > 3 && (
          <div className="pt-3 border-t-0">
            <ArcButton
              variant="ghost"
              size="sm"
              aria-expanded={expanded}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? 'Thu gọn' : `Xem thêm (${evaluatedClocks.length - 3})`}
            </ArcButton>
          </div>
        )}
      </div>

      {/* Màn hình cấp trang: Xin gia hạn nhiệm vụ */}
      <PageModalSlot
        isOpen={Boolean(extendingClock)}
        onClose={() => {
          setExtendingClock(null)
          setExtensionError(null)
        }}
        breadcrumbs={[
          {
            label: 'Tổng quan PM',
            onClick: () => {
              setExtendingClock(null)
              setExtensionError(null)
            },
          },
          { label: 'Xin gia hạn nhiệm vụ' },
        ]}
        title="Xin gia hạn nhiệm vụ SLA"
        subtitle={extendingClock ? `Mã đối tượng: ${extendingClock.targetCode}` : undefined}
        backLabel="Quay lại Dashboard"
      >
        {extendingClock && (
          <div className="max-w-xl operations-panel p-6 space-y-5">
            {extensionSuccess ? (
              <div className="py-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[color-mix(in_srgb,currentColor_9%,var(--surface))] border border-transparent text-[var(--good)] mx-auto flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h5 className="font-bold text-[var(--rg-text)] text-base">
                  Đã gửi yêu cầu gia hạn
                </h5>
                <p className="text-xs text-[var(--rg-text-secondary)]">
                  Hồ sơ gia hạn thêm {extensionHours} giờ cho {extendingClock.targetCode} đã được ghi nhận.
                </p>
              </div>
            ) : (
              <form onSubmit={handleRequestExtension} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] space-y-1">
                  <div className="font-semibold text-sm text-[var(--rg-text)]">
                    {extendingClock.title}
                  </div>
                  <div className="text-xs font-mono text-[var(--brand)]">
                    {extendingClock.targetCode}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--rg-text-secondary)] mb-2">
                    Thời gian đề xuất gia hạn
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { hours: 4, label: '+4 Giờ' },
                      { hours: 24, label: '+1 Ngày' },
                      { hours: 48, label: '+2 Ngày' },
                    ].map((opt) => (
                      <ArcButton
                        key={opt.hours}
                        type="button"
                        variant={extensionHours === opt.hours ? 'primary' : 'secondary'}
                        size="sm"
                        onClick={() => setExtensionHours(opt.hours)}
                      >
                        {opt.label}
                      </ArcButton>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--rg-text-secondary)] mb-1.5">
                    Lý do xin gia hạn (Bắt buộc)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={extensionReason}
                    onChange={(e) => setExtensionReason(e.target.value)}
                    placeholder="Ví dụ: Thời tiết mưa lớn không thể tiến hành bay trắc địa ngoài hiện trường..."
                    className="w-full p-3 text-sm rounded-[10px] bg-[var(--surface)] border border-[var(--control-line)] text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-[var(--focus)]"
                  />
                </div>

                {extensionError && (
                  <ErrorState title="Không gửi được yêu cầu" message={extensionError} />
                )}

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
                  <ArcButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setExtendingClock(null)
                      setExtensionError(null)
                    }}
                  >
                    Hủy bỏ
                  </ArcButton>
                  <ArcButton type="submit" variant="primary" size="sm" loading={extensionSubmitting}>
                    Xác nhận xin gia hạn
                  </ArcButton>
                </div>
              </form>
            )}
          </div>
        )}
      </PageModalSlot>
    </div>
  )
}
