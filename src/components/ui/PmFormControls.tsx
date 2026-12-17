import { forwardRef } from 'react'
import type { PmThresholdKind } from '../../utils/pmValidation'
import { RgInput, RgTextarea, type RgInputProps, type RgTextareaProps } from './BasicFormControls'

type PmInputProps = Omit<RgInputProps, 'type' | 'label' | 'value' | 'onValueChange'> & {
  label: string
  value: string
  onValueChange: (value: string) => void
}

interface PmThresholdFieldProps extends PmInputProps {
  kind: PmThresholdKind
}

export const PmThresholdField = forwardRef<HTMLInputElement, PmThresholdFieldProps>(
  function PmThresholdField({ kind, ...props }, ref) {
    const integer = kind === 'potholeDimension' || kind === 'segmentEnd'
    return (
      <RgInput
        {...props}
        ref={ref}
        type={integer ? 'number' : 'text'}
        inputMode={integer ? 'numeric' : 'decimal'}
        min={integer ? 1 : undefined}
        max={kind === 'potholeDimension' ? 2147483647 : props.max}
        step={integer ? 1 : undefined}
        required={props.required ?? true}
      />
    )
  },
)

export const PmDeadlineField = forwardRef<HTMLInputElement, PmInputProps>(
  function PmDeadlineField(props, ref) {
    return <RgInput {...props} ref={ref} type="datetime-local" required={props.required ?? true} />
  },
)

type PmReasonFieldProps = Omit<RgTextareaProps, 'label' | 'value' | 'onValueChange'> & {
  label: string
  value: string
  onValueChange: (value: string) => void
}

export const PmReasonField = forwardRef<HTMLTextAreaElement, PmReasonFieldProps>(
  function PmReasonField(props, ref) {
    return <RgTextarea rows={3} {...props} ref={ref} required={props.required ?? true} />
  },
)
