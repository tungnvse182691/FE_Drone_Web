import { fastTrackTypeName, fastTrackPolicyVersion } from './defectPresentation'
import React, { useState, useEffect } from 'react'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgCheckbox, RgInput, RgMultiSelect, RgNumberField, RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import type { FastTrackPolicyEditor } from './useFastTrackPolicy'
import { defectTypeCatalog, type DefectTypeOption } from '../../../api/services/defectTypeCatalog'
import { fastTrackService, type RepairPolicyView } from '../../../api/services/fastTrackService'
import { policyRuleSupported, policyRuleText } from '../../../api/services/fastTrackPolicyRules'
import { fastTrackPending } from '../../../api/services/fastTrackJournal'
import { exportError } from '../../../api/services/projectExportService'
import { CircleCheck } from 'lucide-react'
import { PolicyThresholdConfig, PolicyRuleSelection } from './types'

export interface PolicyModalProps {
  policyEditor:FastTrackPolicyEditor
  ruleSelection: PolicyRuleSelection
  setRuleSelection: React.Dispatch<React.SetStateAction<PolicyRuleSelection>>
  projectId: string
  actionError: string
  isOpen: boolean
  onClose: () => void
  currentPolicy: PolicyThresholdConfig | null
  formVersionName: string
  setFormVersionName: (v: string) => void
  formMaxArea: string
  setFormMaxArea: (v: string) => void
  formMaxDepth: string
  setFormMaxDepth: (v: string) => void
  formPolicyNote: string
  setFormPolicyNote: (v: string) => void
  handleApplyPolicy: (action: 'DRAFT' | 'ACTIVATE') => void
}

