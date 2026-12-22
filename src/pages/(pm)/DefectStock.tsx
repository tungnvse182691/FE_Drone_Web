import { useEffect, useState } from 'react'
import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { apiClient } from '@/api/client'
import { defectSourcesService, type DefectSourceItem } from '@/api/services/defectSourcesService'
import { defectGroupService, groupError } from '@/api/services/defectGroupService'
import { projectCatalogQuery } from '@/api/services/projectQueries'
import { DEFECT_TYPE_LABELS, surveyService, type BackendDefectDto } from '@/api/services/surveyService'
import { Button } from '@/components/arc/button/button'
import { Icon } from '@/components/ui/Icon'
import { RgSelect } from '@/components/ui/FormControls'
import { EmptyState, ErrorState, SkeletonLayout } from '@/components/ui/StateBlocks'
import { TruncatedText } from '@/components/ui/TruncatedText'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { useAuthStore } from '@/store/authStore'
import { DefectStatus, RoleCode } from '@/types/enums'
import { DefectGroupsWorkspace, useGroupScope } from './field-tasks/DefectGroupsWorkspace'
import { GroupMembersDialog } from './field-tasks/GroupMembersDialog'
import { FieldObservationsTab } from './ai-review/FieldObservationsTab'
import { GroupWorkspace } from './repair-proposals/NormalDispatchGroups'

import { FieldRepairPoints } from './field-tasks/FieldRepairPoints'
const stockTabs = {
  stock: 'Danh sách lỗi',
  pending: 'Chờ xác minh',
  sources: 'Nguồn phát sinh',
  referrals: 'Hồ sơ đo',
  groups: 'Đề xuất gom',
  measurement: 'Nhóm lỗi & lô đo',
  history: 'Lịch sử',
}

