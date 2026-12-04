import React, { useRef, useState } from 'react'
import { Route } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { routeSystemCommands } from '../../../api/services/routeSystemCommands'
import { useAuthStore } from '../../../store/authStore'
import type { RouteSystemView } from '../../../api/services/alignmentService'
import { RoleCode } from '../../../types/enums'

export function CreateRouteSystemModal({
  projectId,
  onClose,
  onCreated,
}: {
  projectId: string
  onClose: () => void
  onCreated: (items: RouteSystemView[]) => void
}) {
  const { user, authEpoch } = useAuthStore()
  const scope = `${authEpoch}:${user?.id}:${projectId}`
  const latest = useRef(scope)
  latest.current = scope

  const [code, setCode] = useState(() => {
    try {
      return routeSystemCommands.pending(projectId)?.body.code || ''
    } catch {
      return ''
    }
  })
  const [name, setName] = useState(() => {
    try {
      return routeSystemCommands.pending(projectId)?.body.name || ''
    } catch {
      return ''
    }
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  let held: ReturnType<typeof routeSystemCommands.pending> = null
  let journalError = ''
  try {
    held = routeSystemCommands.pending(projectId)
  } catch (e) {
    journalError = (e as Error).message
  }

  if (user?.role !== RoleCode.PROJECT_MANAGER) return null

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy || journalError) return
    const started = scope
    setBusy(true)
    setError('')
    try {
      const result = await routeSystemCommands.run(projectId, held ? undefined : { code, name })
      if (latest.current === started) onCreated(result.items)
    } catch (e: unknown) {
      const err = e as { response?: { status?: number; data?: { code?: string } }; message?: string }
      if (latest.current === started) {
        const http = err?.response?.status
        const wire = err?.response?.data?.code
        setError(
          wire === 'route_system_invalid'
            ? 'Máy chủ từ chối hệ tuyến (422 route_system_invalid). Kiểm tra mã/tên theo hồ sơ nguồn; bản nhập được giữ.'
            : http
            ? `Không tạo được hệ tuyến: HTTP ${http} ${wire || ''}.`
            : err?.message || 'Chưa rõ kết quả tạo hệ tuyến. Giữ nguyên yêu cầu để đối chiếu.',
        )
      }
    } finally {
      if (latest.current === started) setBusy(false)
    }
  }

  return (
    <PageModalSlot
      isOpen
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: busy ? undefined : onClose },
        { label: 'Tạo hệ tuyến' },
      ]}
      title="Tạo hệ tuyến mới"
      subtitle="Khai báo mã và tên hệ tuyến theo hồ sơ kỹ thuật."
      backLabel="Quay lại"
    >
      <form onSubmit={submit} className="max-w-xl rg-holo-card p-6 space-y-4 text-xs">
        {(error || journalError) && (
          <ErrorState title="Lỗi tạo hệ tuyến" message={error || journalError} />
        )}
        {held && (
          <p role="status" className="text-amber-500 font-medium">
            {held.received
              ? 'Đã nhận phản hồi tạo. Chỉ đọc lại danh sách để xác minh.'
              : 'Yêu cầu trước chưa rõ kết quả. Giữ nguyên mã/tên và khóa yêu cầu khi thử lại.'}
          </p>
        )}
        <fieldset disabled={busy || !!held || !!journalError} className="space-y-4">
          <label className="block space-y-1.5 text-[var(--rg-text-secondary)]">
            <span className="font-semibold">Mã hệ tuyến</span>
            <input
              aria-label="Mã hệ tuyến"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="rg-field w-full font-mono"
            />
          </label>
          <label className="block space-y-1.5 text-[var(--rg-text-secondary)]">
            <span className="font-semibold">Tên hệ tuyến</span>
            <input
              aria-label="Tên hệ tuyến"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rg-field w-full"
            />
          </label>
        </fieldset>
        <footer className="border-t border-[var(--rg-border)] pt-4 flex justify-end gap-2.5">
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm" loading={busy} disabled={busy || !!journalError}>
            <Route className="w-3.5 h-3.5" />
            <span>
              {held?.received
                ? 'Đọc lại danh sách'
                : held
                ? 'Thử lại cùng yêu cầu'
                : 'Tạo hệ tuyến'}
            </span>
          </ArcButton>
        </footer>
      </form>
    </PageModalSlot>
  )
}
