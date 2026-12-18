import { businessLabel } from '../../lib/businessLabel'
import { useEffect, useRef, useState } from 'react'
import { canReconcileOfflineStart, offlineError, offlineResultReason, readOfflineArtifact, readOwnOfflineResults, reconcileOfflineStart, registerOfflineArtifact, type OfflineSyncItem } from '../../api/services/offlineCoordinationService'
import { Empty, Feedback, PanelButton, Pill } from '../../components/ui/PanelKit'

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
        <input className="rg-field" value={id} disabled={loading} onChange={event => {
          setId(event.target.value); setItems(null); setArtifact(null); setError('')
        }} />
      </label>
      <PanelButton type="submit" variant="primary" loading={loading} disabled={!validId || loading}>Tra cứu</PanelButton>
    </form>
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
      <div><dt className="rg-label">Gói ngoại tuyến</dt><dd>{businessLabel(artifact.parentPackageId, artifact, 'parentPackageId')}</dd></div>
      <div><dt className="rg-label">Nhiệm vụ</dt><dd>{businessLabel(artifact.taskId, artifact, 'taskId')}</dd></div>
      <div><dt className="rg-label">Mã minh chứng</dt><dd>{businessLabel(artifact.captureOriginId, artifact, 'captureOriginId')}</dd></div>
      <div><dt className="rg-label">Phần tệp</dt><dd>{artifact.chunkIndex + 1}</dd></div>
    </dl>}
    {items?.length === 0 && <Empty>Chưa có kết quả xử lý trong lô.</Empty>}
    {!!items?.length && <ol className="office-support-panel">
      {items.map((item, index) => {
        const [label, tone] = statuses[item.state] ?? ['Chưa xác định kết quả', 'warn']
        const reason = offlineResultReason(item.code)
        return <li key={item.originId} className="office-support-row text-sm">
          <span className="office-support-number" aria-label={`STT ${index + 1}`}>{index + 1}</span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={item.durableAcknowledgment ? tone : tone === 'ok' ? 'warn' : tone}>{tone === 'ok' && !item.durableAcknowledgment ? 'Chưa xác nhận ghi nhận' : label}</Pill>
              <span className="text-[var(--text-secondary)]">{new Date(item.serverReceivedAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</span>
            </div>
            {reason && <p className="text-[var(--text-secondary)]">{reason}</p>}
            <details className="text-xs text-[var(--text-muted)]">
              <summary className="cursor-pointer">Mã đối chiếu</summary>
              <p className="break-all">{businessLabel(item.originId, item, 'originId')}</p>
            </details>
          </div>
        </li>
      })}
    </ol>}
    {canReconcile && <PanelButton disabled={loading} onClick={() => void reconcile()}>
      Đối soát lệnh bắt đầu thi công
    </PanelButton>}
  </div>
}
