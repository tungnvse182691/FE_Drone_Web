import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, ScanLine } from 'lucide-react'
import { officeDateTime } from '../../../features/reporting-v2/presentation'
import { ResearchValidation } from '../ResearchValidation'
import { ReportNavigation, reportScopeSearch } from '../risk-analytics/ReportScope'
import { Dialog, DialogContent, DialogTrigger } from '@/components/arc/dialog/dialog'
import '../risk-analytics/officeReporting.css'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { researchSourceService } from '../../../api/services/researchSourceService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { defectTypeLabel, useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { trainingLabelService } from '../../../api/services/trainingLabelService'
import { Empty, Feedback, Field, KV, Loading, Pill } from '../../../components/ui/PanelKit'
import { RgSelect } from '../../../components/ui/FormControls'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { AiRunDetailPanel } from './AiRunDetailPanel'
import { TrainingLabelsPanel } from './TrainingLabelsPanel'
import { TrainingExportPanel } from './TrainingExportPanel'

const fmtDate = (date?: string | null) => date ? new Date(date).toLocaleString('vi-VN') : 'Chưa có thời gian'
const jobStates: Record<string, string> = {
  QUEUED: 'Đang chờ', PENDING: 'Đang chờ', RUNNING: 'Đang xử lý', PROCESSING: 'Đang xử lý',
  SUCCEEDED: 'Hoàn tất', INGESTED: 'Đã nhận kết quả', FAILED: 'Thất bại', CANCELLED: 'Đã hủy',
}
const jobState = (state?: string | null) => state ? jobStates[state.toUpperCase()] || state : 'Chưa có trạng thái'

function CandidateFrame({ fileId }: { fileId: string }) {
  const [frame, setFrame] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    let url = ''
    trainingLabelService.frameUrl(fileId).then(value => {
      if (active) { url = value; setFrame(value) }
      else URL.revokeObjectURL(value)
    }).catch(err => { if (active) setError(aiApiErrorText(err, 'Không tải được khung hình')) })
    return () => { active = false; if (url) URL.revokeObjectURL(url) }
  }, [fileId])
  if (error) return <Feedback error={error} />
  if (!frame) return <Loading>Đang tải khung hình…</Loading>
  return <img src={frame} alt="Khung hình của phát hiện AI" className="max-h-96 w-full rounded-xl border border-[var(--border)] object-contain bg-[var(--surface-subtle)]"
    onError={() => setError('Trình duyệt không hiển thị được khung hình.')} />
}

