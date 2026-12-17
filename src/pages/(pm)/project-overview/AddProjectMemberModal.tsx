import { useEffect, useRef, useState } from 'react'
import { Search, UserPlus, X } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { EmptyState, ErrorState } from '../../../components/ui/StateBlocks'
import { exportError } from '../../../api/services/projectExportService'
import { personnelService } from '../../../api/services/personnelService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { useAuthStore } from '../../../store/authStore'

interface AddProjectMemberModalProps {
  onClose: () => void
  projectId: string
  projectName: string
  activeMemberIds: ReadonlySet<string>
  onMemberAdded: () => Promise<boolean>
  showToast: (msg: string) => void
}

type Role = 'OPERATOR' | 'CREW'
type Member = Awaited<ReturnType<typeof personnelService.fetchEligibleProjectMembers>>['items'][number]
type BatchResult = Awaited<ReturnType<typeof personnelService.addProjectMembers>>

const vietnameseNames = new Intl.Collator('vi')
const foldSearch = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
const roleLabels: Record<Role, string> = { OPERATOR: 'Phi công Drone', CREW: 'Đội thi công' }

export function AddProjectMemberModal({
  onClose,
  projectId,
  projectName,
  activeMemberIds,
  onMemberAdded,
  showToast,
}: AddProjectMemberModalProps) {
  const [role, setRole] = useState<Role>('OPERATOR')
  const [search, setSearch] = useState('')
  const [members, setMembers] = useState<Member[]>([])
  const [selected, setSelected] = useState<Member[]>([])
  const [confirmed, setConfirmed] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [readError, setReadError] = useState('')
  const [reload, setReload] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<BatchResult | null>(null)
  const [submitError, setSubmitError] = useState('')
  const lifetime = useRef<AbortController | null>(null)
  const { acquire, release } = useSubmitGuard()
  const epoch = useAuthStore((state) => state.authEpoch)

  let held: ReturnType<typeof personnelService.pendingProjectMember> = null
  let journalError = ''
  try {
    held = personnelService.pendingProjectMember(projectId)
  } catch (error) {
    journalError = exportError(error)
  }

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    return () => controller.abort()
  }, [projectId, epoch])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setReadError('')
    setMembers([])
    personnelService
      .fetchEligibleProjectMembers(projectId, { role }, controller.signal)
      .then(({ items }) => {
        if (!controller.signal.aborted) setMembers(items)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setReadError(exportError(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [projectId, epoch, role, reload])

  const alreadyAdded = (userId: string) => activeMemberIds.has(userId) || confirmed.includes(userId)
  // The eligible endpoint searches displayName only. Read all eligible pages so this
  // picker can also match an account UUID and Vietnamese names without accents.
  const query = foldSearch(search.trim())
  const visible = members
    .filter(member => member.role === role && !alreadyAdded(member.userId) &&
      (foldSearch(member.displayName).includes(query) || member.userId.toLowerCase().includes(query)))
    .sort((a, b) => vietnameseNames.compare(a.displayName, b.displayName) || a.userId.localeCompare(b.userId))
  const ready = selected.filter((member) => !alreadyAdded(member.userId))
  const readyCount =
    ready.length + (held && !ready.some((member) => member.userId === held.userId) ? 1 : 0)
  const remove = (userId: string) => setSelected((items) => items.filter((item) => item.userId !== userId))

  async function submit() {
    const signal = lifetime.current?.signal
    if (!signal || signal.aborted || !readyCount || journalError || !acquire()) return
    const current = () => !signal.aborted && useAuthStore.getState().authEpoch === epoch
    setSubmitting(true)
    setResult(null)
    setSubmitError('')
    try {
      const batch = await personnelService.addProjectMembers(projectId, ready, signal)
      if (!current()) return
      setConfirmed((ids) => [...ids, ...batch.added])
      setSelected((items) => items.filter((item) => !batch.added.includes(item.userId)))
      setResult(batch)
      const refreshed = await onMemberAdded()
      if (!current()) return
      if (!refreshed) setSubmitError('Chưa tải lại được cơ cấu nhân sự. Vui lòng đọc lại danh sách.')
      if (refreshed && !batch.failed.length && !batch.pending && !batch.unsent) {
        showToast(`Đã thêm ${batch.added.length} thành viên.`)
        onClose()
      } else {
        setReload((value) => value + 1)
      }
    } catch (error) {
      if (current()) setSubmitError(exportError(error))
    } finally {
      if (current()) setSubmitting(false)
      release()
    }
  }

  return (
    <PageModalSlot
      isOpen
      onClose={submitting ? () => {} : onClose}
      breadcrumbs={[
        { label: projectName || 'Tổng quan dự án', onClick: submitting ? undefined : onClose },
        { label: 'Thêm thành viên dự án' },
      ]}
      title="Thêm thành viên vào dự án"
      subtitle={projectName}
      backLabel="Quay lại dự án"
    >
      <div className="max-w-2xl space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 text-sm sm:p-5">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo vai trò">
          {(['OPERATOR', 'CREW'] as const).map((option) => (
            <ArcButton
              key={option}
              type="button"
              variant={role === option ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={role === option}
              disabled={submitting}
              onClick={() => { if (role !== option) { setLoading(true); setRole(option) } }}
            >
              {roleLabels[option]}
            </ArcButton>
          ))}
        </div>

        <label className="relative block">
          <Search
            aria-hidden="true"
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--rg-text-muted)]"
          />
          <input
            type="search"
            maxLength={255}
            aria-label="Tìm theo tên hoặc mã nhân sự"
            placeholder="Tìm theo tên hoặc mã nhân sự"
            value={search}
            disabled={submitting}
            onChange={(event) => setSearch(event.target.value)}
            className="rg-field w-full !pl-9"
          />
        </label>

        {search && <ArcButton type="button" variant="secondary" size="sm" disabled={submitting}
          onClick={() => setSearch('')}>Đặt lại tìm kiếm</ArcButton>}

        {held && !result?.pending && (
          <p role="status" className="text-amber-500 font-medium">
            Có một lệnh phân công đang chờ đối chiếu.
          </p>
        )}
        {journalError && <ErrorState title="Lỗi nhật ký thao tác" message={journalError} />}
        {submitError && <ErrorState title="Không thêm được thành viên" message={submitError} />}

        {result && (
          <div
            role="status"
            className="p-3.5 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] space-y-1"
          >
            <p className="font-semibold text-[var(--rg-text)]">
              Đã thêm {result.added.length} · Thất bại {result.failed.length}
              {result.pending ? ' · Chờ đối chiếu 1' : ''}
              {result.unsent ? ` · Chưa gửi ${result.unsent}` : ''}
            </p>
            {[...result.failed, ...(result.pending ? [result.pending] : [])].map((failure) => (
              <p key={failure.userId} className="break-words text-rose-500">
                {selected.find((member) => member.userId === failure.userId)?.displayName ||
                  failure.userId}{' '}
                · {failure.message}
              </p>
            ))}
          </div>
        )}

        {selected.length > 0 && (
          <ul aria-label="Thành viên đã chọn" className="flex flex-wrap gap-2">
            {selected.map((member) => (
              <li
                key={member.userId}
                className="max-w-full flex items-center gap-1.5 bg-[#f97316]/12 border border-[#f97316]/35 text-[var(--rg-text)] rounded-lg pl-2.5 pr-1 py-1"
              >
                <span className="min-w-0 break-words font-medium">
                  {member.displayName}
                  {alreadyAdded(member.userId) ? ' · Đã có trong dự án' : ''}
                </span>
                <button
                  type="button"
                  aria-label={`Bỏ chọn ${member.displayName}`}
                  disabled={submitting || held?.userId === member.userId}
                  onClick={() => remove(member.userId)}
                  className="p-1 shrink-0 text-[var(--rg-text-muted)] hover:text-rose-500 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {loading ? (
          <p role="status" className="py-6 text-center text-[var(--rg-text-muted)]">
            Đang tải nhân sự đủ điều kiện…
          </p>
        ) : readError ? (
          <ErrorState
            title="Không đọc được nhân sự đủ điều kiện"
            message={readError}
            onRetry={() => setReload((value) => value + 1)}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            embedded
            title="Không có nhân sự phù hợp"
            description="Thử chọn vai trò khác hoặc thay đổi từ khóa tìm kiếm."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-[var(--border)]">
            <div className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)]">
              <span className="text-center">STT</span><span>Nhân sự đủ điều kiện</span>
            </div>
            {visible.map((member, index) => {
              const checked =
                selected.some((item) => item.userId === member.userId) ||
                held?.userId === member.userId
              return (
                <label
                  key={member.userId}
                  className={`grid min-w-0 grid-cols-[2rem_1rem_minmax(0,1fr)] items-start gap-2 border-t border-[var(--border)] p-3 cursor-pointer transition-colors ${
                    checked
                      ? 'border-[#f97316] bg-[#f97316]/12'
                      : 'border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] hover:border-[#f97316]/45'
                  }`}
                >
                  <span className="text-center font-mono text-xs text-[var(--text-secondary)]">{index + 1}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={submitting || held?.userId === member.userId}
                    onChange={(event) => {
                      if (event.target.checked) setSelected((items) => [...items, member])
                      else remove(member.userId)
                    }}
                    className="mt-0.5 accent-[#f97316]"
                  />
                  <span className="min-w-0 break-words">
                    <span className="block font-bold text-[var(--rg-text)]">
                      {member.displayName}
                    </span>
                    <span className="text-[var(--rg-text-muted)]">{roleLabels[role]}</span>
                  </span>
                </label>
              )
            })}
          </div>
        )}

        <footer className="pt-4 border-t border-[var(--rg-border)] flex flex-wrap items-center justify-between gap-2">
          <p role="status" className="font-semibold text-[var(--rg-text-secondary)]">
            Đã chọn <span className="font-mono text-[#f97316]">{readyCount}</span> nhân sự
          </p>
          <div className="flex flex-wrap gap-2">
            <ArcButton type="button" variant="secondary" size="sm" onClick={onClose} disabled={submitting}>
              Đóng
            </ArcButton>
            <ArcButton
              type="button"
              variant="primary"
              size="sm"
              loading={submitting}
              disabled={!readyCount || submitting || !!journalError}
              onClick={() => void submit()}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>
                {readyCount === 1 && held ? 'Đối chiếu phân công' : `Thêm ${readyCount} thành viên`}
              </span>
            </ArcButton>
          </div>
        </footer>
      </div>
    </PageModalSlot>
  )
}
