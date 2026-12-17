import { useRef, useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import { Check, ChevronDown, FolderOpen, Layers } from 'lucide-react'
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
  const selected = projects.find(({ projectId }) => projectId.toLowerCase() === selectedId?.toLowerCase())
  const label = error ? 'Lỗi tải dự án'
    : loading ? 'Đang tải dự án'
    : selected ? selected.name
    : selectedId ? 'Dự án ngoài phạm vi'
    : projects.length ? 'Tất cả dự án' : 'Chưa có dự án'
  const matches = filterOfficeProjects(projects, search)
  const choose = (projectId: string) => {
    setOpen(false)
    setSearch('')
    if (projectId !== (selected?.projectId ?? selectedId ?? '')) onSelect(projectId)
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => {
      setOpen(next)
      if (!next) setSearch('')
    }}>
      <Popover.Trigger type="button" className="rg-office-project-trigger" aria-label={`Chọn dự án – ${label}`} title={label}>
        {selected ? <FolderOpen size={19} aria-hidden="true" /> : <Layers size={19} aria-hidden="true" />}
        <span className="truncate">{label}</span>
        {!error && !loading && selected?.projectCode && <small>{selected.projectCode}</small>}
        <ChevronDown size={16} aria-hidden="true" className="ml-auto shrink-0" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={9}
          collisionPadding={12}
          aria-label="Danh sách dự án"
          className="rg-office-project-popover"
          onOpenAutoFocus={(event) => {
            if (!inputRef.current) return
            event.preventDefault()
            inputRef.current.focus()
          }}
        >
          {!loading && !error && effectiveDay && <p className="px-2 py-1 text-xs text-[var(--text-secondary)]">
            Phạm vi ngày {effectiveDay.split('-').reverse().join('/')} · giờ Việt Nam
          </p>}
          {error ? (
            <div className="p-2">
              <p role="alert" className="text-sm">{error}</p>
              <button type="button" className="mt-2 underline" onClick={onRetry}>Thử lại</button>
            </div>
          ) : loading ? (
            <p role="status" className="p-2 text-sm">Đang tải danh mục dự án…</p>
          ) : projects.length === 0 ? (
            <p role="status" className="p-2 text-sm">Chưa có dự án trong phạm vi của bạn.</p>
          ) : (
            <>
              <input
                ref={inputRef}
                type="search"
                maxLength={255}
                aria-label="Tìm dự án"
                placeholder="Tìm tên hoặc mã dự án"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing && matches.length === 1) {
                    event.preventDefault()
                    choose(matches[0].projectId)
                  }
                }}
                className="rg-office-project-search"
              />
              <div className="rg-office-project-options">
                {!search.trim() && (
                  <button type="button" className="rg-office-project-option" aria-current={!selectedId || undefined} onClick={() => choose('')}>
                    <Layers size={16} aria-hidden="true" />
                    <span>Tất cả dự án</span>
                    {!selectedId && <Check size={16} className="ml-auto shrink-0" aria-hidden="true" />}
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
                    <FolderOpen size={16} className="shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">
                      {project.name}
                      <small className="block text-[var(--text-secondary)]">{project.projectCode}</small>
                    </span>
                    {selected === project && <Check size={16} className="ml-auto shrink-0" aria-hidden="true" />}
                  </button>
                ))}
                {matches.length === 0 && <p role="status" className="p-2 text-sm">Không tìm thấy dự án.</p>}
              </div>
            </>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
