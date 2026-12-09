import { fastTrackCrewName } from './defectPresentation'
import { fieldTimeInput, parseFieldDueAt } from '../../../utils/fieldDueAt'
import React, { useState, useEffect } from 'react'
import { fastTrackService, type RepairPolicyView } from '../../../api/services/fastTrackService'
import { fastTrackFormSources, type FastTrackDispatchSource } from '../../../api/services/fastTrackFormSources'
import { FIELD_MEASUREMENT_TYPES, isFieldMeasurementCode, measurementTypeLabel } from '../../../api/services/fieldMeasurementTypes'
import { exportError } from '../../../api/services/projectExportService'
import { fastTrackStorage, fastTrackPending } from '../../../api/services/fastTrackJournal'
import { CircleAlert, CircleCheck, Send, X } from 'lucide-react'
import { DefectItem, CrewTeam, PolicyThresholdConfig, FastTrackTaskInput } from './types'

export interface FastTrackDispatchModalProps {
  projectId: string
  actionError: string
  isOpen: boolean
  onClose: () => void
  selectedDefectIds: string[]
  selectedItems: DefectItem[]
  selectedDispatchCrew: string
  setSelectedDispatchCrew: (crew: string) => void
  crewTeams: CrewTeam[]
  dispatchNotes: string
  setDispatchNotes: (notes: string) => void
  handleExecuteDispatch: (task:FastTrackTaskInput) => Promise<string | undefined>
  currentPolicy?: PolicyThresholdConfig | null
}

