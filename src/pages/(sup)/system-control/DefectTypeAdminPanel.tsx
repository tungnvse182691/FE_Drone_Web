import React, { useCallback, useEffect, useState } from 'react'
import { defectTypeAdminService, type DefectTypeAdmin } from '../../../api/services/defectTypeAdminService'
import { exportError } from '../../../api/services/projectExportService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { Empty, Feedback, Field, Loading, PanelButton, Pill, SectionTitle } from '../../../components/ui/PanelKit'

const DEFAULT_DEFECT_VI: Record<string, { name: string; description: string }> = {
  ALLIGATOR_CRACK: {
    name: 'Nứt da cá sấu',
    description: 'Hệ thống vết nứt liên kết dạng lưới trên bề mặt đường do mỏi kết cấu hoặc suy yếu nền.',
  },
  LONGITUDINAL_CRACK: {
    name: 'Nứt dọc mặt đường',
    description: 'Vết nứt chạy song song với tim tuyến mặt đường.',
  },
  OBLIQUE_CRACK: {
    name: 'Nứt xiên mặt đường',
    description: 'Vết nứt tạo góc chéo so với tim tuyến mặt đường.',
  },
  POTHOLE: {
    name: 'Ổ gà',
    description: 'Hố bong bật cục bộ trên mặt đường gây mất an toàn giao thông.',
  },
  REPAIR_PATCH: {
    name: 'Vết vá sửa chữa hiện hữu',
    description: 'Vị trí mặt đường đã được vá hoặc sửa chữa trước đó cần theo dõi tình trạng.',
  },
  TRANSVERSE_CRACK: {
    name: 'Nứt ngang mặt đường',
    description: 'Vết nứt chạy vuông góc với tim tuyến mặt đường.',
  },
}

