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
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'
import { projectClosureLabel, projectClosureQuery } from './projectClosureQuery'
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
        const result = await queryClient.fetchQuery({ ...projectClosureQuery(authEpoch, project.id), staleTime: 0 })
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150 font-body">
      <div role="dialog" aria-modal="true" aria-labelledby="close-project-heading" aria-describedby="close-project-description"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-brand-border bg-white shadow-xl">
        <header className="border-b border-brand-border bg-brand-gold/5 px-5 py-4 sm:px-6">
          <h3 id="close-project-heading" className="font-headline text-lg font-bold text-slate-900">Đóng vận hành dự án</h3>
          <p id="close-project-description" className="mt-1 text-sm text-slate-600">Kiểm tra thông tin dự án và ghi lý do đóng vận hành.</p>
        </header>
        <form noValidate onSubmit={handleSubmit} className="space-y-4 px-5 py-4 sm:px-6">
          <section aria-label="Thông tin dự án" className="space-y-3 rounded-lg border border-brand-border p-3.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="min-w-0 break-words text-sm font-semibold text-slate-900">{project.name}</span>
              <span className="min-w-0 break-words rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">{project.code}</span>
            </div>
            <dl className="grid gap-x-4 gap-y-2 border-t border-brand-border pt-3 text-xs sm:grid-cols-2">
              <div><dt className="text-slate-500">Trạng thái vận hành</dt>
                <dd className="mt-1 font-semibold text-slate-800">{projectClosureLabel(view?.operationalClosure) ?? '—'}</dd></div>
              <div><dt className="text-slate-500">Nghĩa vụ bắt buộc còn tồn</dt>
                <dd className="mt-1 font-semibold text-slate-800">{outstandingLabel}</dd></div>
            </dl>
          </section>
          <div className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${statusError ? 'bg-rose-50 text-rose-800' : 'bg-brand-gold/10 text-slate-800'}`}>
            <p role={statusError ? 'alert' : 'status'}>{statusMessage}</p>
            {readError && (
              <button type="button" disabled={isSubmitting} onClick={reloadLifecycle} className="font-semibold underline">Đọc lại hồ sơ</button>
            )}
          </div>
          {showForm && (
            <div className="space-y-1.5">
              <label htmlFor="close-reason" className="block text-xs font-semibold text-slate-700">Lý do đóng vận hành</label>
              <textarea id="close-reason" rows={3} maxLength={PROJECT_CLOSURE_REASON_MAX_LENGTH} required value={pending?.reason ?? reason}
                placeholder="Nhập lý do đóng vận hành"
                aria-invalid={showReasonError} aria-describedby={showReasonError ? 'close-reason-error' : undefined}
                onBlur={() => setReasonTouched(true)}
                readOnly={!!pending} disabled={isSubmitting} onChange={e => setReason(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-gold focus:border-brand-gold resize-y disabled:bg-slate-100"
              />
              {showReasonError && <p id="close-reason-error" role="alert" className="text-xs text-rose-700">{reasonError}</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-brand-border pt-3">
            <button type="button" onClick={close} disabled={isSubmitting}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50">Hủy bỏ</button>
            {showForm && (
              <button type="submit" disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-brand-gold hover:bg-brand-goldDark disabled:bg-slate-300 rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed">
                {isSubmitting ? 'Đang xử lý…' : pending ? 'Đối chiếu yêu cầu' : 'Xác nhận đóng vận hành'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
