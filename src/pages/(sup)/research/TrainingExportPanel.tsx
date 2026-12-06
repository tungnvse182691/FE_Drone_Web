import { isAxiosError } from 'axios'
import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../../../api/client'
import { projectExportService, type ExportJob } from '../../../api/services/projectExportService'
import { Empty, Feedback, Loading, PanelButton, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'

const statuses: Record<string, string> = { QUEUED: 'Đang chờ', RUNNING: 'Đang xử lý', SUCCEEDED: 'Sẵn sàng tải', FAILED: 'Thất bại' }

const exportMessages: Record<string, string> = {
  precondition_required: 'Yêu cầu thiếu điều kiện bắt buộc.',
  idempotency_conflict: 'Khóa yêu cầu đang xung đột. Kiểm tra lượt xuất đã gửi.',
  export_not_ready: 'Máy chủ đang xử lý gói xuất.',
  forbidden: 'Phiên hiện tại thiếu quyền với nguồn nhãn hoặc tệp.',
  export_expired: 'Lượt xuất đã hết hạn.',
  no_eligible_labels: 'Dự án chưa có nhãn đã duyệt đủ điều kiện xuất.',
  export_source_unavailable: 'Nguồn dữ liệu xuất chưa khả dụng.',
  producer_invalid: 'Kết quả tạo gói không đúng contract.',
  export_ai_source_not_ready: 'Nguồn phát hiện AI chưa sẵn sàng.',
  export_ai_source_mode_unsupported: 'Máy chủ chưa hỗ trợ xuất chế độ nguồn AI này.',
  export_ai_source_version_mismatch: 'Phiên bản nguồn AI không khớp snapshot nhãn.',
  export_ai_segment_scope_unresolved: 'Nguồn AI thiếu liên kết phân đoạn đã xác minh.',
  producer_unavailable: 'Dịch vụ tạo gói xuất chưa khả dụng.',
  export_storage_unavailable: 'Kho tệp xuất chưa khả dụng.',
}

function trainingError(error: unknown, context: string) {
  const code = isAxiosError(error) ? error.response?.data?.code : undefined
  return (code && exportMessages[code]) || context
}

export function TrainingExportPanel({ projectId, epoch }: { projectId: string; epoch: number }) {
  const canCreate = useAuthStore(state => state.user?.role === 'PROJECT_MANAGER')
  const userId = useAuthStore(s => s.user?.id)
  const mounted = useRef(false)
  const downloadController = useRef<AbortController | null>(null)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      downloadController.current?.abort()
    }
  }, [epoch, projectId, userId])
  const active = () => mounted.current && useAuthStore.getState().authEpoch === epoch && useAuthStore.getState().user?.id === userId
  const storageKey = `rg_training_export_${userId}_${projectId}`
  const guard = useSubmitGuard()
  const [manifestId, setManifestId] = useState('')
  const manifestQuery = useQuery({
    queryKey: ['research-training-export-manifest', epoch, projectId, manifestId],
    queryFn: ({ signal }) => readManifest(manifestId, signal),
    enabled: !!manifestId, retry: false,
  })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const exports = useQuery({
    queryKey: ['research-training-exports', epoch, projectId],
    queryFn: async ({ signal }) => (await projectExportService.list(projectId, signal)).filter(job => job.kind === 'TRAINING'),
    retry: false,
    refetchInterval: query => !query.state.error && query.state.data?.some(job => job.status === 'QUEUED' || job.status === 'RUNNING') ? 3000 : false,
  })

  async function requestExport() {
    if (!canCreate || useAuthStore.getState().user?.role !== 'PROJECT_MANAGER' || !active() || !guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const saved = sessionStorage.getItem(storageKey)
      const command: { key: string; includeOriginalFiles: boolean; receipt?: ExportJob } = saved?.startsWith('{') ? JSON.parse(saved) as { key: string; includeOriginalFiles: boolean; receipt?: ExportJob }
        : { key: saved ?? crypto.randomUUID(), includeOriginalFiles: saved === null }
      if (!command.key || typeof command.includeOriginalFiles !== 'boolean') throw new Error('Lệnh xuất đã lưu thiếu khóa hoặc thông số.')
      if (!saved) sessionStorage.setItem(storageKey, JSON.stringify(command))
      if (!command.receipt) {
        const { data } = await apiClient.post<ExportJob>(`/projects/${projectId}/exports`,
          { kind: 'TRAINING', format: 'ZIP', includeOriginalFiles: command.includeOriginalFiles },
          { headers: { 'Idempotency-Key': command.key } })
        command.receipt = data
        sessionStorage.setItem(storageKey, JSON.stringify(command))
      }
      const data = command.receipt
      if (!data?.id || data.projectId !== projectId || data.kind !== 'TRAINING' || data.format !== 'ZIP' ||
          !data.snapshotId || !data.snapshotHash) throw new Error('Biên nhận xuất nhãn không khớp yêu cầu.')
      if (!active()) return
      const confirmed = await projectExportService.detail(projectId, data.id)
      if (confirmed.kind !== data.kind || confirmed.format !== data.format ||
          confirmed.snapshotId !== data.snapshotId || confirmed.snapshotHash !== data.snapshotHash) {
        throw new Error('Lượt xuất chưa khớp biên nhận. Gửi lại để đối chiếu cùng yêu cầu.')
      }
      sessionStorage.removeItem(storageKey)
      if (!active()) return
      setMessage('Đã ghi nhận yêu cầu xuất nhãn. Danh sách sẽ cập nhật trong khi máy chủ xử lý.')
      await exports.refetch()
    } catch (err) {
      if (active()) setError(trainingError(err, 'Không xác nhận được yêu cầu xuất nhãn'))
    } finally {
      if (active()) setBusy(false)
      guard.release()
    }
  }

  async function readManifest(id: string, signal: AbortSignal) {
    const { manifest } = await projectExportService.manifest(projectId, id, signal)
    if (!Array.isArray(manifest.labels)) throw new Error('Manifest thiếu danh sách nhãn đã chốt.')
    return manifest.labels.reduce<{ real: number; mock: number; withSource: number }>((counts, label) => {
      if (label.mode === 'REAL') counts.real++
      if (label.mode === 'MOCK') counts.mock++
      if (label.aiSource != null) counts.withSource++
      return counts
    }, { real: 0, mock: 0, withSource: 0 })
  }

  async function download(id: string) {
    if (!active() || !guard.acquire()) return
    const request = new AbortController()
    downloadController.current = request
    setBusy(true); setError(''); setMessage('')
    try {
      const { blob, fileName, manifest } = await projectExportService.content(projectId, id, request.signal)
      if (manifest.kind !== 'TRAINING' || manifest.format !== 'ZIP') throw new Error('Tệp không khớp gói nhãn huấn luyện.')
      if (request.signal.aborted || !active()) return
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url; link.download = fileName; link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      if (!request.signal.aborted && active()) setError(trainingError(err, 'Không tải được gói nhãn'))
    } finally {
      if (downloadController.current === request) downloadController.current = null
      if (active()) setBusy(false)
      guard.release()
    }
  }

  return <PanelShell icon="archive" title="Xuất nhãn huấn luyện" className="!p-5 !rounded-[16px]"
    subtitle="Gói ZIP chứa nhãn đã duyệt đủ điều kiện và ảnh khung hình trong snapshot của máy chủ."
    actions={<>
      <PanelButton disabled={busy || exports.isFetching} onClick={() => { void exports.refetch() }}>Tải lại</PanelButton>
      {canCreate && <PanelButton variant="primary" disabled={busy || !exports.isSuccess} onClick={() => { void requestExport() }}>Yêu cầu xuất ZIP</PanelButton>}
    </>}>
    <Feedback error={error || (exports.error ? trainingError(exports.error, 'Không tải được danh sách xuất nhãn') : '')} message={message} />
    {exports.isLoading && <Loading>Đang đọc danh sách xuất nhãn…</Loading>}
    {exports.isSuccess && !exports.data.length && <Empty>Chưa có yêu cầu xuất nhãn trong CSDL.</Empty>}
    {exports.data?.map(job => {
      const expired = !!job.expiresAt && Date.parse(job.expiresAt) <= Date.now()
      return <div key={job.id} className="rg-row flex flex-wrap items-center justify-between gap-2">
        <span>{new Date(job.createdAt).toLocaleString('vi-VN')}</span>
        <Pill tone={job.status === 'FAILED' ? 'bad' : 'neutral'}>{expired ? 'Hết hạn' : statuses[job.status]}</Pill>
        {job.status === 'FAILED' && job.errorCode && <Feedback error={[job.errorCode, exportMessages[job.errorCode]].filter(Boolean).join(" · ")} />}
        {job.status === 'SUCCEEDED' && job.expiresAt && !expired && <>
          <PanelButton onClick={() => setManifestId(manifestId === job.id ? '' : job.id)}>Nguồn nhãn trong manifest</PanelButton>
          <PanelButton disabled={busy} onClick={() => { void download(job.id) }}>Tải ZIP</PanelButton>
          {manifestId === job.id && <div className="basis-full">
            {manifestQuery.isFetching && <Loading>Đang đọc manifest…</Loading>}
            {manifestQuery.error && <Feedback error={trainingError(manifestQuery.error, 'Không đọc được manifest')} />}
            {!manifestQuery.isFetching && manifestQuery.data && <p>
              AI thực {manifestQuery.data.real} · AI mô phỏng {manifestQuery.data.mock} · Nhãn có tham chiếu nguồn {manifestQuery.data.withSource}
            </p>}
          </div>}
        </>}
      </div>
    })}
  </PanelShell>
}
