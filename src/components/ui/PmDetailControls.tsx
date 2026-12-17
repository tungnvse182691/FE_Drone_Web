import { useRef, useState } from 'react'
import { Dialog, DialogContent } from '@/components/arc/dialog/dialog'
import { Button } from './Button'

interface PmContactProps {
  name: string
  context?: string
  email?: string | null
  phone?: string | null
}

/** Contact details for the selected project member, suitable for an AppDialog body. */
export function PmContact({ name, context, email, phone }: PmContactProps) {
  const emailAddress = email?.trim()
  const phoneNumber = phone?.trim()
  const dialNumber = phoneNumber?.replace(/[ ().-]/g, '')
  return (
    <div className="min-w-0 space-y-3 break-words">
      <div>
        <p className="font-semibold">{name}</p>
        {context && <p className="text-sm text-[var(--text-secondary)]">{context}</p>}
      </div>
      <dl className="space-y-2 text-sm">
        <div className="flex flex-wrap justify-between gap-x-3">
          <dt>Thư điện tử</dt>
          <dd>{emailAddress ? <a className="underline" href={`mailto:${encodeURIComponent(emailAddress).replace('%40', '@')}`}>{emailAddress}</a> : 'Chưa cập nhật'}</dd>
        </div>
        <div className="flex flex-wrap justify-between gap-x-3">
          <dt>Điện thoại</dt>
          <dd>{dialNumber && /^\+?\d+$/.test(dialNumber)
            ? <a className="underline" href={`tel:${dialNumber}`}>{phoneNumber}</a>
            : phoneNumber || 'Chưa cập nhật'}</dd>
        </div>
      </dl>
    </div>
  )
}

export interface PmEvidencePhoto {
  id: string
  src: string
  label: string
}

function EvidenceImage({ photo }: { photo: PmEvidencePhoto }) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <div className="space-y-2">
      <p role="alert">Không tải được ảnh.</p>
      <Button size="sm" variant="outline" onClick={() => setFailed(false)}>Tải lại ảnh</Button>
    </div>
  ) : (
    <img src={photo.src} alt={photo.label} onError={() => setFailed(true)}
      className="mx-auto max-h-[55vh] max-w-full rounded-lg object-contain" />
  )
}

export function PmEvidenceGallery({ label, photos }: { label: string; photos: readonly PmEvidencePhoto[] }) {
  const [activeId, setActiveId] = useState<string>()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement | null>(null)
  const index = photos.findIndex(photo => photo.id === activeId)
  const active = photos[index]

  function move(target: number) {
    if (photos[target]) setActiveId(photos[target].id)
  }

  return (
    <Dialog open={open && !!active} onOpenChange={setOpen}>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {photos.map(photo => (
          <button key={photo.id} type="button" aria-label={photo.label}
            className="h-20 w-28 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
            onClick={event => {
              trigger.current = event.currentTarget
              setActiveId(photo.id)
              setOpen(true)
            }}>
            <img src={photo.src} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {active && (
        <DialogContent title={active.label} description={label}
          onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus() }}>
          <EvidenceImage key={JSON.stringify([active.id, active.src])} photo={active} />
          {photos.length > 1 && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <Button size="sm" variant="outline" aria-disabled={index === 0} onClick={() => move(index - 1)}>
                Ảnh trước
              </Button>
              <div role="group" aria-label="Chọn ảnh" className="flex min-w-0 flex-wrap justify-center gap-2">
                {photos.map((photo, i) => (
                  <button key={photo.id} type="button" aria-label={photo.label} aria-pressed={i === index}
                    className="h-11 w-11 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] aria-pressed:outline aria-pressed:outline-2 aria-pressed:outline-offset-2 sm:w-14"
                    onClick={() => move(i)}>
                    <img src={photo.src} alt="" loading="lazy" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
              <Button size="sm" variant="outline" aria-disabled={index === photos.length - 1} onClick={() => move(index + 1)}>
                Ảnh tiếp
              </Button>
              <span aria-live="polite" className="w-full text-center text-sm">Ảnh {index + 1} / {photos.length}</span>
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}
