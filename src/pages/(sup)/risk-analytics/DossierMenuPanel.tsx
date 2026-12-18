import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Dialog, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog'
import { exportError, projectExportService, type ExportInput, type ExportJob, type ExportSort } from '../../../api/services/projectExportService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import type { ReportingFilters, ReportingGeometry } from '../../../api/services/projectReportingService'
import { Empty, Feedback, Loading, PanelButton, Pill } from '../../../components/ui/PanelKit'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { availabilityLabel, explainReasons, label } from './reportMenuLabels'
import { reportPeriod, reportScopeError, reportTime } from './ReportScope'

const pageSize = 10
const active = (job: ExportJob) => job.status === 'QUEUED' || job.status === 'RUNNING'
const expired = (job: ExportJob) => job.status === 'SUCCEEDED' && !!job.expiresAt && Date.parse(job.expiresAt) <= Date.now()

function ExportStatus({ job }: { job: ExportJob }) {
  if (expired(job)) return <Pill tone="bad">Hết hạn tải</Pill>
  if (job.status === 'SUCCEEDED' && (job.completeness === 'PARTIAL' || job.missingSections?.length)) {
    return <Pill tone="warn">Hoàn tất, thiếu tài liệu</Pill>
  }
  return <Pill tone={job.status === 'FAILED' ? 'bad' : active(job) ? 'warn' : 'neutral'}>{label(job.status.toLowerCase())}</Pill>
}

function exportSegments(scope: ReportingFilters, geometry?: ReportingGeometry) {
  if (!scope.routeVersionId) return undefined
  const ids = [...new Set(geometry?.segments.filter(row => row.routeVersionId === scope.routeVersionId &&
    (!scope.segmentSetId || row.segmentSetId === scope.segmentSetId)).map(row => row.id))]
  if (!ids.length || scope.segmentIds?.some(id => !ids.includes(id))) {
    throw new Error('Chưa xác minh được phân đoạn trong phạm vi tuyến đã chọn.')
  }
  return scope.segmentIds ?? ids
}

