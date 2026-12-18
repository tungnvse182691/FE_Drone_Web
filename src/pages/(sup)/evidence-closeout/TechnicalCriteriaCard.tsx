import React from 'react'
import { CaseItem } from './types'
import { fieldMeasurementName } from '../../(pm)/field-tasks/FieldSubmissionBlock'
import { NO_DATA, fmtTime } from './acceptanceLabels'

export interface TechnicalCriteriaCardProps {
  currentItem: CaseItem
  isSupervisorView: boolean
  onAcceptItem: () => void
}

export const TechnicalCriteriaCard: React.FC<TechnicalCriteriaCardProps> = ({
  currentItem
}) => {
  const measurements = currentItem.measurements || []
  const supplement = currentItem.pending_step === 'SUPPLEMENT'
  return (
    <section className="bg-[var(--surface)] rounded-xl p-4 border border-[var(--line)] shadow-2xs space-y-3">
      {/* Tiêu đề: chỉ nêu dữ liệu đối chiếu có nguồn, không nêu kết luận đạt/không đạt */}
      <div className="pb-2 border-b border-[var(--line)]">
        <h2 className="font-bold text-base text-[var(--ink)] flex items-center gap-2 font-sansation">
          <span className="material-symbols-outlined text-[20px] text-[var(--brand)]">description</span>
          <span>Đối chiếu bản nộp &amp; hồ sơ nghiệm thu</span>
        </h2>
      </div>

      {/* Cần bổ sung hồ sơ (PM review SUPPLEMENT) — khác với yêu cầu sửa lại */}
      {supplement && (
        <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg text-xs space-y-1" role="status">
          <div className="flex items-center gap-1.5 text-sky-900 font-semibold">
            <span className="material-symbols-outlined text-[18px]">upload_file</span>
            <span>PM đã yêu cầu bổ sung hồ sơ — đang chờ đội hiện trường nộp bản bổ sung</span>
          </div>
          <p className="text-stone-700 leading-relaxed">
            Đang xem bản nộp #{currentItem.submission_revision ?? '—'} (lần thi công #{currentItem.attempts_count ?? '—'}). Nội dung yêu cầu bổ sung do PM nhập đã được gửi cho đội hiện trường; BE chưa có API cho PM/Giám sát đọc lại nội dung này.
          </p>
        </div>
      )}

      {/* Cần sửa lại (hiệu chỉnh/correction sau quyết định) */}
      {currentItem.status === 'REWORK_REQUIRED' && (
        <div className="p-3 bg-[var(--bad)]/10 border border-rose-200 rounded-lg space-y-1.5 text-xs">
          <div className="flex items-center gap-1.5 text-[var(--bad)] font-semibold">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>Hạng mục cần sửa lại (quyết định hiệu chỉnh của BE)</span>
          </div>
          <p className="text-stone-800 leading-relaxed">
            <strong className="text-stone-900">Lý do:</strong> {currentItem.rework_reason || `${NO_DATA} (BE chưa trả lý do ở màn này)`}
          </p>
        </div>
      )}

      {currentItem.load_notes && currentItem.load_notes.length > 0 && (
        <div role="alert" className="p-2.5 text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg space-y-0.5">
          {currentItem.load_notes.map((n, i) => (<div key={i}>{n}</div>))}
        </div>
      )}

      <div className="grid gap-3 text-xs grid-cols-2">
        {/* Số đo trong bản nộp */}
        <div className="bg-[var(--soft)] p-3 rounded-lg border border-stone-200 space-y-1.5">
          <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 block">Số đo trong bản nộp</span>
          {!currentItem.submission_id ? (
            <p className="text-stone-600">{NO_DATA}: chưa có bản nộp.</p>
          ) : measurements.length === 0 ? (
            <p className="text-stone-600">Bản nộp không có số đo.</p>
          ) : (
            <ul className="space-y-1 text-stone-800">
              {measurements.map((m, i) => (
                <li key={i} className="leading-snug">
                  <span className="font-medium">{fieldMeasurementName(undefined, m.type)}</span>:{' '}
                  {m.state === 'KNOWN' && m.value != null ? `${m.value} ${m.unit || ''}`.trim() : `Chưa xác định${m.unknownReason ? ` (${m.unknownReason})` : ''}`}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Mốc thời gian */}
        <div className="bg-[var(--soft)] p-3 rounded-lg border border-stone-200 space-y-1.5">
          <span className="text-[11px] uppercase tracking-wider font-semibold text-stone-500 block">Mốc thời gian</span>
          <div className="space-y-0.5 text-stone-800">
            <div>Bắt đầu thi công: <strong className="font-medium">{fmtTime(currentItem.construction_start)}</strong></div>
            <div>Kết thúc thi công: <strong className="font-medium">{fmtTime(currentItem.construction_end)}</strong></div>
            <div>Thời điểm nộp: <strong className="font-medium">{fmtTime(currentItem.submitted_at)}</strong></div>
          </div>
        </div>


      </div>
    </section>
  )
}
export default TechnicalCriteriaCard
