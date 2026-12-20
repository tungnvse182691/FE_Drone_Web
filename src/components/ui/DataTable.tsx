import React from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { ButtonGroup, type ButtonGroupItem } from '@/components/arc/button-group/button-group'
import { Tooltip } from './Tooltip'

export interface SortableThProps {
  label: string
  active?: boolean
  direction?: 'asc' | 'desc'
  onSort?: () => void
  align?: 'left' | 'center' | 'right'
  className?: string
  title?: string
}

export const SortableTh: React.FC<SortableThProps> = ({
  label,
  active = false,
  direction = 'asc',
  onSort,
  align = 'left',
  className = '',
  title,
}) => {
  const alignClass = align === 'right' ? 'justify-end text-right' : align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
  return (
    <th className={className} title={title}>
      {onSort ? (
        <button
          type="button"
          onClick={onSort}
          className={`inline-flex items-center gap-1.5 w-full ${alignClass} font-bold uppercase tracking-wider cursor-pointer hover:text-[#f97316] transition-colors`}
        >
          <span>{label}</span>
          {active ? (
            direction === 'asc' ? (
              <ArrowUp className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
            ) : (
              <ArrowDown className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
            )
          ) : (
            <ArrowUpDown className="w-3.5 h-3.5 opacity-45 shrink-0" />
          )}
        </button>
      ) : (
        <span className={`inline-flex items-center w-full ${alignClass}`}>{label}</span>
      )}
    </th>
  )
}

export interface TableCellTitleProps {
  title: React.ReactNode
  meta?: React.ReactNode
  onClick?: () => void
  titleAttr?: string
}

/**
 * Ô tên công việc có khoảng thở rõ ràng: dòng 1 tiêu đề chính, dòng 2 metadata mã gói / lý trình / phân đoạn.
 */
export const TableCellTitle: React.FC<TableCellTitleProps> = ({
  title,
  meta,
  onClick,
  titleAttr,
}) => {
  const fullTitle = titleAttr ?? (typeof title === 'string' ? title : undefined)
  const titleNode = onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-label={fullTitle}
      className="rg-row-title text-left hover:text-[#f97316] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-xs"
    >
      {title}
    </button>
  ) : (
    <span
      tabIndex={fullTitle ? 0 : undefined}
      aria-label={fullTitle}
      className="rg-row-title focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-xs"
    >
      {title}
    </span>
  )

  return (
    <div className="min-w-0 py-0.5">
      {fullTitle ? (
        <Tooltip content={fullTitle} className="block w-full min-w-0 max-w-full">
          {titleNode}
        </Tooltip>
      ) : (
        titleNode
      )}
      {meta && <div className="rg-row-meta min-w-0">{meta}</div>}
    </div>
  )
}

export interface TablePaginationProps {
  currentPage: number
  totalPages: number
  totalItems: number
  onPageChange: (page: number) => void
  unitLabel?: string
  className?: string
}

/**
 * Điều khiển phân trang gọn bằng UIArc ButtonGroup, thay thế hoàn toàn câu mô tả dài.
 */
export const TablePagination: React.FC<TablePaginationProps> = ({
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
  unitLabel = 'mục',
  className = '',
}) => {
  const safeTotalPages = Math.max(1, totalPages)
  const pages = Array.from({ length: safeTotalPages }, (_, i) => i + 1)

  const items: ButtonGroupItem[] = [
    {
      id: 'prev',
      label: 'Trước',
      icon: <ChevronLeft />,
      iconOnly: true,
      disabled: currentPage <= 1,
      onSelect: () => onPageChange(Math.max(1, currentPage - 1)),
    },
    ...pages.map((p) => ({
      id: `page-${p}`,
      label: String(p),
      content: (
        <span className={p === currentPage ? 'font-bold text-[#f97316]' : ''}>
          {p}
        </span>
      ),
      onSelect: () => onPageChange(p),
    })),
    {
      id: 'next',
      label: 'Sau',
      icon: <ChevronRight />,
      iconOnly: true,
      disabled: currentPage >= safeTotalPages,
      onSelect: () => onPageChange(Math.min(safeTotalPages, currentPage + 1)),
    },
  ]

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 pt-3 ${className}`}>
      <div className="flex items-center gap-2 text-xs font-mono text-[var(--rg-text-secondary)]">
        <span className="px-2.5 py-1 rounded-lg bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] font-semibold">
          Trang {currentPage} / {safeTotalPages}
        </span>
        <span className="text-[var(--rg-text-muted)]">
          {totalItems} {unitLabel}
        </span>
      </div>

      <ButtonGroup label="Phân trang bảng" size="sm" items={items} collapseLabels={false} />
    </div>
  )
}
