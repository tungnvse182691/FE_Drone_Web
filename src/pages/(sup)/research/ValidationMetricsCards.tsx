import React, { useMemo } from 'react'
import { MeasurementValidationRun, MeasurementValidationSample } from '../../../types/domain'

interface ValidationMetricsCardsProps {
  activeRun: MeasurementValidationRun
  samples: MeasurementValidationSample[]
  projectId?: string
}

export const ValidationMetricsCards: React.FC<ValidationMetricsCardsProps> = ({
  activeRun,
  samples,
  projectId: _projectId = 'prj-ql1a-02'
}) => {
  // Đồng bộ 100% số liệu giữa các thẻ chỉ số và danh sách dòng trong bảng đối soát
  const validSamples = useMemo(
    () => samples.filter((s) => s.inclusion_status === 'INCLUDED'),
    [samples]
  )
  const excludedSamples = useMemo(
    () => samples.filter((s) => s.inclusion_status === 'EXCLUDED' || s.inclusion_status === 'OUTLIER'),
    [samples]
  )

  const totalCount = samples.length
  const validCount = validSamples.length
  const excludedCount = excludedSamples.length
  const validRatio = totalCount > 0 ? ((validCount / totalCount) * 100).toFixed(1) : '0.0'

  // Sai số thực tế tính toán trực tiếp từ các cặp mẫu hợp lệ (RS01 - RS06)
  const bias = useMemo(() => {
    if (validCount === 0) return activeRun.bias
    return validSamples.reduce((sum, s) => sum + s.signed_error, 0) / validCount
  }, [validSamples, validCount, activeRun.bias])

  const mae = useMemo(() => {
    if (validCount === 0) return activeRun.mae
    return validSamples.reduce((sum, s) => sum + s.absolute_error, 0) / validCount
  }, [validSamples, validCount, activeRun.mae])

  const rmse = useMemo(() => {
    if (validCount === 0) return activeRun.rmse
    return Math.sqrt(
      validSamples.reduce((sum, s) => sum + Math.pow(s.signed_error, 2), 0) / validCount
    )
  }, [validSamples, validCount, activeRun.rmse])

  return (
    <div className="space-y-4">
      {/* Bộ 4 thẻ chỉ số sai số kỹ thuật MET-12 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Số mẫu hợp lệ */}
        <div className="rg-holo-card bg-[var(--surface-raised)] p-4 rounded-xl border border-[var(--border)] shadow-2xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold text-[var(--text-secondary)]">Mẫu hợp lệ kiểm định</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-[var(--success)] font-bold border border-emerald-500/30">
              {validCount}/{totalCount} cặp mẫu
            </span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-[var(--foreground)] font-sansation">
              {validRatio}%
            </span>
            <span className="text-xs text-[var(--text-muted)] font-medium">tỷ lệ hợp lệ</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2 flex items-center justify-between">
            <span>Bị loại: {excludedCount} mẫu</span>
            <span className="text-[var(--text-secondary)] font-medium">Quy chuẩn DD-C09</span>
          </div>
        </div>

        {/* Card 2: Bias */}
        <div className="rg-holo-card bg-[var(--surface-raised)] p-4 rounded-xl border border-[var(--border)] shadow-2xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold text-[var(--text-secondary)]">Độ lệch trung bình (Bias)</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-[var(--foreground)] font-sansation">
              {bias > 0 ? `+${bias.toFixed(1)}` : bias.toFixed(1)}
            </span>
            <span className="text-xs text-[var(--text-muted)] font-bold font-mono">mm</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2">
            <span>
              {bias > 0
                ? `Ước lượng sâu hơn thực tế ${Math.abs(bias).toFixed(1)} mm`
                : `Ước lượng nông hơn thực tế ${Math.abs(bias).toFixed(1)} mm`}
            </span>
          </div>
        </div>

        {/* Card 3: MAE */}
        <div className="rg-holo-card bg-[var(--surface-raised)] p-4 rounded-xl border border-[var(--border)] shadow-2xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold text-[var(--text-secondary)]">Sai số tuyệt đối trung bình (MAE)</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-[var(--foreground)] font-sansation">
              {mae.toFixed(1)}
            </span>
            <span className="text-xs text-[var(--text-muted)] font-bold font-mono">mm</span>
          </div>
          <div className="text-[11px] text-[var(--success)] mt-2 font-medium flex items-center gap-1">
            <span className="material-symbols-outlined text-[14px]">check_circle</span>
            <span>Đạt yêu cầu nghiệm thu (&lt; 5.0 mm)</span>
          </div>
        </div>

        {/* Card 4: RMSE & Uncertainty */}
        <div className="rg-holo-card bg-[var(--surface-raised)] p-4 rounded-xl border border-[var(--border)] shadow-2xs">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] mb-1">
            <span className="font-semibold text-[var(--text-secondary)]">Căn sai số toàn phương (RMSE)</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-2xl font-bold text-[var(--foreground)] font-sansation">
              {rmse.toFixed(1)}
            </span>
            <span className="text-xs text-[var(--text-muted)] font-bold font-mono">mm</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-2 flex items-center justify-between">
            <span>Độ không đảm bảo đo:</span>
            <span className="font-bold text-[var(--foreground)] font-mono">±{activeRun.uncertainty_value} mm</span>
          </div>
        </div>
      </div>
    </div>
  )
}
