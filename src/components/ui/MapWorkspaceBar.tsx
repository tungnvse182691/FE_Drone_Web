import React from 'react'

export interface MapWorkspaceBarProps {
  left?: React.ReactNode
  center?: React.ReactNode
  right?: React.ReactNode
  variant?: 'docked' | 'floating'
  className?: string
}

/**
 * Shared themed toolbar/HUD bar for MapLibre GIS workspaces across PM & SUP.
 * Uses V2 semantic glass/surface tokens without tinting map tiles themselves.
 */
export const MapWorkspaceBar: React.FC<MapWorkspaceBarProps> = ({
  left,
  center,
  right,
  variant = 'docked',
  className = '',
}) => {
  const base =
    variant === 'floating'
      ? 'pointer-events-auto rounded-xl border border-[var(--border)] bg-[var(--surface)]/92 backdrop-blur-md text-[var(--foreground)] shadow-sm px-2.5 py-1.5'
      : 'flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)]/95 backdrop-blur-md px-3 py-2 text-[var(--foreground)]'

  return (
    <div className={`${base} ${className}`.trim()}>
      {variant === 'docked' ? (
        <>
          {left && <div className="flex flex-wrap items-center gap-1.5 min-w-0">{left}</div>}
          {center && <div className="hidden lg:flex items-center gap-2 min-w-0">{center}</div>}
          {right && <div className="flex flex-wrap items-center gap-1.5 ml-auto">{right}</div>}
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {left}
          {center}
          {right}
        </div>
      )}
    </div>
  )
}

export interface MapToolButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
}

export const MapToolButton: React.FC<MapToolButtonProps> = ({
  active = false,
  className = '',
  children,
  ...rest
}) => (
  <button
    type="button"
    {...rest}
    className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer border disabled:opacity-45 disabled:cursor-not-allowed ${
      active
        ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-2xs'
        : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] hover:text-[var(--foreground)]'
    } ${className}`.trim()}
  >
    {children}
  </button>
)
