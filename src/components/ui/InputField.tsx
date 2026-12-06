import React from 'react'

export interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
}

export const InputField: React.FC<InputFieldProps> = ({
  label,
  error,
  helperText,
  id,
  className = '',
  ...props
}) => {
  const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined)

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-semibold text-[var(--rg-text-secondary)] uppercase tracking-wider mb-1.5">
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={error ? true : props['aria-invalid']}
        className={`w-full px-3.5 py-2.5 text-sm rounded-xl border transition-colors focus:outline-none focus:ring-2 bg-[var(--rg-surface-strong)] text-[var(--rg-text)] placeholder:text-[var(--rg-text-muted)] disabled:opacity-55 disabled:cursor-not-allowed ${
          error
            ? 'border-[var(--danger)] focus:ring-[var(--danger)]/25 focus:border-[var(--danger)]'
            : 'border-[var(--rg-border)] focus:ring-[#f97316]/25 focus:border-[#f97316]'
        } ${className}`}
        {...props}
      />
      {error ? (
        <p role="alert" className="mt-1 text-xs text-[var(--danger)]">{error}</p>
      ) : helperText ? (
        <p className="mt-1 text-xs text-[var(--rg-text-muted)]">{helperText}</p>
      ) : null}
    </div>
  )
}
