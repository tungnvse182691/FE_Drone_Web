import React, { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  PROJECT_CLOSURE_READ_ERROR,
  PROJECT_CLOSURE_REASON_MAX_LENGTH,
  projectClosureReasonError,
  projectClosureRejection,
  projectService,
  type ProjectClosureView,
} from '../../../api/services/projectService'
import { Lock, RefreshCw } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'
import { projectClosureLabel, projectClosureQuery } from './projectClosureQuery'
import { extractServerFieldErrors } from '../../../utils/serverValidation'
import type { HubProject } from './types'

interface CloseProjectModalProps {
  project: HubProject
  onClose: () => void
  onConfirmed: (view: ProjectClosureView) => void
}

const missingReasonLabels: Record<string, string> = {
  LIFECYCLE_AUTHORITY_SOURCE_NOT_VERIFIED: 'Căn cứ xác nhận vòng đời chưa được kiểm chứng.',
  OBLIGATION_INVENTORY_NOT_VERIFIED: 'Danh mục nghĩa vụ chưa được xác minh.',
}
const closureRejectionMessages = {
  concurrency_conflict: 'Hồ sơ đã thay đổi. Vui lòng kiểm tra hồ sơ sau khi đọc lại và xác nhận lại.',
  obligation_inventory_incomplete: 'Chưa thể đóng vận hành vì danh mục nghĩa vụ chưa được xác minh đầy đủ.',
  mandatory_obligations_unresolved: 'Chưa thể đóng vận hành vì còn nghĩa vụ bắt buộc chưa được xử lý hoặc chuyển giao hợp lệ.',
}
const pendingReadError = 'Không thể đọc yêu cầu đang chờ. Vui lòng thử lại.'
const closureCondition = 'Dự án chỉ được đóng khi các nghĩa vụ bắt buộc đã được hoàn thành hoặc chuyển giao hợp lệ.'

