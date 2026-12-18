import React, { forwardRef, useEffect, useId, useState } from 'react'
import { SearchField, type SearchFieldProps } from '@/components/arc/search-field/search-field'
import { NumberField, type NumberFieldProps } from '@/components/arc/number-field/number-field'
import { Select } from '@/components/arc/select/select'
import { Combobox, type ComboboxProps } from '@/components/arc/combobox/combobox'
import { MultiSelect, type MultiSelectProps } from '@/components/arc/multi-select/multi-select'
import { Switch, type SwitchProps } from '@/components/arc/switch/switch'
import { RadioGroup, type RadioGroupProps } from '@/components/arc/radio-group/radio-group'
import { RadioCards, type RadioCardsProps } from '@/components/arc/radio-cards/radio-cards'
import { DatePicker, type DatePickerProps } from '@/components/arc/date-picker/date-picker'
import { DateRangePicker, type DateRange, type DateRangePickerProps } from '@/components/arc/date-range-picker/date-range-picker'
import { TimePicker, type TimePickerProps } from '@/components/arc/time-picker/time-picker'
import {
  FormField,
  hiddenArcLabelClass,
} from './BasicFormControls'

export {
  FormSection,
  FormField,
  StickyFormFooter,
  RgInput,
  RgTextarea,
  RgPasswordField,
  RgCheckbox,
  type FormSectionProps,
  type FormFieldProps,
  type StickyFormFooterProps,
  type RgInputProps,
  type RgTextareaProps,
  type RgPasswordFieldProps,
  type RgCheckboxProps,
} from './BasicFormControls'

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

/** Format local Date as dd/mm/yyyy for direct Vietnamese keyboard input. */
export function formatVnDisplayDate(date?: Date | null): string {
  if (!date || Number.isNaN(date.getTime())) return ''
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const year = String(date.getFullYear()).padStart(4, '0')
  return `${day}/${month}/${year}`
}

/**
 * Parse direct keyboard date entry in dd/mm/yyyy, d/m/yyyy, dd-mm-yyyy, ddmmyyyy, or yyyy-mm-dd.
 * Validates actual calendar existence (rejects 31/02/2026, 29/02/2025, month > 12, etc.).
 */
export function parseDirectDateInput(raw: string): Date | undefined {
  const s = raw.trim()
  if (!s) return undefined
  let day = 0
  let month = 0
  let year = 0
  const dmy = /^(\d{1,2})[/.-\s](\d{1,2})[/.-\s](\d{4})$/.exec(s)
  const compact = /^(\d{2})(\d{2})(\d{4})$/.exec(s)
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (dmy) {
    day = Number(dmy[1])
    month = Number(dmy[2])
    year = Number(dmy[3])
  } else if (compact) {
    day = Number(compact[1])
    month = Number(compact[2])
    year = Number(compact[3])
  } else if (iso) {
    year = Number(iso[1])
    month = Number(iso[2])
    day = Number(iso[3])
  } else {
    return undefined
  }
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return undefined
  const d = new Date(year, month - 1, day)
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return undefined
  return d
}

