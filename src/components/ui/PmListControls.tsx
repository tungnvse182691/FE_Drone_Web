import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { PM_SEARCH_MAX_LENGTH } from '../../utils/pmValidation'
import { Button } from './Button'
import { RgSearchField, RgSelect, type RgSearchFieldProps, type RgSelectOption } from './FormControls'

export interface PmCursorState {
  readonly queryKey: string
  readonly cursor?: string
  readonly offset: number
  readonly page: number
  readonly previous?: PmCursorState
}

export function createPmCursor(queryKey: string): PmCursorState {
  return { queryKey, offset: 0, page: 1 }
}

/** Reset in the same update as any change to session, role, scope, criteria, sort or page size. */
export function resetPmCursor(state: PmCursorState, queryKey: string): PmCursorState {
  return state.queryKey === queryKey ? state : createPmCursor(queryKey)
}

interface PmCursorPage {
  cursor?: string | null
  rowCount: number
}

export function movePmCursor(
  state: PmCursorState,
  source: PmCursorState,
  direction: 'previous' | 'next',
  next?: PmCursorPage,
): PmCursorState {
  if (state !== source) return state
  if (direction === 'previous') return state.previous ?? state
  if (!next?.cursor || !Number.isSafeInteger(next.rowCount) || next.rowCount < 0) return state
  for (let page: PmCursorState | undefined = state; page; page = page.previous) {
    if (page.cursor === next.cursor) return state
  }
  return {
    queryKey: state.queryKey,
    cursor: next.cursor,
    offset: state.offset + next.rowCount,
    page: state.page + 1,
    previous: state,
  }
}

interface PmListToolbarProps {
  search: Pick<RgSearchFieldProps, 'value' | 'onValueChange' | 'placeholder'> & { label: string }
  sort?: { value: string; options: RgSelectOption[]; onValueChange: (value: string) => void }
  children?: ReactNode
}

export function PmListToolbar({ search, sort, children }: PmListToolbarProps) {
  return (
    <div className="flex flex-wrap items-end gap-2.5">
      <div className="min-w-0 flex-1 basis-full sm:basis-48">
        <RgSearchField {...search} maxLength={PM_SEARCH_MAX_LENGTH} />
      </div>
      {children}
      {sort && <RgSelect label="Sắp xếp" hideLabel {...sort} className="min-w-0 max-w-full" />}
    </div>
  )
}

interface PmCursorPaginationProps {
  state: PmCursorState
  rowCount: number
  nextCursor?: string | null
  pending?: boolean
  label?: string
  onChange: (source: PmCursorState, target: PmCursorState) => void
}

export function PmCursorPagination({
  state, rowCount, nextCursor, pending, label = 'Phân trang bảng', onChange,
}: PmCursorPaginationProps) {
  const next = movePmCursor(state, state, 'next', { cursor: nextCursor, rowCount })
  return (
    <nav aria-label={label} aria-busy={pending} className="flex flex-wrap items-center justify-between gap-3 pt-3">
      <span aria-live="polite" className="text-xs font-mono text-[var(--text-secondary)]">Trang {state.page}</span>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={pending || !state.previous}
          icon={<ChevronLeft size={16} aria-hidden="true" />}
          onClick={() => state.previous && onChange(state, state.previous)}>
          Trước
        </Button>
        <Button size="sm" variant="outline" disabled={pending || next === state}
          icon={<ChevronRight size={16} aria-hidden="true" />}
          onClick={() => onChange(state, next)}>
          Sau
        </Button>
      </div>
    </nav>
  )
}
