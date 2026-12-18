import { useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export function PolicyDialog({ title, label = title, primary, busy, children }: {
  title: string; label?: string; primary?: boolean; busy?: boolean; children: () => ReactNode
}) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  return <>
    <button type="button" className={primary ? 'btn btn-primary' : 'btn'} aria-haspopup="dialog"
      onClick={() => { setOpen(true); dialog.current?.showModal() }}>{label}</button>
    {createPortal(<dialog className="pm-policy policy-dialog" ref={dialog} aria-labelledby={id}
      onCancel={event => { if (busy) event.preventDefault() }} onClose={() => setOpen(false)}>
      <header className="between"><h2 id={id}>{title}</h2>
        <button className="btn" type="button" disabled={busy} onClick={() => dialog.current?.close()} aria-label="Đóng">
          <X aria-hidden />
        </button>
      </header>
      {open && <div className="pad stack">{children()}</div>}
    </dialog>, document.body)}
  </>
}

export function PolicyDialogActions({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return <div className="actions">
    <button type="button" className="btn" disabled={busy} onClick={event => event.currentTarget.closest('dialog')?.close()}>Hủy</button>
    {children}
  </div>
}
