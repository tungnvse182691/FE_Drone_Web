import { fastTrackTypeName, fastTrackCrewLabel } from './defectPresentation'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { invalidateRepairWorkflow } from '../../../api/services/repairQueryInvalidation'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea, RgNumberField, RgSelect, StickyFormFooter } from '../../../components/ui/FormControls'
import { fastTrackService, type RepairPolicyView } from '../../../api/services/fastTrackService'
import { useAuthStore } from '../../../store/authStore'
import { exportError } from '../../../api/services/projectExportService'
import { fastTrackStorage } from '../../../api/services/fastTrackJournal'
import { TriangleAlert } from 'lucide-react'
import { defectNotice, defectSeverity, defectStatus } from './defectPresentation'
import { DefectItem, type RoadCoverageFact } from './types'
import { ProposalSourcePanel } from '../repair-proposals/ProposalSourcePanel'
import { ProposalChainagePicker } from '../repair-proposals/ProposalChainagePicker'
import { useProposalChainage } from '../repair-proposals/useProposalChainage'
import { dispatchPreparation } from './dispatchPreparation'
import { truncateKmDisplay } from '../../../utils/projectDistanceDisplay'

const formatMetersDisplay = (value: number) => truncateKmDisplay(value).replace(/\.00$/, '')

