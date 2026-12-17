import { ControlDialog } from './ControlDialog'
import React, { useCallback, useEffect, useState } from 'react'
import { defectTypeAdminService, type DefectTypeAdmin } from '../../../api/services/defectTypeAdminService'
import { exportError } from '../../../api/services/projectExportService'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { Empty, Feedback, Field, Loading, PanelButton, Pill } from '../../../components/ui/PanelKit'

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
    if (!name.trim() || !reason.trim() || (editing === '__new' && !code.trim())) return
    const row = rows?.find(item => item.code === editing)
    if (editing !== '__new' && !row) {
      setError('Mục đã chọn không còn trong danh mục. Hãy đóng và chọn lại.')
      return
    }
    if (!guard.acquire()) return
    setBusy(true); setError(''); setMessage('')
    try {
      const input = { name, description, isActive, reason }
      if (editing === '__new') await defectTypeAdminService.create(code, input)
      else if (row) await defectTypeAdminService.update(row, input)
      setMessage(editing === '__new' ? 'Đã thêm loại hư hỏng.' : 'Đã cập nhật loại hư hỏng.')
      await load()
      setEditing('')
    } catch (e: any) {
      const c = e?.response?.data?.code
      setError(c === 'defect_type_code_exists' ? 'Mã đã tồn tại.' : c === 'concurrency_conflict' ? 'Mục đã thay đổi. Tải lại danh mục rồi xác nhận lại trước khi gửi.' : exportError(e))
      if (c === 'concurrency_conflict') await load()
    } finally { setBusy(false); guard.release() }
  }

  return (
    <div data-testid="defect-type-admin">
      <header className="office-support-head">
        <h2 id="defect-catalog-title">Danh mục khiếm khuyết TCVN</h2>
        <div className="office-support-actions">
          {error && !editing && <PanelButton disabled={busy} onClick={() => void load()}>Tải lại</PanelButton>}
          <PanelButton variant="primary" disabled={busy} aria-haspopup="dialog" onClick={() => begin()}>Thêm loại hư hỏng</PanelButton>
        </div>
      </header>
      {!editing && <Feedback error={error} message={message} />}
      {rows === null && <Loading>Đang tải danh mục từ máy chủ…</Loading>}
      {rows && rows.length === 0 && !error && <Empty icon="category">Chưa có loại hư hỏng trong danh mục.</Empty>}
      <ControlDialog
        open={!!editing}
        title={editing === '__new' ? 'Thêm loại hư hỏng' : 'Sửa loại hư hỏng'}
        busy={busy}
        onClose={() => setEditing('')}
      >
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save() }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Mã (bất biến)" span=""><input aria-label="Mã loại hư hỏng" className="rg-field uppercase" value={code} disabled={busy || editing !== '__new'} maxLength={80} onChange={(e) => setCode(e.target.value.toUpperCase())} /></Field>
            <Field label="Tên" span=""><input aria-label="Tên loại hư hỏng" className="rg-field" value={name} disabled={busy} maxLength={150} onChange={(e) => setName(e.target.value)} /></Field>
          </div>
          <Field label="Mô tả" span=""><textarea aria-label="Mô tả loại hư hỏng" className="rg-field" rows={2} value={description} disabled={busy} maxLength={2000} onChange={(e) => setDescription(e.target.value)} /></Field>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={isActive} disabled={busy} onChange={(e) => setIsActive(e.target.checked)} />Đang áp dụng (bỏ chọn để ngừng áp dụng; hồ sơ cũ vẫn tham chiếu)</label>
          <Field label="Lý do" span=""><input aria-label="Lý do thay đổi danh mục" className="rg-field" value={reason} disabled={busy} maxLength={1000} onChange={(e) => setReason(e.target.value)} /></Field>
          <Feedback error={error} />
          <div className="office-support-actions">
            <PanelButton disabled={busy} onClick={() => setEditing('')}>Hủy</PanelButton>
            <PanelButton type="submit" variant="primary" loading={busy} disabled={busy || !name.trim() || !reason.trim() || (editing === '__new' && !code.trim())}>{busy ? 'Đang gửi…' : 'Lưu'}</PanelButton>
          </div>
        </form>
      </ControlDialog>
      {rows && rows.length > 0 && (
        <>
          <div className="office-support-row office-support-columns" aria-hidden="true">
            <span>STT</span><span>Tên / Mã loại hư hỏng</span><span>Trạng thái và thao tác</span>
          </div>
          <ul>
            {rows.map((row, index) => (
              <li key={row.code} className="office-support-row">
                <span className="office-support-number" aria-label={`STT ${index + 1}`}>{index + 1}</span>
                <div>
                  <strong className="office-support-title">{row.name}</strong>
                  <span className="office-support-meta office-support-code">{row.code}</span>
                  {row.description && <span className="office-support-meta">{row.description}</span>}
                </div>
                <div className="office-support-actions">
                  <Pill tone={row.isActive ? 'ok' : 'neutral'}>{row.isActive ? 'Đang áp dụng' : 'Ngừng áp dụng'}</Pill>
                  <PanelButton disabled={busy} aria-haspopup="dialog" onClick={() => begin(row)} aria-label={`Sửa ${row.code}`}>Sửa</PanelButton>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
