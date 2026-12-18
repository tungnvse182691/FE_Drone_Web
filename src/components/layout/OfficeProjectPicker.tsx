import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown, Folder, FolderOpen, Layers } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import type { ProjectCatalogEntry } from '../../api/services/projectCatalog'
import { filterOfficeProjects } from './officeProjectScope'

interface OfficeProjectPickerProps {
  projects: ProjectCatalogEntry[]
  selectedId?: string
  effectiveDay?: string
  loading: boolean
  error?: string
  onRetry: () => void
  onSelect: (projectId: string) => void
}

export function OfficeProjectPicker({ projects, selectedId, effectiveDay, loading, error, onRetry, onSelect }: OfficeProjectPickerProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const optionsRef = useRef<HTMLDivElement>(null)
  const focusEdge = useRef<'first' | 'last' | null>(null)
  const { key: locationKey } = useLocation()
  const selected = projects.find(({ projectId }) => projectId.toLowerCase() === selectedId?.toLowerCase())
  const label = error ? 'Lỗi tải dự án'
    : loading ? 'Đang tải dự án'
    : selected ? selected.name
    : selectedId ? 'Dự án ngoài phạm vi'
    : projects.length ? 'Tất cả dự án' : 'Chưa có dự án'
  const matches = open && search.trim() ? filterOfficeProjects(projects, search) : projects
  const TriggerIcon = selected ? FolderOpen : Layers

  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (!next) {
      focusEdge.current = null
      setSearch('')
    }
  }

  useEffect(() => {
    changeOpen(false)
  }, [locationKey])

  const choose = (projectId: string) => {
    changeOpen(false)
    if (projectId !== (selected?.projectId ?? selectedId ?? '')) onSelect(projectId)
  }

  const options = () => Array.from(optionsRef.current?.querySelectorAll('button') ?? [])

  const handleOptionKeys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    const rows = options()
    if (!rows.length) return
    if (event.key === 'Enter' && event.target === inputRef.current) {
      event.preventDefault()
      rows[0].click()
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      const current = rows.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'ArrowDown'
        ? (current + 1) % rows.length
        : current <= 0 ? rows.length - 1 : current - 1
      rows[next].focus({ preventScroll: true })
      rows[next].scrollIntoView({ block: 'nearest' })
    }
  }

  return (
    <div className="rg-office-project-scope">
      <Popover.Root open={open} onOpenChange={changeOpen}>
        <Popover.Trigger
          id="picker"
          aria-controls={open ? "choices" : undefined}
          type="button"
          className="rg-office-project-trigger"
          aria-label={`Chọn dự án – ${label}`}
          title={label}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
            event.preventDefault()
            const edge = event.key === 'ArrowDown' ? 'first' : 'last'
            if (open) {
              const rows = options()
              const target = edge === 'first' ? rows[0] : rows.at(-1)
              ;(target ?? inputRef.current)?.focus()
            } else {
              focusEdge.current = edge
              setOpen(true)
            }
          }}
        >
          <TriggerIcon aria-hidden="true" />
          <span>{label}</span>
          {!error && !loading && selected?.projectCode && <small>{selected.projectCode}</small>}
          <ChevronDown aria-hidden="true" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            id="choices"
            align="start"
            sideOffset={9}
            collisionPadding={12}
            aria-label="Danh sách dự án"
            className="roadguard-reference rg-office-project-popover"
            onKeyDown={handleOptionKeys}
            onOpenAutoFocus={(event) => {
              const rows = options()
              const edge = focusEdge.current
              focusEdge.current = null
              const firstFocus = (edge === 'first' ? rows[0] : edge === 'last' ? rows.at(-1) : null) ?? inputRef.current
              if (!firstFocus) return
              event.preventDefault()
              firstFocus.focus()
            }}
          >
            {error ? (
              <div className="p-2">
                <p role="alert">{error}</p>
                <button type="button" className="mt-2 underline" onClick={onRetry}>Thử lại</button>
              </div>
            ) : loading ? (
              <p role="status" className="p-2">Đang tải danh mục dự án…</p>
            ) : projects.length === 0 ? (
              <p role="status" className="p-2">Chưa có dự án trong phạm vi của bạn.</p>
            ) : (
              <>
                <input
                  ref={inputRef}
                  type="search"
                  maxLength={255}
                  aria-label="Tìm dự án"
                  placeholder="Tìm tên hoặc mã dự án"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    if (optionsRef.current) optionsRef.current.scrollTop = 0
                  }}
                  className="rg-office-project-search"
                />
                <div ref={optionsRef} className="rg-office-project-options">
                  {!search.trim() && (
                    <button type="button" className="rg-office-project-option" aria-current={!selectedId || undefined} onClick={() => choose('')}>
                      <Layers size={19} aria-hidden="true" />
                      <span>
                        Tất cả dự án
                        <small>
                          <span>{projects.length} dự án trong phạm vi</span>
                          {effectiveDay && <span>{effectiveDay.split('-').reverse().join('/')} (giờ Việt Nam)</span>}
                        </small>
                      </span>
                      {!selectedId && <Check size={19} className="rg-office-project-check" aria-hidden="true" />}
                    </button>
                  )}
                  {matches.map((project) => (
                    <button
                      key={project.projectId}
                      type="button"
                      className="rg-office-project-option"
                      aria-current={selected === project || undefined}
                      onClick={() => choose(project.projectId)}
                    >
                      <Folder size={19} aria-hidden="true" />
                      <span>
                        {project.name}
                        {project.projectCode && <small>{project.projectCode}</small>}
                      </span>
                      {selected === project && <Check size={19} className="rg-office-project-check" aria-hidden="true" />}
                    </button>
                  ))}
                  {matches.length === 0 && <p role="status" className="p-2">Không tìm thấy dự án.</p>}
                </div>
              </>
            )}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </div>
  )
}
