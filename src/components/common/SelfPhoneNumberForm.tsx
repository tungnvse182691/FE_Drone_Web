import React, { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { getPhoneSessionKey, selfPhoneService, type SelfPhoneNumberFact } from '../../api/services/profileService'

export const SelfPhoneNumberForm: React.FC = () => {
  const queryClient = useQueryClient()
  const session = getPhoneSessionKey()
  const active = useRef(true)
  const busy = useRef(false)
  const [fact, setFact] = useState<SelfPhoneNumberFact | null>(null)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pending, setPending] = useState(selfPhoneService.pending())
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const current = () => active.current && session === getPhoneSessionKey()

  const read = async (keepDraft: boolean, signal?: AbortSignal) => {
    const next = await selfPhoneService.read(signal)
    if (!current() || signal?.aborted) return
    setFact(next)
    setPending(selfPhoneService.pending())
    if (!keepDraft) setDraft(selfPhoneService.pending()?.phoneNumber || next.phoneNumber || '')
  }

  useEffect(() => {
    active.current = true
    const controller = new AbortController()
    read(false, controller.signal)
      .catch(err => { if (current() && !controller.signal.aborted) setError(err?.message || 'Không tải được số điện thoại.') })
      .finally(() => { if (current() && !controller.signal.aborted) setLoading(false) })
    return () => { active.current = false; controller.abort() }
  }, [session])

  const refresh = async () => {
    if (busy.current) return
    busy.current = true
    setLoading(true)
    setError('')
    try { await read(true) }
    catch (err: any) { if (current()) setError(err?.message || 'Không tải được số điện thoại.') }
    finally { if (current()) { busy.current = false; setLoading(false) } }
  }

  const save = async (replay = false) => {
    if (busy.current || !fact) return
    const command = selfPhoneService.pending()
    if (!replay && !/^\+?[0-9]{7,15}$/.test(draft.trim())) {
      setError('Số điện thoại cần 7–15 chữ số, có thể bắt đầu bằng +.')
      return
    }
    busy.current = true
    setSaving(true)
    setError('')
    setMessage('')
    let committed = false
    try {
      await selfPhoneService.save(command?.phoneNumber || draft, command?.etag || fact.etag, replay)
      committed = true
      await read(false)
      void queryClient.invalidateQueries({ queryKey: ['profile-me'] })
      if (current()) setMessage('Đã lưu số điện thoại. Trạng thái xác minh hiển thị theo dữ liệu hiện tại.')
    } catch (err: any) {
      if (!current()) return
      const status = err.response?.status
      const code = err.response?.data?.code
      const detail = err.response?.data?.detail || err.message || 'Không thể cập nhật số điện thoại.'
      if (status === 412) {
        setError('Dữ liệu đã thay đổi (412). Đang tải bản hiện tại; bản nháp được giữ để bạn đối chiếu rồi xác nhận lưu lại.')
        try { await read(true) }
        catch { if (current()) { setFact(null); setError('Không tải được phiên bản mới sau 412. Bản nháp vẫn được giữ; hãy tải lại trước khi lưu.') } }
      } else {
        const text = committed ? 'Đã nhận 204 nhưng chưa tải lại được số điện thoại. Hãy tải lại để đối chiếu.'
          : status === 400 ? 'Số điện thoại hoặc dữ liệu gửi không hợp lệ (400).'
          : status === 403 ? code === 'csrf_failed' ? 'Phiên bảo mật CSRF không hợp lệ. Hãy đăng nhập lại trước khi lưu.' : 'Tài khoản không có quyền cập nhật số điện thoại (403).'
          : status === 428 ? 'Thiếu điều kiện ETag (428); hãy tải lại trước khi lưu.'
          : status === 409 ? 'Xung đột lệnh cập nhật (409). Không tự gửi lại hoặc thay khóa; hãy tải lại và kiểm tra nguyên nhân.'
          : detail
        setError(`${text}${code ? ` [${code}]` : ''}`)
        if (committed || status === 409 || status === 428) setFact(null)
      }
    } finally {
      if (current()) {
        setPending(selfPhoneService.pending())
        setSaving(false)
        busy.current = false
      }
    }
  }

  return (
    <div data-testid="self-phone-form" className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="self-phone-number" className="block text-xs font-bold text-[var(--foreground)] uppercase tracking-wider">
          Số điện thoại liên hệ
        </label>
        {fact && (
          <span
            data-testid="self-phone-status"
            className="text-[11px] font-medium text-[var(--text-secondary)]"
          >
            {fact.phoneNumberConfirmed ? 'Đã xác minh' : 'Chưa xác minh'}
          </span>
        )}
      </div>
      {loading && <p role="status" className="text-xs text-[var(--text-muted)]">Đang tải số điện thoại...</p>}
      {fact && (
        <p className="text-xs text-[var(--text-secondary)]">
          Đang lưu: <span className="font-mono font-semibold text-[var(--foreground)]">{fact.phoneNumber || 'Chưa có số điện thoại'}</span>
        </p>
      )}
      <input
        id="self-phone-number"
        data-testid="self-phone-input"
        type="tel"
        value={draft}
        disabled={loading || saving || !!pending}
        onChange={event => setDraft(event.target.value)}
        autoComplete="tel"
        placeholder="VD: 0912345678 hoặc +84912345678"
        onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); void save() } }}
        className="rg-input w-full h-10 px-3 text-sm font-mono"
      />
      <p className="text-[11px] text-[var(--text-muted)]">7–15 chữ số, có thể bắt đầu bằng +. Số mới cần được xác minh; thao tác này không tự xác minh OTP.</p>
      {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
      {message && <p role="status" className="text-xs text-[var(--success)]">{message}</p>}
      {pending && <p role="alert" className="text-xs text-[var(--warning)]">Lệnh trước chưa rõ kết quả. Bản nháp, khóa và phiên bản được giữ trong phiên hiện tại. Tải lại dữ liệu để đối chiếu; chỉ gửi lại đúng lệnh khi bạn xác nhận.</p>}
      <div className="flex flex-wrap gap-2 pt-1">
        <ArcButton type="button" variant="primary" size="sm" disabled={loading || saving || !!pending || !fact} onClick={() => void save()} data-testid="self-phone-save-btn">
          {saving ? 'Đang lưu số điện thoại...' : 'Lưu số điện thoại'}
        </ArcButton>
        <ArcButton type="button" variant="secondary" size="sm" disabled={loading || saving} onClick={() => void refresh()}>
          Tải lại số điện thoại
        </ArcButton>
        {pending && (
          <ArcButton type="button" variant="secondary" size="sm" disabled={loading || saving || pending.busy || !fact} onClick={() => void save(true)}>
            Gửi lại đúng lệnh
          </ArcButton>
        )}
      </div>
    </div>
  )
}