export function DossierMenuPanel({ projectId, epoch, scope, geometry }: {
  projectId: string; epoch: number; scope: ReportingFilters; geometry?: ReportingGeometry
}) {
  const { key, state } = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const selected = params.get('exportId') ?? ''
  const listParams = new URLSearchParams(params)
  listParams.delete('exportId')
  const viewKey = useRef(key)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const previousSelection = useRef('')
  useLayoutEffect(() => { viewKey.current = key }, [key])
  useEffect(() => {
    if (selected) headingRef.current?.focus()
    else if (previousSelection.current) {
      const rowLink = document.getElementById('export-row-' + previousSelection.current)
      const returnTarget = rowLink ?? headingRef.current
      returnTarget?.focus({ preventScroll: true })
    }
    previousSelection.current = selected
  }, [selected])
  const [createKey, setCreateKey] = useState('')
  const [sort, setSort] = useState<ExportSort>('newest')
  const [page, setPage] = useState(0)
  const [format, setFormat] = useState<ExportInput['format']>('PDF')
  const [originals, setOriginals] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [downloadIssue, setDownloadIssue] = useState<{ id: string; text: string }>()
  const guard = useSubmitGuard()
  const controller = useRef<AbortController | null>(null)
  useEffect(() => () => controller.current?.abort(), [])

  const jobs = useQuery({
    queryKey: ['report-menu-dossiers', epoch, projectId, sort],
    queryFn: async ({ signal }) => (await projectExportService.list(projectId, signal, sort)).filter(row => row.kind === 'DOSSIER'),
    retry: false,
    gcTime: 0,
    refetchInterval: query => !query.state.error && query.state.data?.some(active) ? 5000 : false,
  })
  const listed = jobs.isSuccess
  const ordered = listed ? jobs.data : []
  const currentPage = Math.min(page, Math.max(0, Math.ceil(ordered.length / pageSize) - 1))
  const current = listed ? jobs.data.find(row => row.id === selected) : undefined
  const jobDetail = useQuery({
    queryKey: ['report-menu-export-detail', epoch, projectId, current?.id, current?.version],
    queryFn: ({ signal }) => projectExportService.detail(projectId, current!.id, signal),
    enabled: !!current, retry: false,
  })
  const detail = current && jobDetail.isSuccess && jobDetail.data.kind === 'DOSSIER' ? jobDetail.data : undefined
  const manifest = useQuery({
    queryKey: ['report-menu-manifest', epoch, projectId, detail?.id, detail?.version],
    queryFn: ({ signal }) => projectExportService.manifest(projectId, detail!.id, signal),
    enabled: detail?.status === 'SUCCEEDED', retry: false,
  })
  const manifestData = detail && manifest.isSuccess && manifest.data.detail.version === detail.version ? manifest.data.manifest : undefined
  const eligibleDownload = !!manifestData && detail?.status === 'SUCCEEDED' && !!detail.expiresAt &&
    Date.parse(detail.expiresAt) > Date.now() && downloadIssue?.id !== detail.id

  let pending: ReturnType<typeof projectExportService.pending> = null
  let pendingError = ''
  if (listed) {
    try { pending = projectExportService.pending(projectId) } catch (err) { pendingError = aiApiErrorText(err) }
  }
  const pendingOther = !!(pending?.body.repairItemIds?.length || pending?.body.repairPackageIds?.length)
  let scopeError = reportScopeError(scope)
  let segmentIds: string[] | undefined
  if (!scopeError) {
    try { segmentIds = exportSegments(scope, geometry) } catch (err) { scopeError = aiApiErrorText(err) }
  }
  const canCreate = listed && !pendingOther && !pendingError && (!!pending || !scopeError)

  function changeCreate(open: boolean) {
    if (!open && busy) return
    setCreateKey(open ? key : '')
    setError('')
    if (open) { setFormat('PDF'); setOriginals(false); setMessage('') }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!canCreate || !guard.acquire()) return
    const request = new AbortController()
    controller.current = request
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const input = pending?.body ?? {
        kind: 'DOSSIER', format, includeOriginalFiles: format === 'ZIP' && originals,
        ...(scope.from && scope.to ? { from: scope.from, to: scope.to } : {}),
        ...(segmentIds ? { segmentIds } : {}),
      } satisfies ExportInput
      const result = await projectExportService.create(projectId, input, request.signal)
      if (request.signal.aborted) return
      if (viewKey.current === key) {
        const next = new URLSearchParams(params)
        next.set('exportId', result.id)
        setParams(next, { state: { exportList: true } })
      }
      setCreateKey('')
      setMessage('Đã ghi nhận tác vụ xuất hồ sơ.')
      await jobs.refetch()
    } catch (err) {
      if (!request.signal.aborted) setError(exportError(err))
    } finally {
      if (!request.signal.aborted) setBusy(false)
      guard.release()
    }
  }

  async function download() {
    if (!eligibleDownload || !detail || !guard.acquire()) return
    const request = new AbortController()
    controller.current = request
    setBusy(true)
    setError('')
    try {
      const file = await projectExportService.content(projectId, detail.id, request.signal)
      if (request.signal.aborted) return
      if (file.manifest.kind !== 'DOSSIER') throw new Error('Hồ sơ tải xuống khác loại đã chọn.')
      const url = URL.createObjectURL(file.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.fileName
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      if (request.signal.aborted) return
      const status = isAxiosError(err) ? err.response?.status : undefined
      if (status === 403 || status === 404 || status === 409 || status === 410) {
        setDownloadIssue({ id: detail.id, text: exportError(err) })
        await Promise.allSettled([jobs.refetch(), jobDetail.refetch(), manifest.refetch()])
      } else {
        setError(exportError(err))
      }
    } finally {
      if (!request.signal.aborted) setBusy(false)
      guard.release()
    }
  }

  return <section className="office-reporting-panel">
    <header className="office-reporting-section-head">
      <h2 ref={headingRef} tabIndex={-1}>{selected ? 'Chi tiết tác vụ xuất' : 'Lịch sử xuất hồ sơ'}</h2>
      <div className="flex flex-wrap gap-2">
        <PanelButton disabled={jobs.isFetching || busy} onClick={() => {
          setError('')
          setDownloadIssue(undefined)
          void jobs.refetch()
          if (current) void jobDetail.refetch()
          if (detail?.status === 'SUCCEEDED') void manifest.refetch()
        }}>Tải lại</PanelButton>
        {selected && <Link className="btn" to={{ search: listParams.toString() }} onClick={event => {
          if (!state?.exportList || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
          event.preventDefault()
          navigate(-1)
        }}>Quay lại lịch sử xuất</Link>}
        {!selected && <Dialog open={createKey === key} onOpenChange={changeCreate}>
          <DialogTrigger asChild>
            <button className="btn office-report-primary" type="button" disabled={!canCreate || busy}>
              {pending ? 'Đối chiếu tác vụ đang chờ' : 'Tạo tác vụ xuất'}
            </button>
          </DialogTrigger>
          <DialogContent title={pending ? 'Đối chiếu tác vụ đang chờ' : 'Tạo tác vụ xuất'}
            onEscapeKeyDown={event => { if (busy) event.preventDefault() }}
            onInteractOutside={event => { if (busy) event.preventDefault() }}>
            <form className="space-y-4" onSubmit={submit}>
              <p className="text-sm">{reportPeriod(pending?.body ?? scope)}</p>
              <p className="text-sm">{(pending?.body.segmentIds ?? segmentIds)?.length
                ? (pending?.body.segmentIds ?? segmentIds)?.length + ' phân đoạn' : 'Toàn dự án'}</p>
              {pending ? <p className="text-sm">Định dạng {pending.body.format}{pending.body.includeOriginalFiles ? ' · Kèm tệp gốc' : ''}</p> :
                <fieldset disabled={busy} className="office-report-filter-fields">
                  <label>Định dạng
                    <select className="ux-field" value={format} onChange={event => { setFormat(event.target.value === 'ZIP' ? 'ZIP' : 'PDF'); setOriginals(false) }}>
                      <option value="PDF">PDF</option><option value="ZIP">ZIP</option>
                    </select>
                  </label>
                  {format === 'ZIP' && <label className="office-report-inline-checkbox">
                    <input type="checkbox" checked={originals} onChange={event => setOriginals(event.target.checked)} /> Kèm tệp gốc được cấp quyền
                  </label>}
                </fieldset>}
              <Feedback error={error || (!canCreate && !busy ? scopeError || pendingError : '')} />
              <PanelButton type="submit" variant="primary" disabled={!canCreate || busy} loading={busy}>
                {pending ? 'Đối chiếu tác vụ đã lưu' : 'Gửi yêu cầu xuất'}
              </PanelButton>
            </form>
          </DialogContent>
        </Dialog>}
      </div>
    </header>
    <div className="space-y-3 p-4">
      {jobs.isLoading && <Loading>Đang kiểm quyền và tải lịch sử xuất…</Loading>}
      <Feedback error={(createKey !== key ? error : '') || pendingError || (jobs.error ? exportError(jobs.error) : '')} message={message} />
      {selected && listed && !jobs.isFetching && !current && (
        <Empty>Không tìm thấy tác vụ trong lịch sử xuất hồ sơ của dự án này.</Empty>
      )}
      {!selected && <>
        {scopeError && !pending && <p role="status" className="text-sm text-[var(--muted)]">{scopeError}</p>}
        {pendingOther && <p className="text-sm">Mở màn đã tạo yêu cầu xuất hạng mục hoặc gói sửa chữa để đối chiếu tác vụ đang chờ.</p>}
        <label className="office-report-sort">Thứ tự theo ngày tạo
          <select className="ux-field" value={sort} disabled={busy} onChange={event => {
            setSort(event.target.value === 'oldest' ? 'oldest' : 'newest')
            setPage(0)
          }}>
            <option value="newest">Mới nhất trước</option><option value="oldest">Cũ nhất trước</option>
          </select>
        </label>
        {listed && !ordered.length && <Empty>Dự án này chưa có tác vụ xuất hồ sơ.</Empty>}
        {!!ordered.length && <>
          <ol className="office-export-list" start={currentPage * pageSize + 1}>
            {ordered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map((row, index) => <li key={row.id}>
              <span aria-label="Số thứ tự">{currentPage * pageSize + index + 1}</span>
              <div className="min-w-0 space-y-1">
                <p className="font-semibold">Hồ sơ {row.format} · {reportTime(row.createdAt)}</p>
                <p className="text-xs text-[var(--muted)] tabular-nums">Mã tác vụ: {row.id.length > 10 ? `${row.id.slice(0, 4)}…${row.id.slice(-4)}` : row.id}</p>
                <ExportStatus job={row} />
              </div>
              <Link className="btn" id={'export-row-' + row.id} state={{ exportList: true }}
                to={{ search: (() => {
                  const next = new URLSearchParams(params)
                  next.set('exportId', row.id)
                  return next.toString()
                })() }} onClick={event => {
                  if (busy) event.preventDefault()
                  else setError('')
                }}>Mở</Link>
            </li>)}
          </ol>
          {ordered.length > pageSize && <div className="flex flex-wrap items-center gap-2">
            <PanelButton disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>Trang trước</PanelButton>
            <span>Trang {currentPage + 1} / {Math.ceil(ordered.length / pageSize)}</span>
            <PanelButton disabled={(currentPage + 1) * pageSize >= ordered.length} onClick={() => setPage(currentPage + 1)}>Trang sau</PanelButton>
          </div>}
        </>}
      </>}
      {current && <section className="office-reporting-panel space-y-3 p-4" aria-label="Chi tiết tác vụ xuất">
        <h3 className="font-semibold">Chi tiết tác vụ · {current.format}</h3>
        <p className="break-all text-xs">{current.id}</p>
        <ExportStatus job={detail ?? current} />
        {(jobDetail.isLoading || manifest.isLoading) && <Loading>Đang đọc chi tiết tác vụ…</Loading>}
        {jobDetail.error && <Feedback error={exportError(jobDetail.error)} />}
        {manifest.error && <Feedback error={exportError(manifest.error)} />}
        {(detail ?? current).errorCode && <Feedback error={explainReasons([(detail ?? current).errorCode!])} />}
        {downloadIssue?.id === current.id && <Feedback error={downloadIssue.text} />}
        {detail?.status === 'SUCCEEDED' && <p>Hạn tải {reportTime(detail.expiresAt)} (UTC+7)</p>}
        {!!detail?.missingSections?.length && <p className="text-sm">Phần thiếu {detail.missingSections.map(label).join(' · ')}</p>}
        {manifestData && <>
          <div className="space-y-1 text-sm">
            <h4 className="font-semibold">Bản kê hồ sơ</h4>
            <p>Kỳ xuất {reportPeriod(manifestData.filters)}</p>
            <p>Mốc chốt dữ liệu {reportTime(manifestData.snapshotAt)} (UTC+7)</p>
            {!!manifestData.filters.segmentIds?.length && <p>Phân đoạn {manifestData.filters.segmentIds.map(id =>
              geometry?.segments.find(row => row.id === id)?.name || id).join(' · ')}</p>}
            {manifestData.sections.map((section, index) => typeof section.name === 'string' && typeof section.availability === 'string' &&
              <p key={index}>{label(section.name)} · {availabilityLabel(section.availability)}
                {Array.isArray(section.reasonCodes) && section.reasonCodes.length > 0 && ' · ' + explainReasons(section.reasonCodes)}</p>)}
          </div>
          {eligibleDownload && <PanelButton variant="primary" disabled={busy} onClick={() => { void download() }}>Tải {detail?.format}</PanelButton>}
        </>}
      </section>}
    </div>
  </section>
}
