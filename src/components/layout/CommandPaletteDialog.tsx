import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { ArrowUpRight, Search, X } from 'lucide-react'
import { isAxiosError } from 'axios'
import { useLocation, useNavigate } from 'react-router-dom'
import { useShallow } from 'zustand/react/shallow'
import { readPm12, selectPm12Session, type Pm12Session } from '../../api/pm12'
import { getAuthorizedCommands, type CommandSpec } from '../../config/navigation'
import { useAuthStore } from '../../store/authStore'
import { useThemeStore } from '../../store/themeStore'
import { useSidebar } from '../ui/sidebar'
import { useNavigationIntent } from './navigationIntent'
import { readOfficeProjectIds } from './officeProjectScope'
import {
  allowedSearchTypes, normalizeCommand, paletteProject, searchPaletteRecords, searchTypes,
  uniqueExactResult, type SearchType,
} from './commandPaletteSearch'
import styles from './commandPaletteDialog.module.css'

export interface CommandPaletteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  restoreFocus: () => void
}

export function CommandPaletteDialog({ open, onOpenChange, restoreFocus }: CommandPaletteDialogProps) {
  const session = useAuthStore(useShallow(selectPm12Session))
  const { pathname, search } = useLocation()
  const { scopePath } = useNavigationIntent()
  const projectId = paletteProject(pathname, search, scopePath)
  const scopeKey = JSON.stringify([session, projectId, readOfficeProjectIds(pathname, search)])

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-black/55" />
        <Dialog.Content
          className={styles.dialog}
          onCloseAutoFocus={event => {
            event.preventDefault()
            restoreFocus()
          }}
        >
          <Dialog.Title className={styles.title}>Tìm nhanh</Dialog.Title>
          <Dialog.Description className="sr-only">Tìm chức năng hoặc mã hồ sơ theo quyền hiện tại.</Dialog.Description>
          <Dialog.Close className={styles.close} aria-label="Đóng tìm nhanh"><X size={18} aria-hidden /></Dialog.Close>
          {open && <PaletteBody key={scopeKey} session={session} projectId={projectId} close={() => onOpenChange(false)} />}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type SearchResult = Awaited<ReturnType<typeof searchPaletteRecords>>

function searchError(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  if (status === 401) return 'Phiên đăng nhập đã hết hạn.'
  if (status === 403) return 'Bạn không có quyền tìm dữ liệu này.'
  if (status) return `Không thể tìm trên máy chủ (HTTP ${status}).`
  return error instanceof Error && !isAxiosError(error) ? error.message : 'Không kết nối được máy chủ.'
}

function PaletteBody({ session, projectId, close }: {
  session: Pm12Session | null
  projectId: string
  close: () => void
}) {
  const role = useAuthStore(s => s.user?.role)
  const toggleTheme = useThemeStore(s => s.toggleTheme)
  const { toggleSidebar } = useSidebar()
  const { markNavigating, scopePath } = useNavigationIntent()
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const opening = useRef<AbortController | null>(null)
  const inputId = useId()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [type, setType] = useState<SearchType | 'local'>('local')
  const [active, setActive] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: SearchResult; error?: string }>()
  const [openingRecord, setOpeningRecord] = useState(false)
  const [openError, setOpenError] = useState('')
  const search = query.trim()
  const searchKey = JSON.stringify([type, search, attempt])
  const remote = type !== 'local'
  const tooLong = type !== 'local' && search.length > searchTypes[type].maxLength
  const canSearch = remote && !!search && !tooLong && !!projectId && !!session
  const available = allowedSearchTypes(session?.[2])

  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
    return () => opening.current?.abort()
  }, [])

  useEffect(() => {
    if (!canSearch) return
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      searchPaletteRecords(readPm12, session, projectId, type, search, controller.signal).then(data => {
        if (!controller.signal.aborted) setResponse({ key: searchKey, data })
      }).catch(error => {
        if (!controller.signal.aborted) setResponse({ key: searchKey, error: searchError(error) })
      })
    }, 250)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [canSearch, projectId, search, searchKey, session, type])

  const words = normalizeCommand(search).split(/\s+/).filter(Boolean)
  const localCommands = remote || !session ? [] : getAuthorizedCommands(role).filter(command => {
    const text = normalizeCommand([command.label, command.description, command.group, ...(command.keywords ?? [])].join(' '))
    return words.every(word => text.includes(word))
  })
  const current = canSearch && response?.key === searchKey ? response : undefined
  const records = current?.data?.rows ?? []
  const unique = uniqueExactResult(records, search, current?.data?.nextCursor)
  const rows = unique?.path ? [unique, ...records.filter(row => row !== unique)] : records
  const activeIndex = Math.min(active ?? (remote && (rows.length > 1 || current?.data?.nextCursor) ? -1 : 0),
    (remote ? rows.length : localCommands.length) - 1)
  const activeId = activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' })
  }, [activeId, current])

  function clearResults() {
    opening.current?.abort()
    opening.current = null
    setOpeningRecord(false)
    setOpenError('')
    setResponse(undefined)
    setActive(null)
  }

  function changeQuery(value: string) {
    if (value.trim() !== search) clearResults()
    setQuery(value)
  }

  function go(path: string) {
    close()
    markNavigating(path)
    navigate(path)
  }

  function openCommand(command: CommandSpec) {
    if (command.path) go(scopePath(command.path))
    else {
      close()
      if (command.action === 'toggle-theme') toggleTheme()
      if (command.action === 'toggle-sidebar') toggleSidebar()
    }
  }

  async function openRecord(index: number) {
    const selected = rows[index]
    if (!selected?.path || !session || type === 'local' || opening.current) return
    const controller = new AbortController()
    opening.current = controller
    setOpeningRecord(true)
    setOpenError('')
    try {
      // Re-read under the current session before entering a detail route.
      const latest = await searchPaletteRecords(readPm12, session, projectId, type, search, controller.signal)
      if (controller.signal.aborted) return
      const target = latest.rows.find(row => row.id === selected.id && row.path === selected.path)
      if (target?.path === selected.path) go(selected.path)
      else {
        setResponse({ key: searchKey, data: latest })
        setOpenError('Kết quả đã thay đổi. Kiểm tra lại mã hồ sơ.')
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setResponse(undefined)
        setOpenError(searchError(error))
      }
    } finally {
      if (opening.current === controller) {
        opening.current = null
        setOpeningRecord(false)
      }
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    const length = remote ? rows.length : localCommands.length
    if (!length) return
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((activeIndex + 1) % length)
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive(activeIndex <= 0 ? length - 1 : activeIndex - 1)
        break
      case 'Enter':
        event.preventDefault()
        if (remote) {
          if (activeIndex >= 0) void openRecord(activeIndex)
        }
        else openCommand(localCommands[activeIndex])
        break
    }
  }

  let message: string
  if (!remote) message = localCommands.length ? `${localCommands.length} kết quả` : 'Không tìm thấy chức năng.'
  else if (!projectId) message = 'Chọn một dự án để tìm mã hồ sơ.'
  else if (!search) message = 'Nhập mã hồ sơ cần tìm.'
  else if (tooLong) message = `Mã tìm kiếm tối đa ${searchTypes[type].maxLength} ký tự.`
  else if (openingRecord) message = 'Đang kiểm tra lại quyền truy cập…'
  else if (openError || current?.error) message = openError || current?.error || ''
  else if (!current) message = 'Đang tìm trên máy chủ…'
  else if (!rows.length) message = 'Không tìm thấy kết quả trong phạm vi đã chọn.'
  else if (current.data?.nextCursor) message = 'Còn kết quả. Nhập mã đầy đủ để thu hẹp tìm kiếm.'
  else if (!unique) message = 'Chọn một kết quả để mở.'
  else if (!unique.path) message = 'Chưa có màn chi tiết phù hợp với hồ sơ này.'
  else message = 'Tìm thấy hồ sơ khớp mã.'

  return (
    <>
      <div className={styles.controls}>
        <div className={styles.searchBox}>
          <Search size={18} aria-hidden />
          <label className="sr-only" htmlFor={inputId}>Tìm nhanh</label>
          <input ref={inputRef} id={inputId} role="combobox" type="text" autoComplete="off"
            aria-autocomplete="list" aria-expanded="true" aria-controls={listId} aria-activedescendant={activeId}
            value={query} onChange={event => changeQuery(event.target.value)} onKeyDown={handleKeyDown}
            placeholder={remote ? 'Nhập mã hồ sơ' : 'Tên chức năng hoặc mã công việc'} />
          {query && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => {
            changeQuery('')
            inputRef.current?.focus()
          }}><X size={16} aria-hidden /></button>}
        </div>
        {!!available.length && <label className={styles.filter}>
          <span>Loại tìm kiếm</span>
          <select value={type} onChange={event => {
            clearResults()
            setType(event.target.value as SearchType | 'local')
            inputRef.current?.focus()
          }}>
            <option value="local">Chức năng</option>
            {available.map(key => <option key={key} value={key}>{searchTypes[key].label}</option>)}
          </select>
        </label>}
        {type === 'case' && session?.[2] === 'SUPERVISOR' &&
          <p className={styles.scope}>Hàng chờ định tuyến toàn công ty · Phản ánh chưa có dự án</p>}
      </div>
      <div id={listId} className={styles.results} role="listbox" aria-label="Kết quả tìm kiếm"
        aria-busy={canSearch && !current && !openError}>
        {localCommands.map((command, index) => {
          const Icon = command.icon
          return (
            <button key={command.id} id={`${listId}-${index}`} type="button" role="option" tabIndex={-1}
              aria-selected={index === activeIndex} className={styles.result} onClick={() => openCommand(command)}>
              <Icon className="h-4 w-4" />
              <span className={styles.copy}>
                <span>{command.label}</span>
                <small>{command.group}</small>
              </span>
              {command.shortcut ? <kbd>{command.shortcut}</kbd> : <ArrowUpRight size={16} aria-hidden />}
            </button>
          )
        })}
        {rows.map((row, index) => {
          const enabled = !!row.path && !openingRecord
          return (
            <button key={`${row.caseId ?? ''}:${row.id}:${index}`} id={`${listId}-${index}`} type="button"
              role="option" tabIndex={-1} aria-disabled={!enabled} aria-selected={index === activeIndex}
              className={styles.result} onClick={() => { if (enabled) void openRecord(index) }}>
              <Search size={16} aria-hidden />
              <span className={styles.copy}>
                <span>{row.caseId ? 'Phản ánh' : type === 'local' ? '' : searchTypes[type].label} <code>{row.code}</code></span>
                {row.caseId && <small>Hồ sơ <code>{row.caseCode}</code></small>}
                {!row.caseId && row.detail && <small>{row.detail}</small>}
              </span>
              {enabled && <ArrowUpRight size={16} aria-hidden />}
            </button>
          )
        })}
      </div>
      <div className={styles.footer}>
        <span role="status">{message}</span>
        {canSearch && (openError || current?.error) ? <button type="button" className="rg-link" onClick={() => {
          clearResults()
          setAttempt(value => value + 1)
          inputRef.current?.focus()
        }}>Thử lại</button> : <span className={styles.hints} aria-hidden>↑ ↓ Chọn · Enter Mở · Esc Đóng</span>}
      </div>
    </>
  )
}
