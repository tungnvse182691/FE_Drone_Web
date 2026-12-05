import type { Ref } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Alert as ArcAlert } from '@/components/arc/alert/alert'
import { Skeleton as ArcSkeleton } from '@/components/arc/skeleton/skeleton'
import { Icon } from '../../../components/ui/Icon'
import { ReviewDetailDrawer, type ReviewDetailDrawerProps } from './ReviewDetailDrawer'

interface ReviewDetailPageProps extends ReviewDetailDrawerProps {
  pageRef: Ref<HTMLElement>
  loading?: boolean
  error?: string
  onRetry?: () => void
  onClose: () => void
}

export function ReviewDetailPage({
  pageRef, loading, error, onRetry, onClose, ...detail
}: ReviewDetailPageProps) {
  const showDetail = !loading && !error && detail.selectedCase.id
  return (
    <section
      ref={pageRef}
      tabIndex={-1}
      aria-labelledby={showDetail ? 'case-workspace-title' : 'case-workspace-status-title'}
      className="min-w-0 space-y-4 focus:outline-none"
    >
      <ArcButton type="button" variant="secondary" size="sm" onClick={onClose} className="gap-2">
        <Icon name="arrow_back" size={16} />
        <span>Hộp thư tiếp nhận</span>
      </ArcButton>
      {detail.selectedCase.id && <div hidden={!showDetail}><ReviewDetailDrawer {...detail} /></div>}
      {!showDetail && (
        <div className="rg-holo-card rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-5 sm:p-6 space-y-4">
          <h1 id="case-workspace-status-title" className="font-sansation text-xl font-bold text-[var(--foreground)]">
            Hồ sơ thẩm định
          </h1>
          {error ? (
            <ArcAlert tone="danger" title="Không thể tải chi tiết hồ sơ">
              <div className="space-y-2">
                <p>{error}</p>
                {onRetry && (
                  <ArcButton type="button" variant="secondary" size="sm" onClick={onRetry}>
                    Thử lại
                  </ArcButton>
                )}
              </div>
            </ArcAlert>
          ) : (
            <div role="status" className="space-y-3">
              <ArcSkeleton lines={3} label="Đang tải chi tiết hồ sơ" />
              <p className="text-sm text-[var(--text-secondary)]">Đang tải chi tiết hồ sơ…</p>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