export const CloseProjectModal: React.FC<CloseProjectModalProps> = ({ project, onClose, onConfirmed }) => {
  const authEpoch = useAuthStore(state => state.authEpoch)
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const [reasonTouched, setReasonTouched] = useState(false)
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof projectService.readProjectClosure>> | null>(null)
  const [pending, setPending] = useState<ReturnType<typeof projectService.pendingProjectClosure>>(null)
  const [reload, setReload] = useState(0)
  const [readError, setReadError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [serverReasonError, setServerReasonError] = useState<string | undefined>(undefined)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitGuard = useSubmitGuard()
  const mounted = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    async function read() {
      try {
        setPending(projectService.pendingProjectClosure(project.id))
      } catch (err) {
        console.error('Không đọc được yêu cầu đóng vận hành đang chờ', err)
        setPending(null)
        setReadError(pendingReadError)
        return
      }
      try {
        const result = await queryClient.fetchQuery({
          queryKey: projectClosureQuery(authEpoch, project.id).queryKey,
          staleTime: 0,
          retry: false,
          queryFn: () => projectService.readProjectClosure(project.id, controller.signal),
        })
        if (!controller.signal.aborted) setSnapshot(result)
      } catch (err) {
        if (controller.signal.aborted) return
        console.error('Không đọc được vòng đời dự án', err)
        setReadError(PROJECT_CLOSURE_READ_ERROR)
      }
    }
    void read()
    return () => controller.abort()
  }, [project.id, authEpoch, queryClient, reload])

  const reloadLifecycle = () => {
    setSnapshot(null)
    setReadError('')
    setReload(n => n + 1)
  }
  const view = snapshot?.data
  const eligibility = view?.operationalClosureEligibility
  const outstandingCount = view?.outstandingMandatoryObligationIds.length
  const outstandingLabel = outstandingCount === undefined ? '—'
    : outstandingCount === 0 && view?.obligationInventory !== 'VERIFIED' ? 'Chưa ghi nhận nghĩa vụ tồn đọng'
    : String(outstandingCount)
  // Lần đóng đầu tiên có thể chưa có quan sát danh mục. POST sẽ kiểm tra các nghĩa vụ trong transaction.
  const canConfirm = (eligibility === 'ELIGIBLE' || eligibility === 'UNKNOWN') &&
    (view?.operationalClosure === 'UNKNOWN' || view?.operationalClosure === 'BASIS_INVALIDATED') &&
    outstandingCount === 0
  const showForm = canConfirm || !!pending
  const reasonError = !pending ? projectClosureReasonError(reason) : undefined
  const showReasonError = reasonTouched && !!reasonError

  let statusMessage = 'Đang đọc hồ sơ vòng đời…'
  let statusError = false
  if (readError) {
    statusMessage = readError
    statusError = true
  } else if (pending) {
    statusMessage = submitError || 'Có yêu cầu đóng vận hành đang chờ đối chiếu.'
  } else if (view?.operationalClosure === 'CONFIRMED') {
    statusMessage = 'Dự án đã đóng vận hành.'
  } else if (outstandingCount) {
    statusMessage = closureRejectionMessages.mandatory_obligations_unresolved
    statusError = true
  } else if (eligibility === 'BLOCKED') {
    const reasons = view?.missingReasons.map(code => missingReasonLabels[code]).filter(Boolean)
    statusMessage = submitError || ['Chưa đủ điều kiện đóng vận hành.', ...new Set(reasons)].join(' ')
    statusError = true
  } else if (submitError) {
    statusMessage = submitError
    statusError = true
  } else if (canConfirm) {
    statusMessage = closureCondition
  } else if (view) {
    statusMessage = 'Chưa thể xác nhận đóng vận hành với trạng thái hồ sơ hiện tại.'
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    let payload
    if (!pending) {
      if (!snapshot || !canConfirm) return
      setReasonTouched(true)
      if (reasonError) return
      payload = { reason, version: snapshot.etag }
    }
    if (!submitGuard.acquire()) return
    setIsSubmitting(true)
    setSubmitError('')
    setServerReasonError(undefined)
    try {
      const result = await projectService.closeProject(project.id, payload)
      const { queryKey } = projectClosureQuery(authEpoch, project.id)
      await queryClient.cancelQueries({ queryKey, exact: true })
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      queryClient.setQueryData(queryKey, { data: result, etag: `"${result.version}"` })
      if (mounted.current) {
        onConfirmed(result)
        onClose()
      }
    } catch (err) {
      if (!mounted.current) return
      console.error('Không xác nhận được yêu cầu đóng vận hành', err)
      let held
      try {
        held = projectService.pendingProjectClosure(project.id)
      } catch (journalError) {
        console.error('Không đọc được yêu cầu đóng vận hành đang chờ', journalError)
        setPending(null)
        setSnapshot(null)
        setReadError(pendingReadError)
        return
      }
      const serverFields = extractServerFieldErrors(err, { reason: ['reason'] })
      if (serverFields.reason) setServerReasonError(serverFields.reason)
      const rejection = !held && projectClosureRejection(err)
      setPending(held)
      if (rejection) {
        setSubmitError(closureRejectionMessages[rejection])
        reloadLifecycle()
      } else {
        setSubmitError(held
          ? 'Chưa xác nhận được kết quả. Bạn có thể đối chiếu lại yêu cầu đã gửi.'
          : 'Không thể gửi yêu cầu đóng vận hành. Vui lòng thử lại.')
      }
    } finally {
      submitGuard.release()
      if (mounted.current) setIsSubmitting(false)
    }
  }

  const close = () => { if (!isSubmitting) onClose() }

  return (
    <PageModalSlot
      isOpen
      onClose={close}
      breadcrumbs={[
        { label: 'Danh mục dự án', onClick: close },
        { label: `Đóng vận hành ${project.code}` },
      ]}
      title="Đóng vận hành dự án"
      subtitle="Kiểm tra thông tin dự án và ghi lý do đóng vận hành."
      backLabel="Quay lại"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-project-heading"
        aria-describedby="close-project-description"
        className="max-w-2xl rg-holo-card p-5 sm:p-6 space-y-4 font-body"
      >
        <div className="border-b border-[var(--border-subtle)] pb-3">
          <h3 id="close-project-heading" className="font-headline text-base font-bold text-[var(--foreground)]">
            Đóng vận hành dự án
          </h3>
          <p id="close-project-description" className="mt-1 text-xs text-[var(--text-secondary)]">
            Kiểm tra thông tin dự án và ghi lý do đóng vận hành.
          </p>
        </div>

        <form noValidate onSubmit={handleSubmit} className="space-y-4">
          <section
            aria-label="Thông tin dự án"
            className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="min-w-0 break-words text-sm font-semibold text-[var(--foreground)]">
                {project.name}
              </span>
              <span className="min-w-0 break-words rounded-md border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--accent-ink)]">
                {project.code}
              </span>
            </div>
            <dl className="grid gap-x-4 gap-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[var(--text-muted)]">Trạng thái vận hành</dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">
                  {projectClosureLabel(view?.operationalClosure) ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-muted)]">Nghĩa vụ bắt buộc còn tồn</dt>
                <dd className="mt-1 font-semibold text-[var(--foreground)]">{outstandingLabel}</dd>
              </div>
            </dl>
          </section>

          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              statusError
                ? 'border-rose-500/35 bg-rose-500/10 text-rose-500'
                : 'border-[var(--accent-border)] bg-[var(--accent-subtle)] text-[var(--foreground)]'
            }`}
          >
            <p role={statusError ? 'alert' : 'status'} className="flex-1 min-w-0">
              {statusMessage}
            </p>
            {readError && (
              <ArcButton
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSubmitting}
                onClick={reloadLifecycle}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Đọc lại hồ sơ</span>
              </ArcButton>
            )}
          </div>

          {showForm && (
            <RgTextarea
              id="close-reason"
              label="Lý do đóng vận hành"
              required
              rows={3}
              maxLength={PROJECT_CLOSURE_REASON_MAX_LENGTH}
              value={pending?.reason ?? reason}
              placeholder="Nhập lý do đóng vận hành"
              error={serverReasonError || (showReasonError ? reasonError : undefined)}
              onBlur={() => setReasonTouched(true)}
              readOnly={!!pending}
              disabled={isSubmitting}
              onChange={(e) => {
                setReason(e.target.value)
                if (serverReasonError) setServerReasonError(undefined)
                if (submitError) setSubmitError('')
              }}
            />
          )}

          <StickyFormFooter>
            <ArcButton type="button" variant="secondary" size="sm" onClick={close} disabled={isSubmitting}>
              Hủy bỏ
            </ArcButton>
            {showForm && (
              <ArcButton type="submit" variant="danger" size="sm" loading={isSubmitting} disabled={isSubmitting}>
                <Lock className="w-3.5 h-3.5" />
                <span>{pending ? 'Đối chiếu yêu cầu' : 'Xác nhận đóng vận hành'}</span>
              </ArcButton>
            )}
          </StickyFormFooter>
        </form>
      </div>
    </PageModalSlot>
  )
}
