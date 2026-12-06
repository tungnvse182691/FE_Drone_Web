import React from 'react'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgSelect, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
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
  surveyMode,
  setSurveyMode,
  surveyReason,
  setSurveyReason,
  surveyAssignedCrew,
  setSurveyAssignedCrew,
  surveySlaHours,
  setSurveySlaHours,
  onConfirmRequestSurvey,
}) => {
  if (!isOpen || !targetTriageCase) return null

  return (
    <PageModalSlot
      isOpen={isOpen && Boolean(targetTriageCase)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: onClose },
        { label: 'Lệnh khảo sát & đo đạc bổ sung' },
      ]}
      title="Lệnh khảo sát & đo đạc bổ sung"
      subtitle="Ghi yêu cầu bổ sung bằng chứng; chưa tạo hoặc giao nhiệm vụ."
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

          {/* 1. Chọn hình thức khảo sát */}
          <div className="space-y-1.5">
            <label className="font-bold text-[var(--foreground)] block">
              1. Hình thức khảo sát / đo đạc lại: <span className="text-[var(--danger)]">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`p-3 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                  surveyMode === 'MEASURE_ONLY'
                    ? 'bg-blue-500/12 border-blue-500/50 ring-1 ring-blue-500/40'
                    : 'bg-[var(--surface-raised)] border-[var(--border)] hover:bg-[var(--hover-bg)]'
                }`}
              >
                <div className="flex items-start gap-2">
                  <input disabled
                    type="radio"
                    name="survey_mode"
                    checked={surveyMode === 'MEASURE_ONLY'}
                    onChange={() => {
                      setSurveyMode('MEASURE_ONLY')
                      setSurveyAssignedCrew('Tổ đo đạc hiện trường 01 (Km 1020 - Km 1035)')
                    }}
                    className="mt-0.5 accent-blue-600"
                  />
                  <div>
                    <span className="font-bold text-[var(--foreground)] block text-xs">Đo đạc hiện trường</span>
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold uppercase">
                      Chế độ đo đạc thực địa
                    </span>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Kỹ sư/Tổ đội đi thực địa dùng thước đo độ sâu lòng hố (depth) và đo diện tích nứt vỡ chuẩn xác.
                    </p>
                  </div>
                </div>
              </label>

              <label
                className={`p-3 rounded-xl border cursor-pointer flex flex-col justify-between transition-all ${
                  surveyMode === 'DRONE_RESURVEY'
                    ? 'bg-blue-500/12 border-blue-500/50 ring-1 ring-blue-500/40'
                    : 'bg-[var(--surface-raised)] border-[var(--border)] hover:bg-[var(--hover-bg)]'
                }`}
              >
                <div className="flex items-start gap-2">
                  <input disabled
                    type="radio"
                    name="survey_mode"
                    checked={surveyMode === 'DRONE_RESURVEY'}
                    onChange={() => {
                      setSurveyMode('DRONE_RESURVEY')
                      setSurveyAssignedCrew('Đội bay Drone Hoàng Hải 01 - Phi công: Lê Minh Khôi')
                    }}
                    className="mt-0.5 accent-blue-600"
                  />
                  <div>
                    <span className="font-bold text-[var(--foreground)] block text-xs">Bay Drone bổ sung</span>
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold uppercase">
                      Chế độ DRONE_RESURVEY
                    </span>
                    <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-snug">
                      Chỉ định phi công bay quét lại ở độ cao thấp hơn hoặc góc chụp xiên do ảnh cũ bị mờ, ngược sáng.
                    </p>
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* 2. Lý do kỹ thuật yêu cầu đo lại (Bắt buộc) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--foreground)]">
                2. Lý do kỹ thuật yêu cầu đo đạc lại: <span className="text-[var(--danger)]">*</span>
              </span>
              <span className="text-[10px] text-[var(--text-muted)]">Bắt buộc theo chuẩn thẩm định</span>
            </div>

            {/* Quick Tags */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                'Ảnh bị mờ / che khuất tầm nhìn',
                'Cần đo độ sâu lòng hố (depth)',
                'Nghi ngờ nứt kết cấu tầng dưới',
                'Xác định lại chính xác lý trình Km',
                'Góc chụp xiên không đủ cơ sở tính diện tích',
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
              aria-label="Lý do kỹ thuật yêu cầu đo đạc lại"
              rows={3}
              value={surveyReason}
              onValueChange={setSurveyReason}
              placeholder="Ví dụ: Ảnh người dân gửi góc xiên và bị ngược sáng, cần tổ đội ra đo thước kiểm tra lòng sâu hố sụt và diện tích hư hại thực tế..."
            />
          </div>

          {/* 3. Phân công đơn vị thực hiện */}
          <RgSelect
            label="3. Phân công đơn vị thực hiện"
            required
            disabled
            value=""
            onValueChange={setSurveyAssignedCrew}
            placeholder="Mặc định theo tổ đội phụ trách tuyến"
            options={
              surveyMode === 'MEASURE_ONLY'
                ? [
                    { value: 'Tổ đo đạc hiện trường 01 (Km 1020 - Km 1035)', label: 'Tổ đo đạc hiện trường 01 (Km 1020 - Km 1035) — Trưởng tổ: Nguyễn Văn Thành' },
                    { value: 'Tổ đo đạc cơ động 02 (Km 1035 - Km 1060)', label: 'Tổ đo đạc cơ động 02 (Km 1035 - Km 1060) — Trưởng tổ: Trần Đình Trọng' },
                    { value: 'Đội kỹ thuật phản ứng nhanh số 3', label: 'Đội kỹ thuật phản ứng nhanh số 3 — Kỹ sư: Lê Văn Nam' },
                  ]
                : [
                    { value: 'Đội bay Drone Hoàng Hải 01 - Phi công: Lê Minh Khôi', label: 'Đội bay Drone Hoàng Hải 01 — Phi công: Lê Minh Khôi (DJI Matrice 350 RTK)' },
                    { value: 'Đội bay Khảo sát 02 - Phi công: Hoàng Quốc Tuấn', label: 'Đội bay Khảo sát 02 — Phi công: Hoàng Quốc Tuấn (DJI Mavic 3 Enterprise)' },
                    { value: 'Tổ bay cứu nạn khẩn cấp 03 - Phi công: Phạm Anh Dũng', label: 'Tổ bay cứu nạn khẩn cấp 03 — Phi công: Phạm Anh Dũng' },
                  ]
            }
          />

          {/* 4. Cam kết thời hạn SLA */}
          <div className="space-y-1.5">
            <label className="font-bold text-[var(--foreground)] block">4. Cam kết thời hạn hoàn thành (SLA):</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { value: 24, label: 'Khẩn cấp (24h)', note: 'Ưu tiên hàng đầu' },
                { value: 48, label: 'Tiêu chuẩn (48h)', note: 'Theo ca trực chuẩn' },
                { value: 168, label: 'Định kỳ (7 ngày)', note: 'Đợt khảo sát tuần' },
              ].map((sla) => (
                <button
                  key={sla.value}
                  type="button"
                  onClick={() => setSurveySlaHours(sla.value)}
                  className={`p-2 rounded-lg border text-center transition-all cursor-pointer ${
                    surveySlaHours === sla.value
                      ? 'bg-[var(--accent-subtle)] border-[var(--accent)] text-[var(--accent-ink)] font-bold shadow-2xs'
                      : 'bg-[var(--surface-raised)] border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)]'
                  }`}
                >
                  <span className="block text-xs font-bold">{sla.label}</span>
                  <span className="block text-[10px] text-[var(--text-muted)]">{sla.note}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="button"
            size="sm"
            disabled={!surveyReason.trim()}
            onClick={onConfirmRequestSurvey}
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
