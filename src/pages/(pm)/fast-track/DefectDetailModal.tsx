import { fastTrackTypeName, fastTrackCrewLabel } from './defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { fastTrackService, type RepairPolicyView } from '../../../api/services/fastTrackService'
import { useAuthStore } from '../../../store/authStore'
import { exportError } from '../../../api/services/projectExportService'
import { fastTrackStorage } from '../../../api/services/fastTrackJournal'
import { Icon } from '../../../components/ui/Icon'
import { defectNotice, defectSeverity, defectStatus } from './defectPresentation'
import { DefectItem, type RoadCoverageFact } from './types'
import { ProposalSourcePanel } from '../repair-proposals/ProposalSourcePanel'
import { useProposalChainage } from '../repair-proposals/useProposalChainage'
import { dispatchPreparation } from './dispatchPreparation'

const preparationFields = {
  fromMeters: 'Từ lý trình (m)',
  toMeters: 'Đến lý trình (m)',
  offsetFromMeters: 'Độ lệch từ (m)',
  offsetToMeters: 'Độ lệch đến (m)',
  segmentSetId: 'Bộ phân đoạn đã công bố (nếu có)',
  repairPlan: 'Phương án kỹ thuật',
  checklistVersion: 'Checklist áp dụng',
  reason: 'Căn cứ lập nghĩa vụ',
}
const preparationFieldKeys = Object.keys(preparationFields) as Array<keyof typeof preparationFields>

export interface DefectDetailModalProps {
  detailDefect: DefectItem | null
  roadCoverage: RoadCoverageFact | null
  onClose: () => void
  /** Phản hồi tại màn hình sau khi lập gói (toast của trang). */
  onPrepared?: (message: string) => void
  /** Đường tới cấu hình chính sách khi chưa có policy phù hợp. */
  onOpenPolicy?: () => void
}

