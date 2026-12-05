import React, { forwardRef, useId } from 'react'
import { Input, type InputProps } from '@/components/arc/input/input'
import { Textarea, type TextareaProps } from '@/components/arc/textarea/textarea'
import { PasswordField, type PasswordFieldProps } from '@/components/arc/password-field/password-field'
import { SearchField, type SearchFieldProps } from '@/components/arc/search-field/search-field'
import { NumberField, type NumberFieldProps } from '@/components/arc/number-field/number-field'
import { Select, type SelectProps } from '@/components/arc/select/select'
import { Combobox, type ComboboxProps } from '@/components/arc/combobox/combobox'
import { MultiSelect, type MultiSelectProps } from '@/components/arc/multi-select/multi-select'
import { Checkbox, type CheckboxProps } from '@/components/arc/checkbox/checkbox'
import { Switch, type SwitchProps } from '@/components/arc/switch/switch'
import { RadioGroup, type RadioGroupProps } from '@/components/arc/radio-group/radio-group'
import { RadioCards, type RadioCardsProps } from '@/components/arc/radio-cards/radio-cards'
import { DatePicker, type DatePickerProps } from '@/components/arc/date-picker/date-picker'
import { DateRangePicker, type DateRange, type DateRangePickerProps } from '@/components/arc/date-range-picker/date-range-picker'
import { TimePicker, type TimePickerProps } from '@/components/arc/time-picker/time-picker'

export const EMPTY_SELECT_SENTINEL = '__rg_empty__'

/** Parse local YYYY-MM-DD strictly without UTC midnight timezone shift. */
export function parseLocalIsoDate(iso?: string | null): Date | undefined {
  if (!iso || typeof iso !== 'string') return undefined
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return undefined
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return undefined
  return d
}

