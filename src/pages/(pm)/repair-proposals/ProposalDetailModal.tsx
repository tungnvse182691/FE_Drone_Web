import { proposalModeLabel, proposalResultLabel, proposalStateLabel, proposalStatusLabel } from './proposalLabels'
import React,{useState,useEffect,useRef} from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { ProposalWorkPackage } from './types'
import {repairWorkflowService,type RepairItem} from '../../../api/services/repairWorkflowService'
import {useAuthStore} from '../../../store/authStore'
import {useNavigate} from 'react-router-dom'
import {exportError} from '../../../api/services/projectExportService'
import {RepairItemActions} from './RepairItemActions'
import {NotificationSupervisorPanel} from './NotificationSupervisorPanel'
import {RepairSubmissionDetails} from './RepairSubmissionDetails'
import {useToastStore} from '../../../store/toastStore'

export interface ProposalDetailModalProps {
  selectedPackageForDetail: ProposalWorkPackage | null
  setSelectedPackageForDetail: React.Dispatch<React.SetStateAction<ProposalWorkPackage | null>>
  isSupervisor: boolean
  isPM: boolean
  handleQuickApprove: (id: string, code: string) => void
  handleSubmitDraftPackage: (id: string, code: string) => void
}

type DetailRead = { item?: RepairItem; error?: string }

const STATE_BADGE = (state: string) =>
  state === 'Confirmed' || state === 'ReadyToAssign' ? 'bg-emerald-100 text-emerald-800'
  : state === 'AwaitingApproval' ? 'bg-amber-100 text-amber-800'
  : ['Assigned', 'InProgress', 'Submitted', 'Reviewed'].includes(state) ? 'bg-blue-100 text-blue-800'
  : 'bg-slate-200 text-slate-700'

