import { drawerDefectType, drawerReportLabel, drawerStatus } from './drawerPresentation'
import { useCaseReportMedia } from './useCaseReportMedia'
import { useEffect, useState } from 'react'
import { triageService } from '../../../api/services/triageService'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { formatDefectTypeLabel } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { isSeverity, severityLabel } from '../../../utils/severity'
import type { ReportDecisionResult } from '../../../api/services/reportKeepNewCommands'

export function CaseClassification({ caseId, version, sourceDecisions, sourceDecisionError, classificationResolved }: {
  caseId: string
  version?: string
  sourceDecisions?: Record<string, ReportDecisionResult | null | undefined>
  sourceDecisionError?: string
  classificationResolved: boolean
}) {
  const epoch = useAuthStore(s => s.authEpoch), { names, error: catalogError } = useDefectTypeNames()
  const media = useCaseReportMedia()
  const scope = `${epoch}:${caseId}:${version}`
  const [state, setState] = useState<{ scope: string; value?: Awaited<ReturnType<typeof triageService.readCaseClassifications>>; error?: string }>()
  useEffect(() => {
    const controller = new AbortController()
    triageService.readCaseClassifications(caseId, controller.signal).then(value => { if (!controller.signal.aborted) setState({ scope, value }) })
      .catch(error => { if (!controller.signal.aborted) setState({ scope, error: aiApiErrorText(error) }) })
    return () => controller.abort()
  }, [scope])
  const current = state?.scope === scope ? state : undefined
  const byDefect = new Map(current?.value?.rows.map(row => [row.id, row]))
  for (const [reportId, result] of Object.entries(sourceDecisions || {})) {
    const defect = result?.defect
    if (defect && !byDefect.has(defect.id)) {
      byDefect.set(defect.id, { id: defect.id, reportId, type: defect.defectTypeCode, severity: defect.severity, status: defect.status })
    }
  }
  const rows = [...byDefect.values()].filter(row => row.type || isSeverity(row.severity))
  return <section className="col-span-2 space-y-2" data-testid="case-classification">
    <h4 className="font-semibold">Phân loại kỹ thuật</h4>
    {!current && <p role="status">Đang tải kết quả phân loại…</p>}
    {current?.error && <p role="alert" className="text-rose-700">Không tải được kết quả phân loại · {current.error}</p>}
    {current?.value && rows.length === 0 && classificationResolved && <p className="text-slate-600">Chưa được đánh giá</p>}
    {sourceDecisionError && <p role="alert" className="text-rose-700">Không tải được kết quả phân loại · {sourceDecisionError}</p>}
    {!!rows?.length && catalogError && <p role="alert" className="text-rose-700">Không đọc được danh mục loại khiếm khuyết · {catalogError}</p>}
    {rows?.map(d => <div key={d.id} className="border rounded-lg p-2 space-y-1">
      <p>{d.reportId && media?.caseId === caseId ? drawerReportLabel(media.reports, d.reportId) : "Liên kết hồ sơ"}</p>
      <p>Loại khiếm khuyết: {d.type ? drawerDefectType(names[d.type] || formatDefectTypeLabel(d.type), d.type) : 'Chưa xác định'}</p>
      <p>Mức độ nghiêm trọng: {isSeverity(d.severity) ? severityLabel(d.severity) : 'Chưa xác định mức độ'}</p>
      {d.status && <p>Trạng thái khiếm khuyết: {drawerStatus(d.status)}</p>}
    </div>)}
  </section>
}
