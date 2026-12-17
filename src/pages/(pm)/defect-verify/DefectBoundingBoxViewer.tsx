import { useState } from 'react'
import { Icon } from '../../../components/ui/Icon'
import type { Defect } from '../../../types/domain'
import type { DefectType } from '../../../types/enums'
import { formatDefectTypeLabel } from '../../../api/services/surveyService'
import { detectionBoxStyle } from '../drone-review/droneTelemetry'

interface DefectBoundingBoxViewerProps {
  defect: Defect
  currentType?: DefectType | string
  customTypeLabel?: string
}

export function DefectBoundingBoxViewer({ defect, currentType, customTypeLabel }: DefectBoundingBoxViewerProps) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const box = detectionBoxStyle(defect.bounding_box)
  const confidence = (box || defect.source_kind === 'AI_DETECTION') && Number.isFinite(defect.confidence_score)
    ? `${(defect.confidence_score * 100).toFixed(0)}%` : undefined
  const label = formatDefectTypeLabel(currentType || defect.defect_type, customTypeLabel)

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)] text-xs">
        <h2 className="font-bold text-sm text-[var(--foreground)] flex items-center gap-1.5">
          <Icon name="crop_free" size={16} className="text-[var(--accent-ink)]" />
          <span>{box ? 'Khung nhận diện AI' : 'Ảnh hiện trường'}</span>
        </h2>
        {confidence && (
          <span className="rg-badge-success inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
            Độ tin cậy ({confidence})
          </span>
        )}
      </div>
      {defect.image_url && defect.image_url !== failedUrl ? (
        <div className="flex justify-center rounded-xl border border-[var(--border)] bg-slate-900 overflow-hidden">
          <div className="relative max-w-full overflow-hidden rounded-xl">
            <img
              src={defect.image_url}
              alt={defect.code}
              className="block h-auto max-h-[65dvh] max-w-full"
              onError={() => setFailedUrl(defect.image_url)}
            />
            {box && (
              <div className="pointer-events-none absolute border-2 border-[#F97316] bg-[#F97316]/10" style={box}>
                <span className="absolute bottom-full left-0 whitespace-nowrap rounded bg-[#161315]/95 px-2 py-0.5 text-xs font-semibold text-white border border-white/15">
                  {[label, confidence].filter(Boolean).join(' · ')}
                </span>
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="rg-empty text-xs">
          {failedUrl ? 'Không tải được ảnh nguồn.' : 'Chưa có ảnh nguồn.'}
        </p>
      )}
    </section>
  )
}

export default DefectBoundingBoxViewer
