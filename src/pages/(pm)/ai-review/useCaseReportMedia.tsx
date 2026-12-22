import React, { createContext, useContext, useState, useCallback } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { caseReportQuery, caseReportPhotoQuery } from '../../../api/services/caseReportQueries'
import { useBlobUrl } from '../../../hooks/useBlobUrl'
import { type CaseReportEvidence } from '../../../api/services/caseReportService'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { Icon } from '../../../components/ui/Icon'
import type { ReportDecisionResult } from '../../../api/services/reportKeepNewCommands'

export function reportError(error: any): string {
  const status = error?.response?.status, code = error?.response?.data?.code
  const correlationId = error?.response?.data?.correlationId || error?.response?.headers?.['x-correlation-id']
  console.warn('[Case reports]', { status, code, correlationId })
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if (status === 403) return 'Bạn không có quyền đọc phản ánh hoặc ảnh này.'
  if (status === 404) return 'Không tìm thấy phản ánh hoặc ảnh trong hồ sơ hiện tại.'
  if (['ECONNABORTED', 'ETIMEDOUT'].includes(error?.code)) return 'Tải dữ liệu quá thời gian chờ. Vui lòng thử lại.'
  if (error?.code === 'ERR_NETWORK' || error?.message === 'Network Error') return 'Không kết nối được máy chủ để tải ảnh/phản ánh. Kiểm tra mạng rồi thử lại.'
  return 'Không thể tải phản ánh hoặc ảnh. Vui lòng thử lại.'
}
// GPS của đúng evidence đang xem (location + locationSource); không dùng tọa độ Case/ảnh khác, không có tọa độ mặc định.
export function evidenceGps(evidence?: CaseReportEvidence | null): { located: boolean; text: string; lat?: number; lng?: number; source: string } {
  const source = evidence?.locationSource || 'UNKNOWN'
  const lat = evidence?.location?.latitude, lng = evidence?.location?.longitude
  if (evidence && source !== 'UNKNOWN' && typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180)
    return { located: true, text: `${lat}, ${lng}`, lat, lng, source }
  return { located: false, text: evidence ? 'UNKNOWN — chưa có vị trí được xác nhận' : 'Chưa chọn ảnh/bằng chứng', source }
}
const evidenceKey = (reportId: string, evidence: CaseReportEvidence) =>
  JSON.stringify([reportId, evidence.evidenceId, evidence.fileId, evidence.fileVersion, evidence.contentPath])