function ProjectResearch({ projectId, isPM, epoch }: { projectId: string; isPM: boolean; epoch: number }) {
  const [datasetId, setDatasetId] = useState('')
  const [workId, setWorkId] = useState('')
  const [detectionId, setDetectionId] = useState('')
  const { names } = useDefectTypeNames()
  const queryKey = ['research-sources', epoch, projectId]
  const datasets = useQuery({ queryKey: [...queryKey, 'datasets'], queryFn: ({ signal }) => researchSourceService.datasets(projectId, signal), retry: false })
  const dataset = datasets.data?.find(row => row.id === datasetId)
  const works = useQuery({ queryKey: [...queryKey, 'works', dataset?.id, dataset?.version],
    queryFn: ({ signal }) => researchSourceService.works(projectId, dataset!, signal), enabled: !!dataset, retry: false })
  const work = works.data?.rows.find(row => row.workId === workId)
  const job = useQuery({ queryKey: [...queryKey, 'job', work?.jobId, work?.currentAttemptId],
    queryFn: ({ signal }) => researchSourceService.job(work!, signal), enabled: !!work, retry: false })
  const detections = useQuery({ queryKey: [...queryKey, 'detections', work?.jobId, work?.currentAttemptId, job.data?.version],
    queryFn: ({ signal }) => researchSourceService.detections(projectId, work!, signal),
    enabled: !!work && job.data?.status.toUpperCase() === 'SUCCEEDED', retry: false })
  const picked = detections.data?.rows.find(row => row.detectionId === detectionId)
  const attempt = detections.data?.attemptId
  const version = works.data?.versionId
  const candidate = useQuery({ queryKey: [...queryKey, 'candidate', workId, attempt, version, picked?.detectionId],
    queryFn: ({ signal }) => researchSourceService.candidate(projectId, picked!.detectionId, work!, version!, attempt!, signal),
    enabled: !!picked && !!work && !!version && !!attempt, retry: false })
  const facts = candidate.isSuccess ? candidate.data : undefined

  const confidence = facts && Number.isFinite(facts.confidence) && facts.confidence >= 0 && facts.confidence <= 1
    ? facts.confidence * 100 : undefined

  return <div className="office-research-evidence office-research-layout" data-has-evidence={!!facts}>
    <section className="office-reporting-panel min-w-0">
      <header className="office-reporting-section-head"><h2 className="office-report-row-title"><ScanLine size={17} aria-hidden="true" /> Mẫu thực nghiệm</h2></header>
      <div className="office-experiment space-y-4">
        <div className="grid min-w-0 gap-3 grid-cols-2">
          <Field label="Bộ dữ liệu khảo sát" span="min-w-0">
            <RgSelect
              hideLabel
              label="Bộ dữ liệu khảo sát"
              placeholder="Chọn bộ dữ liệu"
              value={datasetId}
              onValueChange={val => { setDatasetId(val); setWorkId(''); setDetectionId('') }}
              options={[
                { value: '', label: 'Chọn bộ dữ liệu' },
                ...(datasets.data?.map(row => ({
                  value: row.id,
                  label: `Bản ${row.versionNo} · ${officeDateTime(row.submittedAt)}${row.operator ? ` · ${row.operator}` : ''}`,
                })) ?? []),
              ]}
            />
          </Field>
          {dataset && <Field label="Lượt xử lý AI thực" span="min-w-0">
            <RgSelect
              hideLabel
              label="Lượt xử lý AI thực"
              placeholder="Chọn lượt xử lý"
              value={workId}
              onValueChange={val => { setWorkId(val); setDetectionId('') }}
              options={[
                { value: '', label: 'Chọn lượt xử lý' },
                ...(works.data?.rows.map((row, index) => ({ value: row.workId, label: `Lượt ${index + 1} · ${jobState(row.state)}` })) ?? []),
              ]}
            />
          </Field>}
          {!!detections.data?.rows.length && <Dialog>
            <DialogTrigger asChild><button type="button" className="btn justify-self-start">Chọn phát hiện AI</button></DialogTrigger>
            <DialogContent title="Phát hiện AI">
              <Field label="Phát hiện AI" span="min-w-0">
            <RgSelect
              hideLabel
              label="Phát hiện AI"
              placeholder="Chọn phát hiện"
              value={detectionId}
              onValueChange={setDetectionId}
              options={[
                { value: '', label: 'Chọn phát hiện' },
                ...detections.data.rows.map((row, index) => ({
                  value: row.detectionId,
                  label: `${index + 1}. ${defectTypeLabel(row.typeCode, names)}`,
                })),
              ]}
            />
              </Field>
            </DialogContent>
          </Dialog>}
        </div>
        {detections.isSuccess && <dl className="office-sample-size">
          <dt>Số phát hiện trong lượt xử lý</dt><dd>{detections.data.rows.length.toLocaleString('vi-VN')}</dd>
        </dl>}
        {job.isSuccess && <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
          <Pill>{jobState(job.data.status)}</Pill>
          {job.data.attemptNumber != null && <span className="text-xs text-[var(--text-secondary)]">Lần xử lý {job.data.attemptNumber}</span>}
          {job.data.status.toUpperCase() === 'FAILED' && work?.errorCode && <Feedback error={work.errorCode} />}
        </div>}
        {[datasets, works, job, detections, candidate].some(query => query.isLoading) && <Loading>Đang đọc dữ liệu AI…</Loading>}
        {datasets.error && <Feedback error={aiApiErrorText(datasets.error, 'Không tải được bộ dữ liệu')} />}
        {works.error && <Feedback error={aiApiErrorText(works.error, 'Không tải được nguồn AI thực')} />}
        {job.error && <Feedback error={aiApiErrorText(job.error, 'Không tải được lượt xử lý')} />}
        {detections.error && <Feedback error={aiApiErrorText(detections.error, 'Không tải được danh sách phát hiện')} />}
        {candidate.error && <Feedback error={aiApiErrorText(candidate.error, 'Không tải được chi tiết phát hiện')} />}
        {datasets.isSuccess && !datasets.data.length && <Empty>Dự án chưa có bộ dữ liệu khảo sát.</Empty>}
        {works.isSuccess && !works.data.rows.length && <Empty>Bộ dữ liệu chưa có lượt xử lý AI thực.</Empty>}
        {detections.isSuccess && !detections.data.rows.length && <Empty>Lượt xử lý chưa có phát hiện.</Empty>}
      </div>
    </section>
    {facts && <section className="office-reporting-panel office-research-chart">
      <header className="office-reporting-section-head"><h2>Khung hình và kết quả phát hiện</h2></header>
      <div className="office-experiment grid min-w-0 gap-4">
        {facts.frameFileId ? <CandidateFrame key={facts.frameFileId} fileId={facts.frameFileId} /> : <Empty>Phát hiện chưa có khung hình.</Empty>}
        {confidence != null && <div>
          <div className="office-result-track" aria-hidden="true"><span style={{ width: confidence + '%' }} /></div>
          <dl className="office-result-legend">
            <div><dt>Độ tin cậy của phát hiện</dt><dd>{confidence.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%</dd></div>
          </dl>
        </div>}
        <KV items={[
          { k: 'Loại phát hiện', v: defectTypeLabel(facts.typeCode, names) },
          ...(confidence == null ? [{ k: 'Độ tin cậy của phát hiện', v: 'Chưa có dữ liệu' }] : []),
          { k: 'Thời điểm trên video', v: Number.isFinite(facts.timestampMs) ? `${facts.timestampMs.toLocaleString('vi-VN')} ms` : 'Chưa có dữ liệu' },
        ]} />
      </div>
    </section>}
    {isPM && <div className="office-research-tools min-w-0 space-y-4">
      <TrainingLabelsPanel projectId={projectId} researchCandidate={facts ?? null} names={names} />
      <TrainingExportPanel projectId={projectId} epoch={epoch} />
    </div>}
  </div>
}

export function ResearchWorkspace() {
  const supervisor = useAuthStore(state => state.user?.role === RoleCode.SUPERVISOR)
  return supervisor ? <div className="office-model-inspection"><ResearchValidation /></div> : <ResearchSourceWorkspace />
}

function ResearchSourceWorkspace() {
  const role = useAuthStore(s => s.user?.role)
  const authenticated = useAuthStore(s => s.isAuthenticated)
  const userId = useAuthStore(s => s.user?.id)
  const epoch = useAuthStore(s => s.authEpoch)
  const isPM = role === RoleCode.PROJECT_MANAGER
  const [params, setParams] = useSearchParams()
  const selection = params.get('projectId') ?? ''
  const allowed = authenticated && !!userId && isPM
  function setSelection(value: string) {
    setParams(current => {
      const next = new URLSearchParams(current)
      if (value) next.set('projectId', value)
      else next.delete('projectId')
      for (const key of ['routeVersionId', 'segmentSetId', 'segmentIds']) next.delete(key)
      return next
    })
  }
  const projects = useQuery({
    ...projectCatalogQuery(epoch, userId, role),
    enabled: allowed,
    retry: false,
  })
  const projectList = projects.data ?? []
  const project = projects.isSuccess
    ? selection ? projectList.find(row => row.id.toLowerCase() === selection.toLowerCase()) : projectList[0]
    : undefined
  const projectId = project?.id

  return <div className="rg-records text-[var(--foreground)]">
    <header className="office-reporting-page-head">
      <div>
        <h1>
          Thực nghiệm AI
        </h1>
        {project && <p>{project.name}</p>}
      </div>
      {allowed && <div className="flex flex-wrap items-center gap-2 w-auto">
        {projectId && <Link className="btn" to={(isPM ? '/pm' : '/sup') + '/rpt-09?' + reportScopeSearch(params, projectId)}>
          Đối soát số đo <ArrowUpRight size={16} aria-hidden="true" />
        </Link>}
        <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
          <span className="shrink-0 font-medium text-[var(--foreground)]">Dự án</span>
          <div className="min-w-0 flex-1">
            <RgSelect
              hideLabel
              label="Chọn dự án nghiên cứu"
              placeholder="Chọn dự án"
              value={projectId ?? ''}
              onValueChange={setSelection}
              options={[
                ...(!projectId ? [{ value: '', label: 'Chọn dự án' }] : []),
                ...(projectList.map(project => ({ value: project.id, label: project.name }))),
              ]}
            />
          </div>
        </div>
      </div>}
    </header>
    {!allowed && <Feedback error="Bạn không có quyền đọc nguồn nghiên cứu." />}
    {projects.isLoading && <Loading>Đang tải dự án…</Loading>}
    {projects.error && <Feedback error={aiApiErrorText(projects.error, 'Không tải được dự án')} />}
    {allowed && projects.isSuccess && !projectId && (selection
      ? <Feedback error="Dự án được chọn nằm ngoài phạm vi tài khoản." />
      : <Empty>{projectList.length ? 'Chọn dự án để xem nguồn thực nghiệm.' : 'Chưa có dự án trong phạm vi tài khoản.'}</Empty>)}
    {allowed && projectId && <>
      <ProjectResearch key={`${epoch}:${userId}:${role}:${projectId}`} projectId={projectId} isPM={isPM} epoch={epoch} />
      <AiRunDetailPanel key={`${epoch}:${userId}:${role}:${projectId}`} projectId={projectId} />
      <ReportNavigation projectId={projectId} isPM={isPM} />
    </>}
  </div>
}