export default function DefectStock() {
  const epoch = useAuthStore(state => state.authEpoch)
  const user = useAuthStore(state => state.user)
  const projects = useQuery(projectCatalogQuery(epoch, user?.id, user?.role))
  const [params, setParams] = useSearchParams()
  const requestedProject = params.get('projectId')
  const requestedTab = params.get('tab')
  const focusDefectId = user?.role === RoleCode.PROJECT_MANAGER ? params.get('focusDefectId') || undefined : undefined
  const observationWithoutProject = !requestedProject && requestedTab === 'pending' && !!params.get('observationId')
  const project = requestedProject
    ? projects.data?.find(item => item.id === requestedProject)
    : observationWithoutProject ? undefined : projects.data?.[0]
  const tab = requestedTab && Object.prototype.hasOwnProperty.call(stockTabs, requestedTab) ? requestedTab : 'stock'
  const [historyView, setHistoryView] = useState<'defects' | 'crew'>('defects')
  const projectId = project?.id
  const batchOpen = !!projectId && tab === 'measurement' && !!params.get('groupId') && !!params.get('batchId')
  const observationOpen = !!projectId && tab === 'pending' && !!params.get('observationId')
  const showStockNavigation = !batchOpen && !observationOpen
  const projectQuery = projectId ? new URLSearchParams({ projectId }).toString() : ''

  const changeScope = (name: 'tab' | 'projectId', value: string) => {
    const next = new URLSearchParams(params)
    next.set(name, value)
    if (!(name === 'projectId' && observationWithoutProject)) next.delete('observationId')
    next.delete('pointId')
    next.delete('groupId')
    next.delete('batchId')
    next.delete('addTo')
    next.delete('focusDefectId')
    setParams(next)
  }

  const openGroup = (groupId?: string, batchId?: string, addedDefectId?: string) => {
    const next = new URLSearchParams({ tab: 'measurement', projectId: projectId! })
    if (groupId) next.set('groupId', groupId)
    if (batchId) next.set('batchId', batchId)
    if (addedDefectId) next.set('focusDefectId', addedDefectId)
    setParams(next)
  }

  return (
    <div className="space-y-5">
      {showStockNavigation && <header>
        <h1 className="text-2xl font-bold">Kho lỗi</h1>
        <p className="text-sm text-[var(--text-secondary)]">Xác minh nguồn và gom điểm sửa trong dự án.</p>
      </header>}
      {projects.isPending && <SkeletonLayout />}
      {projects.isError && <ErrorState message="Không tải được danh sách dự án." onRetry={() => void projects.refetch()} />}
      {projects.isSuccess && <>
        {showStockNavigation && <div className="max-w-sm">
          <RgSelect label="Dự án" value={projectId ?? ''} onValueChange={value => changeScope('projectId', value)}
            options={projects.data.map(item => ({ value: item.id, label: item.name }))} />
        </div>}
        {!projectId ? <EmptyState title={projects.data.length ? 'Chọn dự án để mở Kho lỗi' : 'Chưa có dự án để mở Kho lỗi'}
          description={observationWithoutProject ? 'Chọn dự án chứa ghi nhận hiện trường để xem chi tiết.' : undefined} /> :
          <Tabs value={tab} onValueChange={value => changeScope('tab', value)}
            className={!showStockNavigation ? "min-w-0" : "min-w-0 rounded-xl border border-[var(--border)] bg-[var(--card)] p-3 sm:p-4"}>
            {showStockNavigation && <TabsList className="flex h-auto flex-wrap justify-start">
              {Object.entries(stockTabs).filter(([id]) => user?.role === RoleCode.PROJECT_MANAGER || !['sources','referrals'].includes(id)).map(([id, label]) => <TabsTrigger key={id} value={id}>{label}</TabsTrigger>)}
            </TabsList>}
            <TabsContent value="stock">
              <StockDefects key={[epoch, user?.id, projectId, params.get('addTo'), requestedTab, focusDefectId].join(':')} projectId={projectId} tab="stock"
                grouping={user?.role === RoleCode.PROJECT_MANAGER ? { addTo: params.get('addTo') || undefined, focusDefectId, openGroup } : undefined}
                initialStatus={requestedTab === 'verified' ? DefectStatus.VERIFIED : ''} />
            </TabsContent>
            <TabsContent value="pending" className="space-y-4">
              {!observationOpen && <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-semibold">Lỗi phát sinh hiện trường</h2>
                <Link className="rg-link" to={'/pm/ai-inbox?' + projectQuery}>Mở hàng đợi Reporter và AI</Link>
              </div>}
              <FieldObservationsTab key={projectId} initialProjectId={projectId}
                initialObservationId={params.get('observationId') || undefined} stockStage="pending"
                onSelectObservationUrl={(id, observationId) => {
                  const next = new URLSearchParams(params)
                  next.set('projectId', id)
                  if (observationId) next.set('observationId', observationId)
                  else next.delete('observationId')
                  setParams(next)
                }} />
            </TabsContent>
            {user?.role === RoleCode.PROJECT_MANAGER && (['sources','referrals'] as const).map(queue =>
              <TabsContent key={queue} value={queue}><FieldRepairPoints key={projectId + queue} projectId={projectId} queue={queue} /></TabsContent>)}
            <TabsContent value="groups">
              <GroupWorkspace key={projectId} projectId={projectId} />
            </TabsContent>
            <TabsContent value="measurement" className={batchOpen ? "mt-0" : undefined}>
              <DefectGroupsWorkspace key={[epoch, user?.id, projectId, params.get('groupId'), focusDefectId].join(':')}
                projectId={projectId} groupId={params.get('groupId') || undefined} batchId={params.get('batchId') || undefined}
                focusDefectId={focusDefectId} onSelection={openGroup} />
            </TabsContent>
            <TabsContent value="history" className="space-y-4">
              <div className="max-w-xs">
                <RgSelect label="Loại hồ sơ" value={historyView} onValueChange={value => setHistoryView(value === 'crew' ? 'crew' : 'defects')}
                  options={[{ value: 'defects', label: 'Lỗi đã kết thúc' }, { value: 'crew', label: 'Quyết định về ghi nhận Crew' }]} />
              </div>
              {historyView === 'crew'
                ? <FieldObservationsTab key={projectId} initialProjectId={projectId} stockStage="history" />
                : <StockDefects key={projectId + ':history'} projectId={projectId} tab="history" />}
            </TabsContent>
          </Tabs>}
      </>}
    </div>
  )
}

