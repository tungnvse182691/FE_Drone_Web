import {useToastStore} from '../../../store/toastStore'
import {getMainScrollTop} from '../../../utils/mainScroll'
import {useState,useEffect,useLayoutEffect,useRef} from 'react'
import {useNavigate,useSearchParams} from 'react-router-dom'
import {useAuthStore} from '../../../store/authStore'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {projectCatalogQuery} from '../../../api/services/projectQueries'
import {repairWorkflowService} from '../../../api/services/repairWorkflowService'
import {formatDefectTypeLabel} from '../../../api/services/surveyService'
import {invalidateRepairWorkflow} from '../../../api/services/repairQueryInvalidation'
import {presentProposalPackage,readProposalCoverage,repairPlanningQuery,repairPackageRowsQuery,type PackageRow} from '../../../api/services/proposalReadModel'
import {triageGeometryService} from '../../../api/services/triageGeometryService'
import {useProposalChainage} from './useProposalChainage'
import {fastTrackPending,fastTrackStorage} from '../../../api/services/fastTrackJournal'
import {fastTrackService} from '../../../api/services/fastTrackService'
import {exportError} from '../../../api/services/projectExportService'
import type {ProposalCreateApi,ProposalWorkPackage,UnassignedDefectItem} from './types'
const uiKey=(id:string,role:string,p:string)=>`rg_proposal_ui:${id}:${role}:${p}`
const blank={mode:'NORMAL' as 'NORMAL'|'FAST_TRACK',fromMeters:'',toMeters:'',offsetFromMeters:'',offsetToMeters:'',checklistVersion:''}

function proposalSupplementQueries(actor: string, requested: string, projects: { id: string; name: string }[], rows: PackageRow[]) {
  const ids = projects.map(project => project.id).sort()
  const populated = projects.filter(project => rows.some(row => row.project.id === project.id))
  return {
    planning: repairPlanningQuery(actor, requested, projects, rows),
    coverage: {
      queryKey: ['repair-package-coverage', actor, requested, ids, populated.map(project => project.id)] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) => readProposalCoverage(populated, signal),
      enabled: !!populated.length,
    },
  }
}

