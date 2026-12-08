import React, { useEffect, useState } from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { Icon } from '../../../components/ui/Icon'
import type { TriageCase } from './types'

export interface RequestSurveyModalProps {
  isOpen: boolean
  onClose: () => void
  targetTriageCase: TriageCase | null
  surveyMode: 'MEASURE_ONLY' | 'DRONE_RESURVEY'
  setSurveyMode: (m: 'MEASURE_ONLY' | 'DRONE_RESURVEY') => void
  surveyReason: string
  setSurveyReason: React.Dispatch<React.SetStateAction<string>>
  surveyAssignedCrew: string
  setSurveyAssignedCrew: (crew: string) => void
  surveySlaHours: number
  setSurveySlaHours: (hours: number) => void
  onConfirmRequestSurvey: () => void
}

export const RequestSurveyModal: React.FC<RequestSurveyModalProps> = ({
  isOpen,
  onClose,
  targetTriageCase,
  surveyReason,
  setSurveyReason,
  onConfirmRequestSurvey,
}) => {
  const [submitAttempted, setSubmitAttempted] = useState(false)
  useEffect(() => {
    if (isOpen) setSubmitAttempted(false)
  }, [isOpen, targetTriageCase?.id])

  if (!isOpen || !targetTriageCase) return null

  const trimmedReason = surveyReason.trim()
  const reasonError = submitAttempted && !trimmedReason
    ? 'Vui lòng nhập lý do kỹ thuật yêu cầu bổ sung bằng chứng.'
    : trimmedReason.length > 1000
      ? `Lý do tối đa 1.000 ký tự (đang nhập ${trimmedReason.length}).`
      : ''

  const handleConfirm = () => {
    setSubmitAttempted(true)
    if (!trimmedReason || trimmedReason.length > 1000) return
    onConfirmRequestSurvey()
  }

  return (
    <PageModalSlot
      isOpen={isOpen && Boolean(targetTriageCase)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: onClose },
        { label: 'Yêu cầu bổ sung bằng chứng' },
      ]}
      title="Yêu cầu bổ sung bằng chứng khảo sát"
      subtitle="Ghi nhận kết luận cần bổ sung bằng chứng cho hồ sơ (chưa tự tạo nhiệm vụ hiện trường hoặc đợt bay)."
      backLabel="Quay lại"
    >
      <div className="max-w-xl rg-holo-card p-6 space-y-4">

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
              Lý trình:{' '}
              <span className="font-medium text-[var(--foreground)]">
                {targetTriageCase.stationing} ({targetTriageCase.lane})
              </span>{' '}
              • Tuyến: <span className="font-medium text-[var(--foreground)]">{targetTriageCase.project_name}</span>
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
                  onClick={() => setSurveyReason((prev) => (prev ? `${prev}. ${tag}` : tag))}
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
              error={reasonError || undefined}
              value={surveyReason}
              onValueChange={setSurveyReason}
              placeholder="Ví dụ: Ảnh người dân gửi góc xiên và bị ngược sáng, cần bổ sung ảnh cận cảnh và số đo hiện trường..."
            />
          </div>

          <p className="text-[11px] text-[var(--text-muted)] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 leading-relaxed">
            Thao tác này chỉ ghi nhận yêu cầu bổ sung bằng chứng trên hồ sơ tiếp nhận. Việc giao tổ đội đo đạc hiện trường hoặc lập đợt bay Drone sẽ thực hiện tại các màn hình điều phối tương ứng.
          </p>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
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
