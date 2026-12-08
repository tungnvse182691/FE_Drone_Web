import { drawerDefectType, drawerReportLabel, drawerStatus } from './drawerPresentation'
import { useCaseReportMedia } from './useCaseReportMedia'
import { useEffect, useState } from 'react'
import { isCaseReadCanceled, triageService } from '../../../api/services/triageService'
import { isAxiosError } from 'axios'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { formatDefectTypeLabel } from '../../../api/services/surveyService'
import { useAuthStore } from '../../../store/authStore'
import { isSeverity, severityLabel } from '../../../utils/severity'
import type { ReportDecisionResult } from '../../../api/services/reportKeepNewCommands'
import type { TriageCase } from './types'

function classificationUnavailable(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined
  return status === 401 || status === 403 || status === 404
}

export function CaseClassification({ selectedCase, sourceDecisions, sourceDecisionError, classificationResolved }: {
  selectedCase: TriageCase
  sourceDecisions?: Record<string, ReportDecisionResult | null | undefined>
  sourceDecisionError?: string
  classificationResolved: boolean
}) {
  const epoch = useAuthStore(s => s.authEpoch), { names, error: catalogError } = useDefectTypeNames()
  const media = useCaseReportMedia()
  const { id: caseId, version, project_id, defect_ids } = selectedCase
  const scope = JSON.stringify([epoch, caseId, project_id, version, defect_ids])
  const [state, setState] = useState<{
    scope: string
    rows: Awaited<ReturnType<typeof triageService.readCaseClassifications>>['rows']
    failed: boolean
    denied?: boolean
    unavailableDefectIds?: string[]
  }>()
  useEffect(() => {
    const controller = new AbortController()
    const logFailure = (error: unknown) => console.warn('[Phân loại Case]', aiApiErrorText(error))
    triageService.readCaseClassifications(selectedCase, controller.signal).then(({ rows, errors }) => {
      if (controller.signal.aborted) return
      errors.forEach(({ error }) => logFailure(error))
      const unavailableDefectIds = errors.filter(({ error }) => classificationUnavailable(error)).map(({ defectId }) => defectId)
      setState({ scope, rows, failed: errors.length > 0, unavailableDefectIds })
    }).catch(error => {
      if (controller.signal.aborted || isCaseReadCanceled(error)) return
      logFailure(error)
      setState({ scope, rows: [], failed: true, denied: classificationUnavailable(error) })
    })
    return () => controller.abort()
  }, [scope, selectedCase])
  const current = state?.scope === scope ? state : undefined
  const byDefect = new Map(current?.rows.map(row => [row.id, row]))
  for (const [reportId, result] of Object.entries(current?.denied ? {} : sourceDecisions || {})) {
    const defect = result?.defect
    if (defect && !byDefect.has(defect.id) && !current?.unavailableDefectIds?.includes(defect.id)) {
      byDefect.set(defect.id, { id: defect.id, reportId, type: defect.defectTypeCode, severity: defect.severity, status: defect.status })
    }
  }
  const rows = [...byDefect.values()].filter(row => row.type || isSeverity(row.severity))
  const failed = current?.failed || !!sourceDecisionError
  return <section className="col-span-2 space-y-2" data-testid="case-classification">
    <h4 className="font-semibold">Phân loại kỹ thuật</h4>
    {!current && <p role="status">Đang tải kết quả phân loại…</p>}
    {failed && <p role="alert" className="text-rose-700">{rows.length
      ? 'Chưa tải được đầy đủ kết quả phân loại.'
      : 'Không tải được kết quả phân loại. Vui lòng thử lại.'}</p>}
    {current && !failed && rows.length === 0 && classificationResolved && <p className="text-slate-600">Chưa được đánh giá</p>}
    {!!rows.length && catalogError && <p role="alert" className="text-rose-700">Không đọc được danh mục loại khiếm khuyết.</p>}
    {rows?.map(d => <div key={d.id} className="border rounded-lg p-2 space-y-1">
      <p>{d.reportId && media?.caseId === caseId ? drawerReportLabel(media.reports, d.reportId) : "Liên kết hồ sơ"}</p>
      <p>Loại khiếm khuyết: {d.type ? drawerDefectType(names[d.type] || formatDefectTypeLabel(d.type), d.type) : 'Chưa xác định'}</p>
      <p>Mức độ nghiêm trọng: {isSeverity(d.severity) ? severityLabel(d.severity) : 'Chưa xác định mức độ'}</p>
      {d.status && <p>Trạng thái khiếm khuyết: {drawerStatus(d.status)}</p>}
    </div>)}
  </section>
}
