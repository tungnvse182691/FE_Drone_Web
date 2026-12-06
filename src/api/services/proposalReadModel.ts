import {repairWorkflowService,type RepairItem,type RepairPackage} from './repairWorkflowService'
import {useAuthStore} from '../../store/authStore'
import {apiClient} from '../client'
import {projectMembersQuery} from './projectQueries'
import {webQueryClient} from '../queryClient'
import {isOfficeRead,warmOfficeQuery} from '../officeWarmup'
import {mapConcurrent} from '../../utils/mapConcurrent'
import type {ProposalWorkPackage} from '../../types/domain'

export interface ProposalRead {view:ProposalWorkPackage;items:RepairItem[];raw:RepairPackage}
type Project = { id: string; name: string }
type PackageReference = { project: Project; pkg: RepairPackage }
export type PackageRow = PackageReference & { items: RepairItem[] }
interface PackagePlanning {id:string;name?:string|null;description?:string|null;plannedDueAt?:string|null;createdBy?:string|null;createdAt?:string|null;version:string}
interface ItemPlanning {id:string;plannedQuantity?:number|null;plannedUnit?:string|null;plannedMaterials?:string|null;version:string}
type PlanningRead = { projectId: string; packageId: string; planning: PackagePlanning | null; planningError: string }
type CoverageRead = { projectId: string; scopes: Awaited<ReturnType<typeof repairWorkflowService.coverage>>['scopes']; members: Awaited<ReturnType<NonNullable<ReturnType<typeof projectMembersQuery>['queryFn']>>>; error: boolean }

function readGuard(signal?: AbortSignal) {
  const epoch = useAuthStore.getState().authEpoch
  return () => {
    signal?.throwIfAborted()
    if (useAuthStore.getState().authEpoch !== epoch) throw new Error('Phiên đọc gói sửa chữa đã thay đổi.')
  }
}

async function readProposalPackageCatalog(projects: Project[], signal?: AbortSignal, packageId?: string) {
  const check = readGuard(signal)
  const catalogs = await mapConcurrent(projects, 3, async project => {
    check()
    const list = await repairWorkflowService.packages(project.id, signal)
    return list.filter(pkg => packageId === undefined || pkg.id.toLowerCase() === packageId)
      .map(pkg => ({ project, pkg }))
  }, signal)
  check()
  return catalogs.flat()
}

export async function readProposalPackageRows(projects: Project[], signal?: AbortSignal, packageId?: string) {
  const check = readGuard(signal)
  const catalog = await readProposalPackageCatalog(projects, signal, packageId)
  return mapConcurrent(catalog, 3, async ({ project, pkg }) => {
    check()
    const items = await repairWorkflowService.items(project.id, pkg.id, signal)
    check()
    return { project, pkg, items }
  }, signal)
}

function packageQueryScope(actor: string, requested: string, projects: Project[]) {
  return ['repair-packages', actor, requested, projects.map(project => project.id).sort()] as const
}

export function repairPackageCatalogQuery(actor: string, requested: string, projects: Project[]) {
  return {
    queryKey: [...packageQueryScope(actor, requested, projects), 'catalog'] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => readProposalPackageCatalog(projects, signal),
  }
}

function readPackageQuery<T, K extends readonly unknown[]>(
  options: { queryKey: K; queryFn: (context: { signal: AbortSignal }) => Promise<T> },
  signal: AbortSignal,
) {
  return isOfficeRead(signal) ? warmOfficeQuery(options, signal) : webQueryClient.fetchQuery(options)
}

export function repairPackageItemListQuery(actor: string, projectId: string, packageId: string, version: string) {
  return {
    queryKey: ['repair-packages', actor, projectId, [projectId], 'items', packageId, version] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => repairWorkflowService.items(projectId, packageId, signal),
  }
}

function readPackageItems(actor: string, catalog: PackageReference[], signal: AbortSignal) {
  const check = readGuard(signal)
  return mapConcurrent(catalog, 3, async ({ project, pkg }) => {
    check()
    const items = await readPackageQuery(repairPackageItemListQuery(actor, project.id, pkg.id, pkg.version), signal)
    check()
    return { project, pkg, items }
  }, signal)
}

