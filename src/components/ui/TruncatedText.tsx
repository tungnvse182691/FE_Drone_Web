import React from 'react'
import { Tooltip } from './Tooltip'

export interface TruncatedTextProps {
  text: string | null | undefined
  maxWidth?: string | number
  lines?: number
  compactName?: boolean
  focusable?: boolean
  className?: string
  tooltipPosition?: 'top' | 'bottom' | 'left' | 'right'
}

export const TruncatedText: React.FC<TruncatedTextProps> = ({
  text,
  maxWidth,
  lines = 1,
  compactName = false,
  focusable = true,
  className = '',
  tooltipPosition = 'top'
}) => {
  if (!text) return null

  const style: React.CSSProperties = {}
  if (maxWidth) {
    style.maxWidth = typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth
  }

  const lineClampClasses: Record<number, string> = {
    1: 'line-clamp-1',
    2: 'line-clamp-2',
    3: 'line-clamp-3',
    4: 'line-clamp-4',
    5: 'line-clamp-5',
    6: 'line-clamp-6',
  }
  const isMultiLine = lines > 1
  const truncationClasses = isMultiLine
    ? `${lineClampClasses[lines] || 'line-clamp-2'} overflow-hidden text-ellipsis break-words`
    : compactName
    ? 'rg-name-clip'
    : 'truncate inline-block align-bottom max-w-full'

  return (
    <Tooltip content={text} position={tooltipPosition} className={compactName ? 'block w-full min-w-0 max-w-full' : 'max-w-full min-w-0'}>
      <span
        style={style}
        tabIndex={focusable ? 0 : undefined}
        aria-label={text}
        className={`${truncationClasses} focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-xs ${className}`}
        title="" // Xóa title mặc định của browser để dùng portal tooltip không bị che
      >
        {text}
      </span>
    </Tooltip>
  )
}
