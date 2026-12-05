import { fastTrackCrewName } from './defectPresentation'
import { fieldTimeInput, parseFieldDueAt } from '../../../utils/fieldDueAt'
import React, { useState, useEffect } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { fastTrackService, type RepairPolicyView } from '../../../api/services/fastTrackService'
import { fastTrackFormSources, type FastTrackDispatchSource } from '../../../api/services/fastTrackFormSources'
import { FIELD_MEASUREMENT_TYPES, isFieldMeasurementCode, measurementTypeLabel } from '../../../api/services/fieldMeasurementTypes'
import { exportError } from '../../../api/services/projectExportService'
import { fastTrackStorage, fastTrackPending } from '../../../api/services/fastTrackJournal'
import { Icon } from '../../../components/ui/Icon'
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
  handleExecuteDispatch: (task:FastTrackTaskInput) => void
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
  const [task,setTask]=useState<FastTrackTaskInput>(()=>JSON.parse(localStorage.getItem(fastTrackStorage(projectId,'task-form')) || 'null') || {sourceKind:'',surveyId:null,segmentSetId:null,layoutRevisionId:null,slabId:null,mapPublicationId:null,crsProfileRevisionId:null,requiredMeasurementType:0,measurementScope:'',dueAt:'',policyRevisionId:''})
  const update=(key:keyof FastTrackTaskInput,value:string|number|null)=>setTask(previous=>{const next={...previous,[key]:value};localStorage.setItem(fastTrackStorage(projectId,'task-form'),JSON.stringify(next));return next})
  const selectedKey=selectedItems.map(r=>r.id).join(':')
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
    if(!isOpen || !selectedItems.length)return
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
  const validSource=!!source && !source.frameError && Object.entries(source.pins).every(([key,v])=>(task as any)[key]===v) && (source.derived ? isFieldMeasurementCode(task.requiredMeasurementType) : source.requiredMeasurementType===task.requiredMeasurementType)
  const missingChecklist=selectedItems.some(i=>!i.checklistVersion)
  const formError=!selectedItems.length ? 'Chọn hạng mục cần giao việc trước khi lập lệnh.' : mixed ? 'Mỗi lệnh sử dụng một hồ sơ nguồn. Chọn các hạng mục cùng một khiếm khuyết.' : !loading && !sources.length ? `Chưa dựng/đọc được hồ sơ nguồn để giao việc.${derivedNote ? ' Lý do: '+derivedNote : ''}` : missingChecklist ? 'Chưa đọc được checklist phương án của hạng mục. Chưa thể chọn chính sách để giao lệnh mới.' : !loading && !policies.length ? 'Chưa có chính sách đang hiệu lực khớp loại lỗi và danh sách kiểm tra của phương án.' : instructionLength>1000 ? 'Tổng phạm vi và chỉ dẫn vượt 1000 ký tự; cần rút gọn, hệ thống không tự cắt nội dung.' : task.dueAt && !validDate ? 'Hạn hoàn thành phải là thời điểm hợp lệ.' : ''
  const hasViolation = selectedItems.some((item) => !item.canAssign)

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Xử lý nhanh' },
        { label: 'Phát lệnh hiện trường' }
      ]}
      title="Phát lệnh xử lý nhanh hiện trường"
      subtitle="Chỉ huy trưởng (PM) điều phối nhân sự thi công"
      backLabel="Quay lại xử lý nhanh"
    >
      <div className="rg-holo-card p-6 space-y-5">
        <div className="space-y-4 text-xs">
          {/* Thông tin tóm tắt */}
          <div className="bg-[var(--surface-subtle)] p-3 rounded-xl border border-[var(--border)] flex justify-between">
            <span className="text-[var(--text-secondary)]">Số lượng hạng mục:</span>
            <strong className="text-[var(--accent-ink)]">{selectedDefectIds.length} vị trí</strong>
          </div>

          {/* Cảnh báo vi phạm */}
          {hasViolation || !selectedItems.length ? (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-700 dark:text-rose-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-rose-600 dark:text-rose-400">
                <Icon name="error" size={16} />
                <span>Không thể phát lệnh: Có khiếm khuyết chưa có hạng mục sẵn sàng giao việc!</span>
              </div>
              <p className="text-[11px] opacity-85">
                Cần hạng mục xử lý nhanh ở trạng thái Sẵn sàng giao. Phương thức xử lý được giữ theo hồ sơ.
              </p>
            </div>
          ) : (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Icon name="check_circle" size={16} className="text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold">Tất cả {selectedDefectIds.length} vị trí có thể đề nghị giao việc có điều kiện. Chưa cho phép thi công!</span>
            </div>
          )}

          {/* Chọn đội thi công */}
          <div className="space-y-1.5">
            <RgSelect
              label="Phân công nhân sự / tổ đội phụ trách"
              required
              aria-label="Đội hiện trường nhận việc"
              placeholder="Chọn đội hiện trường"
              disabled={!!pending}
              value={selectedDispatchCrew}
              onValueChange={setSelectedDispatchCrew}
              options={[
                { value: '', label: 'Chọn đội hiện trường' },
                ...crewTeams.map((c) => ({
                  value: c.id,
                  label: fastTrackCrewName(c.name),
                })),
              ]}
            />
          </div>

          {actionError && <p role="alert" className="text-rose-600 dark:text-rose-400">{actionError}</p>}
          {originCrewError && <p role="alert" className="text-amber-700 dark:text-amber-400 text-xs">{originCrewError}</p>}
          {originProjectId && <p className="text-[var(--text-secondary)] text-xs">Nghĩa vụ nhận chuyển từ dự án khác: Đội hiện trường và chính sách lấy theo dự án gốc; lệnh vẫn gửi dưới dự án hiện tại. Giao thành công chưa đồng nghĩa đủ điều kiện thi công.</p>}
          {!pending?.receipt && policyWarning && <p role="alert" className="text-amber-700 dark:text-amber-400 text-xs">{policyWarning}</p>}
          <p className="text-[var(--text-muted)] text-xs">Policy đang xem trên thẻ không tự ghim vào lệnh. Chỉ các revision phù hợp checklist phương án được chọn tại đây; BE còn kiểm lại điều kiện.</p>
          {pending?.receipt && <p role="status" className="text-[var(--text-secondary)] text-xs">Đã nhận receipt. Chỉ đọc lại hạng mục và nhiệm vụ đã giao; không gửi thêm lệnh.</p>}
          {!pending?.receipt && source?.frameError && <p role="alert" className="text-rose-600 dark:text-rose-400">{source.frameError}</p>}
          {!pending?.receipt && (sourceError || formError) && <p role="alert" className="text-rose-600 dark:text-rose-400">{sourceError || formError}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <RgSelect
                label="Chính sách áp dụng cho lệnh mới"
                required
                aria-label="Chính sách giao việc"
                placeholder={loading?'Đang đọc chính sách…':policies.length?'Chọn chính sách':'Chưa có chính sách phù hợp từ nguồn'}
                value={task.policyRevisionId}
                disabled={loading || !policies.length || !!pending}
                onValueChange={val=>update('policyRevisionId',val)}
                options={[
                  { value: '', label: loading?'Đang đọc chính sách…':policies.length?'Chọn chính sách':'Chưa có chính sách phù hợp từ nguồn' },
                  ...policies.map(p=>({ value: p.id, label: `Chính sách · Lần ban hành ${p.revision}` })),
                ]}
              />
            </div>
            <div className="sm:col-span-2">
              <RgSelect
                label="Hồ sơ nguồn của khiếm khuyết"
                required
                aria-label="Hồ sơ nguồn giao việc"
                placeholder={loading?'Đang xác thực hồ sơ…':sources.length?'Chọn hồ sơ nguồn':'Chưa có hồ sơ phù hợp'}
                value={task.sourceTaskId || ''}
                onValueChange={chooseSource}
                disabled={loading || !sources.length || !!pending}
                options={[
                  { value: '', label: loading?'Đang xác thực hồ sơ…':sources.length?'Chọn hồ sơ nguồn':'Chưa có hồ sơ phù hợp' },
                  ...applicableSources.map(r=>({
                    value: r.id,
                    disabled: !!r.frameError,
                    label: `${
                      r.derived
                        ? r.routeLabel + ' · ' + (r.pins.sourceKind === 'SURVEY' ? 'Đợt khảo sát Drone' : r.label)
                        : 'Phiếu đo hiện trường' + (r.fieldInstructions ? ' · ' + r.fieldInstructions : '')
                    }${r.frameError ? ' · ' + r.frameError : ''}`,
                  })),
                ]}
              />
            </div>
            <RgSelect
              label="Nguồn khiếm khuyết"
              aria-label="Nguồn khiếm khuyết giao việc"
              placeholder="Chọn hồ sơ nguồn trước"
              value={source?.pins.sourceKind || ''}
              disabled
              options={source ? [
                { value: source.pins.sourceKind, label: source.pins.sourceKind==='REPORTER'?'Phản ánh đã xác nhận':'Đợt khảo sát Drone' },
              ] : [{ value: '', label: 'Chọn hồ sơ nguồn trước' }]}
            />
            <RgSelect
              label="Loại đo yêu cầu"
              required={Boolean(source?.derived)}
              aria-label="Loại số đo giao việc"
              value={String(source?.derived ? task.requiredMeasurementType : (source?.requiredMeasurementType || 0))}
              disabled={!source?.derived || !!pending}
              onValueChange={val=>update('requiredMeasurementType',Number(val))}
              options={[
                { value: '0', label: 'Chọn hồ sơ nguồn trước' },
                ...(source && !source.derived ? [{ value: String(source.requiredMeasurementType), label: measurementTypeLabel(source.requiredMeasurementType) }] : []),
                ...(source?.derived ? FIELD_MEASUREMENT_TYPES.map(t=>({ value: String(t.code), label: t.label })) : []),
              ]}
            />
            {(['surveyId','segmentSetId','layoutRevisionId','slabId','mapPublicationId','crsProfileRevisionId'] as const).map((key,i)=>(
              <RgSelect
                key={key}
                label={['Đợt khảo sát Drone','Bộ phân đoạn đã công bố','Bố trí mặt đường','Tấm','Bản đồ công bố','Hệ tọa độ'][i]}
                aria-label={`Nguồn ${key}`}
                value={source?.pins[key] || ''}
                disabled
                options={source ? [
                  {
                    value: source.pins[key] || '',
                    label: source.pins[key] ? (key==='slabId' ? `Tấm ${source.pins.slabId}` : 'Đã đối chiếu theo hồ sơ nguồn') : 'Không có trong hồ sơ nguồn',
                  },
                ] : [{ value: '', label: 'Chọn hồ sơ nguồn trước' }]}
              />
            ))}
            <label className="sm:col-span-2 block text-xs font-medium text-[var(--foreground)]">Hạn hoàn thành (UTC+07:00) *<input aria-label="Hạn hoàn thành giao việc" required type="datetime-local" value={fieldTimeInput(task.dueAt)} onChange={e=>update('dueAt',e.target.value)} disabled={!!pending} className="rg-input block w-full px-3 py-2 rounded-xl font-medium mt-1.5"/></label>
            <div className="sm:col-span-2">
              <RgTextarea
                label="Mô tả phạm vi đo"
                required
                aria-label="Mô tả phạm vi giao việc"
                value={task.measurementScope}
                onChange={e=>update('measurementScope',e.target.value)}
                disabled={!!pending}
              />
            </div>
            <p className="sm:col-span-2 text-[var(--text-muted)]">Nhập mô tả bằng văn bản thường. Phạm vi và chỉ đạo được giữ trong chỉ dẫn nhiệm vụ; tổng tối đa 1000 ký tự. Việc chọn hồ sơ không chứng minh đã đủ điều kiện thi công.</p>
          </div>
          {/* Ghi chú */}
          <div className="space-y-1.5">
            <RgTextarea
              label="Ghi chú chỉ đạo hiện trường"
              required
              rows={2}
              aria-label="Chỉ đạo giao việc"
              disabled={!!pending}
              value={dispatchNotes}
              onChange={(e) => setDispatchNotes(e.target.value)}
            />
          </div>
        </div>

        <StickyFormFooter>
          <ArcButton
            type="button"
            variant="secondary"
            size="sm"
            onClick={onClose}
            disabled={submitting}
          >
            Hủy
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            loading={submitting}
            onClick={async()=>{if(submitting || !(validDate || pending))return;setSubmitting(true);try{await handleExecuteDispatch({...task,dueAt:pending ? task.dueAt : validDate ? new Date(due).toISOString() : task.dueAt})}finally{setSubmitting(false)}}}
            disabled={submitting || selectedDefectIds.length === 0 || (!pending?.receipt && (hasViolation || !!source?.frameError || !selectedDispatchCrew || (!pending && (loading || !!sourceError || !!formError || !validSource || !policies.some(p=>p.id===task.policyRevisionId) || !validDate || !task.measurementScope.trim() || !dispatchNotes.trim()))))}
          >
            {submitting?'Đang đối chiếu…':pending ? 'Đối chiếu lệnh đã gửi' : 'Xác nhận phát lệnh'}
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
