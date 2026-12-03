import { useRef, useState } from 'react'
import { coverageDocumentService } from '../../../api/services/coverageDocumentService'
import { exportError } from '../../../api/services/projectExportService'
export function CoverageDocumentUpload({ projectId, onUploaded }: {
  projectId: string
  onUploaded?: (file: Awaited<ReturnType<typeof coverageDocumentService.upload>>) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const upload = async () => {
    if (!file || busy) return
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const result = await coverageDocumentService.upload(projectId, file)
      setFile(null)
      if (input.current) input.current.value = ''
      setMessage('Đã tải tài liệu bảo trì.')
      onUploaded?.(result)
    } catch (e) {
      setError(exportError(e))
    } finally {
      setBusy(false)
    }
  }
  return <div className="space-y-2 text-xs">
    <label className="block font-bold text-slate-700">Tệp căn cứ bảo trì
      <input ref={input} aria-label="Tệp căn cứ độ phủ" type="file" accept="application/pdf,.pdf" disabled={busy}
        onChange={e => { setFile(e.target.files?.[0] ?? null); setMessage(''); setError('') }}
        className="block w-full mt-1 px-3 py-2 bg-slate-50 rounded-xl border border-slate-200" />
    </label>
    <button type="button" disabled={!file || busy} onClick={() => void upload()} className="rg-btn">
      {busy ? 'Đang xác minh tệp…' : 'Tải tệp căn cứ'}
    </button>
    {message && <p role="status" className="text-slate-600">{message}</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>
}