/** Format local Date as YYYY-MM-DD without UTC shifts. */
export function formatLocalIsoDate(date?: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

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
/* Inputs: RgInput, RgTextarea, RgPasswordField, RgSearchField, RgNumberField */
/* -------------------------------------------------------------------------- */

const hiddenArcLabelClass = '[&>*>label]:sr-only [&>*>label]:!m-0'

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

export interface RgSearchFieldProps extends Omit<SearchFieldProps, 'label'> {
  label?: string
  hideLabel?: boolean
}

export const RgSearchField = forwardRef<HTMLInputElement, RgSearchFieldProps>(
  function RgSearchField({ label, hideLabel = true, ...props }, ref) {
    const content = (
      <SearchField
        {...props}
        ref={ref}
        label={label || props['aria-label'] || 'Tìm kiếm'}
      />
    )
    return !label || hideLabel ? <div className={hiddenArcLabelClass}>{content}</div> : content
  },
)

export interface RgNumberFieldProps {
  mode?: 'input' | 'stepper'
  label?: string
  hideLabel?: boolean
  required?: boolean
  description?: string
  error?: string
  unit?: string
  /** In 'input' mode: string | number | null | undefined; NEVER coerced to 0 when blank. */
  value?: string | number | null
  defaultValue?: string | number | null
  onValueChange?: (next: string) => void
  onNumberChange?: (next: number) => void
  onChange?: React.ChangeEventHandler<HTMLInputElement>
  min?: number
  max?: number
  step?: number | 'any'
  placeholder?: string
  disabled?: boolean
  readOnly?: boolean
  autoFocus?: boolean
  id?: string
  name?: string
  className?: string
  stepperSize?: NumberFieldProps['size']
}

export const RgNumberField: React.FC<RgNumberFieldProps> = ({
  mode = 'input',
  label,
  hideLabel = false,
  required,
  description,
  error,
  unit,
  value,
  defaultValue,
  onValueChange,
  onNumberChange,
  onChange,
  min,
  max,
  step = 'any',
  placeholder,
  disabled,
  readOnly,
  autoFocus,
  id,
  name,
  className = '',
  stepperSize = 'md',
}) => {
  const generatedId = useId()
  const controlId = id ?? generatedId

  if (mode === 'stepper') {
    const numVal =
      typeof value === 'number' && Number.isFinite(value)
        ? value
        : typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))
          ? Number(value)
          : undefined
    const defNum =
      typeof defaultValue === 'number' && Number.isFinite(defaultValue) ? defaultValue : undefined

    return (
      <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
        <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
          <NumberField
            id={controlId}
            label={label ? (required ? `${label} *` : label) : 'Số lượng'}
            value={numVal}
            defaultValue={defNum}
            min={min}
            max={max}
            step={typeof step === 'number' ? step : 1}
            disabled={disabled}
            size={stepperSize}
            suffix={unit ? ` ${unit}` : undefined}
            description={error ? undefined : description}
            onValueChange={(next) => {
              onNumberChange?.(next)
              onValueChange?.(String(next))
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
  }

  const stringValue =
    value === null || value === undefined || (typeof value === 'number' && !Number.isFinite(value))
      ? ''
      : String(value)

  const handleInputChange: React.ChangeEventHandler<HTMLInputElement> = (e) => {
    const raw = e.target.value
    onValueChange?.(raw)
    if (onNumberChange) {
      if (raw.trim() === '') onNumberChange(Number.NaN)
      else {
        const parsed = Number(raw)
        if (Number.isFinite(parsed)) onNumberChange(parsed)
      }
    }
    onChange?.(e)
  }

  return (
    <FormField
      label={hideLabel ? undefined : label}
      htmlFor={controlId}
      required={required}
      hint={description}
      error={error}
      className={className}
    >
      <div className="relative flex items-center">
        <input
          id={controlId}
          name={name}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value !== undefined ? stringValue : undefined}
          defaultValue={value === undefined && defaultValue != null ? String(defaultValue) : undefined}
          onChange={handleInputChange}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          autoFocus={autoFocus}
          aria-label={hideLabel ? label : undefined}
          aria-invalid={error ? true : undefined}
          className={`rg-input w-full h-10 px-3 text-sm tabular-nums ${unit ? 'pr-12' : ''}`}
        />
        {unit && (
          <span className="pointer-events-none absolute right-3 text-xs font-mono font-medium text-[var(--text-muted)]">
            {unit}
          </span>
        )}
      </div>
    </FormField>
  )
}

/* -------------------------------------------------------------------------- */
/* Selection: RgSelect, RgCombobox, RgMultiSelect, Checkbox, Switch, Radios   */
/* -------------------------------------------------------------------------- */

export interface RgSelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface RgSelectProps {
  label?: string
  'aria-label'?: string
  hideLabel?: boolean
  required?: boolean
  description?: string
  error?: string
  placeholder?: string
  id?: string
  name?: string
  className?: string
  disabled?: boolean
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  options: RgSelectOption[]
}

export const RgSelect: React.FC<RgSelectProps> = ({
  label,
  'aria-label': ariaLabel,
  hideLabel = false,
  required,
  description,
  error,
  placeholder = 'Chọn...',
  id,
  name,
  className = '',
  disabled,
  value,
  defaultValue,
  onValueChange,
  options,
}) => {
  const hasEmptyOption = options.some((opt) => opt.value === '')
  const mappedOptions = options.map((opt) => ({
    ...opt,
    value: opt.value === '' ? EMPTY_SELECT_SENTINEL : opt.value,
  }))

  const mapIn = (v?: string) => {
    if (v === undefined) return undefined
    if (v === '') return hasEmptyOption ? EMPTY_SELECT_SENTINEL : undefined
    return v
  }
  const mapOut = (v: string) => (v === EMPTY_SELECT_SENTINEL ? '' : v)

  const effectiveLabel = label
    ? required && !label.endsWith('*')
      ? `${label} *`
      : label
    : ariaLabel || 'Lựa chọn'

  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
        <Select
          id={id}
          name={name}
          label={effectiveLabel}
          description={error ? undefined : description}
          placeholder={placeholder}
          disabled={disabled}
          value={mapIn(value)}
          defaultValue={mapIn(defaultValue)}
          onValueChange={(next) => onValueChange?.(mapOut(next))}
          options={mappedOptions}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
          {error}
        </p>
      )}
    </div>
  )
}

export interface RgComboboxProps extends Omit<ComboboxProps, 'label'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  error?: string
}

export const RgCombobox: React.FC<RgComboboxProps> = ({
  label,
  required,
  hideLabel = false,
  error,
  description,
  className = '',
  ...props
}) => {
  const effectiveLabel = label ? (required && !label.endsWith('*') ? `${label} *` : label) : 'Tìm chọn'
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
        <Combobox
          {...props}
          label={effectiveLabel}
          description={error ? undefined : description}
          emptyMessage={props.emptyMessage || 'Không có kết quả phù hợp'}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
          {error}
        </p>
      )}
    </div>
  )
}

export interface RgMultiSelectProps extends Omit<MultiSelectProps, 'label'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  error?: string
}

