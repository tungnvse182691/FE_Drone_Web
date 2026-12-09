import React, { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '../../../api/client'
import { exportError } from '../../../api/services/projectExportService'
import { projectOverviewsQuery } from '../../../api/services/projectQueries'
import { useAuthStore } from '../../../store/authStore'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { Feedback, Field, Loading, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { extractServerFieldErrors, type FieldErrorMap } from '../../../utils/serverValidation'

/**
 * Giám sát nhập/sửa ĐỊA BÀN của dự án: GET /projects/overviews?ids= (locality + version) → PUT /projects/{p}/locality
 * {locality (≤500, nullable), reason} với If-Match = version của overview. Reload đọc lại overview.
 */
export const ProjectLocalityCard: React.FC<{ projectId: string; fallbackDescription?: string; onSaved?: () => void }> = ({ projectId, fallbackDescription, onSaved }) => {
  const user = useAuthStore((s) => s.user)
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const queryClient = useQueryClient()
  const [locality, setLocality] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<'locality' | 'reason'>>({})
  const [touched, setTouched] = useState<{ locality?: boolean; reason?: boolean }>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const guard = useSubmitGuard()

  const overviewQuery = useQuery({
    ...projectOverviewsQuery(authEpoch, user?.id, user?.role, [projectId]),
    enabled: !!user?.id && !!projectId,
  })
  const rawOverview = overviewQuery.data?.[projectId] ?? Object.values(overviewQuery.data ?? {}).find((x) => x.projectId?.toLowerCase() === projectId.toLowerCase())
  const loaded = rawOverview?.version ? { locality: rawOverview.locality ?? null, version: rawOverview.version } : null

  const fallbackText = fallbackDescription?.trim() || ''
  const effectiveLocality = loaded?.locality?.trim() || fallbackText

  useEffect(() => {
    if (loaded) setLocality(loaded.locality ?? fallbackText)
  }, [loaded?.locality, loaded?.version, fallbackText, projectId])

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

  const localityUnchanged = Boolean(loaded && locality.trim() === (loaded.locality ?? ''))
  const localityClientError =
    locality.length > 500
      ? 'Địa bàn dự án tối đa 500 ký tự. Vui lòng rút gọn.'
      : (submitAttempted || touched.locality) && localityUnchanged && reason.trim().length > 0
        ? 'Địa bàn mới trùng với giá trị hiện tại. Hãy nhập địa bàn khác hoặc xóa trống để gỡ địa bàn.'
        : undefined
  const reasonClientError =
    submitAttempted || touched.reason
      ? !reason.trim()
        ? 'Vui lòng nhập lý do cập nhật địa bàn để lưu vào lịch sử hệ thống.'
        : reason.length > 1000
          ? 'Lý do cập nhật tối đa 1.000 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined
  const localityError = fieldErrors.locality || localityClientError
  const reasonError = fieldErrors.reason || reasonClientError

  const save = async () => {
    setSubmitAttempted(true)
    if (!loaded) return
    if (!reason.trim() || reason.length > 1000 || locality.length > 500 || localityUnchanged) return
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage(''); setFieldErrors({})
    try {
      const v = loaded.version.startsWith('"') ? loaded.version : `"${loaded.version}"`
      await apiClient.put(`/projects/${projectId}/locality`, { locality: locality.trim() || null, reason: reason.trim() }, { headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': v } })
      setMessage('Đã lưu địa bàn. Dữ liệu được đọc lại từ máy chủ.'); setReason(''); setTouched({}); setSubmitAttempted(false); await load(); onSaved?.()
    } catch (e: any) {
      setFieldErrors(extractServerFieldErrors(e, { locality: ['locality'], reason: ['reason'] }))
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
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)] space-y-1">
            <div>
              Địa bàn hiện tại: <strong className="text-[var(--foreground)]">{effectiveLocality || 'Chưa thiết lập'}</strong>
            </div>
            {!loaded.locality && fallbackText && (
              <p className="text-[11px] text-[var(--text-muted)]">
                Đang hiển thị từ thông tin địa bàn khi khởi tạo dự án. Lưu tại đây sẽ đồng bộ sang trường địa bàn hành chính chính thức.
              </p>
            )}
          </div>
          <Field label="Địa bàn mới (tùy chọn)" hint="Tối đa 500 ký tự. Để trống nếu muốn xóa thông tin địa bàn." error={localityError} span="">
            <input
              aria-label="Địa bàn dự án"
              aria-invalid={Boolean(localityError) || undefined}
              className="rg-field w-full"
              maxLength={500}
              placeholder="Ví dụ: TP. Thủ Đức, TP. Hồ Chí Minh"
              value={locality}
              disabled={busy}
              onBlur={() => setTouched((prev) => ({ ...prev, locality: true }))}
              onChange={(e) => {
                setLocality(e.target.value)
                if (error) setError('')
                if (message) setMessage('')
                if (fieldErrors.locality) setFieldErrors((prev) => ({ ...prev, locality: undefined }))
              }}
            />
          </Field>
          <Field label="Lý do cập nhật" required hint="Tối đa 1.000 ký tự." error={reasonError} span="">
            <input
              aria-label="Lý do cập nhật địa bàn"
              aria-invalid={Boolean(reasonError) || undefined}
              className="rg-field w-full"
              maxLength={1000}
              placeholder="Nêu lý do điều chỉnh địa bàn dự án…"
              value={reason}
              disabled={busy}
              onBlur={() => setTouched((prev) => ({ ...prev, reason: true }))}
              onChange={(e) => {
                setReason(e.target.value)
                if (error) setError('')
                if (message) setMessage('')
                if (fieldErrors.reason) setFieldErrors((prev) => ({ ...prev, reason: undefined }))
              }}
            />
          </Field>
          <div className="rg-footer">
            <PanelButton variant="primary" loading={busy} disabled={busy} onClick={() => { void save() }}>
              {busy ? 'Đang gửi…' : 'Lưu địa bàn'}
            </PanelButton>
          </div>
        </div>
      )}
    </PanelShell>
  )
}
