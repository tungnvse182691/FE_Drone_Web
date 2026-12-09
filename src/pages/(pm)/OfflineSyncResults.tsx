import { shortDisplayCode } from '../../utils/shortDisplayCodes'
import { useEffect, useRef, useState } from 'react'
import { canReconcileOfflineStart, offlineError, offlineResultReason, readOfflineArtifact, readOwnOfflineResults, reconcileOfflineStart, registerOfflineArtifact, type OfflineSyncItem } from '../../api/services/offlineCoordinationService'
import { Empty, Feedback, PanelButton, Pill } from '../../components/ui/PanelKit'
import { CopyButton } from '@/components/arc/copy-button/copy-button'

const statuses: Record<string, [string, 'ok' | 'warn' | 'bad']> = {
  COMMITTED: ['Đã ghi nhận', 'ok'],
  REPLAYED: ['Đã đối chiếu kết quả', 'ok'],
  PENDING_DEPENDENCY: ['Đang chờ đối soát', 'warn'],
  STALE_SNAPSHOT: ['Phiên bản đã thay đổi', 'warn'],
  CONFLICT: ['Xung đột dữ liệu', 'bad'],
  REJECTED: ['Bị từ chối', 'bad'],
}

export function OfflineSyncResults({ projectId, isPM }: { projectId: string; isPM: boolean }) {
  const [resource, setResource] = useState<'batches' | 'origins' | 'artifacts'>(isPM ? 'batches' : 'artifacts')
  const [id, setId] = useState('')
  const [items, setItems] = useState<OfflineSyncItem[] | null>(null)
  const [artifact, setArtifact] = useState<Awaited<ReturnType<typeof readOfflineArtifact>> | null>(null)
  const [artifactFile, setArtifactFile] = useState<File | null>(null)
  const [registeredId, setRegisteredId] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  const label = { batches: 'Mã lô đồng bộ', origins: 'Mã lệnh đồng bộ', artifacts: 'Mã tệp ngoại tuyến' }[resource]
  const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id.trim())
  const lookupId = id.trim().toLowerCase()
  const canReconcile = isPM && resource === 'batches' && items && canReconcileOfflineStart(items) && !!items[0].admission

  async function read() {
    if (!validId || request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setItems(null)
    setArtifact(null)
    try {
      if (resource === 'artifacts') {
        const result = await readOfflineArtifact(projectId, lookupId, controller.signal)
        if (!controller.signal.aborted) setArtifact(result)
      } else {
        const result = await readOwnOfflineResults(projectId, resource, lookupId, controller.signal)
        if (!controller.signal.aborted) setItems(result)
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(offlineError(err))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  async function reconcile() {
    if (!canReconcile || request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    try {
      const result = await reconcileOfflineStart(projectId, lookupId, items)
      if (!controller.signal.aborted) setItems(result)
    } catch (err) {
      if (!controller.signal.aborted) setError(offlineError(err))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  async function register() {
    if (!artifactFile || request.current) return
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    setError('')
    setRegisteredId('')
    try {
      const raw = await artifactFile.text()
      if (controller.signal.aborted) return
      const result = await registerOfflineArtifact(projectId, raw)
      if (!controller.signal.aborted) {
        setRegisteredId(result)
        setArtifactFile(null)
        setArtifact(null)
        setId(result)
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(offlineError(err))
    } finally {
      request.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return <div className="space-y-3">
    {isPM && <p className="rg-hint">Tra cứu kết quả từ biên nhận đồng bộ của tài khoản bạn.</p>}
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void read() }}>
      <label className="min-w-0">
        <span className="rg-label">Tra cứu theo</span>
        <select className="rg-field" disabled={loading} value={resource} onChange={event => {
          const value = event.target.value
          setResource(value === 'artifacts' || !isPM ? 'artifacts' : value === 'origins' ? 'origins' : 'batches')
          setId(''); setItems(null); setArtifact(null); setArtifactFile(null); setRegisteredId(''); setError('')
        }}>
          {isPM && <option value="batches">Lô đồng bộ</option>}
          {isPM && <option value="origins">Lệnh đồng bộ</option>}
          <option value="artifacts">Tệp ngoại tuyến</option>
        </select>
      </label>
      <label className="min-w-0 flex-1 basis-64">
        <span className="rg-label">{label}</span>
        <input
          className="rg-field"
          value={id}
          disabled={loading}
          aria-invalid={Boolean(id.trim() && !validId)}
          aria-describedby={id.trim() && !validId ? 'sync-id-error' : undefined}
          placeholder="Nhập mã UUID (36 ký tự)..."
          onChange={event => {
            setId(event.target.value); setItems(null); setArtifact(null); setError('')
          }}
        />
      </label>
      <PanelButton type="submit" variant="primary" loading={loading} disabled={!validId || loading}>Tra cứu</PanelButton>
    </form>
    {id.trim() && !validId && (
      <p id="sync-id-error" role="alert" data-testid="sync-id-error" className="text-xs font-medium text-[var(--danger)]">
        {label} cần đúng định dạng UUID (36 ký tự, ví dụ: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx).
      </p>
    )}
    {resource === 'artifacts' && <details>
      <summary className="cursor-pointer text-sm font-semibold text-[var(--foreground)]">Đăng ký tệp ngoại tuyến</summary>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-64">
          <span className="rg-label">Tệp minh chứng mã hóa đã ký</span>
          <input key={registeredId} className="rg-field w-full" type="file" accept=".json,application/json" disabled={loading}
            onChange={event => { setArtifactFile(event.target.files?.[0] ?? null); setError('') }} />
        </label>
        <PanelButton disabled={loading || !artifactFile} onClick={() => void register()}>Đăng ký tệp</PanelButton>
      </div>
    </details>}
    <Feedback error={error} message={registeredId ? 'Đã xác nhận tệp ngoại tuyến được đăng ký.' : ''} />
    {artifact && <dl className="grid gap-2 break-all text-sm sm:grid-cols-2">
      <div><dt className="rg-label">Gói ngoại tuyến</dt><dd className="flex items-center gap-1.5" title={artifact.parentPackageId}><span>{shortDisplayCode(artifact.parentPackageId, 'PKG')}</span><CopyButton value={artifact.parentPackageId} label="Sao chép mã gói" /></dd></div>
      <div><dt className="rg-label">Nhiệm vụ</dt><dd className="flex items-center gap-1.5" title={artifact.taskId}><span>{shortDisplayCode(artifact.taskId, 'TASK')}</span><CopyButton value={artifact.taskId} label="Sao chép mã nhiệm vụ" /></dd></div>
      <div><dt className="rg-label">Mã minh chứng</dt><dd className="flex items-center gap-1.5" title={artifact.captureOriginId}><span>{shortDisplayCode(artifact.captureOriginId, 'EVD')}</span><CopyButton value={artifact.captureOriginId} label="Sao chép mã minh chứng" /></dd></div>
      <div><dt className="rg-label">Phần tệp</dt><dd>{artifact.chunkIndex + 1}</dd></div>
    </dl>}
    {items?.length === 0 && <Empty>Chưa có kết quả xử lý trong lô.</Empty>}
    {!!items?.length && <ul className="divide-y divide-[var(--border)]">
      {items.map(item => {
        const [label, tone] = statuses[item.state] ?? ['Chưa xác định kết quả', 'warn']
        const reason = offlineResultReason(item.code)
        const receivedText = item.serverReceivedAt && Number.isFinite(Date.parse(item.serverReceivedAt))
          ? new Date(item.serverReceivedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
          : 'Chưa có thời gian máy chủ tiếp nhận'
        return <li key={item.originId} className="space-y-1 py-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone={item.durableAcknowledgment ? tone : tone === 'ok' ? 'warn' : tone}>{tone === 'ok' && !item.durableAcknowledgment ? 'Chưa xác nhận ghi nhận' : label}</Pill>
            <span className="text-xs text-[var(--text-secondary)]">Máy chủ tiếp nhận: {receivedText}</span>
          </div>
          {reason && <p className="text-[var(--text-secondary)]">{reason}</p>}
          <details className="text-xs text-[var(--text-muted)]">
            <summary className="cursor-pointer">Thông tin đối soát</summary>
            <div className="mt-1 space-y-1 font-mono break-all">
              <div className="flex flex-wrap items-center gap-2">
                <span>Mã lệnh (Origin): {item.originId}</span>
                <CopyButton value={item.originId} label="Sao chép" />
              </div>
              {item.code && <p>Mã xử lý: {item.code}</p>}
            </div>
          </details>
        </li>
      })}
    </ul>}
    {canReconcile && <PanelButton disabled={loading} onClick={() => void reconcile()}>
      Đối soát lệnh bắt đầu thi công
    </PanelButton>}
  </div>
}