export const FastTrackDispatchModal: React.FC<FastTrackDispatchModalProps> = ({
  projectId, actionError,
  isOpen,
  onClose,
  selectedDefectIds,
  selectedItems,
  selectedDispatchCrew,
  setSelectedDispatchCrew,
  crewTeams: projectCrewTeams,
  dispatchNotes,
  setDispatchNotes,
  handleExecuteDispatch
}) => {
  const overlayRef = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const overlay = overlayRef.current
    const toasts = document.querySelector('.rg-system-toasts')
    if (!isOpen || !overlay || !toasts) return

    const reserveToastSpace = () => {
      const toast = toasts.getBoundingClientRect()
      const inset = toast.height > 0 ? Math.ceil(window.innerHeight - toast.top) : 0
      overlay.style.setProperty('--dispatch-toast-inset', `${inset}px`)
    }

    const observer = new ResizeObserver(reserveToastSpace)
    observer.observe(toasts)
    window.addEventListener('resize', reserveToastSpace)
    reserveToastSpace()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', reserveToastSpace)
    }
  }, [isOpen])

  const deadlineRef = React.useRef<HTMLInputElement>(null)
  const [deadlineError, setDeadlineError] = useState('')
  useEffect(() => {
    if (deadlineError) deadlineRef.current?.focus()
  }, [deadlineError])
  const [task,setTask]=useState<FastTrackTaskInput>(()=>JSON.parse(localStorage.getItem(fastTrackStorage(projectId,'task-form')) || 'null') || {sourceKind:'',surveyId:null,segmentSetId:null,layoutRevisionId:null,slabId:null,mapPublicationId:null,crsProfileRevisionId:null,requiredMeasurementType:0,measurementScope:'',dueAt:'',policyRevisionId:''})
  const update=(key:keyof FastTrackTaskInput,value:string|number|null)=>setTask(previous=>{const next={...previous,[key]:value};localStorage.setItem(fastTrackStorage(projectId,'task-form'),JSON.stringify(next));return next})
  const selectedKey=selectedItems.map(r=>r.id).join(':')
  useEffect(() => { setDeadlineError('') }, [isOpen, projectId, selectedKey])
  useEffect(()=>{
    if(!isOpen || selectedItems.length!==1)return
    const item=selectedItems[0]
    const held=item.itemId ? fastTrackPending(projectId,`assign:${item.itemId}`) : null
    const body=held?.body as any
    if(body?.task){const {defectId,defectVersion,routeVersionId,purpose,assignedToUserId,instructions,...pins}=body.task;const description=typeof instructions==='string' && instructions.startsWith(body.reason+'\n') ? instructions.slice(body.reason.length+1) : pins.measurementScope;setTask({...pins,measurementScope:description,policyRevisionId:body.policyRevisionId});setSelectedDispatchCrew(assignedToUserId);setDispatchNotes(body.reason)}
  },[isOpen,projectId,selectedKey])
  // Nghĩa vụ nhận chuyển: Crew + chính sách thuộc dự án gốc (BE kiểm Crew theo dự án nguồn).
  const originProjectId=selectedItems.length===1 ? selectedItems[0].originProjectId : undefined
  const sourceProject=originProjectId || projectId
  const [originCrews,setOriginCrews]=useState<CrewTeam[]|null>(null),[originCrewError,setOriginCrewError]=useState('')
  useEffect(()=>{
    setOriginCrews(null);setOriginCrewError('')
    if(!isOpen || !originProjectId)return
    let active=true
    fastTrackService.getCrews(originProjectId).then(rows=>{if(active)setOriginCrews(rows)}).catch(e=>{if(active){setOriginCrews([]);setOriginCrewError(`Chưa đọc được đội hiện trường của dự án gốc (HTTP ${e?.response?.status||'mạng'}). Chỉ đội hiện trường còn quyền ở dự án gốc mới được giao.`)}})
    return()=>{active=false}
  },[isOpen,originProjectId])
  const crewTeams=originProjectId ? (originCrews||[]) : projectCrewTeams
  const [derivedNote,setDerivedNote]=useState('')
  const [sources,setSources]=useState<FastTrackDispatchSource[]>([]),[policies,setPolicies]=useState<RepairPolicyView[]>([])
  const [sourceError,setSourceError]=useState(''),[loading,setLoading]=useState(false)
  const [policyWarning,setPolicyWarning]=useState('')
  const [submitting,setSubmitting]=useState(false)
  useEffect(()=>{
    let active=true
    if(!isOpen || !selectedItems.length || (selectedItems.length === 1 && selectedItems[0].itemId &&
      fastTrackPending(projectId,`assign:${selectedItems[0].itemId}`)?.receipt))return
    setLoading(true);setSourceError('');setPolicyWarning('');setSources([]);setPolicies([]);setDerivedNote('')
    const first=selectedItems[0]
    // Nguồn = nhiệm vụ FIELD đã xác thực (nếu có) + nguồn dựng theo hợp đồng assign của BE (Report/Survey), không cần nhiệm vụ FIELD giả.
    const taskRows=originProjectId ? Promise.resolve([] as FastTrackDispatchSource[]) : fastTrackFormSources.listForDispatch(projectId, selectedItems.map(i => ({
      projectId, defectId: i.defectId || i.id, obligationId: i.obligationId,
    })))
    const derived=selectedItems.length===1 ? fastTrackFormSources.derive({projectId,defectId:first.defectId || first.id,packageId:first.packageId,itemId:first.itemId,obligationId:first.obligationId,originProjectId:first.originProjectId}) : Promise.resolve({sources:[] as FastTrackDispatchSource[],issues:[] as string[]})
    Promise.all([Promise.all([taskRows,derived]).then(([t,d])=>{if(active)setDerivedNote(d.issues.join(' · '));return [...t,...d.sources]}),fastTrackService.getPolicies(sourceProject,message=>{if(active)setPolicyWarning(message)})]).then(([rows,p])=>{
      if(!active)return
      setSources(rows);setPolicies(p.filter(r=>r.state==='PUBLISHED' && r.revision!=null && selectedItems.every(i=>i.defectTypeCode===r.defectTypeCode && !!i.checklistVersion && i.checklistVersion===r.checklistVersion)))
      const held=selectedItems.length===1 && selectedItems[0].itemId ? fastTrackPending(projectId,`assign:${selectedItems[0].itemId}`) : null
      if(held){const body=held.body as any;const matches=rows.filter(r=>Object.entries(r.pins).every(([key,v])=>body.task?.[key]===v));if(matches.length===1)setTask(previous=>({...previous,sourceTaskId:matches[0].id}))}
    }).catch(e=>{if(active)setSourceError(exportError(e))}).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[isOpen,projectId,selectedKey])
  const applicableSources=sources
  const source=applicableSources.find(s=>s.id===task.sourceTaskId)
  const chooseSource=(id:string)=>{
    const row=sources.find(r=>r.id===id)
    if (row?.frameError) return
    setTask(previous=>{const next={...previous,sourceTaskId:row?.id || '',sourceKind:row?.pins.sourceKind || '',surveyId:row?.pins.surveyId ?? null,segmentSetId:row?.pins.segmentSetId ?? null,layoutRevisionId:row?.pins.layoutRevisionId ?? null,slabId:row?.pins.slabId ?? null,mapPublicationId:row?.pins.mapPublicationId ?? null,crsProfileRevisionId:row?.pins.crsProfileRevisionId ?? null,requiredMeasurementType:row?.derived ? (isFieldMeasurementCode(previous.requiredMeasurementType) ? previous.requiredMeasurementType : 0) : (row?.requiredMeasurementType || 0)};localStorage.setItem(fastTrackStorage(projectId,'task-form'),JSON.stringify(next));return next})
  }
  const pending=selectedItems.length===1 && selectedItems[0].itemId ? fastTrackPending(projectId,`assign:${selectedItems[0].itemId}`) : null
  const mixed=selectedItems.some(i=>i.defectId!==selectedItems[0]?.defectId)
  const instructionLength=[dispatchNotes,task.measurementScope].filter(t=>t.length>0).join('\n').trim().length
  const due = parseFieldDueAt(task.dueAt)
  const validDate = Number.isFinite(due)
  const pastDue = !pending && validDate && due <= Date.now()
  const pastDueMessage = 'Hạn hoàn thành phải lớn hơn thời điểm hiện tại (UTC+07:00).'
  const dueError = deadlineError || (pastDue ? pastDueMessage : !pending && task.dueAt && !validDate
    ? 'Hạn hoàn thành phải là thời điểm hợp lệ.' : '')
  const scopeError = !pending && instructionLength > 1000
    ? 'Tổng phạm vi và chỉ dẫn vượt 1.000 ký tự.'
    : ''
  const validSource=!!source && !source.frameError && Object.entries(source.pins).every(([key,v])=>(task as any)[key]===v) && (source.derived ? isFieldMeasurementCode(task.requiredMeasurementType) : source.requiredMeasurementType===task.requiredMeasurementType)
  const missingChecklist=selectedItems.some(i=>!i.checklistVersion)
  const formError=!selectedItems.length ? 'Chọn hạng mục cần giao việc trước khi lập lệnh.' : mixed ? 'Mỗi lệnh sử dụng một hồ sơ nguồn. Chọn các hạng mục cùng một khiếm khuyết.' : !loading && !sources.length ? `Chưa dựng/đọc được hồ sơ nguồn để giao việc.${derivedNote ? ' Lý do: '+derivedNote : ''}` : missingChecklist ? 'Chưa đọc được checklist phương án của hạng mục. Chưa thể chọn chính sách để giao lệnh mới.' : !loading && !policies.length ? 'Chưa có chính sách đang hiệu lực khớp loại lỗi và danh sách kiểm tra của phương án.' : ''
  if (!isOpen) return null

  const hasViolation = selectedItems.some((item) => !item.canAssign)

  return (
    <div ref={overlayRef} className="fixed inset-0 z-50 flex items-center justify-center p-4 pb-[calc(1rem+max(env(safe-area-inset-bottom),var(--dispatch-toast-inset,0px)))] xl:pb-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-[var(--surface-raised)] text-[var(--foreground)] rounded-2xl max-w-lg w-full max-h-full overflow-y-auto p-6 shadow-2xl border border-[var(--border)] space-y-5 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-brand-gold">
              <Send aria-hidden size={18} className="text-[#C9A227]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--foreground)]">Phát Lệnh Xử Lý Nhanh Hiện Trường</h3>
              <span className="text-[10px] text-[var(--text-secondary)]">Chỉ huy trưởng (PM) điều phối nhân sự thi công</span>
            </div>
          </div>
          <button
            type="button" aria-label="Đóng" disabled={submitting}
            onClick={onClose}
            className="text-slate-400 hover:text-[var(--foreground)] cursor-pointer p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X aria-hidden size={18} />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          {/* Thông tin tóm tắt */}
          <div className="bg-[var(--surface-subtle)] p-3 rounded-xl border border-[var(--border)] space-y-1">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Số lượng hạng mục:</span>
              <strong className="text-[var(--foreground)]">{selectedDefectIds.length} vị trí</strong>
            </div>
          </div>

          {/* Cảnh báo vi phạm */}
          {hasViolation || !selectedItems.length ? (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-700 dark:text-rose-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold">
                <CircleAlert aria-hidden size={16} className="text-rose-600" />
                <span>Không thể phát lệnh: Có khiếm khuyết chưa có hạng mục sẵn sàng giao việc!</span>
              </div>
              <p className="text-[11px] text-rose-700">
                Cần hạng mục xử lý nhanh ở trạng thái Sẵn sàng giao. Phương thức xử lý được giữ theo hồ sơ.
              </p>
            </div>
          ) : (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2">
              <CircleCheck aria-hidden size={16} className="text-emerald-600" />
              <span className="font-semibold">Tất cả {selectedDefectIds.length} vị trí có thể đề nghị giao việc có điều kiện. Chưa cho phép thi công!</span>
            </div>
          )}

          {/* Chọn đội thi công */}
          <div className="space-y-1.5">
            <label className="font-bold text-[var(--foreground)]">Phân công nhân sự / tổ đội phụ trách *</label>
            <select
              required aria-label="Đội hiện trường nhận việc"
              disabled={!!pending}
              value={selectedDispatchCrew}
              onChange={(e) => setSelectedDispatchCrew(e.target.value)}
              className="w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)]"
            >
              <option value="">Chọn đội hiện trường</option>
              {crewTeams.map((c) => (
                <option key={c.id} value={c.id}>
                  {fastTrackCrewName(c.name)}
                </option>
              ))}
            </select>
          </div>

          {actionError && <p role="alert" className="text-rose-600 dark:text-rose-400">{actionError}</p>}
          {originCrewError && <p role="alert" className="text-amber-700 dark:text-amber-400 text-xs">{originCrewError}</p>}
          {originProjectId && <p className="text-[var(--text-secondary)] text-xs">Nghĩa vụ nhận chuyển từ dự án khác: Đội hiện trường và chính sách lấy theo dự án gốc; lệnh vẫn gửi dưới dự án hiện tại. Giao thành công chưa đồng nghĩa đủ điều kiện thi công.</p>}
          {!pending?.receipt && policyWarning && <p role="alert" className="text-amber-700 dark:text-amber-400 text-xs">{policyWarning}</p>}
          <p className="text-[var(--text-secondary)] text-xs">Policy đang xem trên thẻ không tự ghim vào lệnh. Chỉ các revision phù hợp checklist phương án được chọn tại đây; BE còn kiểm lại điều kiện.</p>
          {pending?.receipt && <p role="status" className="text-[var(--text-secondary)] text-xs">Đã nhận receipt. Chỉ đọc lại hạng mục và nhiệm vụ đã giao; không gửi thêm lệnh.</p>}
          {!pending?.receipt && source?.frameError && <p role="alert" className="text-rose-600 dark:text-rose-400">{source.frameError}</p>}
          {!pending?.receipt && (sourceError || formError) && <p role="alert" className="text-rose-600 dark:text-rose-400">{sourceError || formError}</p>}
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2">Chính sách áp dụng cho lệnh mới *<select aria-label="Chính sách giao việc" required value={task.policyRevisionId} disabled={loading || !policies.length || !!pending} onChange={e=>update('policyRevisionId',e.target.value)} className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1"><option value="">{loading?'Đang đọc chính sách…':policies.length?'Chọn chính sách':'Chưa có chính sách phù hợp từ nguồn'}</option>{policies.map(p=><option key={p.id} value={p.id}>Chính sách · Lần ban hành {p.revision}</option>)}</select></label>
            <label className="col-span-2">Hồ sơ nguồn của khiếm khuyết *<select aria-label="Hồ sơ nguồn giao việc" required value={task.sourceTaskId || ''} onChange={e=>chooseSource(e.target.value)} disabled={loading || !sources.length || !!pending} className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1"><option value="">{loading?'Đang xác thực hồ sơ…':sources.length?'Chọn hồ sơ nguồn':'Chưa có hồ sơ phù hợp'}</option>{applicableSources.map(r=><option key={r.id} value={r.id} disabled={!!r.frameError}>
              {r.derived
                ? r.routeLabel + ' · ' + (r.pins.sourceKind === 'SURVEY' ? 'Đợt khảo sát Drone' : r.label)
                : 'Phiếu đo hiện trường' + (r.fieldInstructions ? ' · ' + r.fieldInstructions : '')}
              {r.frameError ? ' · ' + r.frameError : ''}
            </option>)}</select></label>
            <label>Nguồn khiếm khuyết<select aria-label="Nguồn khiếm khuyết giao việc" value={source?.pins.sourceKind || ''} disabled className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1"><option value="">Chọn hồ sơ nguồn trước</option>{source && <option value={source.pins.sourceKind}>{source.pins.sourceKind==='REPORTER'?'Phản ánh đã xác nhận':'Đợt khảo sát Drone'}</option>}</select></label>
            <label>Loại đo yêu cầu{source?.derived ? ' *' : ''}<select aria-label="Loại số đo giao việc" value={source?.derived ? task.requiredMeasurementType : (source?.requiredMeasurementType || 0)} disabled={!source?.derived || !!pending} onChange={e=>update('requiredMeasurementType',Number(e.target.value))} className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1"><option value={0}>Chọn hồ sơ nguồn trước</option>{source && !source.derived && <option value={source.requiredMeasurementType}>{measurementTypeLabel(source.requiredMeasurementType)}</option>}{source?.derived && FIELD_MEASUREMENT_TYPES.map(t=><option key={t.code} value={t.code}>{t.label}</option>)}</select></label>
            {([
              ['surveyId', 'Đợt khảo sát Drone'],
              ['segmentSetId', 'Bộ phân đoạn đã công bố'],
              ['layoutRevisionId', 'Bố trí mặt đường'],
              ['slabId', 'Tấm'],
              ['mapPublicationId', 'Bản đồ công bố'],
              ['crsProfileRevisionId', 'Hệ tọa độ'],
            ] as const).map(([key, label]) => {
              const value = source?.pins[key] || ''
              if (!value && key !== 'surveyId' && key !== 'segmentSetId') return null
              return <label key={key}>{label}
                <select aria-label={`Nguồn ${key}`} value={value} disabled className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1">
                  <option value={value}>{value
                    ? key === 'slabId' ? `Tấm ${value}` : 'Đã đối chiếu theo hồ sơ nguồn'
                    : source ? 'Không có trong hồ sơ nguồn' : 'Chọn hồ sơ nguồn trước'}</option>
                </select>
              </label>
            })}
            <label className="col-span-2">Hạn hoàn thành (UTC+07:00) *<input ref={deadlineRef} aria-label="Hạn hoàn thành giao việc" required type="datetime-local" value={fieldTimeInput(task.dueAt)} aria-invalid={!!dueError} aria-describedby={dueError ? 'fast-track-due-error' : undefined} onChange={e=>{update('dueAt',e.target.value);setDeadlineError('')}} disabled={!!pending} className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1"/>{dueError && <small id="fast-track-due-error" role="alert" className="mt-1 block text-[var(--danger)]">{dueError}</small>}</label>
            <label className="col-span-2">
              <span className="flex items-center justify-between gap-2">
                <span>Mô tả phạm vi đo và chỉ dẫn hiện trường *</span>
                <span className={`font-mono text-[11px] ${instructionLength > 1000 ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-[var(--text-muted)]'}`}>
                  {instructionLength}/1000 ký tự
                </span>
              </span>
              <textarea
                aria-label="Mô tả phạm vi giao việc"
                aria-invalid={!!scopeError}
                aria-describedby={scopeError ? "fast-track-scope-error" : undefined}
                required
                rows={3}
                value={task.measurementScope}
                onChange={e=>update('measurementScope',e.target.value)}
                disabled={!!pending}
                placeholder="Nhập phạm vi đo đạc và chỉ dẫn thực địa cho đội hiện trường..."
                className="block w-full px-3 py-2 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)] mt-1"
              />
              {scopeError && <small id="fast-track-scope-error" role="alert" className="mt-1 block text-[var(--danger)]">{scopeError}</small>}
            </label>
            <p className="col-span-2 text-[var(--text-secondary)] text-[11px] leading-relaxed">
              Phạm vi đo và ghi chú được gửi cùng nhau cho đội hiện trường. Tổng nội dung tối đa 1.000 ký tự.
            </p>
          </div>
          {/* Ghi chú chỉ đạo bổ sung (tùy chọn, thu gọn để tránh trùng lặp bắt buộc) */}
          <details className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]/50 px-3 py-2">
            <summary className="cursor-pointer font-semibold text-xs text-[var(--foreground)] select-none">
              Ghi chú chỉ đạo bổ sung (tùy chọn){dispatchNotes.trim() ? ` · ${dispatchNotes.trim().length} ký tự` : ''}
            </summary>
            <div className="pt-2 space-y-1.5">
              <textarea
                rows={2}
                aria-label="Chỉ đạo giao việc"
                aria-invalid={!!scopeError}
                aria-describedby={scopeError ? "fast-track-scope-error" : undefined}
                disabled={!!pending}
                value={dispatchNotes}
                onChange={(e) => setDispatchNotes(e.target.value)}
                placeholder="Nếu cần tách riêng lưu ý an toàn hoặc chỉ đạo bổ sung cho đội hiện trường (sẽ ghép chung vào chỉ dẫn)..."
                className="w-full px-3 py-2 bg-[var(--surface-raised)] rounded-xl border border-[var(--border)] font-medium text-[var(--foreground)]"
              />
            </div>
          </details>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--foreground)] rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] hover:bg-[var(--hover-bg)] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={async () => {
              if (submitting || !(validDate || pending)) return
              if (!pending && due <= Date.now()) {
                setDeadlineError(pastDueMessage)
                return
              }
              setSubmitting(true)
              setDeadlineError('')
              try { setDeadlineError(await handleExecuteDispatch(task) ?? '') }
              finally { setSubmitting(false) }
            }}
            disabled={submitting || selectedDefectIds.length === 0 || (!pending?.receipt && (hasViolation || !!source?.frameError || !selectedDispatchCrew || (!pending && (loading || !!sourceError || !!formError || !!scopeError || pastDue || !validSource || !policies.some(p=>p.id===task.policyRevisionId) || !validDate || !task.measurementScope.trim()))))}
            className="px-5 py-2 text-xs font-bold [background:var(--cta-bg)] hover:[background:var(--cta-hover-bg)] text-[var(--cta-fg)] rounded-xl shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {submitting?'Đang đối chiếu…':pending ? 'Đối chiếu lệnh đã gửi' : 'Xác nhận phát lệnh'}
          </button>
        </div>
      </div>
    </div>
  )
}