const statusLabels = {
  [DefectStatus.OPEN]: 'Đang mở',
  [DefectStatus.VERIFIED]: 'Đã xác nhận',
  [DefectStatus.REJECTED]: 'Đã từ chối',
  [DefectStatus.RESOLVED]: 'Đã xử lý',
  [DefectStatus.CLOSED]: 'Đã đóng',
}

const severityLabels: Record<string, string> = { LOW: 'Thấp', MEDIUM: 'Trung bình', HIGH: 'Cao', CRITICAL: 'Nghiêm trọng' }
const sourceLabels: Record<DefectSourceItem['sourceKind'], string> = {
  REPORT: 'Reporter',
  AI_DETECTION: 'AI Detect',
  FIELD_OBSERVATION: 'Crew',
}
type SourceKind = DefectSourceItem['sourceKind']

function StockDefects({ projectId, tab, initialStatus = '', grouping }: {
  projectId: string
  tab: 'stock' | 'history'
  initialStatus?: DefectStatus | ''
  grouping?: { addTo?: string; focusDefectId?: string; openGroup: (groupId?: string, batchId?: string, addedDefectId?: string) => void }
}) {
  const defaultStatus = tab === 'history' ? DefectStatus.RESOLVED : initialStatus
  const [status, setStatus] = useState<DefectStatus | ''>(defaultStatus)
  const [source, setSource] = useState<SourceKind | ''>('')
  const returnTo = '/pm/defect-stock?' + new URLSearchParams({ projectId, tab })
  const epoch = useAuthStore(state => state.authEpoch)
  const userId = useAuthStore(state => state.user?.id)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<BackendDefectDto[]>([])
  const [groupDialog, setGroupDialog] = useState(false)
  const focus = grouping?.addTo ? grouping.focusDefectId : undefined
  const defects = useInfiniteQuery({
    queryKey: ['defect-stock', epoch, userId, projectId, status, focus],
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam, signal }) => {
      if (focus) {
        const { defect } = await surveyService.getDefectById(projectId, focus, signal)
        if (defect.id !== focus || defect.projectId !== projectId || !defect.version)
          throw new Error('Hồ sơ lỗi không khớp dự án hoặc thiếu phiên bản.')
        return { items: [defect], nextCursor: null }
      }
      const { data } = await apiClient.get<{ items: BackendDefectDto[]; nextCursor?: string | null }>(
        '/projects/' + encodeURIComponent(projectId) + '/defects',
        { signal, params: { status: status || undefined, pageSize: 15, cursor: pageParam } },
      )
      if (!Array.isArray(data?.items)) throw new Error('BE trả danh sách lỗi sai cấu trúc.')
      return data
    },
    getNextPageParam: (page, _pages, _cursor, previousCursors) =>
      page.nextCursor && !previousCursors.includes(page.nextCursor) ? page.nextCursor : undefined,
    retry: false,
  })

  const { key: groupKey } = useGroupScope(projectId)
  const memberships = useQuery({
    queryKey: [...groupKey, 'active-memberships'],
    queryFn: ({ signal }) => defectGroupService.activeMemberships(projectId, signal),
    enabled: !!grouping, retry: false, refetchOnMount: 'always',
  })
  const canPick = memberships.isSuccess && !memberships.isFetching
  const activeMemberships = memberships.data
  const eligiblePicked = picked.filter(item => !activeMemberships?.has(item.id.toLowerCase()))

  useEffect(() => {
    if (activeMemberships) setPicked(rows => rows.some(row => activeMemberships.has(row.id.toLowerCase()))
      ? rows.filter(row => !activeMemberships.has(row.id.toLowerCase())) : rows)
  }, [activeMemberships])

  const query = search.trim().toLocaleLowerCase('vi')
  const candidates = (defects.data?.pages ?? []).flatMap(page => page.items).filter(item =>
    [item.id, item.segmentId, DEFECT_TYPE_LABELS[item.defectTypeCode] || item.defectTypeCode]
      .some(value => value?.toLocaleLowerCase('vi').includes(query)),
  )
  const sourceQueries = useQueries({
    queries: candidates.map(item => ({
      queryKey: ['defect-stock-sources', epoch, userId, projectId, item.id, item.version],
      queryFn: ({ signal }: { signal: AbortSignal }) => defectSourcesService.allSources(projectId, item.id, signal),
      staleTime: 30_000,
      retry: false,
    })),
  })
  const rows = candidates.map((item, index) => ({ item, fact: sourceQueries[index] })).filter(({ fact }) =>
    !source || fact.data?.some(entry => entry.sourceKind === source),
  )
  const sourcePending = sourceQueries.some(result => result.isPending)
  const sourceErrors = sourceQueries.filter(result => result.isError)
  const statuses = tab === 'history'
    ? [DefectStatus.RESOLVED, DefectStatus.CLOSED, DefectStatus.REJECTED]
    : Object.values(DefectStatus)

  return <div className="min-w-0 space-y-3">
    {focus ? <p className="text-sm text-[var(--text-secondary)]">Chọn hồ sơ Crew vừa xác minh để thêm vào nhóm.</p> :
    <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(15rem,1fr)_minmax(10rem,13rem)_minmax(9rem,12rem)_auto]">
      <label className="block space-y-1">
        <span className="text-sm font-medium">Tìm lỗi trong danh sách đã tải</span>
        <input type="search" className="rg-field h-10 w-full" value={search} onChange={event => setSearch(event.target.value)}
          placeholder="Mã lỗi, đoạn tuyến, loại lỗi" />
      </label>
      <RgSelect label="Trạng thái" value={status || 'ALL'} onValueChange={value => setStatus(value === 'ALL' ? '' : value as DefectStatus)}
        options={[...(tab === 'stock' ? [{ value: 'ALL', label: 'Mọi trạng thái' }] : []),
          ...statuses.map(value => ({ value, label: statusLabels[value] }))]} />
      <RgSelect label="Nguồn" value={source || 'ALL'} onValueChange={value => setSource(value === 'ALL' ? '' : value as SourceKind)}
        options={[{ value: 'ALL', label: 'Mọi nguồn' },
          ...Object.entries(sourceLabels).map(([value, label]) => ({ value, label }))]} />
      <Button variant="secondary" onClick={() => { setSearch(''); setStatus(tab === 'history' ? DefectStatus.RESOLVED : ''); setSource('') }}>
        Xóa lọc
      </Button>
    </div>}
    {grouping && (grouping.addTo || eligiblePicked.length > 0) && <div
      className="flex flex-wrap items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-sm">
      {grouping.addTo && <Button variant="secondary" onClick={() => grouping.openGroup(grouping.addTo)}>Về chi tiết nhóm</Button>}
      {!!eligiblePicked.length && <>
        <span role="status">Đã chọn {eligiblePicked.length}/100 lỗi</span>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Button variant="secondary" onClick={() => setPicked([])}>Bỏ chọn tất cả</Button>
          <Button disabled={!canPick} onClick={() => setGroupDialog(true)}>
            <span aria-hidden="true"><Icon name="add" size={18} /></span>
            {grouping.addTo ? 'Thêm vào nhóm' : 'Tạo nhóm lỗi'}
          </Button>
        </div>
      </>}
    </div>}
    {grouping && memberships.isPending && <p role="status" className="text-sm text-[var(--text-secondary)]">Đang kiểm tra lỗi đã thuộc nhóm…</p>}
    {grouping && memberships.isError && <ErrorState message={'Không kiểm tra được nhóm của lỗi. ' + groupError(memberships.error)}
      onRetry={() => void memberships.refetch()} />}
    {grouping && groupDialog && <GroupMembersDialog projectId={projectId} groupId={grouping.addTo} rows={eligiblePicked}
      checkMembership={async rows => {
        const { data } = await memberships.refetch({ throwOnError: true })
        return rows.filter(row => data?.has(row.id.toLowerCase()))
      }}
      onRemove={id => setPicked(rows => rows.filter(row => row.id !== id))}
      onClose={() => setGroupDialog(false)} onSaved={(groupId, batchId, addedIds) =>
        grouping.openGroup(groupId, batchId, focus && addedIds?.includes(focus) ? focus : undefined)} />}
    {defects.isPending && <SkeletonLayout />}
    {defects.isError && <ErrorState message={focus ? groupError(defects.error) : "Không tải được danh sách lỗi."} onRetry={() => void defects.refetch()} />}
    {!!sourceErrors.length && <ErrorState message="Không đọc được nguồn của một số hồ sơ."
      onRetry={() => sourceErrors.forEach(result => void result.refetch())} />}
    {source && sourcePending && <p role="status" className="text-sm text-[var(--text-secondary)]">Đang đối chiếu nguồn của các hồ sơ đã tải…</p>}
    {defects.isSuccess && rows.length === 0 && !(source && (sourcePending || sourceErrors.length > 0)) &&
      <EmptyState embedded title="Không có lỗi phù hợp trong danh sách đã tải" />}
    {rows.length > 0 && <>
      <p className="text-sm text-[var(--text-secondary)]" role="status">{rows.length} hồ sơ phù hợp</p>
      <div className="rg-table-wrap overflow-x-auto" tabIndex={0} aria-label="Bảng hồ sơ lỗi">
        <table className="rg-table w-full min-w-[42rem] text-left text-sm">
          <thead>
            <tr>{grouping && <th scope="col" className="px-3 py-2.5">Chọn</th>}{['Hồ sơ', 'Đoạn tuyến', 'Nguồn', 'Trạng thái', 'Mức độ'].map(label =>
              <th key={label} scope="col" className="px-4 py-2.5 font-semibold">{label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(({ item, fact }) => {
              const sources = [...new Set(fact.data?.map(entry => sourceLabels[entry.sourceKind]) ?? [])]
              const groups = activeMemberships?.get(item.id.toLowerCase()) ?? []
              const checked = eligiblePicked.some(row => row.id === item.id)
              return <tr key={item.id}>
                {grouping && <td className="px-3 py-3"><input type="checkbox" aria-label={'Chọn hồ sơ ' + item.id.slice(0, 8)}
                  checked={checked} disabled={!canPick || groups.length > 0 || !item.version || (!checked && eligiblePicked.length >= 100)}
                  title={groups.length ? 'Lỗi đã thuộc nhóm đang theo dõi' : undefined}
                  onChange={event => {
                    const include = event.target.checked
                    setPicked(old => include ? [...old, item] : old.filter(row => row.id !== item.id))
                  }} /></td>}
                <td className="px-4 py-3 min-w-0 max-w-[260px]">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                    {groups.map(group => <Link key={group.id}
                      to={'/pm/defect-stock?' + new URLSearchParams({ projectId, tab: 'measurement', groupId: group.id })}
                      title={group.displayName}
                      aria-label={'Mở nhóm ' + group.displayName + ' (' + group.id.slice(0, 8).toUpperCase() + ')'}
                      className="rounded border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-1.5 py-0.5 text-xs font-semibold text-[var(--accent-ink)] hover:underline shrink-0">
                      Nhóm {group.id.slice(0, 8).toUpperCase()}
                    </Link>)}
                    <Link className="rg-link font-semibold min-w-0 flex-1"
                      to={'/pm/defect-stock/' + encodeURIComponent(item.id) + '?' + new URLSearchParams({ projectId })}
                      state={{ from: returnTo }}>
                      <TruncatedText text={DEFECT_TYPE_LABELS[item.defectTypeCode] || item.defectTypeCode} compactName focusable={false} />
                    </Link>
                  </div>
                  <span className="block text-xs text-[var(--text-secondary)]" title={item.id}>Mã hồ sơ {item.id.slice(0, 8).toUpperCase()}</span>
                </td>
                <td className="px-4 py-3" title={item.segmentId ?? undefined}>{item.segmentId?.slice(0, 8) || 'Chưa xác định'}</td>
                <td className="px-4 py-3">{fact.isPending ? 'Đang tải…' : fact.isError ? 'Chưa đọc được' : sources.join(', ') || 'Chưa có nguồn'}</td>
                <td className="whitespace-nowrap px-4 py-3">{statusLabels[item.status as DefectStatus] ?? item.status}</td>
                <td className="whitespace-nowrap px-4 py-3">{severityLabels[item.severity] ?? item.severity}</td>
              </tr>
            })}
          </tbody>
        </table>
      </div>
    </>}
    {defects.hasNextPage && <Button variant="secondary" disabled={defects.isFetchingNextPage}
      onClick={() => void defects.fetchNextPage()}>{defects.isFetchingNextPage ? 'Đang tải…' : 'Tải thêm'}</Button>}
  </div>
}