export function useReportMediaState(caseId: string, caseVersion = '') {
  const epoch = useAuthStore(state => state.authEpoch), scope = `${epoch}:${caseId}:${caseVersion}`
  const isPM = useAuthStore(state => state.user?.role === RoleCode.PROJECT_MANAGER)
  const [params, setParams] = useSearchParams()
  const { state: navigation } = useLocation()
  const [links, setLinks] = useState<Record<string, { version: string; values: Record<string, ReportDecisionResult['decision'] | null> }>>({})
  const caseKey = `${epoch}:${caseId}`
  const applyReportDecisions = useCallback((values: Record<string, ReportDecisionResult['decision'] | null>) => {
    setLinks(old => ({ ...old, [caseKey]: { version: caseVersion, values: { ...(old[caseKey]?.version === caseVersion ? old[caseKey].values : {}), ...values } } }))
  }, [caseKey, caseVersion])
  const reportQuery = useQuery(caseReportQuery(epoch, caseId, caseVersion))
  const [reportSelectionLocked, setReportSelectionLocked] = useState(false)
  const [brokenUrl, setBrokenUrl] = useState('')
  const [mapRequest, setMapRequest] = useState<{ scope: string; key: string; serial: number } | null>(null)
  const reports = reportQuery.data ?? []
  const evidence = reports.flatMap(report => [...report.originalEvidence, ...report.supplements.flatMap(s => s.evidence)].map(item => ({reportId: report.reportId, evidence: item})))
  const isCurrentCase = params.get('caseId') === caseId
  const urlReportId = isCurrentCase ? params.get('reportId') : null
  const urlEvidenceId = isCurrentCase ? params.get('evidenceId') : null
  const activeReportId = reports.find(report => report.reportId === urlReportId)?.reportId ?? (isPM ? reports[0]?.reportId : '') ?? ''
  const reportEvidence = activeReportId ? evidence.filter(item => item.reportId === activeReportId) : evidence
  const selected = reportEvidence.find(item => item.evidence.evidenceId === urlEvidenceId)
    ?? (activeReportId ? reportEvidence.find(item => evidenceGps(item.evidence).located) : undefined)
    ?? reportEvidence[0] ?? null
  const key = selected ? evidenceKey(selected.reportId, selected.evidence) : ''
  const photo = useQuery(caseReportPhotoQuery(epoch, caseId, selected?.reportId, selected?.evidence))
  const url = useBlobUrl(photo.data)
  const broken = !!url && url === brokenUrl
  const reportsError = React.useMemo(() => reportQuery.error ? reportError(reportQuery.error) : '', [reportQuery.error])
  const photoError = React.useMemo(() => photo.error ? reportError(photo.error) : '', [photo.error])
  const choose = (reportId: string, evidenceId?: string) => {
    if (!isCurrentCase || reportSelectionLocked && reportId !== activeReportId) return
    const next = new URLSearchParams(params)
    next.set('reportId', reportId)
    if (reportId !== activeReportId) next.delete('decisionId')
    if (evidenceId) next.set('evidenceId', evidenceId)
    else next.delete('evidenceId')
    if (next.toString() !== params.toString()) setParams(next, { replace: true, state: navigation })
  }
  return {caseId, reports, reportDecisions: (id: string, version = '') => {
    const read = links[`${epoch}:${id}`]
    return read?.version === version ? read.values : undefined
  }, applyReportDecisions, mapRequest: mapRequest?.scope === scope && mapRequest.key === key ? mapRequest : null,
    navigateToPhoto: () => { if (selected && evidenceGps(selected.evidence).located) setMapRequest(old => ({ scope, key, serial: (old?.serial || 0) + 1 })) }, reportsLoading: !!caseId && reportQuery.isPending, reportsError, selected,
    url: broken ? '' : url ?? '', imageLoading: !!selected && !url && !photo.error,
    imageError: broken ? 'Không thể hiển thị ảnh máy chủ trả về. Vui lòng thử lại.' : photoError,
    activeReportId, reportSelectionLocked, setReportSelectionLocked,
    selectReport: (reportId: string) => {
      if (!reportSelectionLocked && reportId !== activeReportId && reports.some(report => report.reportId === reportId)) {
        choose(reportId)
      }
    },
    select: (reportId: string, item: CaseReportEvidence) => {
      if (evidence.some(entry => entry.reportId === reportId && entry.evidence.evidenceId === item.evidenceId)) choose(reportId, item.evidenceId)
    },
    retry: () => { void reportQuery.refetch() },
    retryImage: () => { void photo.refetch() },
    decodeError: () => { if (url) setBrokenUrl(url) },
  }
}
export type CaseReportMedia = ReturnType<typeof useReportMediaState>
const ReportMediaContext = createContext<CaseReportMedia | null>(null)
export const useCaseReportMedia = () => useContext(ReportMediaContext)
export function CaseReportMediaProvider({caseId, caseVersion, children}: {caseId: string; caseVersion?: string; children: React.ReactNode}) {
  const media = useReportMediaState(caseId, caseVersion)
  return <ReportMediaContext.Provider value={media}>{children}</ReportMediaContext.Provider>
}

// Both existing image viewports read the same private blob and error state.
export function CaseReportImage({ caseId, alt, className, onLoad }: {
  caseId: string; alt: string; className: string; onLoad?: React.ReactEventHandler<HTMLImageElement>
}) {
  const media = useCaseReportMedia()
  const url = media?.caseId === caseId ? media.url : ''
  if (url) return <img src={url} alt={alt} className={className} onLoad={onLoad} onError={media?.decodeError} />
  const error = media?.reportsError || media?.imageError
  const loading = !media || media.reportsLoading || media.imageLoading || media.caseId !== caseId
  const message = error || (loading ? 'Đang tải ảnh bằng chứng...' : 'Không có ảnh đính kèm')
  return <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 gap-1.5">
    <Icon name="photo_camera" size={32} />
    <span role={error ? 'alert' : 'status'} className="text-xs">{message}</span>
    {error && <button type="button" onClick={media?.reportsError ? media.retry : media?.retryImage} className="text-xs underline">Thử lại</button>}
  </div>
}

// Provenance comes from the bound Report read model, never verificationMethod or a filename.
export function reportSourceLabelForCase(caseId: string, media: CaseReportMedia | null, fallback: string): string {
  if (!media || media.caseId !== caseId) return fallback
  if (media.reportsLoading) return 'Đang đọc nguồn tiếp nhận'
  if (media.reportsError) return 'Không đọc được nguồn tiếp nhận'
  const reports = media.activeReportId ? media.reports.filter(r => r.reportId === media.activeReportId) : media.reports
  const uuid = (value: unknown) => typeof value === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value)
  return reports.length && reports.every(r => r.caseId === caseId && uuid(r.reportId) && uuid(r.reporterUserId)) ? 'Phản ánh từ người dân' : fallback
}

export function useReportLinkProgress(caseId:string, reportIds?:string[], caseVersion?: string) {
  const media = useCaseReportMedia()
  const current = media?.reportDecisions(caseId, caseVersion)
  if (!reportIds?.length || !current) return undefined
  const decisions = reportIds.map(id => current[id])
  const recorded = decisions.filter(decision => !!decision).length
  if (!recorded) return undefined
  const target = decisions.find(decision => decision?.decision === 'LINK_EXISTING')?.defectId
  return { target: target && decisions.every(decision => decision?.defectId === target) ? target : undefined,
    recorded, total: reportIds.length }
}
