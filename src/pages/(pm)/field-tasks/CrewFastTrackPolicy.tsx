import { businessLabel } from '../../../lib/businessLabel'
import { CalendarDays, ClipboardCheck, Clock3, Eye, SlidersHorizontal } from 'lucide-react'
import { DEFECT_TYPE_LABELS } from '../../../api/services/surveyService'
import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { defectTypeCatalog } from '../../../api/services/defectTypeCatalog'
import { crewProblem } from '../../../api/services/crewTaskService'
import {
  projectFastTrackPolicyService as policies, type PolicyCurrent, type PolicyDraft, type PolicyDraftInput,
  type PolicyRevision, type PublishPolicyInput,
} from '../../../api/services/projectFastTrackPolicyService'
import {
  initializePolicy, matchesPolicyCatalog, policyCodes, policyDraftBody, policyModes, possibleModes, potholeLimits,
} from './fastTrackPolicyForm'
import {
  CrewError, crewInput, crewPanel, crewPolicyUrl, crewTaskUrl, crewTime, useCrewCommand, useCrewProjects, useCrewSession,
} from './crewWorkflow'

import { CrewActionDialog, CrewDialogActions } from './CrewActionDialog'

// Keep an ambiguous write recoverable after reload, when the auth epoch resets.
const policyActor = (scope: string) => scope.slice(scope.indexOf(':') + 1)

const currentQuery = (scope: string, projectId: string) => ({
  queryKey: ['project-fast-track-policy', scope, projectId, 'current'],
  queryFn: ({ signal }: { signal: AbortSignal }) => policies.current(projectId, signal),
  retry: false as const,
  staleTime: 0,
})

const draftQuery = (scope: string, projectId: string, draftId: string) => ({
  queryKey: ['project-fast-track-policy', scope, projectId, 'draft', draftId],
  queryFn: ({ signal }: { signal: AbortSignal }) => policies.draft(projectId, draftId, signal),
  retry: false as const,
  staleTime: 0,
})

const catalogQuery = (scope: string) => ({
  queryKey: ['project-fast-track-catalog', scope],
  queryFn: ({ signal }: { signal: AbortSignal }) => defectTypeCatalog.read(signal),
  retry: false as const,
  staleTime: 0,
})

export function CrewFastTrackPolicy() {
  const [params] = useSearchParams()
  const projectId = params.get('projectId') ?? ''
  const revisionId = params.get('revisionId') ?? ''
  const draftId = params.get('draftId') ?? ''
  const editing = params.get('policyMode') === 'edit' && !revisionId
  const { projects, catalog, allowed, scope } = useCrewProjects(projectId)
  const { state } = useLocation()
  const back = typeof state?.crewPolicyBack === 'string' && /^\/pm\/(?:field-tasks|fast-track|repair-batches\/assign)\?/.test(state.crewPolicyBack)
    ? state.crewPolicyBack : crewTaskUrl(projectId)
  const title = revisionId ? 'Phiên bản chính sách sửa nhanh' : editing ? 'Soạn chính sách'
    : draftId ? 'Bản nháp chính sách' : 'Chính sách sửa nhanh'
  return <div className="pm-crew stack">
    <header className="page-head">
      <h1>{title}</h1>
      <Link className="rg-btn" to={back}>{back.startsWith('/pm/fast-track?') ? 'Quay lại kết quả' : 'Quay lại công việc'}</Link>
    </header>
    <CrewError error={catalog.error} retry={() => void catalog.refetch()} />
    {catalog.isPending && <p role="status">Đang đọc dự án…</p>}
    {!allowed && !catalog.isPending && (projectId && projectId !== 'ALL'
      ? <p role="alert">Dự án không khả dụng trong phiên hiện tại.</p>
      : projects.length ? <section className="panel" aria-label="Chính sách theo dự án">
        <div className="section-head"><h2>Chính sách theo dự án</h2></div>
        <div className="crew-stt-head crew-list-head pt-2">STT</div>
        {projects.map((project, index) => <Link className="item crew-policy-card" key={project.id} to={crewPolicyUrl(project.id)} state={state}>
          <span className="pm-stt" aria-label={'STT ' + (index + 1)}>{index + 1}</span>
          <span className="between"><strong>{project.name}</strong></span>
        </Link>)}
      </section> : !catalog.error && <p>Chưa có dự án khả dụng.</p>)}
    {allowed && <ProjectPolicy key={[scope, projectId].join(':')} {...{ scope, projectId, draftId, revisionId, editing }} />}
  </div>
}