const isEnglishDefault = (value?: string | null) =>
  !value?.trim() || /^[A-Za-z0-9\s.,:;'"()/_-]+$/.test(value.trim())

/**
 * Việt hóa 6 loại hư hỏng mặc định để hiển thị nhất quán trên toàn hệ thống,
 * đồng thời giữ nguyên tên/mô tả tiếng Việt hoặc loại do người dùng tự tạo.
 * Tuyệt đối không thay đổi machine code hoặc mapping AI.
 */
export function localizeDefectType(code: string, name?: string | null, description?: string | null) {
  const preset = DEFAULT_DEFECT_VI[code.toUpperCase()]
  if (!preset) {
    return { name: name?.trim() || code, description: description?.trim() || '' }
  }
  return {
    name: isEnglishDefault(name) ? preset.name : name!.trim(),
    description: isEnglishDefault(description) ? preset.description : description!.trim(),
  }
}

/** Supervisor quản trị danh mục loại hư hỏng (mã bất biến; ngừng áp dụng giữ hàng dữ liệu cho hồ sơ cũ). */
export const DefectTypeAdminPanel: React.FC = () => {
  const [rows, setRows] = useState<DefectTypeAdmin[] | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState<string>('') // '' = không sửa, '__new' = thêm mới, còn lại = code
  const [code, setCode] = useState(''), [name, setName] = useState(''), [description, setDescription] = useState(''), [isActive, setIsActive] = useState(true), [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const guard = useSubmitGuard()

  const load = useCallback(async () => {
    try { setRows(await defectTypeAdminService.list()); setError('') } catch (e) { setRows([]); setError(`Không đọc được danh mục: ${exportError(e)}`) }
  }, [])
  useEffect(() => { void load() }, [load])

  const begin = (row?: DefectTypeAdmin) => {
    setMessage(''); setError(''); setReason('')
    if (row) { setEditing(row.code); setCode(row.code); setName(row.name); setDescription(row.description || ''); setIsActive(row.isActive) }
    else { setEditing('__new'); setCode(''); setName(''); setDescription(''); setIsActive(true) }
  }
  const save = async () => {
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const input = { name, description, isActive, reason }
      if (editing === '__new') await defectTypeAdminService.create(code, input)
      else await defectTypeAdminService.update(rows!.find((r) => r.code === editing)!, input)
      setMessage(editing === '__new' ? 'Đã thêm loại hư hỏng.' : 'Đã cập nhật loại hư hỏng.'); setEditing(''); await load()
    } catch (e: any) {
      const c = e?.response?.data?.code
      setError(c === 'defect_type_code_exists' ? 'Mã đã tồn tại.' : c === 'concurrency_conflict' ? 'Mục đã thay đổi. Tải lại danh mục rồi xác nhận lại trước khi gửi.' : exportError(e))
      if (c === 'concurrency_conflict') await load()
    } finally { setBusy(false); guard.release() }
  }

  return (
    <div className="space-y-3" data-testid="defect-type-admin">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionTitle icon="category">Quản trị loại hư hỏng mặt đường (Giám sát)</SectionTitle>
        <PanelButton variant="primary" disabled={busy || editing !== ''} onClick={() => begin()}>Thêm loại hư hỏng</PanelButton>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        Mã kỹ thuật là cố định sau khi tạo để giữ toàn vẹn dữ liệu lịch sử. Thêm loại hư hỏng mới chỉ mở rộng danh mục nghiệp vụ và không tự động huấn luyện lại mô hình AI.
      </p>
      <Feedback error={error} message={message} />
      {rows === null && <Loading>Đang tải danh mục từ máy chủ…</Loading>}
      {rows && rows.length === 0 && !error && <Empty icon="category">Chưa có loại hư hỏng trong danh mục.</Empty>}
      {editing && (
        <div className="rg-subcard space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Mã kỹ thuật (cố định sau khi tạo)" span=""><input aria-label="Mã loại hư hỏng" className="rg-field uppercase font-mono" value={code} disabled={busy || editing !== '__new'} maxLength={80} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
            <Field label="Tên hiển thị" span=""><input aria-label="Tên loại hư hỏng" className="rg-field" value={name} disabled={busy} maxLength={150} onChange={(e) => setName(e.target.value)} /></Field>
          </div>
          <Field label="Mô tả nghiệp vụ" span=""><textarea aria-label="Mô tả loại hư hỏng" className="rg-field" rows={2} value={description} disabled={busy} maxLength={2000} onChange={(e) => setDescription(e.target.value)} /></Field>
          <label className="flex items-center gap-2 text-xs text-[var(--foreground)]"><input type="checkbox" checked={isActive} disabled={busy} onChange={(e) => setIsActive(e.target.checked)} />Đang áp dụng (bỏ chọn để ngừng áp dụng; hồ sơ cũ vẫn giữ tham chiếu)</label>
          <Field label="Lý do thay đổi (bắt buộc)" span=""><input aria-label="Lý do thay đổi danh mục" className="rg-field" value={reason} disabled={busy} maxLength={1000} onChange={(e) => setReason(e.target.value)} /></Field>
          <div className="flex gap-2">
            <PanelButton variant="primary" loading={busy} disabled={busy || !name.trim() || !reason.trim() || (editing === '__new' && !code.trim())} onClick={() => { void save() }}>{busy ? 'Đang gửi…' : 'Lưu thay đổi'}</PanelButton>
            <PanelButton disabled={busy} onClick={() => setEditing('')}>Hủy</PanelButton>
          </div>
        </div>
      )}
      {rows && rows.length > 0 && (
        <ul className="space-y-2.5">
          {rows.map((r) => {
            const loc = localizeDefectType(r.code, r.name, r.description)
            return (
              <li key={r.code} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--foreground)]">{loc.name}</span>
                    <span className="font-mono text-[11px] text-[var(--text-muted)] bg-[var(--surface-raised)] px-2 py-0.5 rounded border border-[var(--border)]">{r.code}</span>
                  </div>
                  {loc.description && <p className="text-xs text-[var(--text-secondary)]">{loc.description}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Pill tone={r.isActive ? 'ok' : 'neutral'}>{r.isActive ? 'Đang áp dụng' : 'Ngừng áp dụng'}</Pill>
                  <PanelButton disabled={busy || editing !== ''} onClick={() => begin(r)} aria-label={`Sửa ${r.code}`}>Sửa</PanelButton>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
