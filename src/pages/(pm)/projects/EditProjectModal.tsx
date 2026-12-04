import React, { useEffect, useRef, useState } from 'react'
import { RefreshCw, Save } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { projectUpdateService, type EditableProject } from '../../../api/services/projectUpdateService'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

export function EditProjectModal({
  projectId,
  onClose,
  onSaved,
}: {
  projectId: string
  onClose: () => void
  onSaved: (project: EditableProject) => void
}) {
  const { authEpoch, user } = useAuthStore()
  const allowed = user?.role === RoleCode.SUPERVISOR
  const [base, setBase] = useState<EditableProject | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [reload, setReload] = useState(0)
  const latest = useRef('')
  const currentScope = `${authEpoch}:${user?.id}:${projectId}`
  latest.current = currentScope

  let held: ReturnType<typeof projectUpdateService.pending> = null
  let journalError = ''
  try {
    if (allowed) held = projectUpdateService.pending(projectId)
  } catch (e) {
    journalError = (e as Error).message
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    if (!allowed) {
      setLoading(false)
      return
    }
    projectUpdateService
      .read(projectId)
      .then((read) => {
        if (!active) return
        const pending = projectUpdateService.pending(projectId)
        setBase(read)
        if (pending) {
          setName(pending.body.name)
          setDescription(pending.body.description ?? '')
        } else if (!reload || !base) {
          setName(read.name)
          setDescription(read.description ?? '')
        }
        setConflict(false)
      })
      .catch((e) => {
        if (active) setError(`Không đọc được dự án: ${e?.response?.data?.code || e.message}`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [projectId, authEpoch, allowed, reload])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!allowed || busy || loading || conflict || !base || journalError) return
    const start = currentScope
    setBusy(true)
    setError('')
    try {
      const read = await projectUpdateService.run(
        projectId,
        held ? undefined : base,
        held ? undefined : name,
        held ? undefined : description,
      )
      if (latest.current === start) onSaved(read)
    } catch (e: unknown) {
      const err = e as {
        projectVersionStale?: boolean
        response?: { status?: number; data?: { code?: string } }
        message?: string
      }
      if (latest.current === start) {
        const stale =
          err?.projectVersionStale ||
          (err?.response?.status === 409 && err?.response?.data?.code === 'concurrency_conflict')
        setConflict(!!stale)
        setError(
          stale
            ? 'Dự án đã thay đổi. Tải lại dữ liệu, đối chiếu với nội dung bạn nhập trước khi lưu tiếp.'
            : `Không hoàn tất lưu: ${err?.response?.status || ''} ${err?.response?.data?.code || err?.message || ''}`,
        )
      }
    } finally {
      if (latest.current === start) setBusy(false)
    }
  }

  if (!allowed) return null

  return (
    <PageModalSlot
      isOpen
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Danh mục dự án', onClick: busy ? undefined : onClose },
        { label: `Sửa dự án${base?.projectCode ? ` (${base.projectCode})` : ''}` },
      ]}
      title="Chỉnh sửa thông tin dự án"
      subtitle={base ? `${base.projectCode} · ${base.name}` : undefined}
      backLabel="Quay lại danh mục"
    >
      {loading && !base ? (
        <SkeletonLayout variant="detail" />
      ) : (
        <form onSubmit={submit} className="max-w-2xl rg-holo-card p-6 space-y-4 text-xs">
          {loading && (
            <p role="status" className="text-[var(--rg-text-muted)]">
              Đang đọc hồ sơ dự án…
            </p>
          )}
          {(error || journalError) && (
            <ErrorState title="Lỗi cập nhật dự án" message={error || journalError} />
          )}
          {held && (
            <p
              role="status"
              className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-500"
            >
              {held.received
                ? 'Đã nhận phản hồi lưu. Chỉ đọc lại để xác minh, không gửi lại lệnh sửa.'
                : 'Yêu cầu trước chưa rõ kết quả. Giữ nguyên nội dung và mã thao tác khi đối chiếu.'}
            </p>
          )}

          <label className="block space-y-1.5 font-medium text-[var(--rg-text-secondary)]">
            <span>Mã dự án</span>
            <input
              aria-label="Mã dự án"
              readOnly
              value={base?.projectCode || ''}
              className="rg-field w-full font-mono opacity-80"
            />
          </label>

          <fieldset disabled={busy || loading || !!held || !!journalError} className="space-y-4 min-w-0">
            <label className="block space-y-1.5 font-medium text-[var(--rg-text-secondary)]">
              <span>Tên dự án</span>
              <input
                aria-label="Tên dự án"
                required
                maxLength={255}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rg-field w-full"
              />
            </label>
            <label className="block space-y-1.5 font-medium text-[var(--rg-text-secondary)]">
              <span>Địa bàn</span>
              <input
                aria-label="Địa bàn"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rg-field w-full"
              />
            </label>
          </fieldset>

          {conflict && (
            <p className="text-amber-500 font-medium">
              Nội dung bạn nhập được giữ nguyên. Hãy tải lại và so sánh trước khi bấm Lưu.
            </p>
          )}
          {reload > 0 && base && !held && (
            <p role="status" className="text-[var(--rg-text-secondary)] break-words">
              Máy chủ hiện tại: {base.name} · {base.description ?? 'Chưa có địa bàn'}.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--rg-border)] pt-4">
            {!held && (error || conflict) && (
              <ArcButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={busy || loading}
                onClick={() => setReload((n) => n + 1)}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Tải lại dữ liệu</span>
              </ArcButton>
            )}
            <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
              Hủy bỏ
            </ArcButton>
            <ArcButton
              type="submit"
              variant="primary"
              size="sm"
              loading={busy}
              disabled={busy || loading || conflict || !base || !name.trim() || name.trim().length > 255 || !!journalError}
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {held
                  ? held.received
                    ? 'Thử đọc lại kết quả'
                    : 'Đối chiếu cùng yêu cầu'
                  : 'Lưu thay đổi'}
              </span>
            </ArcButton>
          </div>
        </form>
      )}
    </PageModalSlot>
  )
}