export function repairPackageItemsQuery(actor: string, requested: string, projects: Project[], catalog: PackageReference[]) {
  return {
    queryKey: [...packageQueryScope(actor, requested, projects), 'visible-items',
      catalog.map(({ project, pkg }) => [project.id, pkg.id, pkg.version])] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => readPackageItems(actor, catalog, signal),
    enabled: catalog.length > 0,
  }
}

export function repairPackageRowsQuery(actor: string, requested: string, projects: Project[]) {
  return {
    queryKey: packageQueryScope(actor, requested, projects),
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const check = readGuard(signal)
      const catalog = await readPackageQuery(repairPackageCatalogQuery(actor, requested, projects), signal)
      check()
      return readPackageItems(actor, catalog, signal)
    },
  }
}

export function repairPlanningQuery(actor: string, requested: string, projects: Project[], rows: PackageReference[]) {
  return {
    queryKey: ['repair-package-planning', actor, requested, projects.map(project => project.id).sort(),
      rows.map(({ project, pkg }) => [project.id, pkg.id, pkg.version])] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) => readProposalPlanning(rows, signal),
    enabled: rows.length > 0,
  }
}

export function readProposalPlanning(rows: PackageReference[], signal?: AbortSignal) {
  const check = readGuard(signal)
  return mapConcurrent(rows, 3, async ({ project, pkg }): Promise<PlanningRead> => {
    check()
    const key = { projectId: project.id, packageId: pkg.id }
    try {
      const { data } = await apiClient.get<PackagePlanning>(`/projects/${project.id}/repair-packages/${pkg.id}/planning`, { signal })
      check()
      return { ...key, planning: data, planningError: '' }
    } catch (error) {
      check()
      console.error('Không đọc được kế hoạch gói sửa chữa', error)
      return { ...key, planning: null, planningError: 'Không đọc được kế hoạch từ máy chủ.' }
    }
  }, signal)
}

export function readProposalCoverage(projects: Project[], signal?: AbortSignal, tolerateCoverageError = true) {
  const check = readGuard(signal)
  const { authEpoch, user } = useAuthStore.getState()
  const actor = [authEpoch, user?.id, user?.role] as const
  return mapConcurrent(projects, 3, async ({ id }): Promise<CoverageRead> => {
    check()
    const membersQuery = projectMembersQuery(actor, id)
    const [coverage, members] = await Promise.allSettled([
      repairWorkflowService.coverage(id, signal),
      signal && isOfficeRead(signal)
        ? warmOfficeQuery(membersQuery, signal)
        : webQueryClient.fetchQuery(membersQuery),
    ])
    check()
    if (!tolerateCoverageError && coverage.status === 'rejected') throw coverage.reason
    return {
      projectId: id,
      scopes: coverage.status === 'fulfilled' ? coverage.value.scopes : [],
      members: members.status === 'fulfilled' ? members.value : [],
      error: coverage.status === 'rejected',
    }
  }, signal)
}

const day = (v?: string | null) => v && Number.isFinite(Date.parse(v)) ? new Date(v).toLocaleDateString('vi-VN') : ''