export function useRepairProposalsState(){
  const authUser=useAuthStore((s)=>s.user),authEpoch=useAuthStore((s)=>s.authEpoch),auth={user:authUser,authEpoch},isSupervisor=auth.user?.role==='SUPERVISOR',isPM=auth.user?.role==='PROJECT_MANAGER',basePath=isSupervisor?'/sup':'/pm',navigate=useNavigate(),[params,setParams]=useSearchParams()
  const actor=`${auth.authEpoch}:${auth.user?.id}:${auth.user?.role}`,requested=params.get('projectId')||'ALL'
  const scope = `${actor}:${requested}`
  const queryClient = useQueryClient()
  const catalog = useQuery(projectCatalogQuery(auth.authEpoch, auth.user?.id, auth.user?.role))
  const projects = catalog.data ?? []
  const selection = requested === 'ALL' ? projects : projects.filter(p => p.id === requested)
  const invalidProject = !!catalog.data && requested !== 'ALL' && !selection.length
  const canReadList = !!catalog.data && !invalidProject
  const list = useQuery({
    ...repairPackageRowsQuery(actor, requested, selection),
    enabled: canReadList,
  })
  const hasList = canReadList && list.data !== undefined
  const sourceRows = hasList ? list.data ?? [] : []
  const supplemental = proposalSupplementQueries(actor, requested, selection, sourceRows)
  const planning = useQuery(supplemental.planning)
  const coverage = useQuery(supplemental.coverage)
  const currentProjects = new Map(selection.map(project => [project.id, project]))
  const rows = sourceRows.map(row => presentProposalPackage({ ...row, project: currentProjects.get(row.project.id) ?? row.project }, true,
    planning.data?.find(plan => plan.projectId === row.project.id && plan.packageId === row.pkg.id),
    coverage.data?.find(scope => scope.projectId === row.project.id),
  ))
  const readScope = canReadList ? scope : ''
  const apiError = invalidProject ? 'Dự án liên kết không thuộc danh mục được phép đọc.'
    : catalog.error || list.error ? 'Không thể tải danh sách gói sửa chữa.' : ''
  const loading = catalog.isLoading || list.isLoading
  const reloadPackages = () => {
    if (catalog.isError) void catalog.refetch()
    if (canReadList) {
      const projectIds = new Set(selection.map(project => project.id))
      void queryClient.invalidateQueries({
        queryKey: ['repair-packages', actor],
        predicate: ({ queryKey: [, , scope, , resource] }) =>
          (resource === 'catalog' && scope === requested) || (resource === 'items' && typeof scope === 'string' && projectIds.has(scope)),
        refetchType: 'none',
      }).then(() => list.refetch())
    }
    if (sourceRows.length) {
      void planning.refetch()
      void coverage.refetch()
    }
  }
  const [searchTerm,setSearchTerm]=useState(''),[activeFilterTab,setTab]=useState<'ALL'|'SUBMITTED'|'DECIDED'|'DISPATCHED'|'DRAFT'>('ALL'),[requestedPage,setCurrentPage]=useState(1),pageSize=10
  const searchLoading = !!searchTerm && planning.isLoading
  const [advScale,setAdvScale]=useState('ALL'),[advContractor,setAdvContractor]=useState('ALL'),[isPDFPreviewModalOpen,setIsPDFPreviewModalOpen]=useState(false)
  const [isCreateModalOpen,setOpen]=useState(false),[formRouteId,setFormRouteId]=useState(''),[formSegmentId,setFormSegmentId]=useState(''),[formPackageName,setFormPackageName]=useState(''),[formTechnicalMethod,setFormTechnicalMethod]=useState(''),[apiForm,setApiForm]=useState(blank),[creating,setCreating]=useState(false),[createError,setCreateError]=useState('')
  const [unassignedDefects,setDefects]=useState<UnassignedDefectItem[]>([]),[selectedDefect,setSelectedDefect]=useState<any>(null),[currentRouteSegments,setSets]=useState<Array<{id:string;code:string;name:string}>>([]),[road,setRoad]=useState<{roadSectionId:string;currentVersionId:string}|null>(null)
  const formScope=`${actor}:${formRouteId}`,formCurrent=useRef(formScope);formCurrent.current=formScope
  const hydrate=useRef(true),wantedDefect=useRef('')
  const [formContractor,setFormContractor]=useState(''),[formDurationDays,setFormDurationDays]=useState(Number.NaN)
  const show = useToastStore(state => state.show)
  const showToast = (message: string) => show('info', message, 'amber')
  useEffect(()=>{setOpen(false);setIsPDFPreviewModalOpen(false)},[actor,requested])
  let pending:ReturnType<typeof repairWorkflowService.pendingCreation>=null,journalError='';try{if(isPM&&formRouteId)pending=repairWorkflowService.pendingCreation(formRouteId)}catch(e){journalError=exportError(e)}
  const handleRouteChange=(id:string)=>{hydrate.current=true;wantedDefect.current='';setFormRouteId(id);setFormSegmentId('');setSelectedDefect(null);setDefsEmpty();setApiForm(blank);setCreateError('');const saved=id&&auth.user?JSON.parse(localStorage.getItem(uiKey(auth.user.id,auth.user.role,id))||'null'):null;if(saved){setApiForm(saved.form);setFormPackageName(saved.plan || saved.reason);setFormTechnicalMethod(saved.plan || saved.reason);setFormSegmentId(saved.setId);wantedDefect.current=saved.defectId || ''}let held:typeof pending=null;try{held=isPM&&id?repairWorkflowService.pendingCreation(id):null}catch(e){setCreateError(exportError(e))}if(held){const f=held.input;setApiForm({...blank,fromMeters:String(f.fromMeters),toMeters:String(f.toMeters),offsetFromMeters:String(f.offsetFromMeters),offsetToMeters:String(f.offsetToMeters),checklistVersion:f.checklistVersion});setFormPackageName(f.reason);setFormTechnicalMethod(f.repairPlan);setFormSegmentId(f.segmentSetId||'')}}
  const setDefsEmpty=()=>{setDefects([]);setDefectRead(undefined)}
  const setIsCreateModalOpen=(value:boolean)=>{if(creating)return;if(!value&&formRouteId)wantedDefect.current=unassignedDefects.find(d=>d.selected)?.id||'';setOpen(value);if(value&&requested!=='ALL')handleRouteChange(requested)}
  const [defectRead, setDefectRead] = useState<{
    scope: string
    rows?: Awaited<ReturnType<typeof repairWorkflowService.defects>>
    error?: boolean
  }>()
  const [defectRevision, setDefectRevision] = useState(0)
  const scopedDefects = defectRead?.scope === formScope ? defectRead : undefined
  const defectReadStatus: ProposalCreateApi['defectReadStatus'] = scopedDefects?.error ? 'error' : scopedDefects?.rows ? 'ready' : 'loading'
  useEffect(() => {
    if (!formRouteId || !isPM || !isCreateModalOpen) return
    const request = new AbortController()
    setDefectRead(undefined)
    repairWorkflowService.defects(formRouteId, request.signal).then(rows => {
      if (request.signal.aborted) return
      setDefects(rows.filter(d => ['OPEN', 'VERIFIED'].includes(String(d.status).toUpperCase())).map(d => ({
        id: d.id, code: `DEF-${d.id.slice(0,8).toUpperCase()}`, title: formatDefectTypeLabel(d.defectTypeCode) || 'Theo hồ sơ nguồn',
        defect_type_code: d.defectTypeCode, status: d.status, severity: d.severity ?? undefined,
        version: d.version, selected: (pending?.input.defectId || wantedDefect.current) === d.id,
        area_m2: Number.NaN, depth_cm: Number.NaN,
      })))
      setDefectRead({ scope: formScope, rows })
    }).catch(error => {
      if (request.signal.aborted) return
      console.error('Không tải được khiếm khuyết để tạo gói', error)
      setDefectRead({ scope: formScope, error: true })
    })
    return () => request.abort()
  }, [formScope, isPM, isCreateModalOpen, defectRevision])
  const chosen = unassignedDefects.find(d => d.selected)?.id || pending?.input.defectId || ''
  let fastHeld:any=null;try{if(isPM&&formRouteId&&chosen){const pipeline=JSON.parse(localStorage.getItem(fastTrackStorage(formRouteId,`prepare:${chosen}`))||'null');fastHeld=fastTrackPending(formRouteId,`package:${chosen}`) || pipeline}}catch(e){journalError=exportError(e)}
  const sourceDefect = scopedDefects?.rows?.find(row => row.id === chosen)
  useEffect(() => {
    const request = new AbortController()
    setRoad(null)
    setSets([])
    setSelectedDefect(null)
    if (!isCreateModalOpen || !formRouteId) return
    if (chosen && scopedDefects?.rows && !sourceDefect) {
      setCreateError('Khiếm khuyết đã đổi hoặc không còn trong nguồn.')
      return
    }
    void (async () => {
      const roads = await triageGeometryService.routes(formRouteId, request.signal)
      if (request.signal.aborted) return
      if (chosen && sourceDefect) {
        const route = roads.find(row => row.currentVersionId === sourceDefect.roadSectionVersionId)
        if (!route) throw new Error('Tuyến hiện hành không khớp khiếm khuyết.')
        const sets = await triageGeometryService.sets(formRouteId, route, request.signal)
        if (request.signal.aborted) return
        setSelectedDefect(sourceDefect)
        setRoad(route)
        setSets(sets.map((set, index) => ({
          id: set.id,
          code: route.name?.trim() || route.code || `Bộ ${index + 1}`,
          name: `Bộ phân đoạn đã công bố ${index + 1}`,
        })))
        setFormSegmentId(prev => (prev && !sets.some(s => s.id === prev) ? '' : prev))
        return
      }
      // Chưa chọn khiếm khuyết: vẫn tải trước các bộ phân đoạn đã công bố của tuyến hiện hành thuộc dự án
      // để PM thấy ngay lựa chọn trong dropdown "Bộ phân đoạn tham chiếu".
      const preloaded: Array<{ id: string; code: string; name: string }> = []
      for (const route of roads) {
        if (request.signal.aborted) return
        const sets = await triageGeometryService.sets(formRouteId, route, request.signal)
        sets.forEach((set, index) => {
          preloaded.push({
            id: set.id,
            code: route.name?.trim() || route.code || `Bộ ${index + 1}`,
            name: `Bộ phân đoạn đã công bố ${index + 1}`,
          })
        })
      }
      if (request.signal.aborted) return
      setSets(preloaded)
      setFormSegmentId(prev => (prev && !preloaded.some(s => s.id === prev) ? '' : prev))
    })().catch(error => {
      if (!request.signal.aborted) setCreateError(exportError(error))
    })
    return () => request.abort()
  }, [formRouteId, chosen, scopedDefects?.rows, sourceDefect, isCreateModalOpen])
  useEffect(()=>{if(!formRouteId||!auth.user)return;if(hydrate.current){hydrate.current=false;return}localStorage.setItem(uiKey(auth.user.id,auth.user.role,formRouteId),JSON.stringify({form:apiForm,reason:formPackageName,plan:formTechnicalMethod,setId:formSegmentId,defectId:chosen||wantedDefect.current}))},[formScope,apiForm,formPackageName,formTechnicalMethod,formSegmentId,chosen])
  const scopeRoad = selectedDefect?.id === chosen && selectedDefect?.projectId === formRouteId ? road : null
  const chainage = useProposalChainage({
    projectId: formRouteId, formScope, defectId: chosen, scopeRoad, sets: currentRouteSegments,
    segmentSetId: formSegmentId, apiForm, enabled: isPM && isCreateModalOpen,
  })
  const preflight = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => preflight.current?.abort(), [formScope, requested, chosen, apiForm, formSegmentId, isCreateModalOpen])
  const handleSaveDraft=async()=>{if(creating||!isPM)return;const start=formScope;const check=new AbortController();preflight.current=check;setCreating(true);setCreateError('');try{if(readScope!==`${actor}:${requested}`||loading||!list.data||!projects.some(p=>p.id===formRouteId))throw new Error('Chọn dự án từ nguồn đọc.');if(fastHeld&&apiForm.mode!=='FAST_TRACK')throw new Error('Đang có lệnh Fast Track cho khiếm khuyết này; mở biểu mẫu đang giữ lệnh, không tạo package Normal khác.');const old=repairWorkflowService.pendingCreation(formRouteId);let result:string
    if(old){result=await repairWorkflowService.createAndPropose(formRouteId,old.input)}else{
      if(!fastHeld&&!chainage.canSubmit)throw new Error(chainage.status||chainage.errors.fromMeters||chainage.errors.toMeters||'Nhập đủ lý trình từ và đến.')
      if(!['NORMAL','FAST_TRACK'].includes(apiForm.mode))throw new Error('Chọn luồng đề xuất theo contract.');if(!selectedDefect||!road||!formTechnicalMethod.trim()||!apiForm.checklistVersion.trim()||[apiForm.fromMeters,apiForm.toMeters,apiForm.offsetFromMeters,apiForm.offsetToMeters].some(v=>!v.trim()))throw new Error('Nhập khiếm khuyết, phương án, checklist và phạm vi thực tế; không lấy số đo từ ảnh.');if(formSegmentId&&!currentRouteSegments.some(s=>s.id===formSegmentId))throw new Error('Phân đoạn chưa công bố.');const f={defectId:selectedDefect.id,physicalRoadId:road.roadSectionId,routeVersionId:road.currentVersionId,segmentSetId:formSegmentId,fromMeters:Number(apiForm.fromMeters),toMeters:Number(apiForm.toMeters),offsetFromMeters:Number(apiForm.offsetFromMeters),offsetToMeters:Number(apiForm.offsetToMeters),repairPlan:formTechnicalMethod,checklistVersion:apiForm.checklistVersion,reason:formTechnicalMethod};if(apiForm.mode==='FAST_TRACK'){const {defectId,physicalRoadId,routeVersionId,...input}=f;const r=await fastTrackService.prepareItem({id:defectId,defectId,projectId:formRouteId} as any,{...input,segmentSetId:formSegmentId||null,layoutRevisionId:null,slabId:null},check.signal);result=r.packageId}else result=await repairWorkflowService.createAndPropose(formRouteId,f,check.signal)}
    if(check.signal.aborted||formCurrent.current!==start)return;setOpen(false);showToast('Đã gửi đề xuất sửa chữa.');invalidateRepairWorkflow(queryClient,auth.authEpoch,auth.user?.id,auth.user?.role,formRouteId)
  }catch(e){if(!check.signal.aborted&&formCurrent.current===start)setCreateError(exportError(e))}finally{if(formCurrent.current===start)setCreating(false)}}
  const setAdvRoute=(id:string)=>{const next=new URLSearchParams(params);if(id==='ALL')next.delete('projectId');else next.set('projectId',id);setParams(next,{replace:true});setCurrentPage(1)}
  const ownedProjects=projects
  const packages=readScope===`${actor}:${requested}`?rows.map(r=>r.view):[],filteredPackages=packages.filter(p=>(activeFilterTab==='ALL'||activeFilterTab==='DRAFT'&&['UNPROPOSED','READY_TO_ASSIGN'].includes(p.status)||p.status===activeFilterTab)&&(!searchTerm||`${p.code} ${p.title} ${p.route_name} ${p.status_label}`.toLowerCase().includes(searchTerm.toLowerCase())))
  const stats={draft:packages.filter(p=>['UNPROPOSED','READY_TO_ASSIGN'].includes(p.status)).length,submitted:packages.filter(p=>p.status==='SUBMITTED').length,decided:packages.filter(p=>p.status==='DECIDED').length,dispatched:packages.filter(p=>p.status==='DISPATCHED').length,total:packages.length}
  const currentPage = Math.min(requestedPage, Math.max(1, Math.ceil(filteredPackages.length / pageSize)))
  const currentProject=ownedProjects.find(p=>p.id===requested)||null,currentRoute=ownedProjects.find(p=>p.id===formRouteId),currentSegment=currentRouteSegments.find(s=>s.id===formSegmentId)
  const packageId = (isPM || isSupervisor) ? params.get('repairPackageId') : null
  const selectedPackage = packageId && readScope === scope
    ? rows.find(row => row.raw.id.toLowerCase() === packageId.toLowerCase())
    : undefined
  const openPackage = (pkg: ProposalWorkPackage) => {
    const next = new URLSearchParams(params)
    next.set('repairPackageId', pkg.id)
    setParams(next, { state: { proposalListEntry: true, proposalListScroll: getMainScrollTop() } })
  }
  const openSource=(id:string)=>{const row=rows.find(r=>r.raw.id===id);if(row)navigate(`${basePath}/fast-track?${new URLSearchParams({projectId:row.view.route_id,defectId:row.raw.defectId,open:'prepare'})}`)}
  return {reloadPackages,isSupervisor,isPM,basePath,packages,searchTerm,setSearchTerm,activeFilterTab,handleTabChange:(v:typeof activeFilterTab)=>{setTab(v);setCurrentPage(1)},isPDFPreviewModalOpen,setIsPDFPreviewModalOpen,currentPage,setCurrentPage,pageSize,totalPages:Math.max(1,Math.ceil(filteredPackages.length/pageSize)),advRoute:requested,setAdvRoute,advScale,setAdvScale,advContractor,setAdvContractor,packageId,selectedPackage,openPackage,showToast,isCreateModalOpen:readScope===`${actor}:${requested}`&&isCreateModalOpen,setIsCreateModalOpen,formRouteId,formSegmentId,formPackageName,setFormPackageName,formContractor,setFormContractor,formDurationDays,setFormDurationDays,formTechnicalMethod,setFormTechnicalMethod,currentRoute,currentRouteSegments,currentSegment,unassignedDefects,handleRouteChange,handleSegmentChange:setFormSegmentId,modalCalculations:{count:unassignedDefects.filter(d=>d.selected).length,description:'Một package gắn một khiếm khuyết; phạm vi do PM nhập có căn cứ.'},handleToggleDefect:(id:string)=>setDefects(old=>old.map(d=>({...d,selected:d.id===id&&!d.selected}))),handleUpdateDefectSolution:(id:string,text:string)=>{setFormTechnicalMethod(text);setDefects(old=>old.map(d=>d.id===id?{...d,custom_solution:text}:d))},handleSaveDraft,handleSubmitDraftPackage:openSource,handleDeleteDraft:()=>showToast('Không có API xóa package. Đọc hạng mục và dùng nghiệp vụ hủy/tiếp nối khi có căn cứ.'),handleQuickApprove:(id:string)=>{const row=rows.find(r=>r.raw.id===id);if(row)openPackage(row.view)},stats,filteredPackages,paginatedPackages:filteredPackages.slice((currentPage-1)*pageSize,currentPage*pageSize),projects:ownedProjects,currentProject,availableRoutes:ownedProjects.map(p=>({id:p.id,name:p.name,code:p.code})),projectMembers:[],apiError,loading,searchLoading,hasList,apiForm,setApiForm,creating,createError,lockedCreate:!!pending||!!fastHeld,createApi:{fields:apiForm,onChange:(key:keyof typeof blank,value:string)=>{setCreateError('');setApiForm(old=>({...old,[key]:value}))},chainage,defectReadStatus,onRetryDefects:()=>setDefectRevision(value=>value+1),error:createError||journalError,busy:creating,locked:!!pending||!!fastHeld,onResumeOriginal:fastHeld&&apiForm.mode!=='FAST_TRACK'?()=>navigate(`${basePath}/fast-track?${new URLSearchParams({projectId:formRouteId,defectId:chosen,open:'prepare'})}`):undefined}}
}
