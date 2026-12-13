import React from 'react'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { Drawer, DrawerContent } from '@/components/arc/drawer/drawer'
import { BottomSheet } from '@/components/arc/bottom-sheet/bottom-sheet'

export type OverlaySize = 'sm' | 'md' | 'lg' | 'xl'

const dialogWidths: Record<OverlaySize, string> = {
  sm: '440px',
  md: '640px',
  lg: '840px',
  xl: '1040px',
}

const drawerWidths: Record<OverlaySize, string> = {
  sm: '24rem',
  md: '32rem',
  lg: '42rem',
  xl: '54rem',
}

export interface AppDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  badge?: React.ReactNode
  size?: OverlaySize
  preventClose?: boolean
  footer?: React.ReactNode
  className?: string
  children: React.ReactNode
}

export const AppDialog: React.FC<AppDialogProps> = ({
  open,
  onOpenChange,
  title,
  description,
  badge,
  size = 'md',
  preventClose = false,
  footer,
  className = '',
  children,
}) => {
  const returnFocus = React.useRef<HTMLElement | null>(null)
  const handleOpenChange = (next: boolean) => {
    if (preventClose && !next) return
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        title={title}
        description={description}
        closeDisabled={preventClose}
        onOpenAutoFocus={() => {
          const active = document.activeElement
          returnFocus.current = active instanceof HTMLElement ? active : null
        }}
        onCloseAutoFocus={event => {
          if (returnFocus.current?.isConnected) {
            event.preventDefault()
            returnFocus.current.focus({ preventScroll: true })
          }
        }}
        className={className}
        style={{ width: `min(calc(100vw - var(--space-8)), ${dialogWidths[size]})` }}
        onEscapeKeyDown={(event) => {
          if (preventClose) event.preventDefault()
        }}
        onPointerDownOutside={(event) => {
          if (preventClose) event.preventDefault()
        }}
        onInteractOutside={(event) => {
          if (preventClose) event.preventDefault()
        }}
      >
        {badge && <div className="mb-3">{badge}</div>}
        <div className="space-y-4">{children}</div>
        {footer && (
          <div className="sticky bottom-0 z-10 mt-5 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-raised)] px-6 py-4">
            {footer}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export interface AppDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  badge?: React.ReactNode
  side?: 'left' | 'right' | 'top' | 'bottom'
  size?: OverlaySize
  preventClose?: boolean
  footer?: React.ReactNode
  className?: string
  children: React.ReactNode
}

export const AppDrawer: React.FC<AppDrawerProps> = ({
  open,
  onOpenChange,
  title,
  description,
  badge,
  side = 'right',
  size = 'md',
  preventClose = false,
  footer,
  className = '',
  children,
}) => {
  const handleOpenChange = (next: boolean) => {
    if (preventClose && !next) return
    onOpenChange(next)
  }

  const drawerStyle =
    side === 'left' || side === 'right'
      ? ({ '--drawer-size': `min(${drawerWidths[size]}, calc(100vw - var(--space-4)))` } as React.CSSProperties)
      : undefined

  return (
    <Drawer open={open} onOpenChange={handleOpenChange}>
      <DrawerContent
        title={title}
        description={description}
        side={side}
        className={className}
        style={drawerStyle}
        onEscapeKeyDown={(event) => {
          if (preventClose) event.preventDefault()
        }}
        onPointerDownOutside={(event) => {
          if (preventClose) event.preventDefault()
        }}
        onInteractOutside={(event) => {
          if (preventClose) event.preventDefault()
        }}
      >
        {badge && <div className="mb-3">{badge}</div>}
        <div className="space-y-4">{children}</div>
        {footer && (
          <div className="sticky bottom-0 z-10 mt-5 -mx-6 -mb-6 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] bg-[var(--surface-raised)] px-6 py-4">
            {footer}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}

export interface AppBottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  detents?: number[]
  initialDetent?: number
  preventClose?: boolean
  footer?: React.ReactNode
  className?: string
  children: React.ReactNode
}

export const AppBottomSheet: React.FC<AppBottomSheetProps> = ({
  open,
  onOpenChange,
  title,
  description,
  detents,
  initialDetent,
  preventClose = false,
  footer,
  className = '',
  children,
}) => {
  const handleOpenChange = (next: boolean) => {
    if (preventClose && !next) return
    onOpenChange(next)
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={description}
      detents={detents}
      initialDetent={initialDetent}
      closeLabel={preventClose ? 'Đang xử lý' : 'Đóng'}
      className={className}
    >
      <div className="space-y-4">{children}</div>
      {footer && (
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
          {footer}
        </div>
      )}
    </BottomSheet>
  )
}