type PolicyRoute = { scope: string; projectId: string; draftId: string; revisionId: string; editing: boolean }

function ProjectPolicy({ scope, projectId, draftId, revisionId, editing }: PolicyRoute) {
  const current = useQuery({ ...currentQuery(scope, projectId), enabled: !revisionId })
  const draft = useQuery({ ...draftQuery(scope, projectId, draftId), enabled: !!draftId && !revisionId })
  const headId = current.data?.headRevisionId
  const seedId = editing && !draftId && !current.data?.current ? headId : undefined
  const wantedRevision = revisionId || seedId
  const revision = useQuery({
    queryKey: ['project-fast-track-policy', scope, projectId, 'revision', wantedRevision],
    queryFn: ({ signal }) => policies.revision(projectId, wantedRevision!, signal),
    enabled: !!wantedRevision, retry: false,
  })
  const catalog = useQuery(catalogQuery(scope))
  const labels = new Map(catalog.data?.map(({ code, name }) => [code, DEFECT_TYPE_LABELS[code] ?? name]))
  const client = useQueryClient()
  const location = useLocation()
  const navigate = useNavigate()
  const open = (query: { draftId?: string; revisionId?: string; policyMode?: 'edit' } = {}) =>
    crewPolicyUrl(projectId, query)
  const refresh = () => Promise.all([
    current.refetch(), catalog.refetch(), ...(draftId ? [draft.refetch()] : []),
  ])
  const catalogReady = !!catalog.data && !catalog.isError && !catalog.isFetching && matchesPolicyCatalog(catalog.data)
  const canEdit = !!current.data && !current.data.editLocked && !current.isError && !current.isFetching
  const ErrorState = <CrewError error={revisionId ? revision.error || catalog.error : current.error || draft.error || revision.error || catalog.error}
    retry={() => {
      if (wantedRevision) void revision.refetch()
      if (revisionId) void catalog.refetch()
      else void refresh()
    }} />
  const status = current.data
  const shownDraft = draftId ? draft.data?.draft : undefined
  const shownRevision = revisionId ? revision.data : status?.current
  const isDraft = !!draftId && !revisionId
  const canLoadEditor = status && (!draftId || shownDraft) && (!seedId || revision.data)
  const editorKey = draftId || 'new'
  const missingNames = status?.missingCodes.map(code => labels.get(code) ?? code)
  const staleDraft = !!shownDraft && shownDraft.baseRevisionId !== (status?.headRevisionId ?? null)
  const editable = !revisionId && !status?.editLocked
  const activeRevision = !revisionId && status?.ready

  return <>
    {ErrorState}
    {!revisionId && catalog.data && !matchesPolicyCatalog(catalog.data) &&
      <p role="alert">Danh mục hư hỏng phải có đúng sáu mã đang hoạt động. (catalog_mismatch)</p>}
    {(revisionId ? revision.isPending : current.isPending || (isDraft && draft.isPending) || (!!seedId && revision.isPending)) &&
      <p role="status">Đang đọc chính sách…</p>}
    <div className="policy-layout">
      <div className="policy-rules">
        {editing && canLoadEditor ? <PolicyEditor key={editorKey} {...{ scope, projectId, editorKey, labels }}
          seed={shownDraft ?? status.current ?? revision.data}
          baseRevisionId={shownDraft ? shownDraft.baseRevisionId : status.headRevisionId}
          headRevisionId={status.headRevisionId} canSave={canEdit}
          onConflict={refresh}
          onSaved={async receipt => {
            await Promise.all([
              client.fetchQuery(draftQuery(scope, projectId, receipt.draftId)),
              client.fetchQuery(currentQuery(scope, projectId)),
            ])
            return () => navigate(open({ draftId: receipt.draftId }), { state: location.state, replace: true })
          }} /> : !editing && (shownRevision || shownDraft) && <PolicyRules
            content={isDraft ? shownDraft : shownRevision} labels={labels} />}
        {!editing && !isDraft && !revisionId && status && !status.ready && <section className={crewPanel}>
          <h2 className="text-lg font-semibold">Chưa có chính sách áp dụng</h2>
          <p>{missingNames?.length ? 'Hoàn tất chính sách cho cả sáu loại trước khi tạo và giao việc.'
            : 'Phiên bản đã phát hành hiện không áp dụng cho dự án.'}</p>
          {!!missingNames?.length && <ul className="list-disc ps-5">{missingNames.map(name => <li key={name}>{name}</li>)}</ul>}
        </section>}
      </div>
      <aside className="panel policy-version" aria-label="Phiên bản chính sách">
        <div className="policy-version-head">
          <div className="crew-title"><SlidersHorizontal aria-hidden="true" size={17} /><h2>Phiên bản chính sách</h2></div>
          {(editing || shownDraft) && <span className="pill warn">{editing ? 'Đang soạn' : 'Bản nháp'}</span>}
          {shownRevision && <span className={'pill ' + (activeRevision ? 'good' : 'info')}>
            V{shownRevision.revisionNo} · {activeRevision ? 'Đang áp dụng' : 'Đã phát hành'}
          </span>}
        </div>
        <p className="muted">Việc đã giao giữ nguyên phiên bản lúc giao.</p>
        {shownRevision && <p>Hiệu lực từ {crewTime(shownRevision.effectiveAt)}</p>}
        {shownDraft && <p>Mã bản nháp <span className="mono">{businessLabel(shownDraft.draftId, shownDraft, 'draftId')}</span></p>}
        {status?.editLocked && <p role="status">Đang khóa chỉnh sửa{status.lockReason ? ' · ' + status.lockReason : ''}.</p>}
        {staleDraft && <p role="status">Phiên bản nền đã đổi. Hãy sửa nháp và xác nhận dùng nền mới.</p>}
        {(isDraft || revisionId || editing) && <Link className="rg-btn" to={open()} state={location.state}>Bản hiện hành</Link>}
        {!editing && !revisionId && status && editable && !isDraft && <div className="flex flex-wrap gap-2">
          {status.latestDraftId && <Link className="rg-btn rg-btn-primary" to={open({ draftId: status.latestDraftId })} state={location.state}>Mở bản nháp</Link>}
          <Link className={status.latestDraftId ? 'rg-btn' : 'rg-btn rg-btn-primary'} to={open({ policyMode: 'edit' })} state={location.state}>
            {status.headRevisionId ? 'Soạn bản mới' : 'Tạo chính sách'}
          </Link>
        </div>}
        {!editing && isDraft && shownDraft && editable && <Link className="rg-btn" to={open({ draftId, policyMode: 'edit' })} state={location.state}>Sửa nháp</Link>}
        {!revisionId && headId && <nav className="policy-history" aria-label="Phiên bản đã phát hành">
          <h3><Clock3 aria-hidden="true" size={14} /> Phiên bản đã phát hành</h3>
          <div><Link className="rg-btn" to={open({ revisionId: headId })} state={location.state}>
            {status?.current ? 'V' + status.current.revisionNo : 'Phiên bản gần nhất'}
          </Link></div>
        </nav>}
        {!editing && isDraft && <PublishPolicy key={draftId} {...{ scope, projectId, draftId, client }}
          draft={shownDraft} etag={draft.data?.etag} canPublish={canEdit && catalogReady && !staleDraft && !draft.isError && !draft.isFetching}
          onConflict={refresh} onPublished={() => navigate(open(), { state: location.state, replace: true })} />}
      </aside>
    </div>
  </>
}

