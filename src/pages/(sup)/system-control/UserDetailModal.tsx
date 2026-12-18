import React, { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { readPersonnelDetail, type PersonnelDetailRead } from '../../../api/services/personnelDetailRead'
import {
  acceptPhoneVersion,
  pendingPersonnelPhone,
  personnelMessage,
  reviseRejectedPhone,
  savePersonnelPhone,
} from '../../../api/services/personnelScreen'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { CopyButton } from '@/components/arc/copy-button/copy-button'
import {
  Briefcase,
  MapPin,
  Phone,
  Edit3,
} from 'lucide-react'
import { RoleCode } from '../../../types/enums'
import { SystemUserAccount } from '../../../types/domain'

export interface UserDetailModalProps {
  history?: SystemUserAccount['project_memberships']
  historyLoading?: boolean
  historyLoaded?: boolean
  historyError?: string
  onLoadHistory?: (verifiedHistory?: PersonnelDetailRead['membershipHistory']) => void

  selectedUserDetail: SystemUserAccount | null
  setSelectedUserDetail: (u: SystemUserAccount | null) => void
  isSupervisor: boolean
  handleOpenEdit: (u: SystemUserAccount) => void
}

export const UserDetailModal: React.FC<UserDetailModalProps> = ({
  selectedUserDetail,
  history = [], historyError = '', historyLoading = false, historyLoaded = false, onLoadHistory,
  setSelectedUserDetail,
  isSupervisor,
  handleOpenEdit,
}) => {
  const queryClient = useQueryClient()
  const authEpoch=useAuthStore((s)=>s.authEpoch),user=useAuthStore((s)=>s.user)
  const scope=`${authEpoch}:${user?.id}:${selectedUserDetail?.id}`
  const [read,setRead]=useState<{scope:string;value?:PersonnelDetailRead;error?:string}|null>(null)
  const [reload,setReload]=useState(0)
  const [phoneDraft, setPhoneDraft] = useState('')
  const [phoneEditing, setPhoneEditing] = useState(false)
  const [phoneSaving, setPhoneSaving] = useState(false)
  const [phoneError, setPhoneError] = useState('')
  const [phoneNotice, setPhoneNotice] = useState('')
  useEffect(()=>{
    const controller = new AbortController()
    setRead(null)
    setPhoneEditing(false)
    setPhoneError('')
    setPhoneNotice('')
    if(!selectedUserDetail)return () => controller.abort()
    if(!isSupervisor){setRead({scope,error:'Chỉ Giám sát được đọc hồ sơ tài khoản.'});return () => controller.abort()}
    readPersonnelDetail(selectedUserDetail.id, controller.signal)
      .then(value=>{
        if(!controller.signal.aborted){
          setRead({scope,value})
          setPhoneDraft(value.account.phone || '')
        }
      })
      .catch(()=>{if(!controller.signal.aborted)setRead({scope,error:'Không tải được chi tiết tài khoản. Vui lòng thử lại.'})})
    return()=>{controller.abort()}
  },[scope,isSupervisor,reload])
  if (!selectedUserDetail) return null
  const current=read?.scope===scope?read:null,detail=current?.value,loading=!current
  const account=detail?.account||selectedUserDetail
  const assignmentsAllowed=[RoleCode.PROJECT_MANAGER,RoleCode.DRONE_OPERATOR,RoleCode.REPAIR_CREW].includes(account.role)
  const editable=!!detail&&!current?.error&&isSupervisor&&account.status==='ACTIVE'&&assignmentsAllowed
  const heldPhone = (() => {
    try {
      const p = pendingPersonnelPhone()
      return p && p.userId === account.id ? p : null
    } catch {
      return null
    }
  })()

  const handleSaveStaffPhone = async (retry = false) => {
    if (!editable || !detail?.etag || phoneSaving) return
    const nextPhone = (heldPhone ? heldPhone.phone : phoneDraft).trim()
    if (!/^\+?[0-9]{7,15}$/.test(nextPhone)) {
      setPhoneError('Số điện thoại cần 7–15 chữ số, có thể bắt đầu bằng +.')
      return
    }
    setPhoneSaving(true)
    setPhoneError('')
    setPhoneNotice('')
    try {
      const updated = await savePersonnelPhone(account.id, nextPhone, heldPhone?.etag || detail.etag, retry)
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      setRead(old => old?.scope === scope && old.value ? { scope, value: { ...old.value, account: updated.account, etag: updated.etag } } : old)
      setPhoneDraft(updated.account.phone || '')
      setPhoneEditing(false)
      setPhoneNotice('Đã cập nhật số điện thoại nhân sự. Trạng thái xác minh số được đặt lại về chưa xác minh.')
      void queryClient.invalidateQueries({ queryKey: ['personnel-directory'] })
    } catch (err: any) {
      if (useAuthStore.getState().authEpoch !== authEpoch) return
      setPhoneError(personnelMessage(err))
    } finally {
      if (useAuthStore.getState().authEpoch === authEpoch) setPhoneSaving(false)
    }
  }

  return (
    <PageModalSlot
      isOpen={!!selectedUserDetail}
      onClose={() => setSelectedUserDetail(null)}
      breadcrumbs={[
        { label: 'Nhân sự & Phân quyền' },
        { label: account?.full_name || 'Hồ sơ nhân sự' }
      ]}
      title={account?.full_name || 'Hồ sơ nhân sự'}
      subtitle={
        loading
          ? 'Đang đọc hồ sơ…'
          : detail
          ? account.role === RoleCode.DRONE_OPERATOR
            ? 'Phi công thiết bị bay'
            : account.role_label
          : 'Chưa xác minh vai trò tài khoản'
      }
      badge={
        selectedUserDetail ? (
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] tabular-nums font-bold border ${
              account.status === 'ACTIVE'
                ? 'bg-[var(--soft)] text-[var(--good)] border-[var(--line)]'
                : account.status === 'SUSPENDED'
                ? 'bg-[var(--soft)] text-[var(--bad)] border-[var(--line)]'
                : 'bg-[var(--soft)] text-[var(--warn)] border-[var(--line)]'
            }`}
          >
            {loading
              ? 'Đang tải'
              : account.status === 'ACTIVE'
              ? 'Đang hoạt động'
              : account.status === 'SUSPENDED'
              ? 'Đã đình chỉ'
              : account.status === 'INVITED'
              ? 'Chờ kích hoạt'
              : 'Chưa có thông tin'}
          </span>
        ) : undefined
      }
      backLabel="Quay lại danh sách nhân sự"
    >
      {selectedUserDetail && (
      <div className="panel overflow-hidden flex flex-col">
        <div className="space-y-4 text-xs p-6">
          {loading&&<p role="status" className="opacity-70">Đang tải hồ sơ nhân sự…</p>}
          {current?.error&&<p role="alert" className="text-[var(--bad)]">{current.error}<button type="button" onClick={()=>setReload(n=>n+1)} className="ml-2 underline">Thử lại</button></p>}
          {detail&&<div className={`grid min-w-0 items-start gap-4 ${assignmentsAllowed ? 'grid-cols-2' : ''}`}>
          {assignmentsAllowed&&<div className="p-4 rounded-xl bg-[var(--soft)] border border-[var(--line)] space-y-3">
            <h4 className="font-bold text-xs flex items-center gap-2"><Briefcase className="w-4 h-4 text-[var(--brand)]" /><span>Dự án được phân công</span></h4>
            {detail.assignmentError&&<p role="alert" className="text-[var(--bad)]">{detail.assignmentError}<button type="button" onClick={()=>setReload(n=>n+1)} className="ml-2 underline">Thử tải lại</button></p>}
            {detail.primaryError&&<p role="alert" className="text-[var(--warn)]">{detail.primaryError}</p>}
            {detail.assignments.map(m=><div key={m.projectId} className="space-y-1"><p className="font-semibold flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />{m.projectName}{m.isPrimary&&account.role===RoleCode.PROJECT_MANAGER&&<span className="px-1.5 py-0.5 rounded bg-[var(--soft)] text-[var(--info)] text-[10px]">PM chính</span>}</p><p className="text-[11px] opacity-75">Phân công hiệu lực từ {m.validFrom} · {m.validTo===null?'Chưa có ngày kết thúc':`Đến ${m.validTo}`}</p></div>)}
            {!detail.assignmentError&&!detail.assignments.length&&<p className="opacity-70">Chưa có phân công hiệu lực</p>}
            {isSupervisor&&onLoadHistory&&<button type="button" className="underline text-[var(--brand)]" disabled={historyLoading} onClick={() => onLoadHistory(historyLoaded ? undefined : detail.membershipHistory)}>Xem lịch sử phân công</button>}
            {historyLoading&&<p role="status">Đang đọc lịch sử phân công…</p>}
            {historyError&&<p role="alert" className="text-[var(--bad)]">{historyError}</p>}
            {historyLoaded&&!history.length&&!historyError&&<p className="opacity-70">Chưa có lịch sử phân công trong phạm vi đã đọc.</p>}
            {history.map(m=><p key={m.membershipId} className="text-[11px] opacity-80">Lịch sử: {m.projectName} · {m.role==='PM'?'Chỉ huy trưởng':m.role==='OPERATOR'?'Phi công thiết bị bay':m.role==='CREW'?'Đội trưởng thi công':m.role||'Chưa có vai trò'} · {m.status==='ACTIVE'?'Hoạt động':m.status==='ENDED'?'Đã kết thúc':m.status||'Chưa có trạng thái'} · {m.validFrom||'Chưa có ngày bắt đầu'} → {m.validTo===null?'Chưa có ngày kết thúc':m.validTo||'Chưa có ngày kết thúc'}</p>)}
          </div>}
          <div className="p-4 rounded-xl bg-[var(--soft)] border border-[var(--line)] space-y-3">
            <h4 className="font-bold text-xs flex items-center gap-2"><Phone className="w-4 h-4 text-[var(--brand)]" /><span>Thông tin liên hệ</span></h4>
            <div className="grid gap-3 text-xs">
              <div>
                <span className="opacity-65 text-[11px] block">Số điện thoại di động:</span>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="font-bold tabular-nums" data-testid="staff-phone-value">{account.phone||'Chưa có thông tin'}</span>
                  {account.phone && <CopyButton value={account.phone} label="Sao chép" />}
                  {editable && !phoneEditing && (
                    <ArcButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid="staff-phone-edit-btn"
                      onClick={() => {
                        setPhoneDraft(heldPhone?.phone || account.phone || '')
                        setPhoneError('')
                        setPhoneNotice('')
                        setPhoneEditing(true)
                      }}
                    >
                      {account.phone ? 'Đổi số điện thoại' : 'Đặt số điện thoại'}
                    </ArcButton>
                  )}
                </div>
                {phoneNotice && <p role="status" className="mt-1.5 text-[11px] text-[var(--good)]">{phoneNotice}</p>}
                {editable && (phoneEditing || heldPhone) && (
                  <div data-testid="staff-phone-editor" className="mt-2.5 space-y-2 rounded-lg border border-[var(--line)] bg-[var(--soft)] p-2.5">
                    <input
                      type="tel"
                      aria-label="Số điện thoại nhân sự"
                      data-testid="staff-phone-input"
                      value={heldPhone ? heldPhone.phone : phoneDraft}
                      disabled={phoneSaving || !!heldPhone}
                      onChange={(e) => setPhoneDraft(e.target.value)}
                      placeholder="VD: 0912345678 hoặc +84912345678"
                      className="ux-input w-full h-9 px-2.5 text-xs tabular-nums"
                    />
                    <p className="text-[11px] text-[var(--muted)]">
                      Chỉ áp dụng cho tài khoản đang hoạt động (PM / Phi công / Đội thi công). Đổi số sẽ xóa trạng thái xác minh cũ (không tự xác minh OTP).
                    </p>
                    {phoneError && <p role="alert" className="text-[11px] text-[var(--bad)]">{phoneError}</p>}
                    <div className="flex flex-wrap gap-2">
                      {!heldPhone && (
                        <ArcButton type="button" variant="primary" size="sm" disabled={phoneSaving} onClick={() => void handleSaveStaffPhone(false)} data-testid="staff-phone-save-btn">
                          {phoneSaving ? 'Đang lưu...' : 'Lưu số điện thoại'}
                        </ArcButton>
                      )}
                      {heldPhone && !heldPhone.conflict && !heldPhone.rejected && (
                        <ArcButton type="button" variant="primary" size="sm" disabled={phoneSaving} onClick={() => void handleSaveStaffPhone(true)}>
                          {phoneSaving ? 'Đang đối chiếu...' : 'Thử lại đúng lệnh'}
                        </ArcButton>
                      )}
                      {heldPhone?.conflict && (
                        <ArcButton type="button" variant="secondary" size="sm" onClick={() => { acceptPhoneVersion(); setReload(n => n + 1) }}>
                          Đọc lại phiên bản mới (412)
                        </ArcButton>
                      )}
                      {heldPhone?.rejected && (
                        <ArcButton type="button" variant="secondary" size="sm" onClick={() => { reviseRejectedPhone(); setPhoneError('') }}>
                          Sửa lại số điện thoại
                        </ArcButton>
                      )}
                      {!heldPhone && (
                        <ArcButton type="button" variant="ghost" size="sm" disabled={phoneSaving} onClick={() => { setPhoneEditing(false); setPhoneError('') }}>
                          Hủy
                        </ArcButton>
                      )}
                    </div>
                  </div>
                )}
              </div>
              <div>
                <span className="opacity-65 text-[11px] block">Email:</span>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="tabular-nums break-words">{account.email||'Chưa có thông tin'}</span>
                  {account.email && <CopyButton value={account.email} label="Sao chép" />}
                </div>
              </div>
            </div>
          </div>
          </div>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] p-4 px-6">
          <span className="text-[11px] opacity-70">
            Phân quyền thao tác do máy chủ kiểm tra
          </span>
          <div className="flex items-center gap-2">
            {editable && (
              <ArcButton
                type="button"
                size="sm"
                onClick={() => {
                  const u = account
                  setSelectedUserDetail(null)
                  handleOpenEdit(u)
                }}
                className="gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Chỉnh sửa nhân sự này</span>
              </ArcButton>
            )}
            <ArcButton type="button" variant="secondary" size="sm" onClick={() => setSelectedUserDetail(null)}>
              Đóng
            </ArcButton>
          </div>
        </div>
      </div>
      )}
    </PageModalSlot>
  )
}
