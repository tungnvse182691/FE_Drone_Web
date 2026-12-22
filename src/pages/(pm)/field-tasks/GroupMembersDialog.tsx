
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '@/components/ui/OverlayKit'
import { ErrorState, SkeletonLayout } from '@/components/ui/StateBlocks'
import { defectGroupService, groupError } from '@/api/services/defectGroupService'
import { DEFECT_TYPE_LABELS, type BackendDefectDto } from '@/api/services/surveyService'
import { useGroupCommand, useGroupScope } from './DefectGroupsWorkspace'

export function GroupMembersDialog({ projectId, groupId, rows, checkMembership, onRemove, onClose, onSaved }: {
  projectId: string
  groupId?: string
  rows: BackendDefectDto[]
  checkMembership: (rows: BackendDefectDto[]) => Promise<BackendDefectDto[]>
  onRemove: (id: string) => void
  onClose: () => void
  onSaved: (groupId: string, batchId?: string, addedIds?: string[]) => void
}) {
  const [name, setName] = useState('')
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const { key } = useGroupScope(projectId)
  const command = useGroupCommand(projectId)
  const target = useQuery({
    queryKey: [...key, 'group', groupId],
    queryFn: ({ signal }) => defectGroupService.group(projectId, groupId!, signal),
    enabled: !!groupId, staleTime: 0, refetchOnMount: 'always', retry: false,
  })
  const ifMatch = target.data?.ifMatch
  const busy = checking || command.busy
  const ready = !command.pending && !command.journalError && !busy && rows.length > 0 &&
    (groupId ? target.isSuccess && !target.isFetching && target.data.data.status === 'ACTIVE' && !!ifMatch : !!name.trim())

  async function submit() {
    if (!ready) return
    setChecking(true)
    setCheckError('')
    try {
      const conflicts = await checkMembership(rows)
      if (conflicts.length) {
        setCheckError('Các lỗi sau đã thuộc nhóm đang theo dõi: ' +
          conflicts.map(row => row.id.slice(0, 8).toUpperCase()).join(', ') + '. Kiểm tra lại danh sách trước khi gửi.')
        return
      }
      const defects = rows.map(row => ({ defectId: row.id, defectVersion: row.version }))
      const result = await command.run(groupId && ifMatch
        ? { action: 'add', groupId, ifMatch, body: { defects } }
        : { action: 'create', body: { displayName: name.trim(), defects } })
      if (result) onSaved(result.groupId, result.batchId, groupId && result.groupId === groupId ? defects.map(defect => defect.defectId) : undefined)
    } catch (error) {
      setCheckError(groupError(error))
    } finally {
      setChecking(false)
    }
  }

  return <AppDialog open title={groupId ? 'Thêm lỗi vào nhóm' : 'Tạo nhóm lỗi'} preventClose={busy}
    onOpenChange={open => { if (!open) onClose() }}
    footer={<>
      <Button variant="secondary" disabled={busy} onClick={onClose}>Đóng</Button>
      {command.pending ? <Button disabled={command.busy} onClick={async () => {
        const receipt = await command.run()
        if (receipt) onSaved(receipt.groupId, receipt.batchId)
      }}>Đối soát yêu cầu đang chờ</Button> :
        <Button form="group-members-form" type="submit" disabled={!ready} loading={busy}>{groupId ? 'Thêm vào nhóm' : 'Tạo nhóm'}</Button>}
    </>}>
    <form id="group-members-form" className="space-y-3" onSubmit={event => { event.preventDefault(); void submit() }}>
      {groupId && target.isPending && <SkeletonLayout />}
      {groupId && target.isError && <ErrorState message={groupError(target.error)} onRetry={() => void target.refetch()} />}
      {checkError && <p role="alert" className="text-sm text-[var(--danger)]">{checkError}</p>}
      {groupId && target.isSuccess && <p className="break-words font-semibold">{target.data.data.displayName}</p>}
      {groupId && target.isSuccess && (target.data.data.status === 'CLOSED' || !ifMatch) &&
        <p role="alert" className="text-sm text-[var(--danger)]">{target.data.data.status === 'CLOSED' ? 'Nhóm đã đóng.' : 'Chưa xác nhận được phiên bản nhóm. Hãy mở lại nhóm.'}</p>}
      {!groupId && <label className="grid gap-1 text-sm font-medium">Tên nhóm
        <input required maxLength={200} className="rg-field" value={name} disabled={busy || command.pending}
          onChange={event => setName(event.target.value)} />
      </label>}
      <ul className="divide-y divide-[var(--border)]">{rows.map(row => <li key={row.id}
        className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span>{DEFECT_TYPE_LABELS[row.defectTypeCode] || row.defectTypeCode} · {row.id.slice(0, 8).toUpperCase()}</span>
        <Button variant="secondary" disabled={busy || command.pending} onClick={() => onRemove(row.id)}>Bỏ chọn</Button>
      </li>)}</ul>
      {!rows.length && <p className="text-sm">Chưa chọn lỗi.</p>}
      {command.pending && <p role="status" className="text-sm">Yêu cầu trước chưa có kết quả xác nhận từ máy chủ.</p>}
      {(command.journalError || command.error) && <p role="alert" className="text-sm text-[var(--danger)]">{command.journalError || command.error}</p>}
      {command.error && !command.pending && <p className="text-sm text-[var(--text-secondary)]">Nếu hồ sơ đã thay đổi, đóng hộp thoại, tải lại danh sách và chọn lại lỗi.</p>}
    </form>
  </AppDialog>
}