export const ProposalDetailModal: React.FC<ProposalDetailModalProps> = ({
  selectedPackageForDetail,
  setSelectedPackageForDetail,
  isSupervisor,
  isPM,
}) => {
  const auth=useAuthStore(),toast=useToastStore(),navigate=useNavigate(),scope=`${auth.authEpoch}:${selectedPackageForDetail?.route_id}:${selectedPackageForDetail?.id}`,latest=useRef(scope);latest.current=scope
  const [read,setRead]=useState<{scope:string;items:RepairItem[]}|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),[itemId,setItemId]=useState(''),[submissionItemId,setSubmissionItemId]=useState(''),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0)
  const [details,setDetails]=useState<{scope:string;rows:Record<string,DetailRead>}>({scope:'',rows:{}})
  useEffect(()=>{const c=new AbortController();setRead(null);setError('');setMessage('');setItemId('');setSubmissionItemId('');setReason('');if(selectedPackageForDetail)repairWorkflowService.items(selectedPackageForDetail.route_id,selectedPackageForDetail.id,c.signal).then(items=>{if(!c.signal.aborted)setRead({scope,items})}).catch(e=>{if(!c.signal.aborted)setError(exportError(e))});return()=>c.abort()},[scope,reload])
  const items=read?.scope===scope?read.items:[]
  // GET chi tiết từng hạng mục: nguồn chuẩn của phương án (repairPlan) và checklist (checklistVersion). Lỗi tải hiển thị riêng từng hạng mục.
  useEffect(()=>{
    const c=new AbortController()
    if(!selectedPackageForDetail||!read||read.scope!==scope){setDetails({scope,rows:{}});return}
    setDetails({scope,rows:{}})
    for(const it of read.items)repairWorkflowService.detail(selectedPackageForDetail.route_id,selectedPackageForDetail.id,it.id,c.signal)
      .then(d=>{if(!c.signal.aborted)setDetails(o=>o.scope===scope?{scope,rows:{...o.rows,[it.id]:{item:d}}}:o)})
      .catch(e=>{if(!c.signal.aborted)setDetails(o=>o.scope===scope?{scope,rows:{...o.rows,[it.id]:{error:exportError(e)}}}:o)})
    return()=>c.abort()
  },[read])
  const detailOf=(id:string):DetailRead|undefined=>details.scope===scope?details.rows[id]:undefined
  if (!selectedPackageForDetail) return null

  const { route_id: projectId, id: packageId } = selectedPackageForDetail
  const pendingApprovals = new Map<string, NonNullable<ReturnType<typeof repairWorkflowService.pending>>>()
  const approvalErrors = new Map<string, string>()
  const normalItems = isSupervisor ? items.filter(item => item.mode === 'Normal') : []
  for (const item of normalItems) {
    try {
      const pending = repairWorkflowService.pending(projectId, packageId, item.id, 'approve')
      if (pending) pendingApprovals.set(item.id, pending)
    } catch (error) {
      approvalErrors.set(item.id, exportError(error))
    }
  }
  const newApprovalItems = normalItems.filter(item =>
    item.state === 'AwaitingApproval' && !pendingApprovals.has(item.id) && !approvalErrors.has(item.id))
  const selectedApproval = newApprovalItems.find(item => item.id === itemId)
  const approve = async (approvalItem: RepairItem) => {
    if (!isSupervisor || busy || approvalErrors.has(approvalItem.id)) return
    const pending = pendingApprovals.get(approvalItem.id)
    if (!pending && (approvalItem.state !== 'AwaitingApproval' || !reason.trim())) return
    setBusy(true)
    setError('')
    try {
      const confirmed = await repairWorkflowService.decide(projectId, packageId, approvalItem.id, 'approve', pending?.body.reason ?? reason)
      if (latest.current !== scope) return
      setRead(current => current?.scope === scope
        ? { scope, items: current.items.map(item => item.id === confirmed.id ? confirmed : item) }
        : current)
      setItemId('')
      setReason('')
      const ok = 'Đã phê duyệt hạng mục sửa chữa.'
      setMessage(ok)
      toast.show('success', ok, 'amber')
      window.dispatchEvent(new Event('repair-workflow-refresh'))
    } catch (error) {
      if (latest.current !== scope) return
      let message = exportError(error)
      try {
        if (repairWorkflowService.pending(projectId, packageId, approvalItem.id, 'approve')?.received) {
          message = `Lệnh phê duyệt đã gửi nhưng chưa đọc lại được kết quả từ máy chủ (${message}). Hãy chọn “Đối chiếu quyết định đã gửi” ở hạng mục.`
        }
      } catch { /* Lỗi đọc yêu cầu đã lưu được hiển thị tại hạng mục. */ }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  // Phương án chung của gói: lấy từ GET chi tiết hạng mục; không khẳng định "API thiếu" khi chưa đọc xong hoặc đang lỗi.
  const detailRows=items.map(i=>detailOf(i.id))
  const planLoading=items.length>0&&detailRows.some(d=>!d)
  const planErrors=detailRows.filter((d):d is DetailRead=>!!d&&!!d.error).map(d=>d.error as string)
  const plans=[...new Set(detailRows.map(d=>d?.item?.repairPlan?.trim()).filter((p):p is string=>!!p))]
  const decided=items.filter(i=>i.state==='Confirmed'||i.mode==='Normal'&&['ReadyToAssign','Assigned','InProgress','Submitted','Reviewed'].includes(i.state)).length
  const dispatchTo=(id:string)=>{navigate(`/pm/repair-batches/assign?${new URLSearchParams({projectId:selectedPackageForDetail.route_id,packageId:selectedPackageForDetail.id,itemId:id})}`)}

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div role="dialog" aria-modal="true" aria-labelledby="repair-package-detail-title" className="flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-brand-border bg-white shadow-2xl">
        {error&&<p role="alert" className="p-3 text-xs text-rose-700">{error}</p>}{message&&<p role="status" className="p-3 text-xs text-emerald-800">{message}</p>}
        {/* Header chi tiết */}
        <div className="p-5 bg-slate-50 border-b border-slate-200 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                {selectedPackageForDetail.code && <span className="font-mono text-xs text-slate-700">{selectedPackageForDetail.code}</span>}
                <span
                  className={`font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    selectedPackageForDetail.status === 'SUBMITTED'
                      ? 'bg-amber-100 text-amber-800'
                      : selectedPackageForDetail.status === 'DECIDED'
                      ? 'bg-emerald-100 text-emerald-800'
                      : selectedPackageForDetail.status === 'DISPATCHED'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {items.length?[...new Set(items.map(i=>`${proposalModeLabel(i.mode)}: ${proposalStateLabel(i.state)}`))].join(' · '):proposalStatusLabel(selectedPackageForDetail.status_label)}
                </span>
              </div>
              <h3 id="repair-package-detail-title" className="text-base font-bold text-brand-dark mt-1">
                {selectedPackageForDetail.title}
              </h3>
              <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5 flex-wrap">
                <span>Dự án: <strong className="text-slate-700">{selectedPackageForDetail.route_name}</strong></span>
                <span>•</span>
                <span>Phạm vi: <strong className="text-slate-700 font-mono">{selectedPackageForDetail.chainage_display}</strong></span>
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Đóng chi tiết gói sửa chữa"
            onClick={() => setSelectedPackageForDetail(null)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <Icon name="close" className="text-xl" />
          </button>
        </div>

        <div className="min-h-0 overflow-y-auto p-4 text-xs sm:p-5">
          <div className="min-w-0 space-y-4">
          <section aria-label="Hồ sơ và hạng mục sửa chữa" className="min-w-0 space-y-4">
          <div className={`grid grid-cols-1 gap-3 ${selectedPackageForDetail.date_range ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium block">Số lượng khiếm khuyết</span>
              <span className="text-lg font-bold text-slate-900 mt-0.5 block">
                {selectedPackageForDetail.defect_count} khiếm khuyết
              </span>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[11px] text-slate-500 font-medium block">Số lượng hạng mục</span>
              <span className="text-lg font-bold text-slate-900 mt-0.5 block">{items.length} hạng mục</span>
            </div>
            {selectedPackageForDetail.date_range && <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200">
              <span className="text-[11px] text-amber-900 font-medium block">Hạn kế hoạch</span>
              {/* Contract chỉ có plannedDueAt; không có số ngày thi công nên không hiển thị mục đó. */}
              <span className="text-lg font-mono font-black text-[#8F7212] mt-0.5 block">
                {selectedPackageForDetail.date_range}
              </span>
            </div>}
          </div>

          {/* Phương án kỹ thuật sửa chữa (PM nhập) — đọc từ GET chi tiết hạng mục */}
          <div className="p-4 bg-amber-50/50 rounded-xl border border-amber-200/80 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                <Icon name="build" className="text-sm text-brand-gold" />
                <span>Phương án kỹ thuật sửa chữa (PM đề xuất):</span>
              </span>
            </div>
            {planLoading && !plans.length && <p className="text-slate-500 text-xs">Đang đọc phương án từ chi tiết hạng mục…</p>}
            {plans.map((p,i)=><p key={i} className="text-slate-800 text-xs leading-relaxed font-medium whitespace-pre-wrap">{p}</p>)}
            {!planLoading && !plans.length && !planErrors.length && items.length>0 && <p className="text-slate-600 text-xs">Chi tiết hạng mục đã đọc nhưng không có nội dung phương án.</p>}
            {planErrors.length>0 && <p role="alert" className="text-rose-700 text-xs">Không đọc được chi tiết hạng mục ({planErrors.length}/{items.length}): {[...new Set(planErrors)].join(' · ')}</p>}
          </div>

          {/* Danh sách RepairItems chi tiết */}
          <div>
            <div className="flex items-start justify-between gap-2 flex-wrap mb-2">
              <h4 className="font-bold text-sm text-brand-dark">
                Danh sách hạng mục sửa chữa ({items.length})
              </h4>
              <span className="text-[11px] text-slate-500 font-medium">
                Đã phê duyệt: {decided}/{items.length} hạng mục
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 overflow-hidden divide-y divide-slate-100">
              {items.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">
                  Chưa có hạng mục sửa chữa chi tiết nào trong gói này.
                </div>
              ) : items.map((item,i) => {
                const d=detailOf(item.id)
                const pending = pendingApprovals.get(item.id)
                const approvalError = approvalErrors.get(item.id)
                return (
                  <div key={item.id} className="space-y-2 p-3 transition-colors hover:bg-slate-50/80 sm:p-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono font-bold text-slate-900">Hạng mục {i+1}</span>
                      <span className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold ${STATE_BADGE(item.state)}`}>{proposalModeLabel(item.mode)}: {proposalStateLabel(item.state)}</span>
                        <button type="button" onClick={()=>setSubmissionItemId(submissionItemId===item.id?'':item.id)} className="rg-btn text-xs font-semibold text-slate-700">{submissionItemId===item.id?'Ẩn hồ sơ kết quả':'Xem hồ sơ kết quả'}</button>
                        {isPM&&item.mode==='Normal'&&item.state==='ReadyToAssign'&&<button type="button" onClick={()=>dispatchTo(item.id)} className="rg-btn text-xs font-semibold text-[#8C6D1F]"><Icon name="local_shipping" size={13} className="mr-1 inline"/>Giao việc</button>}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-slate-600 md:grid-cols-2">
                      <div><span className="text-slate-500">Phạm vi: </span><span className="font-mono">{selectedPackageForDetail.chainage_display}</span></div>
                      <div><span className="text-slate-500">Danh sách kiểm tra: </span>{!d?<span>Đang đọc chi tiết…</span>:d.error?<span className="text-rose-700">Không đọc được chi tiết hạng mục</span>:<strong className="text-slate-800">{d.item?.checklistVersion||'Chưa có'}</strong>}</div>
                      <div className="md:col-span-2"><span className="text-slate-500">Phương án: </span>{!d?<span>Đang đọc chi tiết…</span>:d.error?<span role="alert" className="text-rose-700">{d.error}</span>:<span className="text-slate-800 whitespace-pre-wrap">{d.item?.repairPlan?.trim()||'Chi tiết hạng mục không có nội dung phương án.'}</span>}</div>
                      {isSupervisor && item.mode === 'Normal' && item.state !== 'AwaitingApproval' && <div data-testid="approval-readonly">
                        <span className="text-slate-500">Kết quả: </span><strong className="text-slate-800">{proposalResultLabel(d?.item?.result || item.result)}</strong>
                        {item.effectiveDecisionId && ' · Đã có quyết định hiệu lực'}
                      </div>}
                    </div>
                    {approvalError && <p role="alert" className="text-xs text-rose-700">{approvalError}</p>}
                    {pending && <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                      <p className="whitespace-pre-wrap text-xs text-slate-600">Căn cứ phê duyệt: {pending.body.reason}</p>
                      <button type="button" disabled={busy} onClick={() => void approve(item)} className="rg-btn text-emerald-800">Đối chiếu quyết định đã gửi</button>
                    </div>}
                    {submissionItemId===item.id && <RepairSubmissionDetails projectId={selectedPackageForDetail.route_id} packageId={selectedPackageForDetail.id} item={item} />}
                  </div>
                )
              })}
            </div>
          </div>

          </section>
          <aside aria-label="Xử lý hồ sơ" className="min-w-0 space-y-4">
          {newApprovalItems.length > 0 && (
            <div className="rg-subcard space-y-2 text-xs">
              <h4 className="font-bold text-sm text-brand-dark flex items-center gap-1.5"><Icon name="fact_check" size={16} className="text-emerald-700"/>Phê duyệt hạng mục thông thường</h4>
              <label className="block">Hạng mục thông thường cần duyệt
                <select aria-label="Hạng mục thông thường cần phê duyệt" value={selectedApproval?.id ?? ''} disabled={busy}
                  onChange={event => { setItemId(event.target.value); setReason('') }} className="rg-field block w-full">
                  <option value="">Chọn hạng mục từ hồ sơ</option>
                  {newApprovalItems.map(item => <option key={item.id} value={item.id}>
                    Hạng mục {items.indexOf(item) + 1} · {proposalStateLabel(item.state)}
                  </option>)}
                </select>
              </label>
              <textarea aria-label="Lý do phê duyệt hạng mục thông thường" placeholder="Nhập căn cứ phê duyệt"
                value={reason} disabled={busy} onChange={event => setReason(event.target.value)}
                maxLength={2000} className="rg-field block w-full" />
              <button type="button" disabled={busy || !selectedApproval || !reason.trim()}
                onClick={() => selectedApproval && void approve(selectedApproval)} className="rg-btn text-emerald-800">
                {busy ? 'Đang gửi…' : 'Phê duyệt hạng mục thông thường'}
              </button>
              <p data-testid="sup-reject-limit" className="rg-hint">Hiện hồ sơ đang chờ Giám sát phê duyệt. Chức năng yêu cầu sửa hoặc từ chối chưa khả dụng cho trạng thái này.</p>
            </div>
          )}
          {isPM && <NotificationSupervisorPanel key={scope} projectId={selectedPackageForDetail.route_id} packageId={selectedPackageForDetail.id} items={items} />}
          {items.some(i=>i.mode==='FastTrack') && (
            <div className="flex flex-wrap gap-2">
              {items.filter(i=>i.mode==='FastTrack').map((item)=><button key={item.id} type="button" onClick={()=>navigate(`${isSupervisor?'/sup':'/pm'}/fast-track?${new URLSearchParams({projectId:selectedPackageForDetail.route_id,defectId:selectedPackageForDetail.defect_id||'',itemId:item.id,open:'prepare'})}`)} className="rg-btn text-xs font-semibold text-[#8C6D1F]">{isPM?'Điều phối xử lý nhanh có điều kiện':'Đọc độ phủ & điều phối xử lý nhanh'} · Hạng mục {items.findIndex(row => row.id === item.id) + 1}</button>)}
            </div>
          )}
          <RepairItemActions projectId={selectedPackageForDetail.route_id} packageId={selectedPackageForDetail.id} items={items} isPM={isPM} isSupervisor={isSupervisor} onDone={()=>setReload(n=>n+1)} />
          </aside>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 flex-wrap">
          <div className="text-xs text-slate-500">
            Người lập: <strong className="text-slate-800">{selectedPackageForDetail.created_by_name}</strong> •{' '}
            {selectedPackageForDetail.created_at}
          </div>
          <button
            onClick={() => setSelectedPackageForDetail(null)}
            type="button"
            className="px-4 py-2 bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}