export const PolicyModal: React.FC<PolicyModalProps> = ({
  policyEditor,
  ruleSelection, setRuleSelection,
  projectId, actionError,
  isOpen,
  onClose,
  currentPolicy,
  formVersionName,
  setFormVersionName,
  formMaxArea,
  setFormMaxArea,
  formMaxDepth,
  setFormMaxDepth,
  formPolicyNote,
  setFormPolicyNote,
  handleApplyPolicy
}) => {
  const [reference,setReference]=useState(''),[referenceKind,setReferenceKind]=useState<'drafts'|'revisions'>('revisions'),[error,setError]=useState('')
  const type=policyEditor.formType,setType=policyEditor.setFormType
  const [revokeOpen,setRevokeOpen]=useState(false),[revokeReason,setRevokeReason]=useState(''),[revokeAcknowledged,setRevokeAcknowledged]=useState(false)
  const [policies,setPolicies]=useState<RepairPolicyView[]>([]),[types,setTypes]=useState<DefectTypeOption[]>([]),[loading,setLoading]=useState(false)
  const [policyReadFailed,setPolicyReadFailed]=useState(false)
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    let active=true
    if(!isOpen)return
    setLoading(true);setError('');setPolicyReadFailed(false);setPolicies([]);setTypes([])
    const reportPolicyReadFailure = (forbidden: boolean) => {
      setPolicyReadFailed(true)
      setError(forbidden ? 'Bạn không có quyền đọc một phần dữ liệu chính sách.' : 'Không tải đủ dữ liệu chính sách.')
    }
    Promise.allSettled([
      fastTrackService.getPolicies(projectId,message=>{if(active)reportPolicyReadFailure(/\bHTTP 403\b/.test(message))}),
      defectTypeCatalog.read(),
    ]).then(([policyResult, typeResult]) => {
      if (!active) return
      if (policyResult.status === 'fulfilled') setPolicies(policyResult.value)
      else reportPolicyReadFailure(policyResult.reason?.response?.status === 403)
      if (typeResult.status === 'fulfilled') setTypes(typeResult.value)
      else setError(typeResult.reason?.response?.status === 403 ? 'Bạn không có quyền đọc danh mục loại hư hỏng.' : 'Không tải được danh mục loại hư hỏng.')
      setLoading(false)
    })
    return()=>{active=false}
  },[isOpen,projectId,policyEditor.record?.id,policyEditor.record?.version])
  const available=policies.filter(p=>referenceKind==='revisions' ? p.revision!=null && ['PUBLISHED','REVOKED'].includes(p.state) : p.state==='DRAFT')
  useEffect(()=>{const row=policyEditor.record;if(row){setReference(row.id);setReferenceKind(row.revision!=null?'revisions':'drafts')}else if(policyEditor.mode==='new')setReference('');const held=row?.revision!=null?fastTrackPending(projectId,`policy-revoke:${row.id}`):null;setRevokeOpen(false);setRevokeReason((held?.body as {reason?:string})?.reason || '');setRevokeAcknowledged(false)},[policyEditor.record?.id,policyEditor.record?.state,policyEditor.mode])
  const revokePending=policyEditor.record?.revision!=null?fastTrackPending(projectId,`policy-revoke:${policyEditor.record.id}`):null

  const readReference=async()=>{try{setError('');setNotice('');const row=available.find(p=>p.id===reference);if(!row)throw new Error('Chọn chính sách từ hồ sơ đã đọc.');if(await policyEditor.read(row))setNotice('Đã tải chính sách đã chọn.')}catch(e){setError(exportError(e))}}
  const savedStops = policyEditor.record?.stopConditions ?? []
  const catalogStops = policies.filter(p=>p.defectTypeCode===type).flatMap(p=>p.stopConditions ?? [])
    .filter(code=>code.trim() && code.length<=200)
  const stopCodes=[...new Set([...catalogStops,...savedStops,...ruleSelection.stopConditions])]
  const unsupportedPending=!!(policyEditor.pendingInput || policyEditor.record)?.measurements.some(r=>!policyRuleSupported(r))
  const locked=unsupportedPending || policyEditor.pending || policyEditor.busy || policyEditor.mode==='view'
  const canCreate=!locked && !loading && types.some(t=>t.code===type) && !!formVersionName.trim() && formVersionName.length<=200 && !!formPolicyNote.trim() && formPolicyNote.length<=2000 && (ruleSelection.area || ruleSelection.depth) && (!ruleSelection.area || fastTrackService.policyBound(formMaxArea)!==null) && (!ruleSelection.depth || ['mm','cm','m'].includes(ruleSelection.depthUnit) && fastTrackService.policyBound(formMaxDepth)!==null) && ruleSelection.stopConditions.every(code=>savedStops.includes(code) || catalogStops.includes(code))
  const currentArea=(policyEditor.record?.measurements || currentPolicy?.rules)?.find(r=>r.code==='Area'),currentDepth=(policyEditor.record?.measurements || currentPolicy?.rules)?.find(r=>r.code==='DepressionDepth')
  const additionalRules = policyEditor.record?.measurements.filter(rule => !['Area', 'DepressionDepth'].includes(rule.code)) || []
  const record = policyEditor.record
  const viewing = policyEditor.mode === 'view'
  const viewReason = viewing ? record?.publishReason || record?.reason : undefined
  const additionalReasons = [
    { label: 'Lý do điều chỉnh dự thảo', value: record?.draftChangeReason },
    { label: 'Lý do ban hành', value: record?.publishReason },
    { label: 'Lý do thu hồi', value: record?.revokeReason },
    { label: 'Căn cứ đã lưu', value: viewing ? record?.reason : undefined },
  ].filter((item, index, items) => item.value && item.value !== (viewing ? viewReason : formPolicyNote)
    && items.findIndex(other => other.value === item.value) === index)
  const actionMessage = /\bHTTP 403\b/.test(actionError) ? 'Bạn không có quyền thực hiện yêu cầu này.'
    : /\bHTTP 401\b/.test(actionError) ? 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ.'
    : /\bHTTP\b/.test(actionError) ? 'Yêu cầu chính sách chưa hoàn tất. Kiểm tra trạng thái trước khi tiếp tục.' : actionError
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Xử lý nhanh' },
        { label: 'Cấu hình chính sách' }
      ]}
      title="Lập dự thảo & điều chỉnh chính sách"
      subtitle="Thiết lập ngưỡng diện tích, độ sâu và quy tắc dừng áp dụng theo loại khiếm khuyết"
      backLabel="Quay lại xử lý nhanh"
    >
      <div className="rg-holo-card p-6 space-y-5">
        <div className="space-y-4 text-xs">
          {policyEditor.mode === 'draft' && <p role="status" className="opacity-80">Đang tiếp tục dự thảo: {record?.checklistVersion}</p>}
          {viewing && record && !available.some(p => p.id === reference && p.id === record.id && p.state === record.state && p.checklistVersion === record.checklistVersion) && (
            <p role="status" className="opacity-80">Đang xem: {record.checklistVersion} · {record.state === 'REVOKED' ? 'Đã thu hồi' : 'Đã xuất bản'}</p>
          )}
          {(policyEditor.pendingRead || policyEditor.pendingNew) && <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-700 dark:text-amber-300"><p>Nội dung đang nhập chưa được lưu. Không tự ghi đè khi đọc bản khác hoặc tạo mới.</p><div className="flex gap-2 mt-2"><ArcButton type="button" variant="secondary" size="sm" onClick={()=>policyEditor.pendingRead ? policyEditor.read(policyEditor.pendingRead,true):policyEditor.newPolicy(true)}>Bỏ nội dung chưa lưu để tiếp tục</ArcButton><ArcButton type="button" variant="secondary" size="sm" onClick={policyEditor.cancelRead}>Giữ nội dung đang nhập</ArcButton></div></div>}
          {(error || actionMessage) && <p role="alert" className="text-rose-600 dark:text-rose-400">{error || actionMessage}</p>}
          <div className="space-y-2"><span className="font-semibold block">Chính sách đã lưu</span><div className="flex flex-wrap items-center gap-2"><div className="w-40"><RgSelect hideLabel label="Nhóm chính sách" value={referenceKind} onValueChange={val=>{setReferenceKind(val as 'drafts'|'revisions');setReference('')}} options={[{ value: 'revisions', label: 'Đã xuất bản' }, { value: 'drafts', label: 'Dự thảo' }]} /></div><div className="min-w-0 flex-1"><RgSelect hideLabel label="Chính sách đã lưu" placeholder={loading?'Đang đọc…':available.length?'Chọn chính sách':policyReadFailed?'Không tải được chính sách trong nhóm này':'Chưa có chính sách trong nhóm này'} value={reference} onValueChange={setReference} disabled={loading || !available.length} options={[{ value: '', label: loading?'Đang đọc…':available.length?'Chọn chính sách':policyReadFailed?'Không tải được chính sách trong nhóm này':'Chưa có chính sách trong nhóm này' }, ...available.map(p=>({ value: p.id, label: `${p.checklistVersion?.trim() || fastTrackPolicyVersion(undefined,p.revision)}${p.revision!=null ? ` · ${p.state==='REVOKED'?'Đã thu hồi':'Đã xuất bản'}` : ' · Dự thảo'}` }))]} /></div><ArcButton type="button" variant="secondary" size="sm" disabled={policyEditor.pending || policyEditor.busy || !available.some(p=>p.id===reference)} onClick={readReference}>Đọc</ArcButton></div>{notice && <p role="status">{notice}</p>}</div>
          <div>
            <RgSelect
              label="Loại hư hỏng"
              required
              aria-label="Loại hư hỏng chính sách"
              placeholder={loading?'Đang đọc danh mục…':types.length?'Chọn loại hư hỏng':'Chưa có danh mục loại hư hỏng'}
              value={type}
              disabled={loading || !types.length || locked}
              onValueChange={val=>{setType(val);setRuleSelection(previous=>({...previous,stopConditions:previous.stopConditions.filter(code=>savedStops.includes(code))}))}}
              options={[
                { value: '', label: loading?'Đang đọc danh mục…':types.length?'Chọn loại hư hỏng':'Chưa có danh mục loại hư hỏng' },
                ...(type && (policyEditor.record || policyEditor.pending) && !types.some(t=>t.code===type) ? [{ value: type, label: fastTrackTypeName(type,{}) }] : []),
                ...types.map(t=>({ value: t.code, label: fastTrackTypeName(t.code,{[t.code]:t.name}) })),
              ]}
            />
          </div>
          {unsupportedPending && <p role="alert" className="text-rose-600 dark:text-rose-400">{policyEditor.pending ? 'Quy tắc trong journal đang chờ không khớp đơn vị runtime. Giữ nguyên body/key; chưa gửi lại hay tự chuyển đơn vị.' : 'Bản đang xem có quy tắc/đơn vị không khớp runtime. Giữ nguyên dữ liệu đã lưu, không tự chuyển đơn vị.'}</p>}
          <div>
            <RgInput
              label="Tên phiên bản danh sách kiểm tra"
              required
              type="text"
              value={formVersionName}
              onChange={(e) => setFormVersionName(e.target.value)}
              aria-label="Phiên bản danh sách kiểm tra"
              maxLength={200}
              disabled={locked}
              placeholder="Tên phiên bản danh sách kiểm tra áp dụng"
              className="font-mono font-bold"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <RgCheckbox
                aria-label="Áp dụng quy tắc diện tích"
                checked={ruleSelection.area}
                disabled={locked}
                onCheckedChange={checked=>setRuleSelection(previous=>({...previous,area:!!checked}))}
                label="Ngưỡng diện tích tối đa (m²)"
              />
              <RgNumberField
                hideLabel
                label="Ngưỡng diện tích tối đa"
                required={ruleSelection.area}
                disabled={!ruleSelection.area || locked}
                min={policyEditor.record?.measurements.find(r=>r.code==='Area')?.minimum || 0}
                max={99999999999999}
                step="any"
                value={formMaxArea}
                onValueChange={setFormMaxArea}
                unit="m²"
                className="font-bold"
              />
              {currentArea && !(ruleSelection.area && currentArea.minimum === 0 && currentArea.unit === 'm²' && formMaxArea.trim() && Number(formMaxArea) === currentArea.maximum) &&
                <span className="text-[10px] text-[var(--text-muted)] mt-0.5 block">Quy tắc đã lưu: {policyRuleText(currentArea)}</span>}
            </div>
            <div className="space-y-1.5">
              <RgCheckbox
                aria-label="Áp dụng quy tắc độ sâu"
                checked={ruleSelection.depth}
                disabled={locked}
                onCheckedChange={checked=>setRuleSelection(previous=>({...previous,depth:!!checked}))}
                label="Ngưỡng độ sâu tối đa"
              />
              <RgSelect
                hideLabel
                label="Đơn vị quy tắc độ sâu"
                value={ruleSelection.depthUnit}
                disabled={!ruleSelection.depth || locked}
                onValueChange={val=>{setRuleSelection(previous=>({...previous,depthUnit:val as 'mm'|'cm'|'m'}));setFormMaxDepth('')}}
                options={['mm','cm','m'].map(unit=>({ value: unit, label: {mm:'Milimét',cm:'Centimét',m:'Mét'}[unit] || unit }))}
              />
              <RgNumberField
                hideLabel
                label="Ngưỡng độ sâu tối đa"
                required={ruleSelection.depth}
                disabled={!ruleSelection.depth || locked}
                min={policyEditor.record?.measurements.find(r=>r.code==='DepressionDepth')?.minimum || 0}
                max={99999999999999}
                step="any"
                value={formMaxDepth}
                onValueChange={setFormMaxDepth}
                unit={ruleSelection.depthUnit}
                className="font-bold"
              />
              {currentDepth && !(ruleSelection.depth && policyRuleSupported(currentDepth) && currentDepth.minimum === 0 && currentDepth.unit === ruleSelection.depthUnit && formMaxDepth.trim() && Number(formMaxDepth) === currentDepth.maximum) &&
                <span className="text-[10px] text-[var(--text-muted)] mt-0.5 block">Quy tắc đã lưu: {policyRuleText(currentDepth)}</span>}
            </div>
          </div>

          {additionalRules.map(rule => <p key={rule.code} className="text-[var(--text-secondary)]">
            {rule.code === 'SlabFaultingHeight' ? 'Độ chênh cao giữa hai tấm' : rule.code === 'ShoulderErosionExtent' ? 'Phạm vi xói lở lề đường' : 'Quy tắc đo đã lưu'} · {policyRuleText(rule)}
          </p>)}

          {stopCodes.length > 0 && <div className="space-y-1">
            <RgMultiSelect
              label="Điều kiện dừng"
              placeholder="Chọn điều kiện dừng…"
              value={ruleSelection.stopConditions}
              disabled={locked}
              onValueChange={next=>setRuleSelection(previous=>({...previous,stopConditions:next}))}
              options={stopCodes.map(code=>({ value: code, label: code }))}
            />
            {ruleSelection.stopConditions.length > 0 && <p className="text-[10px] text-[var(--text-muted)] mt-1">Đội hiện trường phải kiểm tra các điều kiện dừng đã chọn trước khi xác nhận an toàn.</p>}
          </div>}

          {viewing ? <p className="text-[var(--text-secondary)] whitespace-pre-wrap break-words"><strong>{record?.publishReason ? 'Lý do ban hành' : 'Căn cứ và lý do đã lưu'}</strong> · {viewReason || 'Chưa có thông tin'}</p> : <div>
            <RgTextarea
              label="Ghi chú căn cứ & lý do ban hành"
              required
              rows={2}
              disabled={locked}
              maxLength={2000}
              aria-label="Căn cứ ban hành chính sách"
              value={formPolicyNote}
              onChange={(e) => setFormPolicyNote(e.target.value)}
              placeholder="Ghi rõ cơ sở điều chỉnh..."
            />
          </div>}

          {additionalReasons.map(item => <p key={item.label} className="text-[var(--text-secondary)] whitespace-pre-wrap break-words"><strong>{item.label}</strong> · {item.value}</p>)}

          {policyEditor.mode === 'view' && (policyEditor.record?.state === 'PUBLISHED' || !!revokePending) && <>
            <ArcButton type="button" variant="danger" size="sm" disabled={policyEditor.busy} onClick={() => setRevokeOpen(true)}>Thu hồi chính sách</ArcButton>
            <AppDialog open={revokeOpen} onOpenChange={setRevokeOpen} title="Thu hồi chính sách" size="sm"
              preventClose={policyEditor.busy} footer={<>
                <ArcButton type="button" variant="secondary" size="sm" disabled={policyEditor.busy} onClick={() => setRevokeOpen(false)}>Hủy</ArcButton>
                <ArcButton type="button" variant="danger" size="sm" disabled={policyEditor.busy || (!revokePending?.receipt && !revokeAcknowledged) || !revokeReason.trim()} onClick={async () => { if (policyEditor.record && await policyEditor.revoke(policyEditor.record, revokeReason)) setRevokeOpen(false) }}>{revokePending?'Đối chiếu yêu cầu thu hồi':'Xác nhận thu hồi chính sách'}</ArcButton>
              </>}>
              <RgTextarea label="Lý do thu hồi" required aria-label="Lý do thu hồi chính sách" value={revokeReason} maxLength={2000} disabled={policyEditor.busy || !!revokePending} onChange={e=>setRevokeReason(e.target.value)} />
              <RgCheckbox aria-label="Xác nhận ảnh hưởng thu hồi" checked={revokeAcknowledged} disabled={policyEditor.busy} onCheckedChange={checked=>setRevokeAcknowledged(!!checked)} label="Tôi hiểu bản thu hồi không được chọn cho lệnh mới. Nhiệm vụ cũ giữ nguyên pin; BE có thể chặn quyền thực hiện tiếp theo. Không tự thay policy của nhiệm vụ cũ." />
              {actionMessage && <p role="alert" className="text-[var(--danger)]">{actionMessage}</p>}
            </AppDialog>
          </>}
        </div>

        <StickyFormFooter
          left={
            <ArcButton onClick={onClose} type="button" variant="secondary" size="sm">
              Hủy bỏ
            </ArcButton>
          }
        >
          <ArcButton type="button" variant="secondary" size="sm" disabled={policyEditor.busy || policyEditor.pending} onClick={()=>policyEditor.newPolicy()}>
            Tạo chính sách mới
          </ArcButton>
          <ArcButton
            disabled={policyEditor.pending ? policyEditor.busy : !canCreate}
            onClick={() => handleApplyPolicy('DRAFT')}
            type="button"
            variant="secondary"
            size="sm"
            title="Lưu bản ghi dự thảo chính sách"
          >
            {policyEditor.pending?'Đối chiếu yêu cầu':policyEditor.mode==='draft'?'Lưu đúng dự thảo đang mở':'Lưu dự thảo'}
          </ArcButton>
          <ArcButton
            disabled={!canCreate}
            onClick={() => handleApplyPolicy('ACTIVATE')}
            type="button"
            size="sm"
            className="gap-1.5"
            title="Xuất bản phiên bản chính sách để chọn cho lệnh phù hợp; không cấp quyền thi công"
          >
            <CircleCheck aria-hidden size={14} />
            <span>Xuất bản chính sách</span>
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
