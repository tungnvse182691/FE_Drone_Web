import React, { useEffect, useState } from 'react'
import { useAuthStore } from '../../../store/authStore'
import { readPersonnelDetail, type PersonnelDetailRead } from '../../../api/services/personnelDetailRead'
import {
  X,
  Briefcase,
  MapPin,
  Phone,
  ShieldCheck,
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
  const {authEpoch,user}=useAuthStore()
  const scope=`${authEpoch}:${user?.id}:${selectedUserDetail?.id}`
  const [read,setRead]=useState<{scope:string;value?:PersonnelDetailRead;error?:string}|null>(null)
  const [reload,setReload]=useState(0)
  useEffect(()=>{
    let active=true;setRead(null)
    if(!selectedUserDetail)return
    if(!isSupervisor){setRead({scope,error:'Chỉ Giám sát được đọc hồ sơ tài khoản.'});return}
    readPersonnelDetail(selectedUserDetail.id).then(value=>{if(active)setRead({scope,value})}).catch(()=>{if(active)setRead({scope,error:'Không tải được chi tiết tài khoản. Vui lòng thử lại.'})})
    return()=>{active=false}
  },[scope,isSupervisor,reload])
  if (!selectedUserDetail) return null
  const current=read?.scope===scope?read:null,detail=current?.value,loading=!current
  const account=detail?.account||selectedUserDetail
  const assignmentsAllowed=[RoleCode.PROJECT_MANAGER,RoleCode.DRONE_OPERATOR,RoleCode.REPAIR_CREW].includes(account.role)
  const editable=!!detail&&!current?.error&&isSupervisor&&account.status==='ACTIVE'&&assignmentsAllowed


  return (
    <div className="fixed inset-0 z-50 bg-[#151C27]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="personnel-detail-title" className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-brand-border bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-brand-border bg-[#FEE9D5] p-5 text-[#241D19]">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className={`w-12 h-12 shrink-0 rounded-full font-bold flex items-center justify-center text-sm text-white ${
                account.status === 'SUSPENDED'
                  ? 'bg-slate-600'
                  : account.role === RoleCode.SUPERVISOR
                  ? 'bg-[#A94109]'
                  : account.role === RoleCode.PROJECT_MANAGER
                  ? 'bg-[#8C441D]'
                  : 'bg-emerald-600'
              }`}
            >
              {account.full_name.substring(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 id="personnel-detail-title" className="break-words text-base font-bold leading-tight font-headline">
                  {account.full_name}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                    account.status === 'ACTIVE'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : account.status === 'SUSPENDED'
                      ? 'bg-rose-50 text-rose-800 border border-rose-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {loading ? 'Đang tải' : account.status==='ACTIVE'?'Đang hoạt động':account.status==='SUSPENDED'?'Đã đình chỉ':account.status==='INVITED'?'Chờ kích hoạt':'Chưa có thông tin trạng thái'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#645B55]">
                {loading ? 'Đang đọc hồ sơ…' : detail ? account.role===RoleCode.DRONE_OPERATOR?'Phi công thiết bị bay':account.role_label : 'Chưa xác minh vai trò tài khoản'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Đóng hồ sơ nhân sự"
            onClick={() => setSelectedUserDetail(null)}
            className="shrink-0 rounded-lg p-1.5 text-[#645B55] hover:bg-white/60 focus-visible:outline focus-visible:outline-[#A94109]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 space-y-4 overflow-y-auto p-4 text-xs sm:p-6">
          {loading&&<p role="status" className="text-slate-500">Đang tải hồ sơ nhân sự…</p>}
          {current?.error&&<p role="alert" className="text-rose-700">{current.error}<button type="button" onClick={()=>setReload(n=>n+1)} className="ml-2 underline">Thử lại</button></p>}
          {detail&&<div className={`grid min-w-0 items-start gap-4 ${assignmentsAllowed ? 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]' : ''}`}>
          {assignmentsAllowed&&<div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2"><Briefcase className="w-4 h-4 text-brand-gold" /><span>Dự án được phân công</span></h4>
            {detail.assignmentError&&<p role="alert" className="text-rose-700">{detail.assignmentError}<button type="button" onClick={()=>setReload(n=>n+1)} className="ml-2 underline">Thử tải lại</button></p>}
            {detail.primaryError&&<p role="alert" className="text-amber-800">{detail.primaryError}</p>}
            {detail.assignments.map(m=><div key={m.projectId} className="space-y-1"><p className="font-semibold text-slate-900 flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-brand-gold shrink-0" />{m.projectName}{m.isPrimary&&account.role===RoleCode.PROJECT_MANAGER&&<span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px]">PM chính</span>}</p><p className="text-[11px] text-slate-500">Phân công hiệu lực từ {m.validFrom} · {m.validTo===null?'Chưa có ngày kết thúc':`Đến ${m.validTo}`}</p></div>)}
            {!detail.assignmentError&&!detail.assignments.length&&<p className="text-slate-500">Chưa có phân công hiệu lực</p>}
            {isSupervisor&&onLoadHistory&&<button type="button" className="underline text-slate-600" disabled={historyLoading} onClick={() => onLoadHistory(historyLoaded ? undefined : detail.membershipHistory)}>Xem lịch sử phân công</button>}
            {historyLoading&&<p role="status">Đang đọc lịch sử phân công…</p>}
            {historyError&&<p role="alert" className="text-rose-700">{historyError}</p>}
            {historyLoaded&&!history.length&&!historyError&&<p className="text-slate-500">Chưa có lịch sử phân công trong phạm vi đã đọc.</p>}
            {history.map(m=><p key={m.membershipId} className="text-[11px] text-slate-600">Lịch sử: {m.projectName} · {m.role==='PM'?'Chỉ huy trưởng':m.role==='OPERATOR'?'Phi công thiết bị bay':m.role==='CREW'?'Đội trưởng thi công':m.role||'Chưa có vai trò'} · {m.status==='ACTIVE'?'Hoạt động':m.status==='ENDED'?'Đã kết thúc':m.status||'Chưa có trạng thái'} · {m.validFrom||'Chưa có ngày bắt đầu'} → {m.validTo===null?'Chưa có ngày kết thúc':m.validTo||'Chưa có ngày kết thúc'}</p>)}
          </div>}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-900 text-xs flex items-center gap-2"><Phone className="w-4 h-4 text-brand-gold" /><span>Thông tin liên hệ</span></h4>
            <div className="grid gap-3 text-xs">
              <div><span className="text-slate-500 text-[11px] block">Số điện thoại di động:</span><span className="font-bold text-slate-800 font-mono">{account.phone||'Chưa có thông tin'}</span></div>
              <div><span className="text-slate-500 text-[11px] block">Email:</span><span className="font-mono text-slate-800 break-words">{account.email||'Chưa có thông tin'}</span></div>
            </div>
          </div>
          </div>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-brand-border bg-[#FFFBF7] p-4">
          <span className="text-[11px] text-slate-500">
            Phân quyền thao tác do máy chủ kiểm tra
          </span>
          <div className="flex items-center gap-2">
            {editable && (
              <button
                type="button"
                onClick={() => {
                  const u = account
                  setSelectedUserDetail(null)
                  handleOpenEdit(u)
                }}
                className="px-4 py-2 bg-brand-gold hover:bg-brand-goldMuted text-white rounded-lg font-bold text-xs shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Chỉnh sửa nhân sự này</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedUserDetail(null)}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg font-semibold text-xs transition cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