type PolicyContent = Pick<PolicyDraft, 'rules' | 'methods' | 'validUntil'>
type CatalogLabels = Map<string, string>

function PolicyRules({ content, labels }: { content?: PolicyContent | null; labels: CatalogLabels }) {
  if (!content) return null
  const conditional = content.rules.filter(rule => rule.mode === 'CONDITIONAL')
  const other = (['NORMAL_ONLY', 'OBSERVE'] as const).map(mode => ({
    mode, rules: content.rules.filter(rule => rule.mode === mode),
  })).filter(group => group.rules.length)
  return <>
    {!!conditional.length && <section className="panel policy-fast">
      <div className="crew-title"><ClipboardCheck aria-hidden="true" size={17} /><h2>{policyModes.CONDITIONAL}</h2></div>
      {conditional.map(rule => <article className="policy-rule" key={rule.code}>
        <h3>{labels.get(rule.code) ?? rule.code}</h3>
        <dl className="policy-measures">
          {(rule.code === 'POTHOLE' ? potholeLimits : [['maxOpeningMmExclusive', 'Độ mở nhỏ hơn (mm)']] as const)
            .map(([key, label]) => <div className="policy-measure" key={key}><dt>{label}</dt><dd>{rule[key] ?? '—'}</dd></div>)}
          <div className="policy-measure"><dt>Danh sách kiểm tra</dt><dd>{rule.checkIds?.join(', ')}</dd></div>
          <div className="policy-measure"><dt>Phương pháp</dt><dd>{rule.methodRef}</dd></div>
        </dl>
      </article>)}
    </section>}
    {!!other.length && <div className="policy-other">
      {other.map(({ mode, rules }) => <section key={mode} className="panel">
        <h2>{mode === 'NORMAL_ONLY' ? <CalendarDays aria-hidden="true" size={16} /> : <Eye aria-hidden="true" size={16} />}{policyModes[mode]}</h2>
        <ul className="policy-types">{rules.map(rule => <li key={rule.code}>{labels.get(rule.code) ?? rule.code}</li>)}</ul>
      </section>)}
    </div>}
    {!!content.methods.length && <section className={crewPanel}>
      <h2 className="text-lg font-semibold">Phương pháp sửa nhanh</h2>
      <dl className="space-y-2 break-words">{content.methods.map(method => <div key={method.ref}>
        <dt className="font-semibold">{method.ref}</dt><dd>{method.text}</dd>
      </div>)}</dl>
    </section>}
    {content.validUntil && <p>Hết hiệu lực lúc {crewTime(content.validUntil)}</p>}
  </>
}

