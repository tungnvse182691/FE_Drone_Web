import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { projectCatalogQuery } from '../../../api/services/projectQueries'
import { researchSourceService } from '../../../api/services/researchSourceService'
import { aiApiErrorText } from '../../../api/services/aiRunDetailService'
import { defectTypeLabel, useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { trainingLabelService } from '../../../api/services/trainingLabelService'
import { Empty, Feedback, Field, KV, Loading, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { RgSelect } from '../../../components/ui/FormControls'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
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

  return <div className="min-w-0 space-y-4">
    <PanelShell icon="video_library" title="Nguồn phát hiện AI" className="min-w-0 !p-4">
      <div className="grid min-w-0 gap-3 md:grid-flow-col md:auto-cols-fr">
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
                label: `Bản ${row.versionNo} · ${fmtDate(row.submittedAt)}${row.operator ? ` · ${row.operator}` : ''}`,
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
        {!!detections.data?.rows.length && <Field label="Phát hiện AI" span="min-w-0">
          <RgSelect
            hideLabel
            label="Phát hiện AI"
            placeholder={`Chọn phát hiện (${detections.data.rows.length})`}
            value={detectionId}
            onValueChange={setDetectionId}
            options={[
              { value: '', label: `Chọn phát hiện (${detections.data.rows.length})` },
              ...detections.data.rows.map((row, index) => ({
                value: row.detectionId,
                label: `${index + 1}. ${defectTypeLabel(row.typeCode, names)}`,
              })),
            ]}
          />
        </Field>}
      </div>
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
      {datasets.isSuccess && !datasets.data.length && <Empty>Dự án chưa có bộ dữ liệu khảo sát trong CSDL.</Empty>}
      {works.isSuccess && !works.data.rows.length && <Empty>Bộ dữ liệu chưa có lượt xử lý AI thực.</Empty>}
      {detections.isSuccess && !detections.data.rows.length && <Empty>Lượt xử lý chưa có phát hiện trong CSDL.</Empty>}
    </PanelShell>
    <div className="min-w-0 space-y-4">
      {facts && <PanelShell icon="image" title="Khung hình và thông tin phát hiện" className="min-w-0 !p-4">
        <div className={`grid min-w-0 items-start gap-4 ${facts.frameFileId ? 'md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]' : ''}`}>
          {facts.frameFileId ? <CandidateFrame key={facts.frameFileId} fileId={facts.frameFileId} /> : <Empty>Phát hiện chưa có khung hình.</Empty>}
          <KV items={[
            { k: 'Loại phát hiện', v: defectTypeLabel(facts.typeCode, names) },
            { k: 'Độ tin cậy của phát hiện', v: Number.isFinite(facts.confidence) ? `${(facts.confidence * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%` : 'Chưa có dữ liệu' },
            { k: 'Thời điểm trên video', v: Number.isFinite(facts.timestampMs) ? `${facts.timestampMs.toLocaleString('vi-VN')} ms` : 'Chưa có dữ liệu' },
          ]} />
        </div>
      </PanelShell>}
      {isPM && <>
        <TrainingLabelsPanel projectId={projectId} researchCandidate={facts ?? null} names={names} />
        <TrainingExportPanel projectId={projectId} epoch={epoch} />
      </>}
    </div>
  </div>
}

export function ResearchWorkspace() {
  const role = useAuthStore(s => s.user?.role)
  const userId = useAuthStore(s => s.user?.id)
  const epoch = useAuthStore(s => s.authEpoch)
  const isPM = role === RoleCode.PROJECT_MANAGER
  const [selection, setSelection] = useState('')
  const projects = useQuery({
    ...projectCatalogQuery(epoch, userId, role),
    enabled: isPM || role === RoleCode.SUPERVISOR,
    retry: false,
  })
  const projectList = projects.data ?? []
  const projectId = projects.isSuccess
    ? projectList.find(project => project.id === selection)?.id ?? projectList[0]?.id
    : undefined

  return <div className="mx-auto min-w-0 max-w-screen-2xl space-y-4 pb-16 text-[var(--foreground)]">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-4">
      <div>
        <p className="text-xs text-[var(--text-muted)] mb-1">Báo cáo &amp; Hồ sơ</p>
        <h1 className="text-2xl font-bold tracking-tight">
          {isPM ? 'Thực nghiệm AI' : 'Kiểm định mô hình'}
        </h1>
      </div>
      <div className="flex min-w-[14rem] max-w-full items-center gap-2 text-xs">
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
    </header>
    {projects.isLoading && <Loading>Đang tải dự án…</Loading>}
    {projects.error && <Feedback error={aiApiErrorText(projects.error, 'Không tải được dự án')} />}
    {projects.isSuccess && !projectId && <Empty>Chưa có dự án trong phạm vi tài khoản.</Empty>}
    {projectId && <ProjectResearch key={`${epoch}:${role}:${projectId}`} projectId={projectId} isPM={isPM} epoch={epoch} />}
  </div>
}
