import './crewActions.css'
import { useState, type ReactNode } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTrigger } from '../../../components/arc/dialog/dialog'

export function CrewActionDialog({ title, label = title, primary, busy, children }: {
  title: string; label?: string; primary?: boolean; busy?: boolean; children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  return <Dialog open={open} onOpenChange={value => { if (value || !busy) setOpen(value) }}>
    <DialogTrigger asChild>
      <button type="button" className={primary ? 'btn btn-primary' : 'btn'}>{label}</button>
    </DialogTrigger>
    <DialogContent title={title} className="crew-dialog crew-action-dialog" aria-describedby={undefined}>
      <div className="pm-crew stack">{children(() => setOpen(false))}</div>
    </DialogContent>
  </Dialog>
}

export function CrewDialogActions({ children, busy }: { children: ReactNode; busy?: boolean }) {
  return <div className="actions">
    <DialogClose asChild><button type="button" className="btn" disabled={busy}>Hủy</button></DialogClose>
    {children}
  </div>
}