export function CrewPinnedPolicy({ projectId, revisionId, scope, label = 'Xem phiên bản' }: {
  projectId: string; revisionId: string; scope: string; label?: string
}) {
  return <CrewActionDialog title="Phiên bản chính sách ghim" label={label}>
    {() => <PinnedPolicyContent projectId={projectId} revisionId={revisionId} scope={scope} />}
  </CrewActionDialog>
}

function PinnedPolicyContent({ projectId, revisionId, scope }: { projectId: string; revisionId: string; scope: string }) {
  const revision = useQuery({
    queryKey: ['project-fast-track-policy', scope, projectId, 'revision', revisionId],
    queryFn: ({ signal }) => policies.revision(projectId, revisionId, signal), retry: false,
  })
  const labels = new Map(Object.entries(DEFECT_TYPE_LABELS))
  return <>
    {revision.isPending && <p role="status">Đang đọc phiên bản chính sách…</p>}
    <CrewError error={revision.error} retry={() => void revision.refetch()} />
    {revision.isSuccess && <>
      <p>V{revision.data.revisionNo} · Hiệu lực từ {crewTime(revision.data.effectiveAt)}</p>
      <PolicyRules content={revision.data} labels={labels} />
    </>}
  </>
}

type DraftReceipt = Awaited<ReturnType<typeof policies.createDraft>>