export function presentProposalPackage(
  { project, pkg, items }: PackageRow,
  packageMenu: boolean,
  plan?: PlanningRead,
  coverage?: CoverageRead,
  itemPlans: Array<ItemPlanning | null> = [],
): ProposalRead {
  const planning = plan?.planning
  const planned = itemPlans.filter((p): p is ItemPlanning => !!p && p.plannedQuantity != null && !!p.plannedUnit)
  const quantityText = planned.map(p => `${p.plannedQuantity} ${p.plannedUnit}`).join(' + ')
  const materialsText = itemPlans.map(p => p?.plannedMaterials?.trim()).filter(Boolean).join('; ')
  const creatorName = planning?.createdBy && coverage?.members.find(member =>
    String(member.userId).toLowerCase() === String(planning.createdBy).toLowerCase() && member.displayName,
  )?.displayName
  const ready = items.some(i => i.mode === 'FastTrack' && i.state === 'ReadyToAssign')
  const awaiting = items.some(i => i.mode === 'Normal' && i.state === 'AwaitingApproval')
  const assigned = items.some(i => ['Assigned', 'InProgress', 'Submitted', 'Reviewed'].includes(i.state))
  const ranges = items.flatMap(i => coverage?.scopes.filter(s => s.obligationId === i.obligationId) ?? [])
    .map(s => `${s.from}–${s.to} m · lệch ${s.offsetFrom}–${s.offsetTo} m`)
  const status: ProposalWorkPackage['status'] = !items.length ? 'UNPROPOSED' : ready ? 'READY_TO_ASSIGN' : awaiting ? 'SUBMITTED' : assigned ? 'DISPATCHED' : 'DECIDED'
  const statusLabel = !items.length ? 'Chưa đề xuất hạng mục'
    : ready ? 'Fast Track: chờ PM giao có điều kiện'
    : items.some(i => i.mode === 'Normal' && i.state === 'ReadyToAssign') ? 'Normal: đã duyệt, chờ PM giao'
    : awaiting ? 'Normal: chờ Giám sát duyệt'
    : assigned ? 'Đã phát sinh giao việc'
    : pkg.allMandatoryResolved ? 'Đã giải quyết nghĩa vụ' : 'Theo trạng thái hạng mục'
  const fallbackTitle = items.some(i => i.mode === 'FastTrack')
    ? packageMenu ? 'Hồ sơ sửa chữa xử lý nhanh' : 'Hồ sơ sửa chữa Fast Track'
    : packageMenu ? 'Hồ sơ sửa chữa thông thường' : 'Hồ sơ sửa chữa Normal'
  const due = day(planning?.plannedDueAt)
  return { raw: pkg, items, view: {
    id: pkg.id, package_version: pkg.version, code: '', defect_id: pkg.defectId, title: planning?.name?.trim() || fallbackTitle,
    route_id: project.id, route_name: project.name, chainage_start: '', chainage_end: '',
    chainage_display: ranges.join('; ') || (coverage?.error ? 'Không thể tải phạm vi nghĩa vụ.'
      : coverage ? 'Chưa đọc được phạm vi nghĩa vụ; không suy toàn tuyến' : 'Đang tải phạm vi nghĩa vụ…'),
    segments_count: Number.NaN, defect_count: 1, defect_summary: 'Khiếm khuyết gốc của hồ sơ',
    technical_scope: quantityText ? `Dự kiến ${quantityText}` : 'Chưa nhập khối lượng dự kiến',
    material_scope: materialsText || plan?.planningError || 'Chưa nhập vật tư dự kiến',
    duration_days: Number.NaN, date_range: packageMenu || !due ? due : `Hạn kế hoạch ${due}`,
    created_by_name: creatorName || (planning?.createdBy && !packageMenu ? `Mã ${String(planning.createdBy).slice(0, 8)}`
      : !plan || planning?.createdBy && !coverage ? 'Đang tải…' : 'Chưa có tên người lập'),
    created_by_initials: '', created_by_role: '', created_at: day(planning?.createdAt) || (plan ? 'Chưa có ngày lập' : 'Đang tải…'),
    status, status_label: statusLabel,
    approved_items: items.filter(i => i.state === 'Confirmed' || i.mode === 'Normal' && ['ReadyToAssign', 'Assigned', 'InProgress', 'Submitted', 'Reviewed'].includes(i.state)).length,
    total_items: items.length, contractor_name: 'Crew đọc tại nhiệm vụ sau giao việc',
  } }
}

export async function readProposalPackages(projects: Project[], signal?: AbortSignal, packageMenu = false, packageId?: string): Promise<ProposalRead[]> {
  const check = readGuard(signal)
  const rows = await readProposalPackageRows(projects, signal, packageId)
  const [planning, coverage] = await Promise.all([
    readProposalPlanning(rows, signal),
    readProposalCoverage(projects.filter(project => rows.some(row => row.project.id === project.id)), signal, false),
  ])
  return mapConcurrent(rows, 3, async row => {
    check()
    const { project, pkg, items } = row
    const itemPlans = packageMenu ? [] : await Promise.all(items.map(i =>
      apiClient.get<ItemPlanning>(`/projects/${project.id}/repair-packages/${pkg.id}/items/${i.id}/planning`, { signal })
        .then(response => response.data).catch(() => null),
    ))
    check()
    return presentProposalPackage(row, packageMenu,
      planning.find(plan => plan.projectId === project.id && plan.packageId === pkg.id),
      coverage.find(scope => scope.projectId === project.id), itemPlans)
  }, signal)
}
