import { useState } from 'react'
import { type QueryFunctionContext, useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { pm12InfiniteQueryOptions, selectPm12Session, type MockRunSummary } from '../../../api/pm12'
import { aiApiErrorText, aiRunDetailService } from '../../../api/services/aiRunDetailService'
import { Empty, Feedback, Field, KV, Loading, PanelButton, PanelShell, Pill } from '../../../components/ui/PanelKit'
import { RgSearchField } from '../../../components/ui/FormControls'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i

export function AiRunDetailPanel({ projectId }: { projectId: string }) {
  const scope = useAuthStore(state => JSON.stringify(selectPm12Session(state)))
  return <ProjectMockRuns key={scope} projectId={projectId} />
}

function ProjectMockRuns({ projectId }: { projectId: string }) {
  const [search, setSearch] = useState('')
  const [dataset, setDataset] = useState('')
  const [task, setTask] = useState('')
  const datasetId = dataset.trim(), surveyTaskId = task.trim()
  const invalidFilter = [datasetId, surveyTaskId].some(id => id && !uuid.test(id))
  const [revision, setRevision] = useState(0)
  const [runId, setRunId] = useState('')
  const session = selectPm12Session(useAuthStore.getState())
  const allowed = session?.[2] === RoleCode.PROJECT_MANAGER || session?.[2] === RoleCode.SUPERVISOR
  const options = pm12InfiniteQueryOptions(allowed && !invalidFilter ? session : null, 'ReadProjectsAiMockRuns', {
    projectId, search, datasetId: datasetId || undefined, surveyTaskId: surveyTaskId || undefined,
  })
  const runs = useInfiniteQuery({
    queryKey: [...options.queryKey, revision] as const,
    enabled: options.enabled === true,
    retry: options.retry,
    initialPageParam: options.initialPageParam,
    getNextPageParam: options.getNextPageParam,
    queryFn: (context: QueryFunctionContext<readonly unknown[], string | undefined>) =>
      options.queryFn!({ ...context, queryKey: options.queryKey }),
    gcTime: 0,
    select: data => {
      const rows = new Map<string, MockRunSummary & { id: string }>()
      for (const page of data.pages) {
        if (!Array.isArray(page.items)) throw new Error('Danh sách lần chạy AI sai cấu trúc.')
        for (const row of page.items) {
          if (!row.id || row.projectId !== projectId) throw new Error('Lần chạy AI sai ID hoặc dự án.')
          if (!rows.has(row.id)) rows.set(row.id, { ...row, id: row.id })
        }
      }
      const next = data.pages.at(-1)?.nextCursor
      return { rows: [...rows.values()], repeatedCursor: !!next && data.pageParams.includes(next) }
    },
  })
  const list = runs.isSuccess ? runs.data : undefined
  const reset = () => { setRunId(''); setRevision(n => n + 1) }
  const activeRunId = list?.rows.some(row => row.id === runId) ? runId : ''
  const details = useQuery({
    queryKey: [...options.queryKey, 'detail', activeRunId],
    enabled: !!session && allowed && !!activeRunId,
    retry: false,
    gcTime: 0,
    queryFn: ({ signal }) => aiRunDetailService.read(projectId, activeRunId, signal),
  })
  const detail = details.isSuccess && activeRunId ? details.data : undefined
  return (
    <PanelShell icon="smart_toy" title="Chi tiết lần chạy AI thử nghiệm" className="!p-5 !rounded-[16px]" data-testid="ai-run-detail-panel">
      <RgSearchField label="Tìm lần chạy AI thử nghiệm" placeholder="Mã đợt, job, dataset, nhiệm vụ hoặc trạng thái"
        maxLength={255} value={search} onValueChange={value => { setSearch(value); reset() }} />
      <div className="grid gap-2 sm:grid-cols-2">
        <RgSearchField label="Mã bộ dữ liệu" value={dataset} maxLength={36}
          onValueChange={value => { setDataset(value); reset() }} />
        <RgSearchField label="Mã nhiệm vụ khảo sát" value={task} maxLength={36}
          onValueChange={value => { setTask(value); reset() }} />
      </div>
      {invalidFilter && <Feedback error="Nhập mã UUID đầy đủ để lọc bộ dữ liệu hoặc nhiệm vụ." />}
      <Field label="Lần chạy AI">
        <select aria-label="Lần chạy AI" value={activeRunId} disabled={!list?.rows.length}
          onChange={e => setRunId(e.target.value)} className="rg-field w-full">
          <option value="">Chọn lần chạy</option>
          {list?.rows.map((row, index) => <option key={row.id} value={row.id}>
            {index + 1}. {row.id} · {row.stage || '—'} · {row.status || '—'} · {row.fixtureVersion || '—'}
          </option>)}
        </select>
      </Field>
      {(runs.isLoading || details.isLoading) && <Loading />}
      {runs.error && <Feedback error={aiApiErrorText(runs.error, 'Không tải được danh sách lần chạy AI')} />}
      {details.error && <Feedback error={aiApiErrorText(details.error, 'Không tải được chi tiết lần chạy AI')} />}
      {list && !list.rows.length && <Empty icon="smart_toy">{search.trim() || datasetId || surveyTaskId ? 'Không có lần chạy phù hợp.' : 'Dự án chưa có lần chạy AI thử nghiệm.'}</Empty>}
      {list?.repeatedCursor && <Feedback error="Máy chủ trả lại trang lần chạy đã đọc. Hãy tải lại." />}
      {list && runs.hasNextPage && !list.repeatedCursor && <PanelButton disabled={runs.isFetching}
        onClick={() => { void runs.fetchNextPage({ cancelRefetch: false }) }}>Tải thêm lần chạy</PanelButton>}
      {(runs.isError || list?.repeatedCursor) && <PanelButton onClick={reset}>Tải lại danh sách</PanelButton>}
      {detail && (
        <div data-testid="ai-run-detail" className="rg-subcard">
          <KV items={[
            { k: 'Trạng thái', v: <Pill tone={detail.errorCode ? 'bad' : /SUCC|DONE|COMPLET/i.test(String(detail.status)) ? 'ok' : 'info'}>{detail.status || '—'}</Pill> },
            { k: 'Giai đoạn', v: detail.stage || '—' },
            { k: 'Chế độ', v: detail.mode || '—' },
            { k: 'Mã lỗi', v: detail.errorCode || '—' },
            { k: 'Job', v: detail.processingJobId || '—', mono: true },
            { k: 'Lần thử', v: detail.attemptId || '—', mono: true },
            { k: 'Kết quả', v: detail.resultId || '—', mono: true },
            { k: 'Version', v: detail.version || '—' },
          ]} />
          <div className="min-w-0"><p className="rg-kv-k">Manifest hash</p><p className="rg-kv-v font-mono break-all">{detail.manifestHash || '—'}</p></div>
        </div>
      )}
    </PanelShell>
  )
}