function PolicyEditor({ projectId, scope, labels, editorKey, seed, baseRevisionId, headRevisionId, canSave, onSaved, onConflict }: {
  projectId: string; scope: string; labels: CatalogLabels; editorKey: string; seed?: PolicyContent | null
  baseRevisionId: string | null; headRevisionId: string | null; canSave: boolean
  onSaved: (receipt: DraftReceipt) => Promise<() => void>; onConflict: () => Promise<unknown>
}) {
  const key = 'fast-track-policy:draft:' + policyActor(scope) + ':' + projectId + ':' + editorKey
  const form = useCrewSession(scope + ':project-fast-track-policy:' + projectId + ':' + editorKey,
    () => initializePolicy(baseRevisionId, seed))
  const save = useCrewCommand<PolicyDraftInput, DraftReceipt>(key)
  const [validation, setValidation] = useState('')
  const stale = form.value.baseRevisionId !== headRevisionId

  async function submit() {
    if (save.busy) return
    const result = policyDraftBody(form.value, labels)
    if (!save.entry && (!canSave || stale || !result.body)) {
      setValidation(result.message)
      return
    }
    setValidation('')
    try {
      await save.run({ body: save.entry?.command.body ?? result.body! }, command => policies.createDraft(projectId, command),
        async receipt => {
          const finish = await onSaved(receipt)
          return () => { form.clear(); finish() }
        })
    } catch (error) {
      if (crewProblem(error).status === 409) await onConflict()
    }
  }

  const updateRule = (code: string, change: Partial<typeof form.value.rules[number]>) =>
    form.update(previous => ({ ...previous, rules: previous.rules.map(rule => rule.code === code ? { ...rule, ...change } : rule) }))

  return <form className="panel policy-fast stack" onSubmit={event => { event.preventDefault(); void submit() }}>
    <div className="crew-title"><h2>Quy tắc cho sáu loại hư hỏng</h2></div>
    <CrewError error={save.error} />
    {validation && <p role="alert">{validation}</p>}
    {stale && <div className="space-y-2">
      <p role="status">Phiên bản nền đã thay đổi. Xem bản hiện hành trước khi lưu lại nội dung bên dưới.</p>
      <button type="button" className="rg-btn" disabled={!canSave || save.busy || !!save.entry}
        onClick={() => form.update(previous => ({ ...previous, baseRevisionId: headRevisionId }))}>Dùng phiên bản nền mới</button>
    </div>}
    <fieldset disabled={save.busy || !!save.entry} className="min-w-0 space-y-4">
      {form.value.rules.map(rule => {
        const modes = possibleModes(rule.code)
        const limits = rule.code === 'POTHOLE' ? potholeLimits : [['maxOpeningMmExclusive', 'Độ mở nhỏ hơn (mm)']] as const
        return <fieldset key={rule.code} className="grid min-w-0 gap-2 rounded-lg border border-[var(--border)] p-3">
          <legend className="px-1 font-semibold">{labels.get(rule.code) ?? rule.code}</legend>
          {modes.length === 1 ? <p>{policyModes[modes[0]]}</p> : <label className="grid gap-1">Cách xử lý
            <select className={crewInput} value={rule.mode}
              onChange={event => updateRule(rule.code, { mode: event.target.value as typeof rule.mode })}>
              <option value="">Chọn cách xử lý</option>
              {modes.map(mode => <option key={mode} value={mode}>{policyModes[mode]}</option>)}
            </select>
          </label>}
          {rule.mode === 'CONDITIONAL' && <div className="grid gap-2 sm:grid-cols-2">
            {limits.map(([key, label]) => <label key={key} className="grid min-w-0 gap-1">{label}
              <input className={crewInput} inputMode={key.endsWith('Mm') ? 'numeric' : 'decimal'} value={rule[key]}
                onChange={event => updateRule(rule.code, { [key]: event.target.value })} />
            </label>)}
            <label className="grid min-w-0 gap-1">Mã phương pháp
              <input className={crewInput} value={rule.methodRef} onChange={event => updateRule(rule.code, { methodRef: event.target.value })} />
            </label>
            <label className="grid min-w-0 gap-1">Mã kiểm tra (mỗi dòng một mã, có SAFE)
              <textarea className={crewInput} rows={2} value={rule.checkIds} onChange={event => updateRule(rule.code, { checkIds: event.target.value })} />
            </label>
          </div>}
        </fieldset>
      })}
      <fieldset className="min-w-0 space-y-2">
        <legend className="font-semibold">Phương pháp sửa nhanh</legend>
        {form.value.methods.map((method, index) => <div key={index} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-end">
          <label className="grid min-w-0 gap-1">Mã phương pháp {index + 1}
            <input className={crewInput} value={method.ref} onChange={event => form.update(previous => ({
              ...previous, methods: previous.methods.map((item, i) => i === index ? { ...item, ref: event.target.value } : item),
            }))} />
          </label>
          <label className="grid min-w-0 gap-1">Nội dung phương pháp {index + 1}
            <input className={crewInput} value={method.text} onChange={event => form.update(previous => ({
              ...previous, methods: previous.methods.map((item, i) => i === index ? { ...item, text: event.target.value } : item),
            }))} />
          </label>
          <button className="rg-btn" type="button" aria-label={'Xóa phương pháp ' + (index + 1)} onClick={() =>
            form.update(previous => ({ ...previous, methods: previous.methods.filter((_, i) => i !== index) }))}>Xóa</button>
        </div>)}
        <button className="rg-btn" type="button" onClick={() => form.update(previous => ({
          ...previous, methods: [...previous.methods, { ref: '', text: '' }],
        }))}>Thêm phương pháp</button>
      </fieldset>
      <label className="grid gap-1">Hạn hiệu lực (tùy chọn, kèm múi giờ)
        <input className={crewInput} value={form.value.validUntil} placeholder="2027-12-31T17:00+07:00"
          onChange={event => form.update(previous => ({ ...previous, validUntil: event.target.value }))} />
      </label>
    </fieldset>
    <button type="submit" className="rg-btn rg-btn-primary" disabled={save.busy || (!save.entry && (!canSave || stale))}>
      {save.busy ? 'Đang lưu…' : save.entry ? 'Kiểm tra lại lần lưu nháp' : 'Lưu bản nháp'}
    </button>
  </form>
}

