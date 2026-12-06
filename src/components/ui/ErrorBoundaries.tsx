import React, { type ReactNode } from 'react'
import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'
import { RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import { EmptyState as ArcEmptyState } from '@/components/arc/empty-state/empty-state'
import { Button as ArcButton } from '@/components/arc/button/button'
import { finishRouteProgress } from './StateBlocks'

function extractSafeCorrelationId(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null
  const rec = error as Record<string, unknown>
  const direct = rec.correlationId ?? rec.requestId ?? rec.traceId
  if (typeof direct === 'string' && /^[a-zA-Z0-9._:-]{4,64}$/.test(direct.trim())) {
    return direct.trim()
  }
  const response = rec.response as Record<string, unknown> | undefined
  const data = response?.data as Record<string, unknown> | undefined
  const nested = data?.correlationId ?? data?.traceId ?? data?.requestId
  if (typeof nested === 'string' && /^[a-zA-Z0-9._:-]{4,64}$/.test(nested.trim())) {
    return nested.trim()
  }
  return null
}

function RuntimeErrorFallback({
  error,
  resetErrorBoundary,
  scope,
}: FallbackProps & { scope: 'app' | 'route' }) {
  const correlationId = extractSafeCorrelationId(error)
  const isAppScope = scope === 'app'

  return (
    <div
      role="alert"
      data-testid={isAppScope ? 'app-error-fallback' : 'route-error-fallback'}
      className={isAppScope ? 'min-h-[60vh] flex items-center justify-center px-4 py-10' : 'py-6'}
    >
      <div className="max-w-2xl w-full space-y-4">
        <ArcAlert
          tone="danger"
          title={isAppScope ? 'Ứng dụng gặp sự cố hiển thị ngoài dự kiến' : 'Khu vực này tạm thời gặp sự cố hiển thị'}
        >
          <span>
            Một thành phần giao diện vừa dừng để bảo vệ dữ liệu đang làm việc. Chi tiết kỹ thuật nội bộ đã được ẩn an toàn.
            {correlationId && (
              <>
                {' '}
                Mã đối chiếu: <code className="font-mono font-semibold">{correlationId}</code>
              </>
            )}
          </span>
        </ArcAlert>

        <div className="rg-holo-card border-[var(--rg-border)]">
          <ArcEmptyState
            title={isAppScope ? 'Không thể hiển thị toàn bộ phiên làm việc' : 'Không thể hiển thị màn hình hiện tại'}
            description="Bạn có thể thử khôi phục lại vùng hiển thị hoặc tải lại trang. Nếu lỗi tiếp diễn, hãy gửi mã đối chiếu cho đội vận hành."
            icon={<ShieldAlert className="w-6 h-6 text-[#f97316]" strokeWidth={1.75} />}
            action={
              <>
                <ArcButton variant="primary" size="sm" onClick={() => resetErrorBoundary()}>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isAppScope ? 'Khôi phục phiên giao diện' : 'Thử khôi phục khu vực'}</span>
                </ArcButton>
                <ArcButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    if (typeof window !== 'undefined') window.location.reload()
                  }}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Tải lại trang</span>
                </ArcButton>
              </>
            }
          />
        </div>
      </div>
    </div>
  )
}

export function AppErrorBoundary({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary
      fallbackRender={(props) => <RuntimeErrorFallback {...props} scope="app" />}
      onError={() => {
        finishRouteProgress()
      }}
    >
      {children}
    </ErrorBoundary>
  )
}

export function RouteErrorBoundary({
  children,
  resetKeys,
}: {
  children: ReactNode
  resetKeys?: unknown[]
}) {
  return (
    <ErrorBoundary
      resetKeys={resetKeys}
      fallbackRender={(props) => <RuntimeErrorFallback {...props} scope="route" />}
      onError={() => {
        finishRouteProgress()
      }}
    >
      {children}
    </ErrorBoundary>
  )
}
