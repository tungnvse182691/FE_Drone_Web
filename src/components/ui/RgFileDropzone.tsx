import React, { useEffect, useRef, useState } from 'react'
import { FileDropzone, type FileDropzoneItem, type FileDropzoneUpload } from '@/components/arc/file-dropzone/file-dropzone'

export interface RgFileDropzoneProps {
  label?: string
  description?: string
  note?: string
  dropLabel?: string
  accept?: string
  multiple?: boolean
  maxFiles?: number
  maxSize?: number
  disabled?: boolean
  error?: string
  /** Single-file controlled value; when cleared externally from File -> null, dropzone list resets cleanly. */
  file?: File | null
  onFileSelect?: (file: File | null) => void
  onFilesChange?: (files: File[]) => void
  onUpload?: FileDropzoneUpload
  defaultItems?: FileDropzoneItem[]
  listPlacement?: 'below' | 'inside'
  compactAt?: number
  inputId?: string
  inputAriaLabel?: string
  inputTestId?: string
  className?: string
}

export const RgFileDropzone: React.FC<RgFileDropzoneProps> = ({
  label = 'Tải tệp tin',
  description = 'Kéo thả tệp vào đây hoặc bấm để chọn từ thiết bị',
  note,
  dropLabel = 'Thả tệp vào đây để chọn',
  accept,
  multiple = false,
  maxFiles,
  maxSize,
  disabled = false,
  error,
  file,
  onFileSelect,
  onFilesChange,
  onUpload,
  defaultItems,
  listPlacement = 'below',
  compactAt,
  inputId,
  inputAriaLabel,
  inputTestId,
  className = '',
}) => {
  const [resetNonce, setResetNonce] = useState(0)
  const hadFileRef = useRef(Boolean(file))

  useEffect(() => {
    if (hadFileRef.current && file === null) {
      setResetNonce((n) => n + 1)
    }
    hadFileRef.current = Boolean(file)
  }, [file])

  const formatAcceptHint = (raw: string): string => {
    const map: Record<string, string> = {
      'application/pdf': 'PDF',
      '.pdf': 'PDF',
      'image/png': 'PNG',
      '.png': 'PNG',
      'image/jpeg': 'JPG',
      'image/jpg': 'JPG',
      '.jpg': 'JPG',
      '.jpeg': 'JPG',
      'image/webp': 'WEBP',
      '.webp': 'WEBP',
      'image/*': 'Ảnh',
      'video/*': 'Video',
    }
    const labels: string[] = []
    for (const part of raw.split(',')) {
      const key = part.trim().toLowerCase()
      if (!key) continue
      const label = map[key] ?? (key.startsWith('.') ? key.slice(1).toUpperCase() : part.trim())
      if (!labels.includes(label)) labels.push(label)
    }
    return labels.join(', ')
  }

  const computedNote =
    note ??
    (accept
      ? `Định dạng chấp nhận: ${formatAcceptHint(accept)}${maxSize ? ` · Tối đa ${Math.round(maxSize / (1024 * 1024))} MB` : ''}`
      : maxSize
        ? `Dung lượng tối đa ${Math.round(maxSize / (1024 * 1024))} MB`
        : 'Kéo thả hoặc bấm để chọn tệp')

  return (
    <div className={`min-w-0 space-y-1.5 ${className}`.trim()}>
      <FileDropzone
        key={resetNonce}
        label={label}
        description={description}
        note={computedNote}
        dropLabel={dropLabel}
        accept={accept}
        multiple={multiple}
        maxFiles={maxFiles ?? (multiple ? 5 : 1)}
        maxSize={maxSize}
        disabled={disabled}
        defaultItems={defaultItems}
        onUpload={onUpload}
        listPlacement={listPlacement}
        compactAt={compactAt}
        inputId={inputId}
        inputAriaLabel={inputAriaLabel || label}
        inputTestId={inputTestId}
        onFilesChange={(nextFiles) => {
          onFilesChange?.(nextFiles)
          onFileSelect?.(nextFiles[0] ?? null)
        }}
      />
      {error && (
        <p role="alert" className="text-xs text-[var(--danger)] leading-snug">
          {error}
        </p>
      )}
    </div>
  )
}