export const DefectDetailModal: React.FC<DefectDetailModalProps> = ({
  detailDefect,
  roadCoverage,
  onClose,
  onPrepared,
  onOpenPolicy
}) => {
  const isPM=useAuthStore(s=>s.user?.role==='PROJECT_MANAGER')
  const preparation = isPM && detailDefect && !detailDefect.itemId ? dispatchPreparation(detailDefect) : null
  const pending = preparation?.pending
  const heldInput = pending?.pipeline?.input
  const heldScope = heldInput || pending?.original?.obligations[0]?.scope
  const { names: typeNames } = useDefectTypeNames()
  const [form,setForm]=useState<{fromMeters:string;toMeters:string;offsetFromMeters:string;offsetToMeters:string;segmentSetId:string;repairPlan:string;checklistVersion:string;reason:string}>(()=>detailDefect && JSON.parse(localStorage.getItem(fastTrackStorage(detailDefect.projectId,`prepare-form:${detailDefect.defectId || detailDefect.id}`)) || 'null') || {fromMeters:'',toMeters:'',offsetFromMeters:'',offsetToMeters:'',segmentSetId:'',repairPlan:'',checklistVersion:'',reason:''})
  useEffect(()=>{if(detailDefect && !detailDefect.itemId && isPM)localStorage.setItem(fastTrackStorage(detailDefect.projectId,`prepare-form:${detailDefect.defectId || detailDefect.id}`),JSON.stringify(form))},[detailDefect?.id,form,isPM])
  const canPrepare = !!preparation?.label
  const [prepareError,setPrepareError]=useState(''),[preparing,setPreparing]=useState(false)
  // Checklist lấy từ policy đã ban hành (PUBLISHED) đúng dự án + loại khiếm khuyết; không nhập tay, không tạo danh mục giả.
  const [policies,setPolicies]=useState<{status:'idle'|'loading'|'error'|'ready';rows:RepairPolicyView[];error:string}>({status:'idle',rows:[],error:''})
  useEffect(()=>{let active=true;if(!detailDefect || !canPrepare){setPolicies({status:'idle',rows:[],error:''});return};setPolicies({status:'loading',rows:[],error:''});let warn='';fastTrackService.getPolicies(detailDefect.projectId,m=>{warn=m}).then(rows=>{if(active)setPolicies({status:'ready',rows,error:warn})}).catch(e=>{if(active)setPolicies({status:'error',rows:[],error:exportError(e)})});return()=>{active=false}},[detailDefect?.id,detailDefect?.projectId,canPrepare])
  const matchingPolicies=policies.rows.filter(r=>r.state==='PUBLISHED' && r.revision!=null && !!r.checklistVersion && r.defectTypeCode===detailDefect?.defectTypeCode)
  const checklistVersion = heldInput?.checklistVersion ?? form.checklistVersion
  const chosenPolicy=matchingPolicies.find(r=>r.checklistVersion===checklistVersion)
  const [preparationSources,setPreparationSources]=useState<Awaited<ReturnType<typeof fastTrackService.preparationSources>> | null>(null)
  useEffect(()=>{let active=true;if(!detailDefect || !canPrepare)return;setPreparationSources(null);fastTrackService.preparationSources(detailDefect).then(r=>{if(active)setPreparationSources(r)}).catch(e=>{if(active)setPrepareError(exportError(e))});return()=>{active=false}},[detailDefect?.id,canPrepare])
  const [sourceSummary, setSourceSummary] = useState<{
    hasChecklist: boolean
    decisions: number
    attempts: number
  } | null>(null)
  const [sourceError,setSourceError]=useState(''),[reading,setReading]=useState(false),[readRevision,setReadRevision]=useState(0)
  useEffect(()=>{let active=true;if(!detailDefect?.itemId || !detailDefect.packageId)return;setReading(true);setSourceError('');setSourceSummary(null);fastTrackService.readItemSources(detailDefect.projectId,detailDefect.packageId,detailDefect.itemId).then(source=>{if(active)setSourceSummary({hasChecklist: !!source.checklistVersion, decisions: source.history.decisions.length, attempts: source.history.attempts.length})}).catch(e=>{if(active)setSourceError(exportError(e))}).finally(()=>{if(active)setReading(false)});return()=>{active=false}},[detailDefect?.id,readRevision])
  const epoch = useAuthStore(s => s.authEpoch)
  const queryClient = useQueryClient()
  const chainage = useProposalChainage({
    projectId: detailDefect?.projectId || '',
    formScope: `${epoch}:${detailDefect?.projectId || ''}`,
    defectId: detailDefect?.defectId || detailDefect?.id || '',
    scopeRoad: preparationSources?.road ?? null,
    sets: preparationSources?.sets ?? [],
    segmentSetId: heldScope ? heldScope.segmentSetId || '' : form.segmentSetId,
    apiForm: form,
    enabled: canPrepare && !pending,
  })
  const preflight = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => preflight.current?.abort(), [epoch, detailDefect?.id, detailDefect?.projectId, form])
  const prepare=async()=>{
    if(!detailDefect || preparing || !preparation?.label)return
    const check = new AbortController()
    preflight.current = check
    setPreparing(true);setPrepareError('')
    try {
      if (!pending && !chainage.canSubmit) throw new Error(chainage.status || chainage.errors.fromMeters || chainage.errors.toMeters || 'Nhập đủ lý trình từ và đến.')
      if (!heldInput && !chosenPolicy) throw new Error('Chọn checklist từ chính sách đã ban hành của đúng loại khiếm khuyết.')
      if (!heldScope && (!form.offsetFromMeters || !form.offsetToMeters)) throw new Error('Nhập độ lệch từ và đến.')
      const result = await fastTrackService.prepareItem(detailDefect,heldInput ?? {
        fromMeters:heldScope?.fromMeters ?? Number(form.fromMeters),
        toMeters:heldScope?.toMeters ?? Number(form.toMeters),
        offsetFromMeters:heldScope?.offsetFromMeters ?? Number(form.offsetFromMeters),
        offsetToMeters:heldScope?.offsetToMeters ?? Number(form.offsetToMeters),
        segmentSetId:heldScope ? heldScope.segmentSetId : form.segmentSetId || null,
        layoutRevisionId:heldScope?.layoutRevisionId ?? null,
        slabId:heldScope?.slabId ?? null,
        repairPlan:form.repairPlan,checklistVersion:form.checklistVersion,reason:pending?.original?.reason ?? form.reason,
      },check.signal)
      const session = useAuthStore.getState()
      if (session.authEpoch === epoch) {
        invalidateRepairWorkflow(queryClient, epoch, session.user?.id, session.user?.role, detailDefect.projectId)
        window.dispatchEvent(new CustomEvent('fasttrack-refresh', { detail: detailDefect.projectId }))
      }
      if(check.signal.aborted)return
      onPrepared?.(`Đã đề xuất hạng mục Fast Track · ${defectStatus(result.state)}.`)
      onClose()
    } catch(e){if(!check.signal.aborted)setPrepareError(exportError(e))}finally{setPreparing(false)}
  }
  if (!detailDefect) return null

  const isEligible = detailDefect.isFastTrackEligible === true
  const missingReasons = detailDefect.violationReason ? detailDefect.violationReason.split(';').filter((r) => r.trim()).map(r => defectNotice(r)) : []
  const normalScopes = canPrepare && roadCoverage?.projectId === detailDefect.projectId
    ? roadCoverage.scopes?.filter(scope =>
      scope.defectId === detailDefect.defectId && detailDefect.repairProfiles?.some(profile =>
        profile.packageId === scope.packageId && profile.items.some(item =>
          item.mode === 'Normal' && item.obligationId === scope.obligationId)))
    : undefined

  return (
    <div className="fixed inset-0 z-50 !mt-0 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl border border-brand-border space-y-4 animate-in fade-in zoom-in-95 duration-200">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-brand-dark font-mono">Chi tiết khiếm khuyết</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  isEligible
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {isEligible ? 'Đạt chuẩn xử lý nhanh' : 'Chưa đủ căn cứ thi công'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Loại khiếm khuyết: <strong className="text-slate-800">{detailDefect.defectTypeCode ? fastTrackTypeName(detailDefect.defectTypeCode, typeNames) : 'Chưa có thông tin'}</strong>
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 cursor-pointer p-1 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <Icon name="close" size={20} />
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-slate-500 block mb-0.5">Mức độ nghiêm trọng:</span>
              <div className="font-bold text-sm text-brand-dark">
                {defectSeverity(detailDefect.severity)}
              </div>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-slate-500 block mb-0.5">Trạng thái hiện tại:</span>
              <div className="font-bold text-sm text-brand-dark">
                {defectStatus(detailDefect.status)}
              </div>
            </div>
          </div>

          <div className="text-xs space-y-1.5 text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-200">
            <div>Đội hiện trường phụ trách: <strong>{fastTrackCrewLabel(detailDefect)}</strong></div>

          </div>

          <details open><summary className="text-xs font-semibold cursor-pointer">Nguồn khiếm khuyết và đo hiện trường</summary><ProposalSourcePanel key={`${detailDefect.originProjectId || detailDefect.projectId}:${detailDefect.defectId || detailDefect.id}`} projectId={detailDefect.originProjectId || detailDefect.projectId} defectId={detailDefect.defectId || detailDefect.id} defectCode={detailDefect.code} transferred={!!detailDefect.originProjectId && detailDefect.originProjectId !== detailDefect.projectId} hidePmRange fastTrackUi /></details>

          {!isEligible && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800">
                <Icon name="report" size={14} className="text-rose-600 shrink-0" />
                <span>Lý do không đủ điều kiện xử lý nhanh:</span>
              </div>
              <ul className="list-disc list-inside text-[11px] text-rose-700 space-y-0.5 font-medium">
                {missingReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>

            </div>
          )}
        </div>

        {detailDefect.itemId && <div className="space-y-2 border-t pt-3 text-xs">{reading && <p role="status">Đang đọc hồ sơ phương án…</p>}{sourceError && <p role="alert">{defectNotice(sourceError, 'read')}</p>}{sourceSummary && <div className="space-y-1">
          <p>Danh sách kiểm tra của phương án: {sourceSummary.hasChecklist ? 'Đã có' : 'Chưa đọc được'}</p>
          <p>Số quyết định: {sourceSummary.decisions} · Số lượt thi công: {sourceSummary.attempts}</p>
        </div>}<button type="button" disabled={reading} onClick={()=>setReadRevision(n=>n+1)} className="rg-btn">Đọc lại hồ sơ phương án</button></div>}
        {preparation?.reason && <p className="text-xs text-amber-800">{preparation.reason}</p>}
        {canPrepare && <div className="space-y-3 border-t pt-4">
          <h4 className="font-bold text-sm">Lập nghĩa vụ và hạng mục xử lý nhanh</h4>
          <p className="text-xs text-slate-500">Tuyến lấy theo hồ sơ hiện hành của khiếm khuyết. Phạm vi dưới đây phải có căn cứ thực địa; không suy từ AI.</p>
          {!!normalScopes?.length && <div className="space-y-1 text-xs text-slate-600">
            <p className="font-semibold">Phạm vi nghĩa vụ Normal của khiếm khuyết</p>
            <ul className="list-disc pl-4">
              {normalScopes.map(scope => <li key={scope.obligationId}>
                {scope.from} – {scope.to} m · Độ lệch {scope.offsetFrom} – {scope.offsetTo} m
              </li>)}
            </ul>
          </div>}
          {!pending && <p className="text-xs text-slate-600" role="status">{chainage.bounds
            ? `Phạm vi lý trình hợp lệ: ${chainage.bounds.min} – ${chainage.bounds.max} m`
            : chainage.status}</p>}
          <div className="grid grid-cols-2 gap-2">
            {preparationFieldKeys.map(key=>{
              const station = key==='fromMeters' || key==='toMeters'
              const numeric = station || key==='offsetFromMeters' || key==='offsetToMeters'
              const error = station && !pending ? chainage.errors[key] : undefined
              let value = form[key]
              if (heldScope && (key==='fromMeters' || key==='toMeters' || key==='offsetFromMeters' || key==='offsetToMeters' || key==='segmentSetId')) {
                value = String(heldScope[key] ?? '')
              }
              if (heldInput && (key==='repairPlan' || key==='checklistVersion' || key==='reason')) value = heldInput[key]
              else if (pending?.original && key==='reason') value = pending.original.reason
              const disabled = preparing || !!heldInput || !!heldScope && (numeric || key==='segmentSetId' || key==='reason')
              const change = (next:string)=>{
                setPrepareError('')
                setForm(previous=>({...previous,[key]:next}))
              }
              return <label key={key} className="text-xs">
                {preparationFields[key]}
                {key==='segmentSetId' ? (
                  <select aria-label="Phân đoạn phương án" value={value} disabled={disabled} onChange={e=>change(e.target.value)} className="rg-field block w-full mt-1">
                    <option value="">Không chọn — phạm vi theo lý trình</option>
                    {heldScope?.segmentSetId && !preparationSources?.sets.some(r=>r.id===heldScope.segmentSetId) && <option value={heldScope.segmentSetId}>Bộ phân đoạn đã lưu</option>}
                    {preparationSources?.sets.map((r,i)=><option key={r.id} value={r.id}>Bộ phân đoạn đã công bố {i+1}</option>)}
                  </select>
                ) : key==='checklistVersion' ? (
                  <>
                    <select aria-label="Checklist áp dụng" value={chosenPolicy?.id || (heldInput ? value : '')}
                      onChange={e=>change(matchingPolicies.find(r=>r.id===e.target.value)?.checklistVersion || '')}
                      disabled={disabled || policies.status!=='ready' || !matchingPolicies.length} className="rg-field block w-full mt-1">
                      <option value="">{policies.status==='loading'?'Đang đọc chính sách…':matchingPolicies.length?'Chọn checklist từ chính sách':'Chưa có chính sách phù hợp'}</option>
                      {heldInput && !chosenPolicy && <option value={value}>{value}</option>}
                      {matchingPolicies.map(r=><option key={r.id} value={r.id}>{`Chính sách lần ban hành ${r.revision}`}{r.checklistVersion.includes('DEMO') ? ' · DEMO' : ''}</option>)}
                    </select>
                    {chosenPolicy && <span className="block text-[10px] text-slate-500 mt-1">Chính sách · lần ban hành {chosenPolicy.revision} · loại {fastTrackTypeName(chosenPolicy.defectTypeCode,typeNames)}{chosenPolicy.checklistVersion.includes('DEMO') ? ' · DEMO' : ''}</span>}
                  </>
                ) : (
                  <>
                    <input aria-label={key} value={value} disabled={disabled} maxLength={2000} type={numeric?'number':'text'} step="any"
                      min={station ? chainage.bounds?.min : undefined} max={station ? chainage.bounds?.max : undefined}
                      aria-invalid={!!error} aria-describedby={error ? `fast-track-${key}-error` : undefined}
                      onChange={e=>change(e.target.value)} className="rg-field block w-full mt-1"/>
                    {error && <span id={`fast-track-${key}-error`} className="mt-1 block text-xs text-red-800">{error}</span>}
                  </>
                )}
              </label>
            })}
          </div>
          {policies.error && <p role="alert" className="text-xs text-red-800">Không đọc đủ chính sách đã ban hành: {defectNotice(policies.error, 'read')}</p>}
          {!heldInput && !policies.error && policies.status==='ready' && !matchingPolicies.length && <div role="alert" className="text-xs p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">Chưa có chính sách đã ban hành cho loại {fastTrackTypeName(detailDefect.defectTypeCode,typeNames)} của dự án này nên chưa chọn được checklist. Dữ liệu form đang nhập được giữ lại.{onOpenPolicy && <button type="button" onClick={onOpenPolicy} className="block mt-1 underline font-semibold">Mở cấu hình chính sách</button>}</div>}
          {prepareError && <p role="alert" className="text-xs text-red-800">{defectNotice(prepareError, 'read')}</p>}
          <button disabled={preparing || (!heldInput && !chosenPolicy) || (!pending && !chainage.canSubmit)}
            onClick={prepare} className="rg-btn text-xs font-bold text-[#8C6D1F]">
            {preparing?'Đang đối chiếu…':pending?'Tiếp tục phương án xử lý nhanh':'Lập gói và đề xuất hạng mục'}
          </button>
        </div>}
        <div className="pt-2 flex justify-end border-t border-slate-100">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  )
}
