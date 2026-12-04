import React, { useState } from 'react'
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
  const confidence = Number.isFinite(defect.confidence_score) ? (defect.confidence_score * 100).toFixed(0) + '%' : undefined
  const label = formatDefectTypeLabel(currentType || defect.defect_type, customTypeLabel)

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-bold text-brand-dark">Thẩm định khung nhận diện AI</h2>
      {defect.image_url && defect.image_url !== failedUrl ? (
        <div className="flex justify-center rounded-xl bg-slate-900">
          <div className="relative max-w-full overflow-hidden rounded-xl">
            <img src={defect.image_url} alt={defect.code} className="block h-auto max-h-[65dvh] max-w-full"
              onError={() => setFailedUrl(defect.image_url)} />
            {box && <div className="pointer-events-none absolute border-2 border-brand-gold" style={box}>
              <span className="absolute bottom-full left-0 whitespace-nowrap rounded bg-slate-900 px-1.5 py-0.5 text-xs font-semibold text-white">
                {[label, confidence].filter(Boolean).join(' · ')}
              </span>
            </div>}
          </div>
        </div>
      ) : <p className="rg-empty text-xs">{failedUrl ? 'Không tải được ảnh khung hình.' : 'Chưa có ảnh khung hình.'}</p>}
    </section>
  )
}

export default DefectBoundingBoxViewer