const preparationFields = {
  fromMeters: 'Lý trình bắt đầu (m)',
  toMeters: 'Lý trình kết thúc (m)',
  offsetFromMeters: 'Độ lệch ngang từ (m)',
  offsetToMeters: 'Độ lệch ngang đến (m)',
  segmentSetId: 'Bộ phân đoạn đã công bố (nếu có)',
  repairPlan: 'Phương án và căn cứ sửa chữa',
  checklistVersion: 'Danh sách kiểm tra áp dụng',
  reason: 'Căn cứ đề xuất sửa chữa',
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
        repairPlan:form.repairPlan,checklistVersion:form.checklistVersion,reason:pending?.original?.reason ?? form.repairPlan,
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
  const isEligible = detailDefect?.isFastTrackEligible === true
  const missingReasons = detailDefect?.violationReason ? defectNotice(detailDefect.violationReason).split('\n') : []
  const normalScopes = detailDefect && canPrepare && roadCoverage?.projectId === detailDefect.projectId
    ? roadCoverage.scopes?.filter(scope =>
      scope.defectId === detailDefect.defectId && detailDefect.repairProfiles?.some(profile =>
        profile.packageId === scope.packageId && profile.items.some(item =>
          item.mode === 'Normal' && item.obligationId === scope.obligationId)))
    : undefined

  return (
    <PageModalSlot
      isOpen={!!detailDefect}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Xử lý nhanh' },
        { label: detailDefect?.code || 'Chi tiết khiếm khuyết' }
      ]}
      title="Chi tiết khiếm khuyết"
      subtitle={`Loại khiếm khuyết: ${detailDefect?.defectTypeCode ? fastTrackTypeName(detailDefect.defectTypeCode, typeNames) : 'Chưa có thông tin'}`}
      badge={
        detailDefect ? (
          !detailDefect.itemId && canPrepare ? (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)]">
              Chưa lập phương án
            </span>
          ) : (
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                isEligible
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
              }`}
            >
              {isEligible ? 'Đạt chuẩn xử lý nhanh' : 'Chưa đủ căn cứ thi công'}
            </span>
          )
        ) : undefined
      }
      backLabel="Quay lại xử lý nhanh"
    >
      {detailDefect && (
      <div className="rg-holo-card p-6 space-y-4">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
              <span className="text-[var(--text-secondary)] block mb-0.5">Mức độ nghiêm trọng:</span>
              <div className="font-bold text-sm">
                {defectSeverity(detailDefect.severity)}
              </div>
            </div>
            <div className="p-3 bg-[var(--surface-subtle)] rounded-xl border border-[var(--border)]">
              <span className="text-[var(--text-secondary)] block mb-0.5">Trạng thái hiện tại:</span>
              <div className="font-bold text-sm">
                {defectStatus(detailDefect.status)}
              </div>
            </div>
          </div>

          <div className="text-xs space-y-1.5 bg-[var(--surface-subtle)] p-3 rounded-xl border border-[var(--border)]">
            <div>Đội hiện trường phụ trách: <strong>{fastTrackCrewLabel(detailDefect)}</strong></div>
          </div>

          <details open><summary className="text-xs font-semibold cursor-pointer">Nguồn khiếm khuyết và đo hiện trường</summary><ProposalSourcePanel key={`${detailDefect.originProjectId || detailDefect.projectId}:${detailDefect.defectId || detailDefect.id}`} projectId={detailDefect.originProjectId || detailDefect.projectId} defectId={detailDefect.defectId || detailDefect.id} defectCode={detailDefect.code} transferred={!!detailDefect.originProjectId && detailDefect.originProjectId !== detailDefect.projectId} hidePmRange fastTrackUi /></details>

          {!isEligible && (!!detailDefect.itemId || !canPrepare) && missingReasons.length > 0 && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">
                <TriangleAlert aria-hidden size={14} className="shrink-0" />
                <span>Lý do không đủ điều kiện xử lý nhanh:</span>
              </div>
              <ul className="list-disc list-inside text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5 font-medium">
                {missingReasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {detailDefect.itemId && <div className="space-y-2 border-t border-[var(--border)] pt-3 text-xs">{reading && <p role="status">Đang đọc hồ sơ phương án…</p>}{sourceError && <p role="alert">{defectNotice(sourceError, 'read')}</p>}{sourceSummary && <div className="space-y-1">
          <p>Danh sách kiểm tra của phương án: {sourceSummary.hasChecklist ? 'Đã có' : 'Chưa đọc được'}</p>
          <p>Số quyết định: {sourceSummary.decisions} · Số lượt thi công: {sourceSummary.attempts}</p>
        </div>}<ArcButton type="button" variant="secondary" size="sm" disabled={reading} onClick={()=>setReadRevision(n=>n+1)}>Đọc lại hồ sơ phương án</ArcButton></div>}
        {preparation?.reason && <p className="text-xs text-amber-700 dark:text-amber-400">{preparation.reason}</p>}
        {canPrepare && <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <h4 className="font-bold text-sm">Lập phương án sửa chữa nhanh</h4>
          <p className="text-xs text-[var(--text-secondary)]">Tuyến lấy theo hồ sơ hiện hành của khiếm khuyết. Phạm vi dưới đây phải có căn cứ thực địa; không suy từ AI.</p>
          {!!normalScopes?.length && (
            <div className="space-y-1 text-xs text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--foreground)]">Phạm vi nghĩa vụ Normal của khiếm khuyết</p>
              <ul className="list-disc pl-4">
                {normalScopes.map(scope => (
                  <li key={scope.obligationId}>
                    {formatMetersDisplay(scope.from)} – {formatMetersDisplay(scope.to)} m · Độ lệch {formatMetersDisplay(scope.offsetFrom)} – {formatMetersDisplay(scope.offsetTo)} m
                  </li>
                ))}
              </ul>
            </div>
          )}
          {!pending && <p className="text-xs text-[var(--text-secondary)]" role="status">{chainage.bounds
            ? `Phạm vi lý trình hợp lệ: ${formatMetersDisplay(chainage.bounds.min)} – ${formatMetersDisplay(chainage.bounds.max)} m`
            : chainage.status}</p>}
          {!pending && !heldScope && <ProposalChainagePicker projectId={detailDefect.projectId}
            defectId={detailDefect.defectId || detailDefect.id} segmentSetId={form.segmentSetId}
            bounds={chainage.bounds} disabled={preparing || (!!detailDefect.originProjectId && detailDefect.originProjectId !== detailDefect.projectId)}
            onConfirm={range => { setForm(current => ({ ...current, ...range })); setPrepareError('') }} />}
          {!pending && detailDefect.originProjectId && detailDefect.originProjectId !== detailDefect.projectId &&
            <p className="text-xs text-[var(--text-secondary)]">Hồ sơ chuyển dự án: cần đối chiếu tuyến tại dự án chịu trách nhiệm hoặc giao đo đạc; không chuyển lý trình từ GPS nguồn.</p>}

          <p className="text-xs text-[var(--text-secondary)]">Độ lệch ngang xác định phạm vi ngang mặt đường, không phải sai số lý trình.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {preparationFieldKeys.map(key=>{
              if (key === 'reason') return null
              const station = key==='fromMeters' || key==='toMeters'
              const numeric = station || key==='offsetFromMeters' || key==='offsetToMeters'
              const error = station && !pending ? chainage.errors[key] : undefined
              let value = form[key]
              if (heldScope && (key==='fromMeters' || key==='toMeters' || key==='offsetFromMeters' || key==='offsetToMeters' || key==='segmentSetId')) {
                value = String(heldScope[key] ?? '')
              }
              if (heldInput && (key==='repairPlan' || key==='checklistVersion')) value = heldInput[key]
              const disabled = preparing || !!heldInput || !!heldScope && (numeric || key==='segmentSetId')
              const change = (next:string)=>{
                setPrepareError('')
                setForm(previous=>({...previous,[key]:next}))
              }
              return <div key={key} className="text-xs space-y-1">
                <span className="block font-medium text-[var(--foreground)]">{preparationFields[key]}</span>
                {key==='segmentSetId' ? (
                  <RgSelect
                    hideLabel
                    label="Phân đoạn phương án"
                    placeholder="Không chọn — phạm vi theo lý trình"
                    value={value}
                    disabled={disabled}
                    onValueChange={change}
                    options={[
                      { value: '', label: 'Không chọn — phạm vi theo lý trình' },
                      ...(heldScope?.segmentSetId && !preparationSources?.sets.some(r=>r.id===heldScope.segmentSetId) ? [{ value: heldScope.segmentSetId, label: 'Bộ phân đoạn đã lưu' }] : []),
                      ...(preparationSources?.sets.map((r,i)=>({ value: r.id, label: `Bộ phân đoạn đã công bố ${i+1}` })) ?? []),
                    ]}
                  />
                ) : key==='checklistVersion' ? (
                  <>
                    <RgSelect
                      hideLabel
                      label="Danh sách kiểm tra áp dụng"
                      placeholder={policies.status==='loading'?'Đang đọc chính sách…':matchingPolicies.length?'Chọn danh sách kiểm tra từ chính sách':'Chưa có chính sách phù hợp'}
                      value={chosenPolicy?.id || (heldInput ? value : '')}
                      onValueChange={val=>change(matchingPolicies.find(r=>r.id===val)?.checklistVersion || '')}
                      disabled={disabled || policies.status!=='ready' || !matchingPolicies.length}
                      options={[
                        { value: '', label: policies.status==='loading'?'Đang đọc chính sách…':matchingPolicies.length?'Chọn danh sách kiểm tra từ chính sách':'Chưa có chính sách phù hợp' },
                        ...(heldInput && !chosenPolicy ? [{ value, label: value }] : []),
                        ...matchingPolicies.map(r=>({
                          value: r.id,
                          label: `Chính sách lần ban hành ${r.revision}${r.checklistVersion.includes('DEMO') ? ' · DEMO' : ''}`,
                        })),
                      ]}
                    />
                    {chosenPolicy && <span className="block text-[10px] text-[var(--text-muted)] mt-1">Chính sách · lần ban hành {chosenPolicy.revision} · loại {fastTrackTypeName(chosenPolicy.defectTypeCode,typeNames)}{chosenPolicy.checklistVersion.includes('DEMO') ? ' · DEMO' : ''}</span>}
                  </>
                ) : numeric ? (
                  <RgNumberField
                    hideLabel
                    label={key}
                    value={value}
                    disabled={disabled}
                    step="any"
                    min={station ? chainage.bounds?.min : undefined}
                    max={station ? chainage.bounds?.max : undefined}
                    onValueChange={change}
                    error={error}
                  />
                ) : (
                  <RgTextarea
                    hideLabel
                    label={key}
                    value={value}
                    disabled={disabled}
                    maxLength={2000}
                    onChange={e=>change(e.target.value)}
                  />
                )}
              </div>
            })}
          </div>
          {policies.error && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">Không đọc đủ chính sách đã ban hành: {defectNotice(policies.error, 'read')}</p>}
          {!heldInput && !policies.error && policies.status==='ready' && !matchingPolicies.length && <div role="alert" className="text-xs p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">Chưa có chính sách đã ban hành cho loại {fastTrackTypeName(detailDefect.defectTypeCode,typeNames)} của dự án này nên chưa chọn được checklist. Dữ liệu form đang nhập được giữ lại.{onOpenPolicy && <button type="button" onClick={onOpenPolicy} className="block mt-1 underline font-semibold">Mở cấu hình chính sách</button>}</div>}
          {prepareError && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{defectNotice(prepareError, 'read')}</p>}
          <ArcButton type="button" size="sm" loading={preparing} disabled={preparing || (!heldInput && !chosenPolicy) || (!pending && !chainage.canSubmit)}
            onClick={prepare}>
            {preparing?'Đang đối chiếu…':pending?'Tiếp tục phương án xử lý nhanh':'Lập gói và đề xuất hạng mục'}
          </ArcButton>
        </div>}
        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Đóng
          </ArcButton>
        </StickyFormFooter>
      </div>
      )}
    </PageModalSlot>
  )
}