export const RgMultiSelect: React.FC<RgMultiSelectProps> = ({
  label,
  required,
  hideLabel = false,
  error,
  description,
  className = '',
  ...props
}) => {
  const effectiveLabel = label ? (required && !label.endsWith('*') ? `${label} *` : label) : 'Chọn nhiều'
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
        <MultiSelect
          {...props}
          label={effectiveLabel}
          description={error ? undefined : description}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
          {error}
        </p>
      )}
    </div>
  )
}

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

export interface RgSwitchProps extends Omit<SwitchProps, 'checked' | 'onCheckedChange'> {
  checked?: boolean
  onCheckedChange?: (checked: boolean) => void
}

export const RgSwitch: React.FC<RgSwitchProps> = ({
  checked,
  onCheckedChange,
  ...props
}) => (
  <Switch
    {...props}
    checked={checked}
    onCheckedChange={(next) => onCheckedChange?.(Boolean(next))}
  />
)

export const RgRadioGroup: React.FC<RadioGroupProps> = (props) => <RadioGroup {...props} />

export const RgRadioCards: React.FC<RadioCardsProps> = (props) => <RadioCards {...props} />

/* -------------------------------------------------------------------------- */
/* Date & Time Pickers (Local GMT+7 Safe YYYY-MM-DD / HH:mm)                  */
/* -------------------------------------------------------------------------- */

export interface RgDatePickerProps
  extends Omit<DatePickerProps, 'label' | 'value' | 'onChange' | 'minDate' | 'maxDate'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  error?: string
  /** ISO YYYY-MM-DD string (recommended) */
  value?: string
  onValueChange?: (iso: string) => void
  /** Optional raw Date callback */
  dateValue?: Date
  onDateChange?: (date: Date | undefined) => void
  minDate?: Date | string
  maxDate?: Date | string
}

export const RgDatePicker: React.FC<RgDatePickerProps> = ({
  label,
  required,
  hideLabel = false,
  error,
  description,
  value,
  onValueChange,
  dateValue,
  onDateChange,
  minDate,
  maxDate,
  locale = 'vi-VN',
  showToday = true,
  className = '',
  ...props
}) => {
  const effectiveLabel = label ? (required && !label.endsWith('*') ? `${label} *` : label) : 'Chọn ngày'
  const resolvedDate = dateValue ?? parseLocalIsoDate(value)
  const resolvedMin = typeof minDate === 'string' ? parseLocalIsoDate(minDate) : minDate
  const resolvedMax = typeof maxDate === 'string' ? parseLocalIsoDate(maxDate) : maxDate

  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
        <DatePicker
          {...props}
          label={effectiveLabel}
          locale={locale}
          showToday={showToday}
          minDate={resolvedMin}
          maxDate={resolvedMax}
          value={resolvedDate}
          description={error ? undefined : description}
          onChange={(d) => {
            onDateChange?.(d)
            onValueChange?.(formatLocalIsoDate(d))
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
}

export interface RgDateRangePickerProps extends Omit<DateRangePickerProps, 'onChange'> {
  onChange?: (range: DateRange) => void
  onIsoRangeChange?: (range: { from: string; to: string }) => void
}

export const RgDateRangePicker: React.FC<RgDateRangePickerProps> = ({
  locale = 'vi-VN',
  onChange,
  onIsoRangeChange,
  ...props
}) => (
  <DateRangePicker
    locale={locale}
    {...props}
    onChange={(range) => {
      onChange?.(range)
      onIsoRangeChange?.({
        from: formatLocalIsoDate(range.start),
        to: formatLocalIsoDate(range.end),
      })
    }}
  />
)

export interface RgTimePickerProps extends Omit<TimePickerProps, 'label'> {
  label?: string
  required?: boolean
  hideLabel?: boolean
  error?: string
}

export const RgTimePicker: React.FC<RgTimePickerProps> = ({
  label,
  required,
  hideLabel = false,
  error,
  description,
  format = '24h',
  className = '',
  ...props
}) => {
  const effectiveLabel = label ? (required && !label.endsWith('*') ? `${label} *` : label) : 'Chọn giờ'
  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <div className={!label || hideLabel ? hiddenArcLabelClass : undefined}>
        <TimePicker
          {...props}
          label={effectiveLabel}
          format={format}
          description={error ? undefined : description}
        />
      </div>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
          {error}
        </p>
      )}
    </div>
  )
}