type PublishReceipt = Awaited<ReturnType<typeof policies.publish>>

function PublishPolicy({ projectId, scope, draftId, client, draft, etag, canPublish, onConflict, onPublished }: {
  projectId: string; scope: string; draftId: string; client: QueryClient; draft?: PolicyDraft; etag?: string
  canPublish: boolean; onConflict: () => Promise<unknown>; onPublished: () => void
}) {
  const publish = useCrewCommand<PublishPolicyInput, PublishReceipt>('fast-track-policy:publish:' + policyActor(scope) + ':' + projectId + ':' + draftId)
  const reason = useCrewSession(scope + ':fast-track-publish-reason:' + projectId + ':' + draftId, () => '')
  const [confirmed, setConfirmed] = useState(false)
  const pending = publish.entry
  if (!draft && !pending) return null

  async function submit() {
    const body = pending?.command.body ?? { baseRevisionId: draft?.baseRevisionId ?? null, reason: reason.value.trim() }
    if (publish.busy || (!pending && (!canPublish || !etag || !confirmed || !body.reason))) return
    try {
      await publish.run({ body, etag }, command => policies.publish(projectId, draftId, command), async () => {
        await Promise.all([
          client.fetchQuery(currentQuery(scope, projectId)),
          client.invalidateQueries({ queryKey: ['crew-workflow', scope, projectId, 'policy'] }),
        ])
        return () => { reason.clear(); onPublished() }
      })
    } catch (error) {
      const status = crewProblem(error).status
      if (status === 409 || status === 412) {
        setConfirmed(false)
        await onConflict()
      }
    }
  }

  return <CrewActionDialog title="Phát hành chính sách" primary label={pending ? 'Kiểm tra lại lần phát hành' : undefined}>
    {() => <form className="stack" onSubmit={event => { event.preventDefault(); void submit() }}>
      <CrewError error={publish.error} />
      {!etag && draft && !pending && <p role="alert">Thiếu ETag của bản nháp. <button className="rg-btn" type="button"
        onClick={() => void onConflict()}>Đọc lại bản nháp</button></p>}
      <label className="grid gap-1">Lý do phát hành
        <textarea className={crewInput} value={pending?.command.body.reason ?? reason.value} required maxLength={2000} disabled={publish.busy || !!pending}
          onChange={event => reason.update(() => event.target.value)} />
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" className="mt-1" checked={confirmed || !!pending} disabled={publish.busy || !!pending}
          onChange={event => setConfirmed(event.target.checked)} />
        <span>Áp dụng cho công việc giao sau khi phát hành. Công việc đã giao giữ phiên bản đã ghim.</span>
      </label>
      <CrewDialogActions>
        <button type="submit" className="rg-btn rg-btn-primary" disabled={publish.busy || (!pending && (!canPublish || !etag || !confirmed || !reason.value.trim()))}>
          {publish.busy ? 'Đang kiểm tra phát hành…' : pending ? 'Kiểm tra lại lần phát hành' : 'Phát hành'}
        </button>
      </CrewDialogActions>
    </form>}
  </CrewActionDialog>
}
