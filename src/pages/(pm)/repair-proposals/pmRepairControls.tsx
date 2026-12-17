import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import type { Pm12Session } from '../../../api/pm12'
import { pmRepairPackageService, pmRepairProblem, type EvidenceRef } from '../../../api/services/pmRepairPackageService'
import './repairPackageLayout.css'

export const panel = 'repair-panel repair-pad repair-stack'
export const split = 'repair-layout'
export const control = 'min-w-0 w-full rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm'
export const muted = 'text-sm text-[var(--text-secondary)]'
export const mono = 'break-all font-mono text-sm'
export function displayCode(value: unknown) {
  return typeof value === 'string' && /^[A-HJ-NP-Z2-9]{5}$/.test(value) ? value : undefined
}
export type RepairScope = { session: Pm12Session; project: string }
export const states: Record<string, string> = {
  SUBMITTED: 'Chờ giám sát', RETURNED: 'Đã trả lại', APPROVED: 'Đã duyệt', DISPATCHED: 'Đã giao',
  CLOSED: 'Đã nghiệm thu', WITHDRAWN: 'Đã rút', ACCEPTED: 'Đạt', REWORK: 'Làm lại', VERIFY_AGAIN: 'Xác minh lại',
}
export const dateLabel = (date?: string | null) => date && Number.isFinite(Date.parse(date))
  ? new Date(date).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }) : '—'
export function futureDate(value: string) {
  const time = Date.parse(value + ':00+07:00')
  if (!Number.isFinite(time) || time <= Date.now()) throw new Error('Chọn hạn trong tương lai (giờ Việt Nam).')
  return new Date(time).toISOString()
}
export function Status({ value }: { value?: string | null }) {
  const tone = value === 'RETURNED' || value === 'REWORK' || value === 'VERIFY_AGAIN' ? 'warn'
    : value === 'APPROVED' || value === 'CLOSED' || value === 'ACCEPTED' ? 'good' : 'info'
  return <span className="repair-badge" data-tone={tone}>
    {value ? states[value] || value : '—'}
  </span>
}
export function Failure({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div role="alert" className="space-y-2 rounded-lg border border-[var(--danger-border)] bg-[var(--danger-subtle)] p-3 text-sm">
    <p>{pmRepairProblem(error).message}</p>
    {retry && <Button size="sm" variant="secondary" onClick={retry}>Tải lại</Button>}
  </div>
}
export function Heading({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return <header className="repair-heading">
    <div className="min-w-0 space-y-1"><h1>{title}</h1>{children}</div>
    {actions}
  </header>
}
export function TaskLink({ task, project }: { task: string; project: string }) {
  return <Link className="block break-all text-sm font-medium text-[var(--accent-ink)] underline"
    to={'/pm/field-tasks?' + new URLSearchParams({ taskId: task, taskProjectId: project })}>Xem nhiệm vụ</Link>
}
export function Evidence({ session, project, refs, files, label }: RepairScope & {
  refs: EvidenceRef[]; files?: string[]; label: string
}) {
  const sources = files ? refs.filter(ref => files.includes(ref.fileId)) : refs
  const [choice, setChoice] = useState<EvidenceRef>()
  const query = useQuery({
    queryKey: ['pm-repair-image', ...session, project, choice?.fileId, choice?.sourceId],
    enabled: !!choice, retry: false, gcTime: 0,
    queryFn: ({ signal }) => pmRepairPackageService.image(session, project, choice!, signal),
  })
  const url = useBlobUrl(query.data)
  const trigger = useRef<HTMLButtonElement | null>(null)
  return <div className="min-w-0 space-y-2"><h3 className="text-sm font-semibold">{label}</h3>
    {sources.length ? <div className="flex flex-wrap gap-2">{sources.map((ref, index) =>
      <Button key={ref.fileId + ref.sourceId} size="sm" variant="secondary"
        onClick={event => { trigger.current = event.currentTarget; setChoice(ref) }}>Ảnh {index + 1}</Button>)}</div>
      : <p className={muted}>{files?.length ? 'Chưa có nguồn ảnh được phép mở.' : 'Chưa có ảnh.'}</p>}
    {choice && <AppDialog open onOpenChange={open => {
      if (!open) { setChoice(undefined); requestAnimationFrame(() => trigger.current?.focus()) }
    }} title={label} size="lg">
      {query.error ? <Failure error={query.error} retry={() => void query.refetch()} />
        : url ? <img className="mx-auto max-h-[62vh] max-w-full object-contain" src={url} alt={label} />
          : <p role="status">Đang tải ảnh…</p>}
    </AppDialog>}
  </div>
}

type Pending<T> = { prepare?: () => Promise<void>; send: () => Promise<T>; verify: (receipt: T) => Promise<void>; receipt?: { value: T } }
export function useRepairWrite<T>() {
  const pending = useRef<Pending<T> | undefined>(undefined)
  const inProgress = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>()
  const [interrupted, setInterrupted] = useState(false)
  const [done, setDone] = useState<T>()
  const mounted = useRef(true)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  async function run(next?: Pending<T>, refresh?: () => Promise<unknown>) {
    if (inProgress.current) return
    const entry = pending.current ?? next
    if (!entry) return
    inProgress.current = true
    pending.current = entry
    setBusy(true)
    setError(undefined)
    let sending = false
    try {
      if (!entry.receipt) {
        if (next) await entry.prepare?.()
        else await refresh?.()
        sending = true
        entry.receipt = { value: await entry.send() }
      }
      await entry.verify(entry.receipt.value)
      pending.current = undefined
      if (mounted.current) { setInterrupted(false); setDone(entry.receipt.value) }
    } catch (failure) {
      const uncertain = !!entry.receipt || (sending ? pmRepairProblem(failure).uncertain : !next)
      if (!uncertain) pending.current = undefined
      if (mounted.current) { setError(failure); setInterrupted(uncertain) }
    } finally {
      inProgress.current = false
      if (mounted.current) setBusy(false)
    }
  }

  return { run, busy, error, setError, interrupted, done, readbackOnly: !!pending.current?.receipt }
}
