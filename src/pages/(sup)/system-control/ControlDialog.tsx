import { useId, useLayoutEffect, useRef, type ReactNode } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'

interface ControlDialogProps {
  open: boolean
  title: string
  description?: string
  wide?: boolean
  busy?: boolean
  closeLabel?: string
  onClose: () => void
  children: ReactNode
}

export function ControlDialog({ open, title, description, wide, busy, closeLabel = 'Đóng', onClose, children }: ControlDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    const trigger = document.activeElement
    element.scrollTop = 0
    element.showModal()
    return () => {
      element.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open])

  return (
    <dialog
      ref={dialog}
      className={wide ? 'office-control-dialog office-control-dialog-wide' : 'office-control-dialog'}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onKeyDown={event => {
        if (event.key === 'Escape') event.stopPropagation()
      }}
      onCancel={event => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      {open && <>
        <header className="office-support-head">
          <h2 id={titleId}>{title}</h2>
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            {closeLabel}
          </ArcButton>
        </header>
        {description && <p id={descriptionId} className="office-control-dialog-context">{description}</p>}
        <div className="office-control-dialog-body">{children}</div>
      </>}
    </dialog>
  )
}
