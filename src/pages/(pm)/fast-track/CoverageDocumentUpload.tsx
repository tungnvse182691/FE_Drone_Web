import { useState } from 'react'
import { coverageDocumentService } from '../../../api/services/coverageDocumentService'
import { validateHandoverFile } from '../../../api/services/handoverUploadService'
import { exportError } from '../../../api/services/projectExportService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { RgFileDropzone } from '../../../components/ui/RgFileDropzone'
export function CoverageDocumentUpload({ projectId, onUploaded }: {
  projectId: string
  onUploaded?: (file: Awaited<ReturnType<typeof coverageDocumentService.upload>>) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const guard = useSubmitGuard()
  const fileError = file ? validateHandoverFile(file) : null
  const upload = async () => {
    if (!file) {
      setError('Vui lòng chọn tệp PDF căn cứ bảo trì trước khi tải lên.')
      return
    }
    if (fileError) {
      setError(fileError)
      return
    }
    if (busy || !guard.acquire()) return
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const result = await coverageDocumentService.upload(projectId, file)
      setFile(null)
      setMessage('Đã tải tài liệu bảo trì.')
      onUploaded?.(result)
    } catch (e) {
      setError(exportError(e))
    } finally {
      setBusy(false)
      guard.release()
    }
  }
  return <div className="space-y-2.5 text-xs">
    <RgFileDropzone
      label="Tệp căn cứ bảo trì (tùy chọn)"
      description="Kéo thả hoặc nhấn để chọn tài liệu PDF căn cứ bảo trì"
      inputAriaLabel="Tệp căn cứ độ phủ"
      accept="application/pdf,.pdf"
      maxSize={20 * 1024 * 1024}
      disabled={busy}
      file={file}
      onFileSelect={(next) => {
        setFile(next)
        setMessage('')
        setError(next ? validateHandoverFile(next) ?? '' : '')
      }}
      error={error || fileError || undefined}
    />
    <button type="button" disabled={!file || !!fileError || busy} onClick={() => void upload()} className="rg-btn">
      {busy ? 'Đang xác minh tệp…' : 'Tải tệp căn cứ'}
    </button>
    {message && <p role="status" className="text-[var(--text-secondary)]">{message}</p>}
  </div>
}
