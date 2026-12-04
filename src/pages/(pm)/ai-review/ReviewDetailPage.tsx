import type { Ref } from 'react'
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
    <section ref={pageRef} tabIndex={-1} aria-labelledby={showDetail ? 'case-workspace-title' : 'case-workspace-status-title'} className="min-w-0 space-y-4 focus:outline-none">
      <button type="button" onClick={onClose} className="rg-btn gap-2">
        <Icon name="arrow_back" size={16} />
        Hộp thư tiếp nhận
      </button>
      {detail.selectedCase.id && <div hidden={!showDetail}><ReviewDetailDrawer {...detail} /></div>}
      {!showDetail && (
        <div className="rounded-xl border border-brand-border bg-white p-4 sm:p-5 space-y-3">
          <h1 id="case-workspace-status-title" className="text-xl font-bold text-brand-dark">Hồ sơ thẩm định</h1>
          {error ? <>
            <p role="alert" className="text-sm text-rose-700">{error}</p>
            <button type="button" onClick={onRetry} className="rg-btn">Thử lại</button>
          </> : <p role="status" className="text-sm text-slate-500">Đang tải chi tiết hồ sơ…</p>}
        </div>
      )}
    </section>
  )
}
