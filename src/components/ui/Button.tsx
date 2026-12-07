import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'onDrag' | 'onDragEnd' | 'onDragStart' | 'onAnimationStart'> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost'
  size?: 'sm' | 'md' | 'lg'
  icon?: React.ReactNode
  loading?: boolean
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  icon,
  loading = false,
  className = '',
  type = 'button',
  ...props
}) => {
  const arcVariant =
    variant === 'primary'
      ? 'primary'
      : variant === 'danger'
      ? 'danger'
      : variant === 'ghost'
      ? 'ghost'
      : 'secondary'

  const extraClass =
    variant === 'secondary'
      ? 'border-[var(--rg-border-strong)] font-semibold'
      : variant === 'outline'
      ? 'border-[var(--rg-border)] bg-transparent'
      : ''

  return (
    <ArcButton
      type={type}
      variant={arcVariant}
      size={size}
      loading={loading}
      className={`${extraClass} ${className}`.trim()}
      {...props}
    >
      {icon && <span className="inline-flex shrink-0 items-center">{icon}</span>}
      {children}
    </ArcButton>
  )
}
