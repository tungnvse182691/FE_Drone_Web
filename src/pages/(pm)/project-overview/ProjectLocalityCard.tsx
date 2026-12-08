import React, { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '../../../api/client'
import { exportError } from '../../../api/services/projectExportService'
import { projectOverviewsQuery } from '../../../api/services/projectQueries'
import { useAuthStore } from '../../../store/authStore'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { Feedback, Field, Loading, PanelButton, PanelShell } from '../../../components/ui/PanelKit'

/**
 * Giám sát nhập/sửa ĐỊA BÀN của dự án: GET /projects/overviews?ids= (locality + version) → PUT /projects/{p}/locality
 * {locality (≤500, nullable), reason} với If-Match = version của overview. Reload đọc lại overview.
 */
export const ProjectLocalityCard: React.FC<{ projectId: string; onSaved?: () => void }> = ({ projectId, onSaved }) => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const [locality, setLocality] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const guard = useSubmitGuard()

  const overviewQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, user?.id, user?.role, [projectId]),
    enabled: !!user?.id && !!projectId,
  })
  const rawOverview = overviewQuery.data?.[projectId] ?? Object.values(overviewQuery.data ?? {}).find((x) => x.projectId?.toLowerCase() === projectId.toLowerCase())
  const loaded = rawOverview?.version ? { locality: rawOverview.locality ?? null, version: rawOverview.version } : null

  useEffect(() => {
    if (loaded) setLocality(loaded.locality ?? '')
  }, [loaded?.locality, loaded?.version, projectId])

  useEffect(() => {
    if (overviewQuery.isError) {
      setError(`Không đọc được địa bàn: ${exportError(overviewQuery.error)}`)
    } else if (overviewQuery.isSuccess && !rawOverview?.version) {
      setError('Không đọc được địa bàn: BE trả overview thiếu dự án/version.')
    } else {
      setError('')
    }
  }, [overviewQuery.isError, overviewQuery.error, overviewQuery.isSuccess, rawOverview?.version])

  const load = async () => {
    await queryClient.invalidateQueries({ queryKey: ['project-overviews', authEpoch, user?.id, user?.role] })
    return overviewQuery.refetch()
  }

  const save = async () => {
    if (!loaded || !guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const v = loaded.version.startsWith('"') ? loaded.version : `"${loaded.version}"`
      await apiClient.put(`/projects/${projectId}/locality`, { locality: locality.trim() || null, reason: reason.trim() }, { headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': v } })
      setMessage('Đã lưu địa bàn. Dữ liệu được đọc lại từ máy chủ.'); setReason(''); await load(); onSaved?.()
    } catch (e: any) {
      setError(e?.response?.data?.code === 'concurrency_conflict' ? 'Dự án đã thay đổi. Dữ liệu đã tải lại; xác nhận lại rồi gửi.' : exportError(e))
      if (e?.response?.data?.code === 'concurrency_conflict') await load()
    } finally { setBusy(false); guard.release() }
  }

  return (
    <PanelShell
      icon="location_on"
      title="Địa bàn dự án"
      subtitle="Cập nhật thông tin địa bàn hành chính của dự án. Mọi thay đổi yêu cầu lý do để lưu vào lịch sử hệ thống."
      className="!p-5 !rounded-[16px]"
      data-testid="project-locality-card"
    >
      {!loaded && !error && <Loading>Đang đọc địa bàn…</Loading>}
      <Feedback error={error} message={message} />
      {loaded && (
        <div className="space-y-3">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            Địa bàn hiện tại: <strong className="text-[var(--foreground)]">{loaded.locality || 'Chưa thiết lập'}</strong>
          </div>
          <Field label="Địa bàn mới" hint="Tối đa 500 ký tự. Để trống nếu muốn xóa thông tin địa bàn." span="">
            <input
              aria-label="Địa bàn dự án"
              className="rg-field w-full"
              maxLength={500}
              placeholder="Ví dụ: TP. Thủ Đức, TP. Hồ Chí Minh"
              value={locality}
              disabled={busy}
              onChange={(e) => setLocality(e.target.value)}
            />
          </Field>
          <Field label="Lý do cập nhật" required hint="Tối đa 1.000 ký tự." span="">
            <input
              aria-label="Lý do cập nhật địa bàn"
              className="rg-field w-full"
              maxLength={1000}
              placeholder="Nêu lý do điều chỉnh địa bàn dự án…"
              value={reason}
              disabled={busy}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <div className="rg-footer">
            <PanelButton variant="primary" loading={busy} disabled={busy || !reason.trim() || (locality.trim() === (loaded.locality ?? ''))} onClick={() => { void save() }}>
              {busy ? 'Đang gửi…' : 'Lưu địa bàn'}
            </PanelButton>
          </div>
        </div>
      )}
    </PanelShell>
  )
}
