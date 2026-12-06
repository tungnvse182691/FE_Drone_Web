import React, { forwardRef } from 'react'
import { Input, type InputProps } from '@/components/arc/input/input'
import { Textarea, type TextareaProps } from '@/components/arc/textarea/textarea'
import { PasswordField, type PasswordFieldProps } from '@/components/arc/password-field/password-field'
import { Checkbox, type CheckboxProps } from '@/components/arc/checkbox/checkbox'

/* -------------------------------------------------------------------------- */
/* Form Hierarchy: FormSection, FormField, StickyFormFooter                   */
/* -------------------------------------------------------------------------- */

export interface FormSectionProps {
  title: React.ReactNode
  subtitle?: React.ReactNode
  icon?: React.ReactNode
  badge?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export const FormSection: React.FC<FormSectionProps> = ({
  title,
  subtitle,
  icon,
  badge,
  actions,
  children,
  className = '',
}) => (
  <section
    className={`rounded-2xl border border-[var(--border)] bg-[color-mix(in_oklab,var(--surface-raised)_92%,transparent)] p-4 sm:p-5 space-y-4 ${className}`.trim()}
  >
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && (
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--accent-ink)]">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-[var(--foreground)] leading-snug">
              {title}
            </h3>
            {badge}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-xs text-[var(--text-secondary)] leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
    <div className="space-y-4">{children}</div>
  </section>
)

export interface FormFieldProps {
  label?: React.ReactNode
  htmlFor?: string
  required?: boolean
  hint?: React.ReactNode
  error?: React.ReactNode
  span?: string
  className?: string
  children: React.ReactNode
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  span = '',
  className = '',
  children,
}) => (
  <div className={`min-w-0 space-y-1.5 ${span} ${className}`.trim()}>
    {label && (
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-[var(--foreground)] leading-snug"
      >
        <span>{label}</span>
        {required && (
          <span aria-hidden="true" className="ml-1 text-[var(--danger)] font-bold">
            *
          </span>
        )}
      </label>
    )}
    {children}
    {error ? (
      <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
        {error}
      </p>
    ) : hint ? (
      <p className="text-xs text-[var(--text-muted)] leading-snug">{hint}</p>
    ) : null}
  </div>
)

export interface StickyFormFooterProps {
  left?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export const StickyFormFooter: React.FC<StickyFormFooterProps> = ({
  left,
  children,
  className = '',
}) => (
  <div
    className={`sticky bottom-0 z-20 mt-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[color-mix(in_oklab,var(--surface-raised)_96%,transparent)] px-4 py-3 backdrop-blur-md shadow-[var(--shadow-resting)] ${className}`.trim()}
  >
    <div className="flex flex-wrap items-center gap-2 min-w-0">{left}</div>
    <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">{children}</div>
  </div>
)

/* -------------------------------------------------------------------------- */
/* Basic Inputs & Checkbox: RgInput, RgTextarea, RgPasswordField, RgCheckbox  */
/* -------------------------------------------------------------------------- */

export const hiddenArcLabelClass = '[&>*>label]:sr-only [&>*>label]:!m-0'

export interface RgInputProps extends Omit<InputProps, 'label'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  onValueChange?: (value: string) => void
}

export const RgInput = forwardRef<HTMLInputElement, RgInputProps>(function RgInput(
  { label, required, hideLabel = false, onValueChange, onChange, className = '', ...props },
  ref,
) {
  const effectiveLabel = label
    ? required && !label.endsWith('*')
      ? `${label} *`
      : label
    : props['aria-label'] || 'Trường nhập'

  const content = (
    <Input
      {...props}
      ref={ref}
      label={effectiveLabel}
      required={required}
      className={className}
      onChange={(e) => {
        onValueChange?.(e.target.value)
        onChange?.(e)
      }}
    />
  )

  if (!label || hideLabel) {
    return <div className={hiddenArcLabelClass}>{content}</div>
  }
  return content
})

export interface RgTextareaProps extends Omit<TextareaProps, 'label'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  onValueChange?: (value: string) => void
}

export const RgTextarea = forwardRef<HTMLTextAreaElement, RgTextareaProps>(function RgTextarea(
  { label, required, hideLabel = false, onValueChange, onChange, className = '', ...props },
  ref,
) {
  const effectiveLabel = label
    ? required && !label.endsWith('*')
      ? `${label} *`
      : label
    : props['aria-label'] || 'Nội dung'

  const content = (
    <Textarea
      {...props}
      ref={ref}
      label={effectiveLabel}
      required={required}
      className={className}
      onChange={(e) => {
        onValueChange?.(e.target.value)
        onChange?.(e)
      }}
    />
  )

  if (!label || hideLabel) {
    return <div className={hiddenArcLabelClass}>{content}</div>
  }
  return content
})

export interface RgPasswordFieldProps extends Omit<PasswordFieldProps, 'label'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  error?: string
  onValueChange?: (value: string) => void
}

export const RgPasswordField = forwardRef<HTMLInputElement, RgPasswordFieldProps>(
  function RgPasswordField(
    { label, required, hideLabel = false, error, description, onValueChange, onChange, messages, ...props },
    ref,
  ) {
    const effectiveLabel = label
      ? required && !label.endsWith('*')
        ? `${label} *`
        : label
      : props['aria-label'] || 'Mật khẩu'

    return (
      <div className="min-w-0 space-y-1.5">
        <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
          <PasswordField
            {...props}
            ref={ref}
            label={effectiveLabel}
            required={required}
            aria-invalid={error ? true : props['aria-invalid']}
            description={error ? undefined : description}
            messages={{
              showPassword: 'Hiện mật khẩu',
              hidePassword: 'Ẩn mật khẩu',
              ...messages,
            }}
            onChange={(e) => {
              onValueChange?.(e.target.value)
              onChange?.(e)
            }}
          />
        </div>
        {error && (
          <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
            {error}
          </p>
        )}
      </div>
    )
  },
)

export interface RgCheckboxProps extends Omit<CheckboxProps, 'checked' | 'onCheckedChange'> {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
}

export const RgCheckbox: React.FC<RgCheckboxProps> = ({
  checked,
  onCheckedChange,
  ...props
}) => (
  <Checkbox
    {...props}
    checked={checked}
    onCheckedChange={(next) => onCheckedChange?.(next === true)}
  />
)
