import React, { useEffect, useRef, useState } from 'react'
import { RefreshCw, Save } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { RgInput } from '../../../components/ui/FormControls'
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
  const authEpoch = useAuthStore((s) => s.authEpoch)
  const user = useAuthStore((s) => s.user)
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
    const controller = new AbortController()
    setLoading(true)
    setError('')
    if (!allowed) {
      setLoading(false)
      return () => controller.abort()
    }
    projectUpdateService
      .read(projectId, controller.signal)
      .then((read) => {
        if (controller.signal.aborted) return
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
        if (!controller.signal.aborted) {
          setError(`Không đọc được dự án: ${e?.response?.data?.code || e.message}`)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => {
      controller.abort()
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
    <AppDialog open title="Cập nhật dự án" className="office-project-dialog"
      description={base ? `${base.projectCode} · ${base.name}` : undefined}
      preventClose={busy} onOpenChange={open => { if (!open) onClose() }}>
      {loading && !base ? (
        <SkeletonLayout variant="detail" />
      ) : (
        <form onSubmit={submit} className="project-form">
          {loading && (
            <p role="status" className="text-[var(--muted)]">
              Đang đọc hồ sơ dự án…
            </p>
          )}
          {(error || journalError) && (
            <ErrorState title="Lỗi cập nhật dự án" message={error || journalError} />
          )}
          {held && (
            <p
              role="status"
              className="project-notice"
            >
              {held.received
                ? 'Đã nhận phản hồi lưu. Chỉ đọc lại để xác minh, không gửi lại lệnh sửa.'
                : 'Yêu cầu trước chưa rõ kết quả. Giữ nguyên nội dung và mã thao tác khi đối chiếu.'}
            </p>
          )}

          <div className="project-form">
            <RgInput
              label="Mã dự án"
              aria-label="Mã dự án"
              readOnly
              value={base?.projectCode || ''}
              className="font-mono opacity-80"
            />

            <fieldset disabled={busy || loading || !!held || !!journalError} className="space-y-4 min-w-0">
              <RgInput
                label="Tên dự án"
                aria-label="Tên dự án"
                required
                maxLength={255}
                value={name}
                onValueChange={setName}
              />
              <RgInput
                label="Địa bàn"
                aria-label="Địa bàn"
                value={description}
                onValueChange={setDescription}
              />
            </fieldset>
          </div>

          {conflict && (
            <p className="project-notice">
              Nội dung bạn nhập được giữ nguyên. Hãy tải lại và so sánh trước khi bấm Lưu.
            </p>
          )}
          {reload > 0 && base && !held && (
            <p role="status" className="text-[var(--muted)] break-words">
              Máy chủ hiện tại: {base.name} · {base.description ?? 'Chưa có địa bàn'}.
            </p>
          )}

          <footer className="project-actions">
            {
              !held && (error || conflict) ? (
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
              ) : undefined
            }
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
          </footer>
        </form>
      )}
    </AppDialog>
  )
}
