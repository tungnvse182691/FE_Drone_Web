import { businessLabel } from '../../../lib/businessLabel'
import React, { useCallback, useEffect, useState } from 'react'
import { verifiedVersionEtag } from '../../../api/versionEtag'
import { apiClient } from '../../../api/client'
import { exportError } from '../../../api/services/projectExportService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { Feedback, Field, Loading, PanelButton, PanelShell } from '../../../components/ui/PanelKit'
import { RgDatePicker } from '../../../components/ui/FormControls'
import type { RepairItem } from '../../../api/services/repairWorkflowService'

/**
 * PM nhập kế hoạch điều phối (không sửa phương án/checklist đã duyệt):
 * gói — GET/PUT /projects/{p}/repair-packages/{pkg}/planning {name,description,plannedDueAt,reason};
 * hạng mục — GET/PUT …/items/{item}/planning {plannedQuantity,plannedUnit,plannedMaterials,reason}. PUT cần If-Match của chính GET + Idempotency-Key.
 */
export const PlanningPanel: React.FC<{ projectId: string; packageId: string; items: RepairItem[]; onSaved?: () => void }> = ({ projectId, packageId, items, onSaved }) => {
  const [target, setTarget] = useState<string>('package') // 'package' | itemId
  const [etag, setEtag] = useState('')
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState(''), [description, setDescription] = useState(''), [due, setDue] = useState('')
  const [qty, setQty] = useState(''), [unit, setUnit] = useState(''), [materials, setMaterials] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(''), [message, setMessage] = useState('')
  const [readFailed, setReadFailed] = useState(false)
  const [minimal, setMinimal] = useState(false) // gói nhiều bên chịu trách nhiệm: BE chỉ trả mã/phiên bản, tên/mô tả/hạn = null
  const guard = useSubmitGuard()
  // Hạng mục nhận chuyển mang projectId gốc; URL dùng dự án chịu trách nhiệm hiện hành. Không đổi projectId, không thay bằng dữ liệu rỗng.
  const originProject = items.find((i) => i.projectId !== projectId)?.projectId
  const isPkg = target === 'package'
  const path = isPkg ? `/projects/${projectId}/repair-packages/${packageId}/planning` : `/projects/${projectId}/repair-packages/${packageId}/items/${target}/planning`

  const load = useCallback(async () => {
    setLoading(true); setError(''); setMessage(''); setEtag(''); setReadFailed(false); setMinimal(false)
    try {
      const r = await apiClient.get<any>(path)
      const rowVersion = r.data?.version
      const v = r.headers.etag == null ? `"${rowVersion}"` : verifiedVersionEtag(r.headers.etag, rowVersion)
      if (!v || !/^"[A-Za-z0-9+/]{11}="$/.test(v)) throw new Error('BE không trả phiên bản kế hoạch.')
      setEtag(v)
      if (isPkg) { setMinimal(r.data.name == null && r.data.description == null && r.data.plannedDueAt == null && r.data.createdBy == null && r.data.createdAt == null); setName(r.data.name || ''); setDescription(r.data.description || ''); setDue(r.data.plannedDueAt ? String(r.data.plannedDueAt).slice(0, 10) : '') }
      else { setQty(r.data.plannedQuantity != null ? String(r.data.plannedQuantity) : ''); setUnit(r.data.plannedUnit || ''); setMaterials(r.data.plannedMaterials || '') }
    } catch (e) { setReadFailed(true); setError(`Không đọc được kế hoạch: ${exportError(e)}`) } finally { setLoading(false) }
  }, [path, isPkg])
  useEffect(() => { void load() }, [load])

  const problem = (() => {
    if (!reason.trim()) return 'Cần nhập lý do.'
    if (isPkg) { if (name.length > 255) return 'Tên gói tối đa 255 ký tự.'; if (description.length > 4000) return 'Mô tả tối đa 4.000 ký tự.'; return '' }
    const q = qty.trim()
    if (!!q !== !!unit.trim()) return 'Khối lượng và đơn vị phải nhập cùng nhau (hoặc bỏ trống cả hai để xóa).'
    if (q && !(Number(q) > 0 && /^\d+(\.\d{1,6})?$/.test(q))) return 'Khối lượng phải > 0, tối đa 6 số lẻ.'
    if (unit.length > 32) return 'Đơn vị tối đa 32 ký tự.'
    if (materials.length > 4000) return 'Vật tư tối đa 4.000 ký tự.'
    return ''
  })()

  const save = async () => {
    if (problem || !etag || !guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const body = isPkg
        ? { name: name.trim() || null, description: description.trim() || null, plannedDueAt: due ? new Date(`${due}T00:00:00Z`).toISOString() : null, reason: reason.trim() }
        : { plannedQuantity: qty.trim() ? Number(qty) : null, plannedUnit: unit.trim() || null, plannedMaterials: materials.trim() || null, reason: reason.trim() }
      await apiClient.put(path, body, { headers: { 'Idempotency-Key': crypto.randomUUID(), 'If-Match': etag } })
      setMessage('Đã lưu kế hoạch.'); setReason(''); await load(); onSaved?.()
    } catch (e: any) {
      const c = e?.response?.data?.code
      setError(c === 'concurrency_conflict' ? 'Kế hoạch đã thay đổi. Đã tải lại; xác nhận lại rồi gửi.' : exportError(e))
      if (c === 'concurrency_conflict') await load()
    } finally { setBusy(false); guard.release() }
  }

  return (
    <PanelShell icon="event_note" title="Kế hoạch điều phối (PM)" data-testid="planning-panel">
      <select aria-label="Đối tượng lập kế hoạch" className="rg-field !w-auto" value={target} disabled={busy} onChange={(e) => { setTarget(e.target.value); setReason('') }}>
        <option value="package">Gói sửa chữa</option>
        {items.map((i, index) => <option key={i.id} value={i.id}>Hạng mục {index + 1}</option>)}
      </select>
      {loading && <Loading>Đang đọc kế hoạch…</Loading>}
      <Feedback error={error} message={message} />
      {readFailed && !loading && (
        <div className="rg-alert rg-alert-warn" data-testid="planning-read-failed"><p className="min-w-0 break-words">Không đọc được kế hoạch — đây không phải trạng thái "chưa nhập kế hoạch". {originProject ? `Hồ sơ thuộc dự án gốc …${originProject.slice(-8)}; dự án chịu trách nhiệm hiện hành (đang xem) là …${projectId.slice(-8)}. Máy chủ không trả kế hoạch cho đúng dự án chịu trách nhiệm hiện hành (xem mã lỗi ở trên); FE không tự đổi dự án hay dùng dữ liệu thay thế. Kế hoạch theo hạng mục nhận chuyển đọc được ở khối "Hồ sơ nghĩa vụ nhận chuyển" khi BE cho phép.` : 'Kiểm tra quyền/dự án rồi thử lại.'}</p><PanelButton onClick={() => { void load() }}>Thử lại</PanelButton></div>
      )}
      {!loading && etag && isPkg && minimal && !!originProject && (
        <div className="rg-alert rg-alert-warn" data-testid="planning-minimal"><p className="min-w-0 break-words">Gói có nhiều bên chịu trách nhiệm (dự án gốc …{originProject.slice(-8)}; dự án chịu trách nhiệm hiện hành …{businessLabel(projectId)}): máy chủ chỉ trả mã và phiên bản của gói, không trả tên, mô tả, hạn kế hoạch cho dự án này. Phần này không hiển thị vì chưa được cấp quyền đọc (không phải "chưa nhập kế hoạch") và không sửa tại đây. Dùng kế hoạch theo hạng mục để xem phần thuộc trách nhiệm của dự án.</p></div>
      )}
      {!loading && etag && !(isPkg && minimal && !!originProject) && (
        <div className="space-y-3">
          {isPkg ? (
            <>
              <Field label="Tên gói" span=""><input aria-label="Tên gói" className="rg-field" maxLength={255} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} /></Field>
              <Field label="Mô tả" span=""><textarea aria-label="Mô tả gói" className="rg-field" rows={2} maxLength={4000} value={description} disabled={busy} onChange={(e) => setDescription(e.target.value)} /></Field>
              <RgDatePicker label="Hạn kế hoạch" aria-label="Hạn kế hoạch" value={due} disabled={busy} onValueChange={setDue} />
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Khối lượng dự kiến" span=""><input aria-label="Khối lượng dự kiến" inputMode="decimal" className="rg-field" value={qty} disabled={busy} onChange={(e) => setQty(e.target.value)} /></Field>
                <Field label="Đơn vị (vd m2)" span=""><input aria-label="Đơn vị khối lượng" className="rg-field" maxLength={32} value={unit} disabled={busy} onChange={(e) => setUnit(e.target.value)} /></Field>
              </div>
              <Field label="Vật tư dự kiến" span=""><textarea aria-label="Vật tư dự kiến" className="rg-field" rows={2} maxLength={4000} value={materials} disabled={busy} onChange={(e) => setMaterials(e.target.value)} /></Field>
            </>
          )}
          <Field label="Lý do" span=""><input aria-label="Lý do lập kế hoạch" className="rg-field" maxLength={1000} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} /></Field>
          {reason.trim() && problem && <Feedback error={problem} />}
          <PanelButton variant="primary" loading={busy} disabled={busy || !!problem} onClick={() => { void save() }}>{busy ? 'Đang gửi…' : 'Lưu kế hoạch'}</PanelButton>
        </div>
      )}
    </PanelShell>
  )
}
