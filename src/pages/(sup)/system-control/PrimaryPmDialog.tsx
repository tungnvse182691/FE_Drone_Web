import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { useToastStore } from '../../../store/toastStore'
import { RoleCode } from '../../../types/enums'
import { usePersonnelState } from './usePersonnelState'

interface Props {
  projectId: string
  projectName: string
  onClose: () => void
}

export function PrimaryPmDialog({ projectId, projectName, onClose }: Props) {
  const client = useQueryClient()
  const p = usePersonnelState((message, kind) => {
    if (kind === 'success') {
      useToastStore.getState().success(message)
      void client.invalidateQueries({ predicate: ({ queryKey }) =>
        queryKey[0] === 'pm12' && queryKey[6] === `/projects/${projectId}/members` })
    }
  }, projectId)
  useEffect(() => {
    if (!p.showAddPersonnelModal) onClose()
  }, [p.showAddPersonnelModal, onClose])

  const held = p.primaryPending
  const wrongProject = held && held.projectId !== projectId
  const project = p.projectsList.find(row => row.id === projectId)
  const current = p.primaryComparison?.snapshot.current ?? p.primarySnapshot?.current
  const candidates = p.usersList.filter(user => user.role === RoleCode.PROJECT_MANAGER &&
    user.status === 'ACTIVE' && user.id !== (current?.userId ?? project?.pm_user_id))
  const unavailable = p.error || p.projectsError || (!project && !p.isLoading ? 'Không đọc được phạm vi dự án.' : '')
  const locked = p.primaryBusy || p.isLoading || !!unavailable || !!wrongProject
  const label = held?.conflict || held?.rejected
    ? p.primaryComparison ? 'Dùng dữ liệu mới' : 'Đọc lại để đối chiếu'
    : held?.receipt ? 'Đọc lại kết quả' : held ? 'Gửi lại đúng yêu cầu' : 'Xác nhận bàn giao'

  return <PageModalSlot isOpen={p.showAddPersonnelModal} presentation="dialog" size="md"
    preventClose={p.primaryBusy} title="Phân công PM chính" subtitle={projectName} onClose={p.cancelAdd}>
    <form className="team-primary" onSubmit={event => {
      if (locked || p.primaryBlockedReason) event.preventDefault()
      else void p.handleAddPersonnelSubmit(event)
    }}>
      {p.isLoading && <p role="status">Đang tải danh sách PM…</p>}
      {unavailable && <div role="alert">{unavailable}
        <Button type="button" variant="secondary" size="sm" onClick={() => void p.loadUsers()}>Thử lại</Button>
      </div>}
      {p.primaryMessage && <p role="status">{p.primaryMessage}</p>}
      {!wrongProject && <>
        <p className="team-current">PM chính hiện tại <strong>{current?.displayName || project?.pm_name || 'Chưa cập nhật'}</strong></p>
        <fieldset disabled={locked || !!held}>
          <label>PM tiếp quản
            <select className="ux-field" required value={p.assignExistingUserId} onChange={event => p.setAssignExistingUserId(event.target.value)}>
              <option value="">Chọn PM tiếp quản</option>
              {candidates.map(user => <option key={user.id} value={user.id}>{user.full_name}</option>)}
            </select>
          </label>
          <label>Ngày hiệu lực (UTC)
            <input className="ux-field" type="date" required value={p.assignEffectiveFrom}
              onChange={event => p.setAssignEffectiveFrom(event.target.value)} />
          </label>
          <label>Lý do bàn giao
            <textarea className="ux-field" required rows={3} maxLength={1000} value={p.assignReason}
              onChange={event => p.setAssignReason(event.target.value)} />
          </label>
        </fieldset>
        {!locked && !held && !candidates.length && <p role="status">Không có PM tiếp quản phù hợp.</p>}
        {!locked && p.assignExistingUserId && p.primaryBlockedReason && <p role="alert">{p.primaryBlockedReason}</p>}
      </>}
      <footer>
        <Button type="button" variant="secondary" disabled={p.primaryBusy} onClick={p.cancelAdd}>
          {p.primaryComparison ? 'Bỏ yêu cầu cũ và đóng' : 'Hủy'}
        </Button>
        {!wrongProject && <Button type="submit" disabled={locked || !!p.primaryBlockedReason} loading={p.primaryBusy}>{label}</Button>}
      </footer>
    </form>
  </PageModalSlot>
}
