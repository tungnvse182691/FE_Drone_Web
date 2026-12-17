import { useEffect, useState, type ReactNode } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { ControlDialog } from './ControlDialog'
import '../../(pm)/officeSupport.css'

interface ControlFilterDialogProps<T extends Record<string, string>> {
  id: string
  title: string
  value: T
  defaults: T
  onApply: (value: T) => void
  children: (draft: T, setDraft: (value: T) => void) => ReactNode
}

export function ControlFilterDialog<T extends Record<string, string>>({
  id, title, value, defaults, onApply, children,
}: ControlFilterDialogProps<T>) {
  const location = useLocation()
  const navigate = useNavigate()
  const open = location.state?.controlFilters === id
  const [draft, setDraft] = useState<T | null>(null)
  const count = Object.keys(defaults).filter(key => defaults[key] !== value[key]).length

  useEffect(() => {
    if (!open) setDraft(null)
  }, [open])

  return <>
    <Button type="button" variant="secondary" size="sm" aria-haspopup="dialog" aria-expanded={open} onClick={() => {
      setDraft(null)
      navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
        state: { ...location.state, controlFilters: id },
      })
    }}>
      <SlidersHorizontal size={16} aria-hidden="true" />
      Bộ lọc{count ? ' (' + count + ')' : ''}
    </Button>
    <ControlDialog open={open} title={title} closeLabel="Quay lại" onClose={() => navigate(-1)}>
      <form className="office-support-filter-form" onSubmit={event => {
        event.preventDefault()
        onApply(draft ?? value)
        navigate(-1)
      }}>
        {children(draft ?? value, setDraft)}
        <div className="office-support-actions">
          <Button type="button" variant="secondary" size="sm" onClick={() => setDraft(defaults)}>Xóa bộ lọc</Button>
          <Button type="submit" variant="primary" size="sm">Áp dụng</Button>
        </div>
      </form>
    </ControlDialog>
  </>
}
