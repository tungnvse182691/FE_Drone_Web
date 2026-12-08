import type { CaseEvidenceRequestState } from './useCaseEvidenceRequest'
import React, { useEffect, useRef, useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { caseStationingLabel } from './drawerPresentation'

export interface RequestSurveyModalProps {
  onClose: () => void
  targetTriageCase: TriageCase
  surveyReason: string
  setSurveyReason: (reason: string) => void
  evidenceRequest: CaseEvidenceRequestState
}

export const RequestSurveyModal: React.FC<RequestSurveyModalProps> = ({
  onClose,
  targetTriageCase,
  surveyReason,
  setSurveyReason,
  evidenceRequest,
}) => {
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const { busy, pending, blockedReason, message } = evidenceRequest
  useCaseNavigationState(!pending && !message && Boolean(surveyReason.trim()), busy)
  const close = () => { if (!busy) onClose() }
  useEffect(() => {
    if (message && !busy && !pending) onClose()
  }, [message, busy, pending, onClose])

  const trimmedReason = surveyReason.trim()
  const reasonError = submitAttempted && !trimmedReason
    ? 'Vui lòng nhập lý do kỹ thuật yêu cầu bổ sung bằng chứng.'
    : trimmedReason.length > 1000
      ? `Lý do tối đa 1.000 ký tự (đang nhập ${trimmedReason.length}).`
      : ''

  const modalBodyRef = useRef<HTMLDivElement>(null)
  const handleConfirm = () => {
    setSubmitAttempted(true)
    if (!trimmedReason || trimmedReason.length > 1000) {
      requestAnimationFrame(() => {
        const invalidEl = modalBodyRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], textarea')
        invalidEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        invalidEl?.focus?.()
      })
      return
    }
    if (evidenceRequest.canRequest) void evidenceRequest.execute()
  }

  return (
    <PageModalSlot
      isOpen
      onClose={close}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: close },
        { label: 'Yêu cầu bổ sung bằng chứng' },
      ]}
      title="Yêu cầu bổ sung bằng chứng khảo sát"
      backLabel="Quay lại"
    >
      <div ref={modalBodyRef} className="max-w-xl rg-holo-card p-6 space-y-4">

        <div className="space-y-4 text-xs">
          {/* Target Defect Info Card */}
          <div className="p-3 bg-[var(--surface-muted)] rounded-xl border border-[var(--border)] space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-[var(--foreground)]">{targetTriageCase.code}</span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30">
                {targetTriageCase.source_label}
              </span>
            </div>
            <div className="font-semibold text-[var(--foreground)]">{targetTriageCase.defect_title}</div>
            <div className="text-[var(--text-secondary)] text-[11px]">
              {caseStationingLabel(targetTriageCase.stationing) && (
                <>
                  Lý trình:{' '}
                  <span className="font-medium text-[var(--foreground)]">
                    {caseStationingLabel(targetTriageCase.stationing)}{targetTriageCase.lane ? ` (${targetTriageCase.lane})` : ''}
                  </span>{' '}
                  •{' '}
                </>
              )}
              Tuyến: <span className="font-medium text-[var(--foreground)]">{targetTriageCase.project_name}</span>
            </div>
          </div>

          {/* Lý do kỹ thuật yêu cầu bổ sung bằng chứng (Bắt buộc) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--foreground)]">
                Lý do kỹ thuật yêu cầu bổ sung bằng chứng <span className="text-[var(--danger)]">*</span>
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">Bắt buộc · tối đa 1.000 ký tự</span>
            </div>

            {/* Quick Tags */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                'Ảnh bị mờ / che khuất tầm nhìn',
                'Cần đo độ sâu lòng hố và kích thước thực tế',
                'Nghi ngờ nứt kết cấu tầng dưới',
                'Cần xác định lại chính xác lý trình Km',
                'Góc chụp xiên chưa đủ cơ sở thẩm định',
              ].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setSurveyReason(surveyReason ? surveyReason + ". " + tag : tag)}
                  disabled={busy || pending}
                  className="px-2 py-0.5 rounded-full bg-[var(--surface-muted)] hover:bg-[var(--hover-bg)] text-[var(--text-secondary)] text-[10px] font-medium transition-colors cursor-pointer border border-[var(--border)]"
                >
                  + {tag}
                </button>
              ))}
            </div>

            <RgTextarea
              aria-label="Lý do kỹ thuật yêu cầu bổ sung bằng chứng"
              rows={3}
              maxLength={1000}
              error={reasonError || evidenceRequest.reasonError || undefined}
              disabled={busy || pending}
              value={evidenceRequest.pendingReason ?? surveyReason}
              onValueChange={setSurveyReason}
              placeholder="Ví dụ: Ảnh người dân gửi góc xiên và bị ngược sáng, cần bổ sung ảnh cận cảnh và số đo hiện trường..."
            />
          </div>

          {blockedReason && <p role="status">{blockedReason}</p>}
          {evidenceRequest.error && !evidenceRequest.reasonError && <p role="alert" className="text-[var(--danger)]">{evidenceRequest.error}</p>}
          {evidenceRequest.comparison && <p role="status">{evidenceRequest.comparison}</p>}
          {evidenceRequest.retry && <button type="button" disabled={busy} onClick={evidenceRequest.retry} className="rg-btn">{evidenceRequest.retryLabel}</button>}
          {evidenceRequest.read && <button type="button" disabled={busy} onClick={evidenceRequest.read} className="rg-btn">Đọc lại hồ sơ để đối chiếu</button>}
          {evidenceRequest.accept && <button type="button" disabled={busy} onClick={() => { setSurveyReason(evidenceRequest.pendingReason ?? surveyReason); evidenceRequest.accept?.() }} className="rg-btn">Giữ lý do, tiếp tục với hồ sơ vừa đọc</button>}
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={close} disabled={busy}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            disabled={busy || pending || !!blockedReason}
            onClick={handleConfirm}
            className="gap-1.5"
          >
            <Icon name="check" size={16} />
            <span>Ghi yêu cầu bổ sung bằng chứng</span>
          </ArcButton>
        </StickyFormFooter>
      </div>
    </PageModalSlot>
  )
}
