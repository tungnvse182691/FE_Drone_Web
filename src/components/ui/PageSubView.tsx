import React, { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { PageHeader, type BreadcrumbItem } from './PageHeader'

export interface PageSubViewProps {
  breadcrumbs: BreadcrumbItem[]
  title: React.ReactNode
  subtitle?: string
  badge?: React.ReactNode
  onBack: () => void
  backLabel?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * Màn hình chi tiết / thao tác cấp trang trong <main> (thay cho modal/drawer/khung phủ).
 * Hỗ trợ phím Escape để quay lại trang danh sách.
 */
export const PageSubView: React.FC<PageSubViewProps> = ({
  breadcrumbs,
  title,
  subtitle,
  badge,
  onBack,
  backLabel = 'Quay lại',
  actions,
  children,
  className = '',
}) => {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const activeTag = document.activeElement?.tagName
        if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
          onBack()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onBack])

  return (
    <div className={`rg-subview-page space-y-5 pb-12 rg-reveal ${className}`}>
      <PageHeader
        breadcrumbs={breadcrumbs}
        title={title}
        subtitle={subtitle}
        badge={badge}
        onBack={onBack}
        backLabel={backLabel}
        actions={actions}
      />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export interface PageModalSlotProps {
  isOpen: boolean
  onClose: () => void
  breadcrumbs?: BreadcrumbItem[]
  title: React.ReactNode
  subtitle?: string
  badge?: React.ReactNode
  backLabel?: string
  actions?: React.ReactNode
  children: React.ReactNode
}

/**
 * Chuyển các form/chi tiết vốn mở dạng Modal thành màn hình cấp trang trong #rg-main-subview.
 * Không dùng role="dialog" / aria-modal / fixed inset-0 overlay.
 */
export const PageModalSlot: React.FC<PageModalSlotProps> = ({
  isOpen,
  onClose,
  breadcrumbs,
  title,
  subtitle,
  badge,
  backLabel = 'Quay lại',
  actions,
  children,
}) => {
  if (!isOpen) return null

  const slot = typeof document !== 'undefined' ? document.getElementById('rg-main-subview') : null
  const content = (
    <PageSubView
      breadcrumbs={breadcrumbs || [{ label: 'Danh sách', onClick: onClose }, { label: typeof title === 'string' ? title : 'Chi tiết' }]}
      title={title}
      subtitle={subtitle}
      badge={badge}
      onBack={onClose}
      backLabel={backLabel}
      actions={actions}
    >
      {children}
    </PageSubView>
  )

  return slot ? createPortal(content, slot) : content
}
