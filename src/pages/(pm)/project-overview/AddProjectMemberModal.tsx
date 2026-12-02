import { useEffect, useRef, useState } from 'react'
import { Loader2, Search, UserPlus, X } from 'lucide-react'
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

const roleLabels: Record<Role, string> = { OPERATOR: 'Phi công Drone', CREW: 'Đội thi công' }

export function AddProjectMemberModal({ onClose, projectId, projectName, activeMemberIds, onMemberAdded, showToast }: AddProjectMemberModalProps) {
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
  const epoch = useAuthStore(state => state.authEpoch)

  let held: ReturnType<typeof personnelService.pendingProjectMember> = null
  let journalError = ''
  try { held = personnelService.pendingProjectMember(projectId) } catch (error) { journalError = exportError(error) }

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
    personnelService.fetchEligibleProjectMembers(projectId, { role }, controller.signal).then(({ items }) => {
      if (!controller.signal.aborted) setMembers(items)
    }).catch(error => {
      if (!controller.signal.aborted) setReadError(exportError(error))
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [projectId, epoch, role, reload])

  const alreadyAdded = (userId: string) => activeMemberIds.has(userId) || confirmed.includes(userId)
  const query = search.trim().toLocaleLowerCase('vi')
  const visible = members.filter(member => member.role === role && !alreadyAdded(member.userId) &&
    (member.displayName.toLocaleLowerCase('vi').includes(query) || member.userId.toLowerCase().includes(query)))
  const readyIds = selected.filter(member => !alreadyAdded(member.userId)).map(member => member.userId)
  const readyCount = new Set(held ? [held.userId, ...readyIds] : readyIds).size
  const remove = (userId: string) => setSelected(items => items.filter(item => item.userId !== userId))

  async function submit() {
    const signal = lifetime.current?.signal
    if (!signal || signal.aborted || !readyCount || journalError || !acquire()) return
    const current = () => !signal.aborted && useAuthStore.getState().authEpoch === epoch
    setSubmitting(true)
    setResult(null)
    setSubmitError('')
    try {
      const batch = await personnelService.addProjectMembers(projectId, readyIds, signal)
      if (!current()) return
      setConfirmed(ids => [...ids, ...batch.added])
      setSelected(items => items.filter(item => !batch.added.includes(item.userId)))
      setResult(batch)
      const refreshed = await onMemberAdded()
      if (!current()) return
      if (!refreshed) setSubmitError('Chưa tải lại được cơ cấu nhân sự. Vui lòng đọc lại danh sách.')
      if (refreshed && !batch.failed.length && !batch.pending && !batch.unsent) {
        showToast(`Đã thêm ${batch.added.length} thành viên.`)
        onClose()
      } else {
        setReload(value => value + 1)
      }
    } catch (error) {
      if (current()) setSubmitError(exportError(error))
    } finally {
      if (current()) setSubmitting(false)
      release()
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#151C27]/60 flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="add-project-member-title"
        className="bg-white rounded-2xl shadow-2xl border border-[#E2E5E9] max-w-lg w-full flex flex-col max-h-[90dvh] overflow-hidden">
        <header className="p-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-slate-50">
          <div className="min-w-0">
            <h3 id="add-project-member-title" className="text-base font-bold text-slate-900">Thêm thành viên</h3>
            <p className="text-xs text-slate-600 break-words">{projectName}</p>
          </div>
          <button type="button" aria-label="Đóng" disabled={submitting} onClick={onClose} className="rg-btn shrink-0">
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-4 space-y-3 overflow-y-auto text-xs">
          <div className="grid grid-cols-2 gap-2" aria-label="Lọc theo vai trò">
            {(['OPERATOR', 'CREW'] as const).map(option => (
              <button key={option} type="button" aria-pressed={role === option} disabled={submitting}
                onClick={() => setRole(option)} className={`rg-btn justify-center ${role === option ? 'border-brand-gold text-brand-goldMuted font-bold' : ''}`}>
                {roleLabels[option]}
              </button>
            ))}
          </div>
          <label className="relative block">
            <Search aria-hidden="true" className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input type="search" aria-label="Tìm theo tên hoặc mã nhân sự" placeholder="Tìm theo tên hoặc mã nhân sự"
              value={search} disabled={submitting} onChange={event => setSearch(event.target.value)} className="rg-field w-full !pl-9" />
          </label>

          {held && !result?.pending && <p role="status" className="text-slate-600">Có một lệnh phân công đang chờ đối chiếu.</p>}
          {journalError && <p role="alert" className="text-rose-700">{journalError}</p>}
          {submitError && <p role="alert" className="text-rose-700">{submitError}</p>}
          {result && <div role="status" className="rg-subcard space-y-1">
            <p className="font-semibold">Đã thêm {result.added.length} · Thất bại {result.failed.length}
              {result.pending ? ' · Chờ đối chiếu 1' : ''}{result.unsent ? ` · Chưa gửi ${result.unsent}` : ''}</p>
            {[...result.failed, ...(result.pending ? [result.pending] : [])].map(failure => (
              <p key={failure.userId} className="break-words text-rose-700">
                {selected.find(member => member.userId === failure.userId)?.displayName || failure.userId} · {failure.message}
              </p>
            ))}
          </div>}
          {selected.length > 0 && <ul aria-label="Thành viên đã chọn" className="flex flex-wrap gap-2">
            {selected.map(member => <li key={member.userId} className="max-w-full flex items-center gap-1 bg-slate-50 border rounded-lg pl-2">
              <span className="min-w-0 break-words">{member.displayName}{alreadyAdded(member.userId) ? ' · Đã có trong dự án' : ''}</span>
              <button type="button" aria-label={`Bỏ chọn ${member.displayName}`} disabled={submitting || held?.userId === member.userId}
                onClick={() => remove(member.userId)} className="p-1 shrink-0 text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </li>)}
          </ul>}

          {loading ? <p role="status" className="py-4 text-slate-600">Đang tải nhân sự đủ điều kiện…</p>
            : readError ? <div role="alert" className="text-rose-700 space-y-2">
              <p>Không đọc được nhân sự đủ điều kiện. {readError}</p>
              <button type="button" disabled={submitting} onClick={() => setReload(value => value + 1)} className="rg-btn">Thử lại</button>
            </div>
            : visible.length === 0 ? <p className="py-4 text-slate-600">Không có nhân sự phù hợp.</p>
            : <div className="space-y-2">
              {visible.map(member => {
                const checked = selected.some(item => item.userId === member.userId) || held?.userId === member.userId
                return <label key={member.userId} className={`flex items-start gap-3 rounded-xl border p-3 ${checked ? 'border-brand-gold bg-[#C9A227]/10' : 'border-slate-200'}`}>
                  <input type="checkbox" checked={checked} disabled={submitting || held?.userId === member.userId}
                    onChange={event => {
                      if (event.target.checked) setSelected(items => [...items, member])
                      else remove(member.userId)
                    }} className="mt-0.5 accent-[#C9A227]" />
                  <span className="min-w-0 break-words">
                    <span className="block font-bold text-slate-900">{member.displayName}</span>
                    <span className="text-slate-600">{roleLabels[role]}</span>
                  </span>
                </label>
              })}
            </div>}
        </div>

        <footer className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
          <p role="status" className="font-semibold text-slate-700">Đã chọn {readyCount}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onClose} disabled={submitting} className="rg-btn">Đóng</button>
            <button type="button" onClick={() => void submit()} disabled={!readyCount || submitting || !!journalError}
              className="rg-btn rg-btn-primary">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              {submitting ? 'Đang xử lý…' : readyCount === 1 && held ? 'Đối chiếu phân công' : `Thêm ${readyCount} thành viên`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  )
}