/* -------------------------------------------------------------------------- */
/* Inputs: RgSearchField, RgNumberField                                       */
/* -------------------------------------------------------------------------- */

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
          className={`ux-input w-full h-10 px-3 text-sm tabular-nums ${unit ? 'pr-12' : ''}`}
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
  compactCalendar?: boolean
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
  compactCalendar = false,
  id,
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
  disabled,
  placeholder = 'dd/mm/yyyy',
  locale = 'vi-VN',
  showToday = true,
  className = '',
  ...props
}) => {
  const autoId = useId()
  const inputId = id || autoId
  const effectiveLabel = label ? (required && !label.endsWith('*') ? `${label} *` : label) : 'Chọn ngày'
  const resolvedDate = dateValue ?? parseLocalIsoDate(value)
  const resolvedMin = typeof minDate === 'string' ? parseLocalIsoDate(minDate) : minDate
  const resolvedMax = typeof maxDate === 'string' ? parseLocalIsoDate(maxDate) : maxDate

  const [text, setText] = useState(() => formatVnDisplayDate(resolvedDate))
  const [typingError, setTypingError] = useState('')
  const [focused, setFocused] = useState(false)

  // Keep text input synced when parent value changes externally (e.g. calendar pick or form reset)
  useEffect(() => {
    if (!focused) {
      setText(formatVnDisplayDate(resolvedDate))
      if (resolvedDate) setTypingError('')
    }
  }, [value, dateValue, focused]) // eslint-disable-line react-hooks/exhaustive-deps

  const validateBounds = (d: Date): string => {
    if (resolvedMin && d.getTime() < resolvedMin.getTime()) {
      return `Ngày phải từ ${formatVnDisplayDate(resolvedMin)} trở đi.`
    }
    if (resolvedMax && d.getTime() > resolvedMax.getTime()) {
      return `Ngày không được vượt quá ${formatVnDisplayDate(resolvedMax)}.`
    }
    return ''
  }

  const handleTextChange = (raw: string) => {
    setText(raw)
    const trimmed = raw.trim()
    if (!trimmed) {
      setTypingError('')
      onDateChange?.(undefined)
      onValueChange?.('')
      return
    }
    const parsed = parseDirectDateInput(trimmed)
    if (parsed) {
      const boundErr = validateBounds(parsed)
      setTypingError(boundErr)
      onDateChange?.(parsed)
      onValueChange?.(formatLocalIsoDate(parsed))
    } else {
      // Only show error immediately if user finished typing a full-length invalid date
      if (trimmed.length >= 8) {
        setTypingError('Ngày không hợp lệ. Nhập theo định dạng dd/mm/yyyy (VD: 25/12/2026).')
        onDateChange?.(undefined)
        onValueChange?.('')
      } else {
        setTypingError('')
      }
    }
  }

  const handleBlur = () => {
    setFocused(false)
    const trimmed = text.trim()
    if (!trimmed) {
      setTypingError('')
      return
    }
    const parsed = parseDirectDateInput(trimmed)
    if (!parsed) {
      setTypingError('Ngày không hợp lệ. Nhập theo định dạng dd/mm/yyyy (VD: 25/12/2026).')
      onDateChange?.(undefined)
      onValueChange?.('')
      return
    }
    const boundErr = validateBounds(parsed)
    setTypingError(boundErr)
    setText(formatVnDisplayDate(parsed))
    onDateChange?.(parsed)
    onValueChange?.(formatLocalIsoDate(parsed))
  }

  const displayError = error || typingError

  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      {!hideLabel && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[var(--foreground)]"
        >
          {effectiveLabel}
        </label>
      )}
      <div className="flex items-stretch gap-2 min-w-0" data-compact-calendar={compactCalendar || undefined}>
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          disabled={disabled}
          value={text}
          placeholder={placeholder}
          aria-label={hideLabel ? effectiveLabel : undefined}
          aria-invalid={Boolean(displayError)}
          onFocus={() => setFocused(true)}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={handleBlur}
          className={`flex-1 min-w-0 h-10 rounded-[var(--radius-control,8px)] border px-3 text-sm font-mono bg-[var(--surface-raised)] text-[var(--foreground)] placeholder:text-[var(--text-muted)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/30 focus:border-[var(--accent)] disabled:opacity-55 disabled:cursor-not-allowed ${
            displayError ? 'border-[var(--danger)]' : 'border-[var(--border)] hover:border-[var(--border-strong)]'
          }`}
        />
        <div className={`shrink-0 ${hiddenArcLabelClass} [&_button]:!h-10 [&_button]:!min-h-10 [&_button]:!px-2.5`}>
          <DatePicker
            {...props}
            disabled={disabled}
            aria-label={`Mở lịch ${effectiveLabel}`}
            label={`Mở lịch ${effectiveLabel}`}
            placeholder="Lịch"
            locale={locale}
            showToday={showToday}
            minDate={resolvedMin}
            maxDate={resolvedMax}
            value={resolvedDate}
            description={undefined}
            onChange={(d) => {
              setTypingError('')
              setText(formatVnDisplayDate(d))
              onDateChange?.(d)
              onValueChange?.(formatLocalIsoDate(d))
            }}
          />
        </div>
      </div>
      {description && !displayError && (
        <p className="text-xs text-[var(--text-muted)] leading-snug">{description}</p>
      )}
      {displayError && (
        <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
          {displayError}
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
