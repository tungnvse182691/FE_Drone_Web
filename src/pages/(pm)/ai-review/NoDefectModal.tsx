import React, { useEffect, useRef, useState } from 'react'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { useCaseReportMedia } from './useCaseReportMedia'
import { caseNoDefectService } from '../../../api/services/caseNoDefectService'
import { reportError } from './useCaseReportMedia'
import { useAuthStore } from '../../../store/authStore'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import { caseStationingLabel, formatCaseDate } from './drawerPresentation'
import type { TriageCase } from './types'

export interface NoDefectModalProps {
  isOpen: boolean
  onClose: () => void
  targetTriageCase: TriageCase | null
  noDefectReason: string
  setNoDefectReason: (r: string) => void
  onReviewNoDefect?: () => Promise<void>
  onConfirmNoDefect: (evidenceId?: string) => Promise<void> | void
}

export const NoDefectModal: React.FC<NoDefectModalProps> = ({
  isOpen,
  onClose,
  targetTriageCase,
  noDefectReason,
  setNoDefectReason,
  onConfirmNoDefect,
  onReviewNoDefect,
}) => {
  const media = useCaseReportMedia(), epoch = useAuthStore(state => state.authEpoch)
  const [evidenceId, setEvidenceId] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''), [showErrors, setShowErrors] = useState(false)
  useCaseNavigationState(isOpen && Boolean(noDefectReason || evidenceId), isOpen && busy)
  const [held, setHeld] = useState<ReturnType<typeof caseNoDefectService.pending>>(null)
  const scope = `${epoch}:${isOpen}:${targetTriageCase?.id}`, active = useRef(scope); active.current = scope
  const running = useRef(false)
  useEffect(() => {
    setEvidenceId(''); setBusy(false); setError(''); setShowErrors(false); running.current = false
    try { setHeld(targetTriageCase?.id ? caseNoDefectService.pending(targetTriageCase.id) : null) }
    catch (e) { setHeld(null); setError(reportError(e)) }
  }, [scope])
  const evidence = media && media.caseId === targetTriageCase?.id ? media.reports.flatMap(report => [...report.originalEvidence, ...report.supplements.flatMap(s => s.evidence)].map(item => ({reportId: report.reportId, item}))) : []
  const problems: Record<string, string> = {}
  if (!noDefectReason.trim()) problems.reason = 'Nhập lý do kết luận kỹ thuật (bắt buộc).'
  else if (noDefectReason.trim().length > 1000) problems.reason = 'Lý do tối đa 1.000 ký tự (đang nhập ' + noDefectReason.trim().length + ').'
  if (!evidenceId) problems.evidence = 'Chọn bằng chứng dùng để kết luận (bắt buộc).'
  else if (!evidence.some(e => e.item.evidenceId === evidenceId)) problems.evidence = 'Bằng chứng đã chọn không còn trong hồ sơ; chọn lại.'
  if (media?.reportsError) problems.source = 'Chưa đọc được bằng chứng của hồ sơ; tải lại trước khi gửi.'
  else if (media?.reportsLoading) problems.source = 'Đang đọc bằng chứng; chờ hoàn tất.'
  const fieldError = (k: string) => showErrors && problems[k] ? <p role="alert" data-testid={`nodefect-err-${k}`} className="text-[var(--danger)] font-semibold">{problems[k]}</p> : null
  const review = async () => {
    if (!onReviewNoDefect || running.current || !held?.rejected) return
    const selected = scope, oldEvidence = held.body.evidenceIds[0]
    running.current = true; setBusy(true)
    try {
      await onReviewNoDefect()
      if (active.current !== selected) return
      setHeld(null); setEvidenceId(oldEvidence); setError('Đã đọc lại Case OPEN và phiên bản mới. Kiểm tra bằng chứng/lý do trước khi tự xác nhận yêu cầu mới.')
    } catch (e) { if (active.current === selected) setError(reportError(e)) }
    finally { if (active.current === selected) { running.current = false; setBusy(false) } }
  }
  const modalBodyRef = useRef<HTMLDivElement>(null)
  const confirm = async () => {
    if (running.current || held?.rejected) return
    if (!held && Object.keys(problems).length) {
      setShowErrors(true)
      requestAnimationFrame(() => {
        const invalidEl = modalBodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], textarea, button[role="combobox"]')
        invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        invalidEl?.focus?.()
      })
      return
    }
    const selected = scope; running.current = true; setBusy(true); setError('')
    try { await onConfirmNoDefect(held?.body.evidenceIds[0] || evidenceId) }
    catch (e) { if (active.current === selected) { setError(reportError(e)); try { setHeld(caseNoDefectService.pending(targetTriageCase!.id)) } catch (readError) { setError(reportError(readError)) } } }
    finally { if (active.current === selected) { running.current = false; setBusy(false) } }
  }
  if (!isOpen || !targetTriageCase) return null

  return (
    <PageModalSlot
      isOpen={isOpen && Boolean(targetTriageCase)}
      onClose={busy ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: busy ? undefined : onClose },
        { label: 'Kết luận không có khiếm khuyết' },
      ]}
      title="Kết luận: Không có khiếm khuyết"
      subtitle="Yêu cầu bắt buộc giải trình kỹ thuật và chọn bằng chứng."
      backLabel="Quay lại"
    >
      <div ref={modalBodyRef} className="max-w-xl rg-holo-card p-6 space-y-4">

        <div className="space-y-3.5 text-xs">
          <div className="p-3 bg-[var(--surface-muted)] rounded-xl border border-[var(--border)] space-y-1">
            <span className="font-bold text-[var(--foreground)] block">Hồ sơ đang xem xét:</span>
            <span className="font-mono font-bold text-[var(--foreground)]">
              {targetTriageCase.code}{caseStationingLabel(targetTriageCase.stationing) ? ` (${caseStationingLabel(targetTriageCase.stationing)})` : ''}
            </span>
            <p className="text-[var(--text-secondary)]">{targetTriageCase.defect_title}</p>
            <p className="text-[11px] text-[var(--text-muted)]">Đây là kết luận Không có khiếm khuyết cho toàn bộ hồ sơ. Từ chối riêng một phản ánh nguồn là thao tác khác trong khung &ldquo;Quyết định nguồn phản ánh&rdquo;.</p>
          </div>

          <div className="space-y-1">
            <RgTextarea
              label="Lý do kết luận kỹ thuật"
              required
              aria-invalid={showErrors && Boolean(problems.reason)}
              maxLength={1000}
              description="Tối đa 1.000 ký tự."
              rows={3}
              disabled={busy || !!held}
              value={held?.body.reason || noDefectReason}
              onValueChange={setNoDefectReason}
              placeholder="Ghi rõ lý do: ví dụ vết nước đọng bề mặt, bùn đất rác rãnh mép đường, không cấu thành nứt vỡ kết cấu mặt đường bê tông xi măng..."
            />
            {fieldError('reason')}
          </div>

          <div className="space-y-1">
            <RgSelect
              label="Bằng chứng dùng để kết luận"
              required
              aria-label="Bằng chứng kết luận Không có lỗi"
              placeholder="Chọn bằng chứng trong hồ sơ đã đọc"
              value={held?.body.evidenceIds[0] || evidenceId}
              disabled={busy || !!held || media?.reportsLoading}
              onValueChange={setEvidenceId}
              options={[
                ...evidence.map((e, i) => ({
                  value: e.item.evidenceId,
                  label: `${e.item.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'} ${i + 1}${formatCaseDate(e.item.capturedAt) ? ` · ${formatCaseDate(e.item.capturedAt)}` : ''}`,
                })),
                ...(held && !evidence.some(e => e.item.evidenceId === held.body.evidenceIds[0])
                  ? [{ value: held.body.evidenceIds[0], label: 'Bằng chứng của yêu cầu đang chờ' }]
                  : []),
              ]}
            />
            {fieldError('evidence')}
          </div>
          {fieldError('source')}
          {media?.reportsLoading && <p role="status">Đang đọc bằng chứng…</p>}
          {media?.reportsError && <p role="alert" className="text-[var(--danger)]">{media.reportsError}</p>}
          {!media?.reportsLoading && !media?.reportsError && !evidence.length && <p className="text-[var(--text-muted)]">Chưa có bằng chứng được phép đọc để kết luận.</p>}
          {held?.rejected && onReviewNoDefect && <button type="button" disabled={busy} onClick={() => { void review() }} className="text-xs underline cursor-pointer text-[var(--accent-ink)]">Đọc lại Case và chuẩn bị yêu cầu mới</button>}
          {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
          {held && <p role="status">{held.received ? 'Đã nhận phản hồi lệnh; chỉ đọc lại kết quả.' : held.rejected ? 'Lệnh bị từ chối; giữ lý do và bằng chứng để đối chiếu.' : 'Chưa rõ kết quả; thử lại giữ nguyên yêu cầu.'}</p>}
          <div className="p-3 bg-rose-500/12 rounded-xl border border-rose-500/30 text-[11px] text-[var(--foreground)] flex items-start gap-2">
            <Icon name="warning" size={16} className="text-[var(--danger)] shrink-0 mt-0.5" />
            <span>
              Kết luận nội bộ dựa trên bằng chứng đã chọn. Thao tác này chưa công bố hoặc gửi kết quả cho người phản ánh.
            </span>
          </div>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            variant="danger"
            size="sm"
            loading={busy}
            onClick={() => {
              void confirm()
            }}
            disabled={busy || !!held?.rejected}
          >
            <Icon name="check" size={16} />
            <span>
              {busy
                ? 'Đang xử lý…'
                : held?.received
                ? 'Đọc lại kết quả kết luận'
                : held
                ? 'Thử lại đúng yêu cầu'
                : 'Xác nhận không có khiếm khuyết'}
            </span>
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
