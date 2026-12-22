import { readRepairLocation } from './repairLocationInstructions'
import { parseTaskLocation, serializeTaskLocation } from '../../utils/taskLocationInstructions'
import { requireAvailableFormalScope } from './formalRepairScope'
import { coverageScopeView } from './fastTrackCoverage'
import { classifyCoverageScopes } from './fastTrackCoverageScopeFilter'
import { assertPolicyRules } from './fastTrackPolicyRules'
import { fastTrackFormSources, type DerivedRowRef } from './fastTrackFormSources'
import { defectTypeCatalog } from './defectTypeCatalog'
import { apiClient } from '../client'
import { verifiedVersionEtag } from '../versionEtag'
import { formatFieldDueAt, parseFieldDueAt } from '../../utils/fieldDueAt'
import { mapConcurrent } from '../../utils/mapConcurrent'
import { type FieldTaskDetail } from './fieldTaskReadService'
import { workflowCollection } from './workflowCollection'
import { useAuthStore } from '../../store/authStore'
import { triageGeometryService } from './triageGeometryService'
import { projectService } from './projectService'
import { repairWorkflowService, type DefectRepairProfile, type RepairItem } from './repairWorkflowService'
import { assertFastTrackMeasurementScope, fastTrackMeasurementScope } from './fastTrackMeasurementScope'
import { fastTrackCommand, fastTrackStorage, fastTrackPending } from './fastTrackJournal'
import type { PolicyThresholdConfig, DefectItem, CrewTeam, ProjectOption, RoadCoverageFact, RoadCoverageInputDto, DispatchPayload } from '../../pages/(pm)/fast-track/types'
export type { PolicyThresholdConfig, RoadCoverageFact, RoadCoverageInputDto, ProjectOption }
export interface RepairMeasurementRule { code: string; unit: string; minimum: number; maximum: number }
export interface RepairPolicyDefinitionInput { defectTypeCode: string; checklistVersion: string; measurements: RepairMeasurementRule[]; stopConditions: string[]; reason: string }
export interface RepairPolicyView extends RepairPolicyDefinitionInput { id: string; projectId: string; currentChangeId?: string; publishedRevisionId?: string; revision?: number; state: string; actorId: string; at: string; version: string; draftId?:string; draftVersion?:string; draftChangeReason?: string | null; publishReason?: string | null; revokeReason?: string | null }
type RepairPreparationInput = {
  fromMeters: number; toMeters: number; offsetFromMeters: number; offsetToMeters: number
  segmentSetId: string | null; layoutRevisionId: string | null; slabId: string | null
  repairPlan: string; checklistVersion: string; reason: string
}
type HeldPackage = {
  defectId: string; reason: string
  obligations: Array<{ scope: Omit<RepairPreparationInput, 'repairPlan' | 'checklistVersion' | 'reason'> & { physicalRoadId: string; routeVersionId: string } }>
}
type DispatchRepairItem = RepairItem & {
  currentBinding?: { taskId: string; assignmentId: string; policyRevisionId?: string } | null
}
function linkPolicyRevision(draft: RepairPolicyView, revision: RepairPolicyView): RepairPolicyView {
  if (draft.projectId !== revision.projectId || draft.publishedRevisionId !== revision.id || revision.revision == null) {
    throw new Error('Phiên bản chính sách không khớp tham chiếu của dự thảo.')
  }
  return { ...revision, draftId: draft.id, draftVersion: draft.version, draftChangeReason: draft.draftChangeReason ?? draft.reason }
}
export interface RoadCoverageReadFact { projectId: string; scopes: NonNullable<RoadCoverageFact['scopes']>; sources: NonNullable<RoadCoverageFact['sources']>; history: NonNullable<RoadCoverageFact['history']>; version: string }
const requireProject = (p: string) => { if (!p) throw new Error('Chọn dự án trước khi thao tác.') }
async function versioned<T extends {version: string}>(path: string, signal?: AbortSignal) {
  const response = await apiClient.get<T>(path, { signal })
  const etag = verifiedVersionEtag(response.headers.etag, response.data?.version)
  if (!etag) throw new Error('Thiếu phiên bản hoặc ETag không khớp hồ sơ.')
  return { data: response.data, headers: response.headers, etag }
}
function refs(project: string): Array<{id: string; kind: 'drafts' | 'revisions'}> {
  return JSON.parse(localStorage.getItem(fastTrackStorage(project, 'policy-refs')) || '[]')
}
function remember(project: string, row: RepairPolicyView, kind: 'drafts' | 'revisions') {
  const next = refs(project); if(!next.some(r=>r.id===row.id && r.kind===kind))next.push({id:row.id,kind})
  localStorage.setItem(fastTrackStorage(project, 'policy-refs'), JSON.stringify(next))
}
function proposalChecklist(p:string,pkg:string,item:any):string|undefined {
  // BE bản mới: RepairItemView có checklistVersion (nguồn chuẩn); journal cục bộ chỉ là dự phòng cho bản BE cũ.
  if(typeof item?.checklistVersion==='string' && item.checklistVersion)return item.checklistVersion
  const proofs=JSON.parse(localStorage.getItem(fastTrackStorage(p,'proposal-checklists')) || '[]')
  const proof=proofs.find((r:any)=>r.packageId===pkg && r.receipt?.id===item.id && r.receipt.projectId===p && r.receipt.defectId===item.defectId && r.receipt.obligationId===item.obligationId && r.checklistVersion)
  if(proof)return proof.checklistVersion
  const held=fastTrackPending(p,`propose:${pkg}`),body=held?.body as {obligationId?:string;checklistVersion?:string}|undefined
  return held && body && held.receipt?.id===item.id && held.receipt.projectId===p && body.obligationId===item.obligationId ? body.checklistVersion:undefined
}
export const fastTrackService = {
  policyBound(text:string): number | null {
    const parts=/^(\d+)(?:\.(\d{1,6}))?$/.exec(text)
    if(!parts)return null
    const value=Number(text)
    // Do not silently round a user-entered decimal when building the numeric DTO.
    if(!Number.isFinite(value) || value>99999999999999 || value.toFixed(6)!==`${Number(parts[1])}.${(parts[2] || '').padEnd(6,'0')}`)return null
    return value
  },
  async getProjects(): Promise<ProjectOption[]> {
    const epoch = useAuthStore.getState().authEpoch
    const projects: ProjectOption[] = []
    const cursors = new Set<string>()
    let cursor: string | undefined
    do {
      const { data } = await apiClient.get('/projects', { params: { cursor } })
      if (epoch !== useAuthStore.getState().authEpoch) throw new Error('Phiên đọc dự án đã thay đổi.')
      if (!Array.isArray(data?.items)) throw new Error('Không đọc được danh sách dự án.')
      projects.push(...data.items.map((project: {projectId: string; name: string; projectCode: string}) => ({
        id: project.projectId, name: project.name, projectCode: project.projectCode,
      })))
      cursor = data.nextCursor || undefined
      if (cursor && cursors.has(cursor)) throw new Error('Không thể đọc tiếp danh sách dự án.')
      if (cursor) cursors.add(cursor)
    } while (cursor)
    return projects
  },
  async getRoadCoverage(projectId: string, signal?: AbortSignal): Promise<RoadCoverageFact> {
    requireProject(projectId)
    const {data, headers, etag} = await versioned<RoadCoverageReadFact>(`/projects/${projectId}/road-coverage`, signal)
    if (data.projectId !== projectId || !Array.isArray(data.scopes) || !Array.isArray(data.sources) || !Array.isArray(data.history)) throw new Error('Hồ sơ độ phủ sai phạm vi/cấu trúc.')
    let allItems: RepairItem[] | null = null
    let itemsReadFailed = false
    try {
      const pkgs = await repairWorkflowService.packages(projectId, signal)
      const itemLists = await Promise.all(pkgs.map((pkg) => repairWorkflowService.items(projectId, pkg.id, signal)))
      allItems = itemLists.flat()
    } catch (err) {
      if (signal?.aborted) throw err
      itemsReadFailed = true
    }
    const { visibleScopes, scopeModeLabels } = classifyCoverageScopes(data.scopes, data.history, allItems, itemsReadFailed)
    const storedScope = localStorage.getItem(fastTrackStorage(projectId, 'coverage-scope')) || undefined
    const validStoredScope = storedScope && visibleScopes.some((s) => s.obligationId === storedScope) ? storedScope : undefined
    const view = coverageScopeView(
      { ...data, scopes: visibleScopes },
      etag,
      validStoredScope,
      Number.isFinite(Date.parse(headers.date)) ? Date.parse(headers.date) : Date.now(),
    )
    return { ...view, readFact: data, scopeModeLabels }
  },
  async confirmRoadCoverage(p: string, requested: RoadCoverageInputDto, ifMatch: string): Promise<RoadCoverageReadFact> {
    const input=(fastTrackPending(p,'coverage')?.body as RoadCoverageInputDto | undefined) || requested
    return fastTrackCommand(p, 'coverage', `/projects/${p}/road-coverage`, input, async () => {
      if (input.provenance !== 'REAL_SOURCE') throw new Error('Xác nhận mới phải sử dụng hồ sơ thực tế.')
      const current = await this.getRoadCoverage(p)
      const scope = (current.readFact?.scopes ?? current.scopes)?.find(s=>s.obligationId===input.scopeObligationId)
      const handover = current.sources?.find(s=>s.kind==='HANDOVER' && s.id===input.handoverDocumentId && s.version===input.handoverVersion)
      const source = current.sources?.find(s=>s.kind===input.sourceKind && s.id===input.sourceId && s.version===input.sourceVersion)
      if (!scope || scope.scopeHash!==input.expectedScopeHash || !handover?.fileId || !source?.fileId || current.etag!==ifMatch) throw new Error('Căn cứ độ phủ thiếu hoặc đã thay đổi; đọc lại hồ sơ trước khi xác nhận.')
      if (input.provenance==='REAL_SOURCE' && [handover,source].some(s=>!['SOURCE_NOT_EXTERNALLY_VERIFIED','REAL_SOURCE'].includes(s.provenance || ''))) throw new Error('Nguồn thử nghiệm hoặc chưa rõ nguồn gốc không được khai báo là căn cứ thực tế.')
      return current.etag
    }, async receipt => {
      const response = await versioned<RoadCoverageReadFact>(`/projects/${p}/road-coverage`)
      const matches=(h:any)=>h.scopeObligationId===input.scopeObligationId && h.handoverDocumentId===input.handoverDocumentId && h.handoverVersion===input.handoverVersion && h.sourceKind===input.sourceKind && h.sourceId===input.sourceId && h.sourceVersion===input.sourceVersion && Date.parse(h.applicableFromUtc)===Date.parse(input.applicableFromUtc) && Date.parse(h.applicableToUtc)===Date.parse(input.applicableToUtc) && h.provenance===input.provenance && h.reason===input.reason && (h.supersedesId || null)===(input.supersedesId || null)
      const recorded=receipt?.history?.filter(matches) || []
      if (receipt?.projectId!==p || response.data.projectId!==p || recorded.length!==1 || !recorded[0].id || !response.data.history.some(h=>h.id===recorded[0].id && matches(h))) throw new Error('Receipt/GET chưa khớp xác nhận phạm vi, nguồn và hiệu lực. Giữ receipt; chỉ GET đối chiếu.')
      return response.data
    })
  },
  async getPolicyDraft(p: string, id: string): Promise<RepairPolicyView> { return this.readPolicy(p,id,'drafts') },
  async getPolicyRevision(p: string, id: string, signal?: AbortSignal): Promise<RepairPolicyView> { return this.readPolicy(p,id,'revisions',signal) },
  async readPublishedPolicy(p: string, draft: RepairPolicyView): Promise<RepairPolicyView> {
    if (!draft.publishedRevisionId) throw new Error('Dự thảo thiếu tham chiếu phiên bản đã xuất bản.')
    return linkPolicyRevision(draft, await this.getPolicyRevision(p, draft.publishedRevisionId))
  },
  async readPolicy(p: string, id: string, kind: 'drafts' | 'revisions', signal?: AbortSignal): Promise<RepairPolicyView> {
    requireProject(p)
    const epoch=useAuthStore.getState().authEpoch
    const {data} = await versioned<RepairPolicyView>(`/projects/${p}/repair-policies/${kind}/${id}`, signal)
    signal?.throwIfAborted()
    if(epoch!==useAuthStore.getState().authEpoch)throw new Error('Phiên đọc chính sách đã thay đổi; không lưu tham chiếu sang người dùng khác.')
    if (data.id!==id || data.projectId!==p || !Array.isArray(data.measurements)) throw new Error('Chính sách sai phạm vi hoặc thiếu quy tắc.')
    remember(p,data,kind); return data
  },
  policyView(row: RepairPolicyView): PolicyThresholdConfig {
    return {id: row.id, version: row.checklistVersion, status: row.state==='PUBLISHED' ? 'ACTIVE' : row.state==='DRAFT' ? 'DRAFT' : row.state==='REVOKED' ? 'REVOKED' : 'ARCHIVED',
      maxAreaM2: row.measurements.find(r=>r.code==='Area' && r.unit==='m²')?.maximum,
      maxDepthMm: row.measurements.find(r=>r.code==='DepressionDepth' && r.unit==='mm')?.maximum,
      allowedSeverities: [], activatedBy: row.actorId, activatedAt: row.at, appliedRoute: 'Phạm vi chính sách của dự án', description: row.reason,
      defectTypeCode: row.defectTypeCode, stopConditions: row.stopConditions, revision: row.revision, rules: row.measurements}
  },
  async getPolicies(p: string,onWarning?:(message:string)=>void,signal?:AbortSignal): Promise<RepairPolicyView[]> {
    // BE bản mới có GET /projects/{p}/repair-policies (PM-only): liệt kê REVISION và DRAFT; vẫn gộp thêm tham chiếu local (receipt/ID nhập tay).
    if (useAuthStore.getState().user?.role !== 'PROJECT_MANAGER') return []
    const known=refs(p),receipt=fastTrackPending(p,'policy-create')?.receipt,discoveryIssues:string[]=[]
    for (const kind of ['REVISION','DRAFT'] as const) {
      try {
        let cursor: string | undefined, guard = 0
        do {
          const {data}=await apiClient.get<{items?:Array<{id:string}>;nextCursor?:string|null}>(`/projects/${p}/repair-policies`,{params:{kind,limit:100,cursor},signal})
          if(!Array.isArray(data?.items))throw new Error('Danh mục chính sách sai contract')
          for(const it of data.items)if(it.id && !known.some(r=>r.id===it.id))known.push({id:it.id,kind:kind==='DRAFT'?'drafts':'revisions'})
          cursor=data.nextCursor||undefined
        } while(cursor && ++guard<20)
      } catch(e:any) { signal?.throwIfAborted(); discoveryIssues.push(`Danh mục chính sách ${kind}: HTTP ${e?.response?.status || 'network'} ${e?.response?.data?.code || e?.message || ''}`) }
    }
    if(receipt?.id && receipt.projectId===p && !known.some(r=>r.id===receipt.id))known.push({id:receipt.id,kind:'drafts'})
    const reads=await Promise.allSettled(known.map(r => this.readPolicy(p,r.id,r.kind,signal))),issues:string[]=[]
    signal?.throwIfAborted()
    const raw=reads.flatMap((r,i)=>{if(r.status==='fulfilled')return [r.value];issues.push(`Tham chiếu chính sách ${i+1}: HTTP ${r.reason?.response?.status || 'network'} ${r.reason?.response?.data?.code || r.reason?.message || 'không đọc được'}`);return []})
    const rows:RepairPolicyView[]=[]
    for(const row of raw) {
      if(row.revision==null && row.publishedRevisionId) {
        let revision=raw.find(r=>r.id===row.publishedRevisionId && r.revision!=null)
        if(!revision){try{revision=await this.getPolicyRevision(p,row.publishedRevisionId,signal)}catch(e:any){signal?.throwIfAborted();issues.push(`Không đọc được revision đã ban hành: HTTP ${e.response?.status || 'network'}`);continue}}
        const grouped=linkPolicyRevision(row,revision),index=rows.findIndex(r=>r.id===revision.id)
        if(index<0)rows.push(grouped);else rows[index]=grouped
      } else if(!rows.some(r=>r.id===row.id))rows.push(row)
    }
    issues.push(...discoveryIssues)
    if(issues.length){if(!onWarning)throw new Error(issues.join(' · '));onWarning(issues.join(' · '))}
    return rows
  },
  async getActivePolicy(p: string): Promise<PolicyThresholdConfig | null> {
    const rows=await this.getPolicies(p),selected=localStorage.getItem(fastTrackStorage(p,'policy-view'))
    const row=rows.find(r=>r.id===selected || r.draftId===selected) || rows[0]
    return row ? this.policyView(row) : null
  },
  async createPolicyDraft(p: string, input: RepairPolicyDefinitionInput, operation = 'policy-create'): Promise<RepairPolicyView> {
    const held=fastTrackPending(p,operation)
    if(!held?.receipt)assertPolicyRules(input.measurements)
    if(!held && !(await defectTypeCatalog.read()).some(t=>t.code===input.defectTypeCode))throw new Error('Loại hư hỏng không còn trong danh mục hệ thống.')
    return fastTrackCommand(p,operation,`/projects/${p}/repair-policies/drafts`,input,async()=>undefined,async receipt=> {
      if (!receipt?.id || receipt.projectId!==p) throw new Error('Receipt chính sách sai phạm vi.')
      const row=await this.getPolicyDraft(p,receipt.id)
      if(row.version!==receipt.version || row.currentChangeId!==receipt.currentChangeId || row.defectTypeCode!==receipt.defectTypeCode || row.checklistVersion!==receipt.checklistVersion || JSON.stringify(row.measurements)!==JSON.stringify(receipt.measurements) || JSON.stringify(row.stopConditions)!==JSON.stringify(receipt.stopConditions))throw new Error('GET dự thảo không khớp receipt tạo; giữ receipt, chỉ đối chiếu lại.')
      return row
    })
  },
  async updatePolicyDraft(p:string,id:string,input:RepairPolicyDefinitionInput,expectedVersion:string):Promise<RepairPolicyView> {
    if(!fastTrackPending(p,`policy-update:${id}`)?.receipt)assertPolicyRules(input.measurements)
    return fastTrackCommand(p,`policy-update:${id}`,`/projects/${p}/repair-policies/drafts/${id}`,input,async()=>{
      const current=await this.getPolicyDraft(p,id)
      if(current.state!=='DRAFT' || current.version!==expectedVersion)throw new Error('Bản dự thảo đã thay đổi hoặc đã xuất bản. Nội dung đang nhập được giữ; đọc lại trước khi quyết định.')
      return `"${expectedVersion}"`
    },async receipt=>{
      if(receipt?.id!==id || receipt.projectId!==p)throw new Error('Receipt cập nhật không đúng dự thảo.')
      const row=await this.getPolicyDraft(p,id)
      if(row.version!==receipt.version || row.currentChangeId!==receipt.currentChangeId || row.defectTypeCode!==receipt.defectTypeCode || JSON.stringify(row.measurements)!==JSON.stringify(receipt.measurements) || JSON.stringify(row.stopConditions)!==JSON.stringify(receipt.stopConditions) || row.checklistVersion!==receipt.checklistVersion || row.reason!==receipt.reason)throw new Error('GET dự thảo không khớp receipt cập nhật; giữ journal và nội dung.')
      return row
    },'PUT')
  },
  async revokePolicy(p:string,id:string,reason:string,expectedVersion:string):Promise<RepairPolicyView> {
    if(!reason.trim() || reason.length>2000)throw new Error('Nhập lý do thu hồi, tối đa 2000 ký tự.')
    return fastTrackCommand(p,`policy-revoke:${id}`,`/projects/${p}/repair-policies/revisions/${id}/revoke`,{reason},async()=>{
      const current=await this.getPolicyRevision(p,id)
      if(current.state!=='PUBLISHED')throw new Error('Chỉ PM được thu hồi bản đã xuất bản chưa thu hồi; bản cũ vẫn được xem.')
      if (current.version !== expectedVersion) throw new Error('Phiên bản chính sách đã thay đổi trước khi thu hồi. Đọc lại trước khi tiếp tục.')
      return `"${expectedVersion}"`
    },async receipt=>{
      if(receipt?.id!==id || receipt.projectId!==p || receipt.state!=='REVOKED')throw new Error('Receipt thu hồi không đúng chính sách.')
      const row=await this.getPolicyRevision(p,id)
      if(row.state!=='REVOKED' || row.version!==receipt.version || row.reason!==receipt.reason)throw new Error('Chưa đối chiếu được trạng thái thu hồi. Chỉ GET lại, không gửi lệnh mới.')
      return row
    })
  },
  async publishPolicy(p: string, id: string, reason: string, expectedVersion?: string): Promise<RepairPolicyView> {
    if(!fastTrackPending(p,`policy-publish:${id}`)?.receipt) {
      const current=await this.getPolicyDraft(p,id)
      if(current.state==='PUBLISHED' && current.publishedRevisionId)return this.readPublishedPolicy(p,current)
      if(expectedVersion && !fastTrackPending(p,`policy-publish:${id}`) && current.version!==expectedVersion)throw new Error('Dự thảo đã thay đổi trước khi xuất bản; giữ nội dung và đọc lại, không tự chọn phiên bản mới.')
      assertPolicyRules(current.measurements)
    }
    return fastTrackCommand(p,`policy-publish:${id}`,`/projects/${p}/repair-policies/drafts/${id}/publish`,{reason},async()=> {
      const row = await this.getPolicyDraft(p,id)
      if (row.state!=='DRAFT') throw new Error('Bản dự thảo không còn được phép xuất bản.')
      if(expectedVersion && row.version!==expectedVersion)throw new Error('Phiên bản dự thảo đã thay đổi; chưa gửi xuất bản.')
      assertPolicyRules(row.measurements)
      return `"${row.version}"`
    },async receipt=> {
      if (!receipt?.id || receipt.projectId!==p) throw new Error('Receipt xuất bản sai phạm vi.')
      const row = await this.getPolicyRevision(p,receipt.id)
      if (row.state!=='PUBLISHED' || row.version!==receipt.version || row.revision!==receipt.revision || row.defectTypeCode!==receipt.defectTypeCode || row.checklistVersion!==receipt.checklistVersion || JSON.stringify(row.measurements)!==JSON.stringify(receipt.measurements) || JSON.stringify(row.stopConditions)!==JSON.stringify(receipt.stopConditions)) throw new Error('GET chưa khớp receipt xuất bản; giữ receipt, chỉ đối chiếu lại.')
      return linkPolicyRevision(await this.getPolicyDraft(p,id), row)
    })
  },
  async getCrews(p: string, signal?: AbortSignal): Promise<CrewTeam[]> {
    const rows = await projectService.fetchProjectMembers(p, false, signal)
    const day = new Date().toISOString().slice(0,10)
    return rows.filter((m:any)=>m.role==='CREW' && m.status==='ACTIVE' && m.validFrom<=day && (!m.validTo || m.validTo>=day)).map((m:any)=>({id:m.userId,name:m.displayName,leader:m.displayName,role:m.role,isAvailable:true}))
  },
  async getDefects(p: string, signal?: AbortSignal): Promise<DefectItem[]> {
    const supervisor=useAuthStore.getState().user?.role==='SUPERVISOR'
    const [packages, projectDefects] = await Promise.all([
      repairWorkflowService.packages(p, signal),
      supervisor ? [] : repairWorkflowService.defects(p, signal),
    ])
    // The Supervisor can read repair collections but not the defect collection in this runtime.
    // Carry only the package's authoritative defect reference; leave unavailable fields explicit.
    const defects = supervisor
      ? [...new Set(packages.map(pkg=>pkg.defectId))].map(id=>({id,projectId:p,defectTypeCode:'',severity:'Chưa có quyền đọc hồ sơ gốc',status:'',version:''}))
      : projectDefects
    const result: DefectItem[] = []
    for (const d of defects) {
      const packageRows = await mapConcurrent(packages.filter(pkg=>pkg.defectId===d.id), 4, async pkg=>({pkg, items: await repairWorkflowService.items(p,pkg.id,signal)}), signal)
      const repairProfiles: DefectRepairProfile[] = packageRows.map(({pkg, items}) => ({
        packageId: pkg.id, items, allMandatoryResolved: pkg.allMandatoryResolved,
      }))
      const items = packageRows.flatMap(row=>row.items.filter(i=>i.mode==='FastTrack' && i.state!=='Cancelled').map(i=>({...i,packageId:row.pkg.id})))
      for (const summary of items.length ? items : [null]) {
        const i=summary && !supervisor && summary.state==='ReadyToAssign'
          ? {...await repairWorkflowService.detail(p,summary.packageId,summary.id,signal),packageId:summary.packageId} : summary
        let eligible = false, known = false, reason = i ? 'Chưa đánh giá thi công. Giao việc có điều kiện; Crew phải kiểm tra nguồn và số đo trước khi thi công.' : 'Chưa có hạng mục Fast Track. Cần lập gói/nghĩa vụ và đề xuất hạng mục trước khi giao việc.'
        if (i && i.state!=='ReadyToAssign') {
          try {
            const e = await repairWorkflowService.eligibility(p,i.packageId,i.id,signal)
            eligible=e.eligible;known=true;reason=e.missingReasons.join('; ')
          } catch(error:any) {
            if (signal?.aborted) throw error
            reason=`Không đọc được điều kiện: HTTP ${error.response?.status || 'network'} ${error.response?.data?.code || error.message}`
          }
        }
        result.push({id:i?.id || d.id,defectId:d.id,code:`DEF-${d.id.slice(0,8)}${i ? ' · FT' : ''}`,projectId:p,defectTypeCode:d.defectTypeCode || '',severity:(d as any).severity || 'Chưa có thông tin',status:i?.state || d.status || '',defectStatus:d.status || '',version:i?.version || d.version,
          packageId:i?.packageId,itemId:i?.id,obligationId:i?.obligationId,repairProfiles,checklistVersion:i?proposalChecklist(p,i.packageId,i):undefined,checklistSource:i && proposalChecklist(p,i.packageId,i)?'Receipt đề xuất đã GET đối chiếu':undefined,canAssign:!!i && (i.state==='ReadyToAssign' || !!fastTrackPending(p,`assign:${i.id}`)),eligibilityKnown:known,isFastTrackEligible:eligible,violationReason:reason})
      }
    }
    let transferReadFailed = false
    const transferredDetails = new Map<DefectItem, DispatchRepairItem>()
    // Nghĩa vụ đã tiếp nhận từ dự án khác: packageId/currentRepairItemId từ lifecycle (gói không nằm trong collection package của dự án nhận).
    if(!supervisor){
      let transferred:Awaited<ReturnType<typeof repairWorkflowService.transferredIn>>=[]
      try{transferred=await repairWorkflowService.transferredIn(p,signal)}catch(error){if(signal?.aborted)throw error;transferReadFailed = true}
      for(const t of transferred){
        if(result.some(r=>r.itemId===t.currentRepairItemId))continue
        try{
          const i=await repairWorkflowService.detail(p,t.packageId,t.currentRepairItemId,signal)
          if(i.mode!=='FastTrack')continue
          let typeCode='',version=i.version
          try{const sd=(await apiClient.get<{defectTypeCode?:string;version?:string}>(`/projects/${p}/repair-packages/${t.packageId}/items/${i.id}/source-defect`, {signal})).data;typeCode=sd.defectTypeCode||'';version=sd.version||version}catch(error){if(signal?.aborted)throw error}
          const row: DefectItem = {id:i.id,defectId:i.defectId,code:`DEF-${i.defectId.slice(0,8)} · FT · nhận chuyển`,projectId:p,originProjectId:t.originProjectId,defectTypeCode:typeCode,severity:'Nhận chuyển từ dự án khác',status:i.state,version,packageId:t.packageId,itemId:i.id,obligationId:i.obligationId,repairProfiles:[{packageId:t.packageId,items:[i]}],repairProfilesIncomplete:true,checklistVersion:proposalChecklist(p,t.packageId,i),checklistSource:proposalChecklist(p,t.packageId,i)?'Chi tiết hạng mục đã GET đối chiếu':undefined,canAssign:i.state==='ReadyToAssign' || !!fastTrackPending(p,`assign:${i.id}`),eligibilityKnown:false,isFastTrackEligible:false,violationReason:'Nghĩa vụ nhận chuyển: Crew, chính sách và nguồn thuộc dự án gốc; giao việc cần Crew còn quyền ở dự án gốc.'}
          transferredDetails.set(row, i)
          result.push(row)
        }catch(e:any){if(signal?.aborted)throw e;result.push({id:t.currentRepairItemId,defectId:'',code:'Nhận chuyển · không đọc được',projectId:p,originProjectId:t.originProjectId,defectTypeCode:'',severity:'',status:'',isFastTrackEligible:false,canAssign:false,violationReason:`Không đọc được hạng mục nhận chuyển: ${e?.response?.status?'HTTP '+e.response.status+' '+(e.response.data?.code||''):e?.message||'lỗi'}`})}
      }
    }
    if (transferReadFailed) for (const row of result) row.repairProfilesIncomplete = true
    const taskPages = new Map<string, Promise<FieldTaskDetail[]>>()
    for (const row of result.filter(r => r.itemId && r.packageId && !['ReadyToAssign','Cancelled'].includes(r.status))) {
      try {
        signal?.throwIfAborted()
        const item: DispatchRepairItem = transferredDetails.get(row) ?? await repairWorkflowService.detail(p, row.packageId!, row.itemId!, signal)
        row.assignedCrewId = undefined
        if (!item.currentBinding) { row.crewReadState = 'missing'; continue }
        const sourceProject = row.originProjectId || p
        if (!taskPages.has(sourceProject)) taskPages.set(sourceProject, workflowCollection<FieldTaskDetail>(`/projects/${sourceProject}/field-inspection-tasks`, sourceProject, signal))
        const tasks = await taskPages.get(sourceProject)!
        const task = tasks.find(t => t.id === item.currentBinding!.taskId) as (FieldTaskDetail & { assignmentId?: string }) | undefined
        if (!task || task.projectId !== sourceProject || task.defectId !== row.defectId || task.assignmentId !== item.currentBinding.assignmentId) throw new Error('Nhiệm vụ không khớp hạng mục đang xem.')
        row.assignedCrewId = task.assignedToUserId || undefined
        row.policyRevisionId = item.currentBinding.policyRevisionId
        row.fieldTaskCode = task?.taskCode
        row.crewReadState = row.assignedCrewId ? 'ready' : 'missing'
      } catch (e: any) {
        if (signal?.aborted) throw e
        row.assignedCrewId = undefined
        row.crewReadState = e?.response?.status === 403 ? 'forbidden' : 'error'
      }
    }
    return result
  },
  async preparationSources(row:DefectItem) {
    const p=row.projectId,defect=(await versioned<any>(`/projects/${p}/defects/${row.defectId || row.id}`)).data
    if(defect.projectId!==p || defect.id!==(row.defectId || row.id))throw new Error('Nguồn khiếm khuyết sai phạm vi.')
    const road=(await triageGeometryService.routes(p)).find(r=>r.currentVersionId===defect.roadSectionVersionId)
    if(!road)throw new Error('Khiếm khuyết không thuộc tuyến hiện hành.')
    return {road,sets:await triageGeometryService.sets(p,road)}
  },
  pendingPreparation(p: string, defectId: string) {
    const pipeline = JSON.parse(localStorage.getItem(fastTrackStorage(p, `prepare:${defectId}`)) || 'null') as {
      input: RepairPreparationInput
      pkg: { id:string; version:string; unresolvedMandatoryObligationIds:string[] }
    } | null
    const held = fastTrackPending(p, `package:${defectId}`)
    const original = held?.body as HeldPackage | undefined
    return {pipeline,held,original}
  },
  async prepareItem(row:DefectItem, input:RepairPreparationInput, preflightSignal?:AbortSignal) {
    const p=row.projectId, defectId=row.defectId || row.id, storage=fastTrackStorage(p,`prepare:${defectId}`)
    const epoch=useAuthStore.getState().authEpoch
    if(useAuthStore.getState().user?.role!=='PROJECT_MANAGER')throw new Error('Chỉ PM được lập phương án Fast Track.')
    if(row.itemId)throw new Error('Hạng mục đã tồn tại. Đọc lại danh sách, không lập trùng.')
    const pending = this.pendingPreparation(p, defectId)
    let pipeline = pending.pipeline
    const savedInput = pipeline?.input
    const {held,original} = pending
    if (savedInput && (Object.keys(savedInput) as Array<keyof RepairPreparationInput>).some(key=>savedInput[key]!==input[key])) {
      throw new Error('Dùng lại đúng phương án của gói đang lưu để đề xuất tiếp.')
    }
    if (original) {
      const scope = original.obligations[0]?.scope
      if (original.defectId !== defectId || !scope || original.obligations.length !== 1) throw new Error('Lệnh lập gói đang lưu sai phạm vi.')
      const {physicalRoadId,routeVersionId,...stations} = scope
      if (!held?.receipt && (original.reason!==input.reason || (Object.keys(stations) as Array<keyof typeof stations>).some(key=>stations[key]!==input[key]))) {
        throw new Error('Giữ nguyên phạm vi và căn cứ của gói đang chờ đối chiếu.')
      }
    }
    const defect=(await versioned<any>(`/projects/${p}/defects/${row.defectId || row.id}`)).data
    if(defect.projectId!==p || defect.id!==(row.defectId || row.id))throw new Error('Nguồn khiếm khuyết sai phạm vi.')
    if(!input.reason.trim() || !input.repairPlan.trim() || !input.checklistVersion.trim() || ![input.fromMeters,input.toMeters,input.offsetFromMeters,input.offsetToMeters].every(Number.isFinite) || input.fromMeters<0 || input.toMeters<=input.fromMeters || input.offsetToMeters<=input.offsetFromMeters)throw new Error('Nhập đủ phạm vi vật lý, phương án, checklist và căn cứ; không dùng kích thước AI làm số đo.')
    const roads=await triageGeometryService.routes(p),road=roads.find(r=>r.currentVersionId===defect.roadSectionVersionId)
    if(!road)throw new Error('Khiếm khuyết không thuộc tuyến hiện hành.')
    if(input.segmentSetId && !(await triageGeometryService.sets(p,road)).some(s=>s.id===input.segmentSetId))throw new Error('Bộ phân đoạn chưa công bố hoặc sai tuyến.')
    if((input.layoutRevisionId || input.slabId) && !(await fastTrackFormSources.list(p,[defect.id])).some(s=>s.pins.segmentSetId===input.segmentSetId && s.pins.layoutRevisionId===input.layoutRevisionId && s.pins.slabId===input.slabId))throw new Error('Bố trí/tấm không có hồ sơ nguồn đã đối chiếu; không nhập reference thủ công.')
    if(!pipeline) {
      const {repairPlan,checklistVersion,reason,...scope}=input
      const body={defectId:defect.id,defectVersion:defect.version,obligations:[{kind:'FORMAL_REPAIR',mandatory:true,scope:{...scope,physicalRoadId:road.roadSectionId,routeVersionId:road.currentVersionId},reason}],reason}
      if (original && (original.obligations[0].scope.physicalRoadId !== road.roadSectionId || original.obligations[0].scope.routeVersionId !== road.currentVersionId)) {
        throw new Error('Phiên bản tuyến đã thay đổi so với lệnh lập gói đang lưu.')
      }
      if(!held) {
        await requireAvailableFormalScope(p, defect.id, body.obligations[0].scope, preflightSignal)
        preflightSignal?.throwIfAborted()
      }
      if(useAuthStore.getState().authEpoch!==epoch)throw new Error('Phiên đã thay đổi.')
      const pkg=await fastTrackCommand(p,`package:${defect.id}`,`/projects/${p}/repair-packages`,original || body,async()=>`"${defect.version}"`,async receipt=> {
        if(receipt?.projectId!==p || receipt.defectId!==defect.id || !receipt.version || receipt.unresolvedMandatoryObligationIds?.length!==1)throw new Error('Receipt tạo gói thiếu nghĩa vụ. Giữ receipt, không tạo lại.')
        if(!(await repairWorkflowService.packages(p)).some(r=>r.id===receipt.id))throw new Error('Chưa đọc lại được gói đã tạo.')
        return receipt
      }, 'POST', preflightSignal)
      pipeline={input,pkg};localStorage.setItem(storage,JSON.stringify(pipeline));localStorage.removeItem(fastTrackStorage(p,`package:${defect.id}`))
    }
    if(useAuthStore.getState().authEpoch!==epoch)throw new Error('Phiên đã thay đổi.')
    const pkg=pipeline.pkg, base=`/projects/${p}/repair-packages/${pkg.id}/items`
    const proposed=await fastTrackCommand(p,`propose:${pkg.id}`,base,{obligationId:pkg.unresolvedMandatoryObligationIds[0],mode:'FAST_TRACK',repairPlan:input.repairPlan,checklistVersion:input.checklistVersion,reason:input.reason},async()=>`"${pkg.version}"`,async receipt=> {
      if(receipt?.projectId!==p || receipt.mode!=='FastTrack' || !receipt.id)throw new Error('Receipt hạng mục không khớp Fast Track.')
      const item=(await versioned<RepairItem>(`${base}/${receipt.id}`)).data
      if(item.id!==receipt.id || item.projectId!==p || item.mode!=='FastTrack' || item.defectId!==defect.id || item.obligationId!==pkg.unresolvedMandatoryObligationIds[0])throw new Error('Chưa đọc lại được hạng mục đã đề xuất.')
      return item
    })
    const proofKey=fastTrackStorage(p,'proposal-checklists'),proofs=JSON.parse(localStorage.getItem(proofKey)||'[]').filter((r:any)=>r.receipt?.id!==proposed.id)
    proofs.push({packageId:pkg.id,checklistVersion:input.checklistVersion,receipt:proposed});localStorage.setItem(proofKey,JSON.stringify(proofs))
    localStorage.removeItem(storage)
    localStorage.removeItem(fastTrackStorage(p,`propose:${pkg.id}`))
    return {packageId:pkg.id,itemId:proposed.id,state:proposed.state}
  },
  async executeDispatch(payload: DispatchPayload): Promise<{success: boolean; message: string; count: number}> {
    const p=payload.projectId
    const { authEpoch } = useAuthStore.getState()
    if (useAuthStore.getState().user?.role !== 'PROJECT_MANAGER') throw new Error('Chỉ PM được giao việc Fast Track.')
    const assertSession = () => {
      if (useAuthStore.getState().authEpoch !== authEpoch) throw new Error('Phiên Fast Track đã thay đổi.')
    }
    if(!payload.items.length)throw new Error('Chọn hạng mục cần đối chiếu.')
    for (const row of payload.items) {
      assertSession()
      if (!row.itemId || !row.packageId || !row.defectId) throw new Error('Chưa có hạng mục sửa chữa để giao việc.')
      const base=`/projects/${p}/repair-packages/${row.packageId}/items/${row.itemId}`
      const operation=`assign:${row.itemId}`
      const held=fastTrackPending(p,operation)
      if(held?.receipt){await fastTrackCommand(p,operation,`${base}/assign`,held.body,async()=>undefined,receipt=>this.readAssignment(p,row,receipt,held.body as any));continue}
      // Nghĩa vụ nhận chuyển: Crew, chính sách và nguồn thuộc dự án gốc (BE: assignee_not_authorized nếu Crew chỉ thuộc dự án nhận).
      const ref:DerivedRowRef={projectId:p,defectId:row.defectId,packageId:row.packageId,itemId:row.itemId,obligationId:row.obligationId,originProjectId:row.originProjectId}
      const sourceProject=row.originProjectId || p
      const crew=(await this.getCrews(sourceProject)).find(c=>c.id===payload.crewName)
      assertSession()
      if(!crew || !payload.notes?.trim())throw new Error(row.originProjectId ? 'Chọn Crew còn quyền ở dự án nguồn (nghĩa vụ nhận chuyển) và ghi rõ chỉ đạo.' : 'Chọn Crew hiện hành, hạng mục và ghi rõ chỉ đạo.')
      const d=await fastTrackFormSources.readDefect(ref)
      assertSession()
      const {policyRevisionId,sourceTaskId,...pins}=payload.task
      const requestedTask={...pins,defectId:d.id,defectVersion:d.version,routeVersionId:d.roadSectionVersionId as string,purpose:'POST_REPAIR',assignedToUserId:crew.id,instructions:payload.notes}
      const saved=held?.body as {task:typeof requestedTask;policyRevisionId:string;reason:string} | undefined
      if(!sourceTaskId || sourceTaskId.startsWith('survey:'))throw new Error('Chưa có hồ sơ nguồn đã xác thực từ Backend. Không dùng mã nhiệm vụ khảo sát thay cho mã đợt khảo sát.')
      const source=await fastTrackFormSources.resolve(ref,sourceTaskId)
      assertSession()
      if(source.derived ? ![1,2,3,4,5,6].includes(pins.requiredMeasurementType) : source.requiredMeasurementType!==pins.requiredMeasurementType)throw new Error(source.derived ? 'Chọn loại đo yêu cầu (mã 1–6 theo BE).' : 'Nguồn hoặc loại đo đã thay đổi; chọn lại hồ sơ.')
      if(Object.entries(source.pins).some(([key,value])=>(pins as any)[key]!==value))throw new Error('Các tham chiếu không còn khớp hồ sơ nguồn. Chọn lại hồ sơ; không nhập mã thay thế.')
      // Never migrate a pending command, including a legacy raw-text scope. Receipts remain GET-only.
      let task=requestedTask
      if(saved) {
        if(!held?.receipt) {
          assertFastTrackMeasurementScope(saved.task.measurementScope)
          const expected=JSON.stringify({...saved.task,defectVersion:d.version})
          const parsed = parseTaskLocation(saved.task.instructions || '', 'CONDITIONAL_FT')
          if (parsed.location && (parsed.location.kind !== 'repair' || parsed.location.itemId !== row.itemId || parsed.location.routeVersionId !== requestedTask.routeVersionId || parsed.location.segmentSetId !== (requestedTask.segmentSetId ?? null) || parsed.human !== fastTrackMeasurementScope('',payload.notes).instructions)) throw new Error('Chỉ dẫn đang chờ không khớp hạng mục/bộ pin. Giữ nguyên journal để đối chiếu.')
          const reviewedTask={...requestedTask,dueAt:saved.task.dueAt,...(parsed.location ? {instructions:saved.task.instructions} : {})}
          if(saved.reason!==payload.notes || saved.policyRevisionId!==policyRevisionId ||
            parseFieldDueAt(requestedTask.dueAt)!==parseFieldDueAt(saved.task.dueAt) ||
            (expected!==JSON.stringify(reviewedTask) && expected!==JSON.stringify({...reviewedTask,...fastTrackMeasurementScope('',payload.notes)}) && expected!==JSON.stringify({...reviewedTask,...fastTrackMeasurementScope(pins.measurementScope,payload.notes)}))) throw new Error('Có lệnh giao việc chưa rõ kết quả. Giữ đúng Crew, chỉ đạo, phạm vi và hạn đã gửi để đối chiếu.')
        }
        task=saved.task
      } else {
        const current = await versioned<any>(base)
        assertSession()
        if (current.data.id !== row.itemId || ![p,row.originProjectId].includes(current.data.projectId) || current.data.defectId !== row.defectId || current.data.obligationId !== row.obligationId || current.data.mode !== 'FastTrack' || current.data.state !== 'ReadyToAssign') throw new Error('Hạng mục/nghĩa vụ đã thay đổi. Đọc lại trước khi giao việc.')
        const location = await readRepairLocation(p,row.itemId,current.data.obligationId,requestedTask)
        assertSession()
        const measurement = fastTrackMeasurementScope('',payload.notes)
        task={...requestedTask,...measurement,instructions:serializeTaskLocation(location.location,measurement.instructions),dueAt:formatFieldDueAt(requestedTask.dueAt)}
      }
      const commandPolicy=saved?.policyRevisionId || policyRevisionId
      const commandBody=saved || {task,policyRevisionId:commandPolicy,reason:payload.notes}
      if(!held?.receipt) {
        assertFastTrackMeasurementScope(task.measurementScope)
        if(task.instructions != null && (typeof task.instructions!=='string' || task.instructions.trim().length>1000)) throw new Error('Chỉ dẫn trong lệnh vượt giới hạn runtime hoặc sai kiểu. Giữ nguyên journal; chưa gửi POST.')
      }
      // Lệnh đang giữ đi thẳng qua journal, nên kiểm bộ pin đã lưu trước khi gọi.
      if (saved && !source.derived) await fastTrackFormSources.assertDispatchFieldFrame(ref, commandBody.task)
      assertSession()
      await fastTrackCommand(p,operation,`${base}/assign`,commandBody,async()=> {
        const current=await versioned<any>(base), policy=await this.getPolicyRevision(sourceProject,commandPolicy)
        const checklist=proposalChecklist(p,row.packageId!,current.data)
        if(!checklist)throw new Error('Chưa có nguồn checklist của phương án: API đọc item hiện không cung cấp checklist và chưa có receipt đề xuất đã đối chiếu. Không tự lấy checklist từ policy đang xem.')
        if(policy.checklistVersion!==checklist)throw new Error('Policy không khớp checklist phương án; chọn đúng revision, không tự đổi pin.')
        if (current.data.id!==row.itemId || (current.data.projectId!==p && current.data.projectId!==row.originProjectId) || current.data.defectId!==row.defectId || current.data.obligationId!==row.obligationId || current.data.mode!=='FastTrack' || current.data.state!=='ReadyToAssign' || policy.state!=='PUBLISHED' || policy.defectTypeCode!==d.defectTypeCode) throw new Error('Hạng mục/chính sách không còn phù hợp để giao việc.')
        if (!Number.isFinite(parseFieldDueAt(task.dueAt)) || !task.measurementScope.trim()) throw new Error('Nhập hạn hoàn thành hợp lệ và phạm vi đo có căn cứ.')
        if (!source.derived) {
          if (!current.data.obligationId || current.data.obligationId !== ref.obligationId) throw new Error('Nghĩa vụ của hạng mục đã thay đổi. Đọc lại trước khi giao việc.')
          await fastTrackFormSources.assertDispatchFieldFrame(ref, commandBody.task)
        }
        return current.etag
      },receipt=>this.readAssignment(p,row,receipt,commandBody))
    }
    return {success:true,count:payload.items.length,message:`Đã đối chiếu ${payload.items.length} nhiệm vụ đã giao. Crew vẫn phải kiểm tra điều kiện thi công.`}
  },
  async readAssignment(p:string,row:DefectItem,receipt:any,body:any) {
    if(receipt?.itemId!==row.itemId || !receipt.taskId || !receipt.assignmentId || receipt.policyRevisionId!==body.policyRevisionId)throw new Error('Receipt giao việc không khớp hạng mục/chính sách.')
    const current=(await versioned<any>(`/projects/${p}/repair-packages/${row.packageId}/items/${row.itemId}`)).data
    // Nhận chuyển: nhiệm vụ Crew thuộc dự án gốc (BE giữ ProjectId lịch sử); PM dự án nhận có thể chưa đọc được.
    let native:any
    try{native=(await versioned<any>(`/projects/${p}/field-inspection-tasks/${receipt.taskId}`)).data}catch(e:any){
      if(!row.originProjectId)throw e
      try{native=(await versioned<any>(`/projects/${row.originProjectId}/field-inspection-tasks/${receipt.taskId}`)).data}catch(e2:any){throw new Error(`Đã có receipt giao việc nhưng PM dự án nhận chưa đọc được nhiệm vụ Crew của dự án nguồn (HTTP ${e2?.response?.status||'mạng'}). Giữ receipt; chỉ đọc lại, không giao trùng.`)}
    }
    // b89a52f only emits repairContext to the assigned Crew. PM verifies the binding receipt and guarded task read.
    if(current.id!==row.itemId || (current.projectId!==p && current.projectId!==row.originProjectId) || current.defectId!==row.defectId || current.state==='ReadyToAssign' || native.id!==receipt.taskId || (native.projectId!==p && native.projectId!==row.originProjectId) || native.defectId!==row.defectId || native.assignedToUserId!==body.task.assignedToUserId || native.assignmentId!==receipt.assignmentId || native.repairContext && (native.repairContext.itemId!==row.itemId || native.repairContext.packageId!==row.packageId))throw new Error('Đã có receipt nhưng chưa đối chiếu được nhiệm vụ Crew. Chỉ đọc lại, không giao trùng.')
    if(receipt.obligationId && receipt.obligationId!==current.obligationId || receipt.mode && receipt.mode!==native.mode || receipt.routeVersionId && receipt.routeVersionId!==native.routeVersionId || body.task.routeVersionId && body.task.routeVersionId!==native.routeVersionId)throw new Error('Binding/phiên bản tuyến không khớp nhiệm vụ đã đọc; giữ receipt để đối chiếu.')
    if (parseTaskLocation(body.task.instructions || '', 'CONDITIONAL_FT').location && (native.instructions !== body.task.instructions || (native.segmentSetId ?? null) !== (body.task.segmentSetId ?? null))) throw new Error('Chỉ dẫn vị trí đọc lại không khớp lệnh đã giao. Giữ receipt để đối chiếu.')
    return native
  },
  async readItemSources(p:string,pkg:string,id:string) {
    const item=await repairWorkflowService.detail(p,pkg,id),history=await repairWorkflowService.history(p,pkg,id)
    if(history.item.id!==item.id || history.item.projectId!==p || history.item.obligationId!==item.obligationId || history.item.version!==item.version)throw new Error('Lịch sử không khớp hồ sơ phương án hoặc phiên bản đã thay đổi; đọc lại hồ sơ.')
    return {item,history,checklistVersion:proposalChecklist(p,pkg,item),checklistSource:proposalChecklist(p,pkg,item)?'Receipt đề xuất đã GET đối chiếu':'Chi tiết/lịch sử chưa cung cấp checklist; cần bổ sung nguồn đọc cho PM trước khi giao item cũ.'}
  }
}
