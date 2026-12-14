import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useInRouterContext, useLocation } from 'react-router-dom'
import { PageHeader, type BreadcrumbItem } from './PageHeader'
import { AppDialog, AppDrawer, type OverlaySize } from './OverlayKit'
import { scrollMainTo } from '../../utils/mainScroll'
import { useBreadcrumbSubview } from '../layout/BreadcrumbContext'

export interface PageSubViewProps {
  breadcrumbs: BreadcrumbItem[]
  title: React.ReactNode
  subtitle?: string
  badge?: React.ReactNode
  onBack: () => void
  backLabel?: string
  keepBackButton?: boolean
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
  keepBackButton = false,
  actions,
  children,
  className = '',
}) => {
  const subviewCrumbLabel =
    (typeof title === 'string' && title.trim()) ||
    breadcrumbs?.[breadcrumbs.length - 1]?.label ||
    'Chi tiết'
  const hasGlobalBreadcrumb = useBreadcrumbSubview(subviewCrumbLabel, onBack)
  const onBackRef = useRef(onBack)
  onBackRef.current = onBack

  useEffect(() => {
    scrollMainTo(0, 'auto')
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const activeTag = document.activeElement?.tagName
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return
      // Do not close the subview if a modal dialog, alertdialog, or Radix popper owns Escape
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper]')) {
        return
      }
      onBackRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className={`rg-subview-page space-y-5 pb-12 rg-reveal ${className}`}>
      <PageHeader
        breadcrumbs={breadcrumbs}
        title={title}
        subtitle={subtitle}
        badge={badge}
        onBack={onBack}
        backLabel={backLabel}
        backInBreadcrumb={hasGlobalBreadcrumb && !keepBackButton}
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
  keepBackButton?: boolean
  actions?: React.ReactNode
  presentation?: 'subview' | 'dialog' | 'drawer'
  size?: OverlaySize
  preventClose?: boolean
  footer?: React.ReactNode
  children: React.ReactNode
}

let activePortalSubviewCount = 0

function syncMainStageSubviewAttr() {
  if (typeof document === 'undefined') return
  const stage = document.getElementById('rg-main-stage')
  if (!stage) return
  if (activePortalSubviewCount > 0) {
    stage.setAttribute('data-subview-active', 'true')
  } else {
    stage.removeAttribute('data-subview-active')
  }
}

const PortalSubviewPresence: React.FC<{ active: boolean }> = ({ active }) => {
  useLayoutEffect(() => {
    if (!active) return
    activePortalSubviewCount += 1
    syncMainStageSubviewAttr()
    return () => {
      activePortalSubviewCount = Math.max(0, activePortalSubviewCount - 1)
      syncMainStageSubviewAttr()
    }
  }, [active])
  return null
}

const PageModalSlotInner: React.FC<
  PageModalSlotProps & { currentPathname: string | null }
> = ({
  isOpen,
  onClose,
  breadcrumbs,
  title,
  subtitle,
  badge,
  backLabel = 'Quay lại',
  keepBackButton = false,
  actions,
  presentation = 'subview',
  size = 'md',
  preventClose = false,
  footer,
  children,
  currentPathname,
}) => {
  const openedPathRef = useRef<string | null>(null)
  if (!isOpen) {
    openedPathRef.current = null
  } else if (openedPathRef.current === null && currentPathname !== null) {
    openedPathRef.current = currentPathname
  }

  const pathChanged = Boolean(
    isOpen &&
      currentPathname !== null &&
      openedPathRef.current !== null &&
      openedPathRef.current !== currentPathname,
  )

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  useEffect(() => {
    if (pathChanged) {
      onCloseRef.current()
    }
  }, [pathChanged])

  if (!isOpen || pathChanged) return null

  const titleText = typeof title === 'string' ? title : 'Chi tiết'

  if (presentation === 'dialog') {
    return (
      <AppDialog
        open={isOpen}
        onOpenChange={(next) => { if (!next) onClose() }}
        title={titleText}
        description={subtitle}
        badge={badge}
        size={size}
        preventClose={preventClose}
        footer={footer}
      >
        {children}
      </AppDialog>
    )
  }

  if (presentation === 'drawer') {
    return (
      <AppDrawer
        open={isOpen}
        onOpenChange={(next) => { if (!next) onClose() }}
        title={titleText}
        description={subtitle}
        badge={badge}
        size={size}
        preventClose={preventClose}
        footer={footer}
      >
        {children}
      </AppDrawer>
    )
  }

  const slot = typeof document !== 'undefined' ? document.getElementById('rg-main-subview') : null
  const content = (
    <PageSubView
      breadcrumbs={breadcrumbs || [{ label: 'Danh sách', onClick: onClose }, { label: titleText }]}
      title={title}
      subtitle={subtitle}
      badge={badge}
      onBack={onClose}
      backLabel={backLabel}
      keepBackButton={keepBackButton}
      actions={actions}
    >
      {children}
      {footer && (
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
          {footer}
        </div>
      )}
    </PageSubView>
  )

  return slot ? (
    <>
      <PortalSubviewPresence active />
      {createPortal(content, slot)}
    </>
  ) : content
}

const RouterAwarePageModalSlot: React.FC<PageModalSlotProps> = (props) => {
  const { pathname } = useLocation()
  return <PageModalSlotInner {...props} currentPathname={pathname} />
}

/**
 * Hiển thị form/chi tiết trong #rg-main-subview (mặc định) hoặc tùy chọn dạng dialog/drawer.
 */
export const PageModalSlot: React.FC<PageModalSlotProps> = (props) => {
  const inRouter = useInRouterContext()
  return inRouter
    ? <RouterAwarePageModalSlot {...props} />
    : <PageModalSlotInner {...props} currentPathname={null} />
}
