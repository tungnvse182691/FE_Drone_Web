import {useToastStore} from '../../../store/toastStore'
import {useState,useEffect,useLayoutEffect,useRef} from 'react'
import {useNavigate,useSearchParams} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import {useAuthStore} from '../../../store/authStore'
import {projectService} from '../../../api/services/projectService'
import {repairWorkflowService} from '../../../api/services/repairWorkflowService'
import {readProposalPackages,type ProposalRead} from '../../../api/services/proposalReadModel'
import {triageGeometryService} from '../../../api/services/triageGeometryService'
import {alignmentService} from '../../../api/services/alignmentService'
import {segmentSetService} from '../../../api/services/segmentSetService'
import {fastTrackPending,fastTrackStorage} from '../../../api/services/fastTrackJournal'
import {fastTrackService} from '../../../api/services/fastTrackService'
import {exportError} from '../../../api/services/projectExportService'
import type {ProposalCreateApi,ProposalWorkPackage,UnassignedDefectItem} from './types'
const uiKey=(id:string,role:string,p:string)=>`rg_proposal_ui:${id}:${role}:${p}`
const blank={mode:'NORMAL' as 'NORMAL'|'FAST_TRACK',fromMeters:'',toMeters:'',offsetFromMeters:'',offsetToMeters:'',checklistVersion:''}
export function useRepairProposalsState(){
  const auth=useAuthStore(),isSupervisor=auth.user?.role==='SUPERVISOR',isPM=auth.user?.role==='PROJECT_MANAGER',basePath=isSupervisor?'/sup':'/pm',navigate=useNavigate(),[params,setParams]=useSearchParams()
  const actor=`${auth.authEpoch}:${auth.user?.id}:${auth.user?.role}`,requested=params.get('projectId')||'ALL',latest=useRef(actor);latest.current=actor
  const [readScope,setReadScope]=useState('')
  const [projects,setProjects]=useState<Awaited<ReturnType<typeof projectService.fetchProjects>>>([]),[rows,setRows]=useState<ProposalRead[]>([]),[apiError,setApiError]=useState(''),[loading,setLoading]=useState(false),[revision,setRevision]=useState(0)
  const [searchTerm,setSearchTerm]=useState(''),[activeFilterTab,setTab]=useState<'ALL'|'SUBMITTED'|'DECIDED'|'DISPATCHED'|'DRAFT'>('ALL'),[currentPage,setCurrentPage]=useState(1),pageSize=10
  const [advScale,setAdvScale]=useState('ALL'),[advContractor,setAdvContractor]=useState('ALL'),[isPDFPreviewModalOpen,setIsPDFPreviewModalOpen]=useState(false)
  const [selectedPackageForDetail,setSelectedPackageForDetail]=useState<ProposalWorkPackage|null>(null),[isCreateModalOpen,setOpen]=useState(false),[formRouteId,setFormRouteId]=useState(''),[formSegmentId,setFormSegmentId]=useState(''),[formPackageName,setFormPackageName]=useState(''),[formTechnicalMethod,setFormTechnicalMethod]=useState(''),[apiForm,setApiForm]=useState(blank),[creating,setCreating]=useState(false),[createError,setCreateError]=useState('')
  const [unassignedDefects,setDefects]=useState<UnassignedDefectItem[]>([]),[selectedDefect,setSelectedDefect]=useState<any>(null),[currentRouteSegments,setSets]=useState<Array<{id:string;code:string;name:string}>>([]),[road,setRoad]=useState<{roadSectionId:string;currentVersionId:string}|null>(null)
  const formScope=`${actor}:${formRouteId}`,formCurrent=useRef(formScope);formCurrent.current=formScope
  const hydrate=useRef(true),wantedDefect=useRef('')
  const [formContractor,setFormContractor]=useState(''),[formDurationDays,setFormDurationDays]=useState(Number.NaN)
  const show = useToastStore(state => state.show)
  const showToast = (message: string) => show('info', message, 'amber')
  useEffect(()=>{const c=new AbortController();setRows([]);setProjects([]);setApiError('');setLoading(true)
    ;(async()=>{const list=await projectService.fetchProjectCatalog(c.signal);if(c.signal.aborted||latest.current!==actor)return;setProjects(list);setReadScope(`${actor}:${requested}`);const selection=requested==='ALL'?list:list.filter(p=>p.id===requested);if(requested!=='ALL'&&!selection.length)throw new Error('Dự án liên kết không thuộc danh mục được phép đọc.');const data=await readProposalPackages(selection,c.signal,true);if(!c.signal.aborted)setRows(data)})().catch(e=>{if(!c.signal.aborted)setApiError(exportError(e))}).finally(()=>{if(!c.signal.aborted)setLoading(false)});return()=>c.abort()
  },[actor,requested,revision])
  useEffect(()=>{setOpen(false);setSelectedPackageForDetail(null)},[actor,requested])
  useEffect(()=>{
    const packageId=params.get('repairPackageId')
    if((!isPM&&!isSupervisor)||!packageId||loading||apiError||readScope!==`${actor}:${requested}`)return
    const match=rows.find(row=>row.raw.id.toLowerCase()===packageId.toLowerCase())
    if(match)setSelectedPackageForDetail(match.view)
    else showToast('Không tìm thấy gói sửa chữa được chọn trong dữ liệu được phép đọc.')
    const next=new URLSearchParams(params);next.delete('repairPackageId');setParams(next,{replace:true})
  },[params,isPM,isSupervisor,loading,apiError,readScope,actor,requested,rows,setParams])
  useEffect(()=>{const refresh=()=>setRevision(n=>n+1);window.addEventListener('repair-workflow-refresh',refresh);return()=>window.removeEventListener('repair-workflow-refresh',refresh)},[])
  let pending:ReturnType<typeof repairWorkflowService.pendingCreation>=null,journalError='';try{if(isPM&&formRouteId)pending=repairWorkflowService.pendingCreation(formRouteId)}catch(e){journalError=exportError(e)}
  const handleRouteChange=(id:string)=>{hydrate.current=true;wantedDefect.current='';setFormRouteId(id);setFormSegmentId('');setSelectedDefect(null);setDefsEmpty();setApiForm(blank);setCreateError('');const saved=id&&auth.user?JSON.parse(localStorage.getItem(uiKey(auth.user.id,auth.user.role,id))||'null'):null;if(saved){setApiForm(saved.form);setFormPackageName(saved.reason);setFormTechnicalMethod(saved.plan);setFormSegmentId(saved.setId);wantedDefect.current=saved.defectId || ''}let held:typeof pending=null;try{held=isPM&&id?repairWorkflowService.pendingCreation(id):null}catch(e){setCreateError(exportError(e))}if(held){const f=held.input;setApiForm({...blank,fromMeters:String(f.fromMeters),toMeters:String(f.toMeters),offsetFromMeters:String(f.offsetFromMeters),offsetToMeters:String(f.offsetToMeters),checklistVersion:f.checklistVersion});setFormPackageName(f.reason);setFormTechnicalMethod(f.repairPlan);setFormSegmentId(f.segmentSetId||'')}}
  const setDefsEmpty=()=>setDefects([])
  const setIsCreateModalOpen=(value:boolean)=>{if(creating)return;setOpen(value);if(value&&requested!=='ALL')handleRouteChange(requested)}
  useEffect(()=>{const c=new AbortController();setDefects([]);setSets([]);setRoad(null);if(formRouteId&&isPM)repairWorkflowService.defects(formRouteId,c.signal).then(data=>{if(c.signal.aborted)return;setDefects(data.filter(d=>String(d.status).toUpperCase()==='OPEN').map(d=>({id:d.id,code:`DEF-${d.id.slice(0,8)}`,title:d.defectTypeCode||'Theo hồ sơ nguồn',defect_type_code:d.defectTypeCode,status:d.status,severity:d.severity ?? undefined,version:d.version,selected:(pending?.input.defectId||wantedDefect.current)===d.id,area_m2:Number.NaN,depth_cm:Number.NaN}))) }).catch(e=>{if(!c.signal.aborted)setCreateError(exportError(e))});return()=>c.abort()},[formScope,isPM])
  const chosen=unassignedDefects.find(d=>d.selected)?.id||pending?.input.defectId||''
  let fastHeld:any=null;try{if(isPM&&formRouteId&&chosen){const pipeline=JSON.parse(localStorage.getItem(fastTrackStorage(formRouteId,`prepare:${chosen}`))||'null');fastHeld=fastTrackPending(formRouteId,`package:${chosen}`) || pipeline}}catch(e){journalError=exportError(e)}
  useEffect(()=>{const c=new AbortController();setRoad(null);setSets([]);setSelectedDefect(null);if(chosen&&formRouteId)(async()=>{const d=(await repairWorkflowService.defects(formRouteId,c.signal)).find(r=>r.id===chosen);if(!d)throw new Error('Khiếm khuyết đã đổi hoặc không còn trong nguồn.');const roads=await triageGeometryService.routes(formRouteId,c.signal),r=roads.find(r=>r.currentVersionId===d.roadSectionVersionId);if(!r)throw new Error('Tuyến hiện hành không khớp khiếm khuyết.');const sets=await triageGeometryService.sets(formRouteId,r,c.signal);if(!c.signal.aborted){setSelectedDefect(d);setRoad(r);setSets(sets.map((s,i)=>({id:s.id,code:`Bộ ${i+1}`,name:`Bộ phân đoạn đã công bố ${i+1}`})))}})().catch(e=>{if(!c.signal.aborted)setCreateError(exportError(e))});return()=>c.abort()},[formScope,chosen])
  useEffect(()=>{if(!formRouteId||!auth.user)return;if(hydrate.current){hydrate.current=false;return}localStorage.setItem(uiKey(auth.user.id,auth.user.role,formRouteId),JSON.stringify({form:apiForm,reason:formPackageName,plan:formTechnicalMethod,setId:formSegmentId,defectId:chosen||wantedDefect.current}))},[formScope,apiForm,formPackageName,formTechnicalMethod,formSegmentId,chosen])
  const scopeRoad = selectedDefect?.id === chosen && selectedDefect?.projectId === formRouteId ? road : null
  const publishedReference = currentRouteSegments.length === 1 ? currentRouteSegments[0].id : ''
  const chainageSetId = formSegmentId || publishedReference
  const validSet = !formSegmentId || currentRouteSegments.some(s => s.id === formSegmentId)
  const chainageQuery = useQuery({
    queryKey: ['repair-proposal-chainage', formScope, scopeRoad?.roadSectionId, scopeRoad?.currentVersionId, chainageSetId],
    enabled: isPM && isCreateModalOpen && !!scopeRoad && validSet,
    staleTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      if (!scopeRoad) throw new Error('Chưa xác định được phiên bản tuyến của khiếm khuyết.')
      const { roadSectionId, currentVersionId: routeVersionId } = scopeRoad
      let start: number | undefined
      let end: number | undefined
      if (chainageSetId) {
        // Backend publishes segment sets spanning the route version, with explicit station values.
        const { data } = await segmentSetService.read({ projectId: formRouteId, roadSectionId, routeVersionId }, chainageSetId, signal)
        if (data.status !== 'PUBLISHED') throw new Error('Bộ phân đoạn tham chiếu chưa được công bố hoặc đã bị thay thế.')
        const { segments } = data
        if (segments.some((s, i) => s.endStationMeters <= s.startStationMeters || (i > 0 && s.startStationMeters !== segments[i - 1].endStationMeters))) {
          throw new Error('API chi tiết bộ phân đoạn thiếu dải lý trình liên tục.')
        }
        start = segments[0]?.startStationMeters
        end = segments.at(-1)?.endStationMeters
      } else {
        const geometry = await alignmentService.readConfirmedGeometry(formRouteId, roadSectionId, routeVersionId, signal)
        if (geometry?.projectId !== formRouteId || geometry.roadSectionId !== roadSectionId || geometry.routeVersionId !== routeVersionId || !geometry.isCurrent) {
          throw new Error('API hình học trả sai phiên bản tuyến hiện hành.')
        }
        const controls = geometry.chainageCalibration?.controls
        start = controls?.[0]?.stationMeters
        end = controls?.at(-1)?.stationMeters
      }
      if (typeof start !== 'number' || typeof end !== 'number' || !Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
        throw new Error(chainageSetId ? 'API chi tiết bộ phân đoạn thiếu mốc lý trình đầu hoặc cuối hợp lệ.'
          : 'API hình học phiên bản tuyến thiếu mốc lý trình hiệu chỉnh đầu/cuối và tuyến chưa có bộ phân đoạn công bố duy nhất.')
      }
      const min = Math.max(0, start) // Both proposal modes require a nonnegative starting station.
      if (end <= min) throw new Error('Phạm vi từ máy chủ thiếu dải lý trình không âm để lập đề xuất.')
      return { min, max: end }
    },
  })
  const bounds = scopeRoad && validSet && chainageQuery.isSuccess && !chainageQuery.isFetching ? chainageQuery.data : undefined
  const chainageErrors: ProposalCreateApi['chainage']['errors'] = {}
  const from = Number(apiForm.fromMeters), to = Number(apiForm.toMeters)
  if (bounds) {
    for (const key of ['fromMeters', 'toMeters'] as const) {
      const value = apiForm[key].trim()
      if (!value) {
        if (apiForm.fromMeters || apiForm.toMeters) chainageErrors[key] = 'Nhập lý trình.'
      } else if (!Number.isFinite(Number(value)) || Number(value) < bounds.min || Number(value) > bounds.max) {
        chainageErrors[key] = 'Lý trình phải nằm trong phạm vi hợp lệ.'
      }
    }
    if (apiForm.fromMeters && apiForm.toMeters && !chainageErrors.fromMeters && !chainageErrors.toMeters && to <= from) {
      chainageErrors.toMeters = 'Lý trình đến phải lớn hơn lý trình từ.'
    }
  }
  const canSubmitChainage = !!bounds && !!apiForm.fromMeters.trim() && !!apiForm.toMeters.trim() && !chainageErrors.fromMeters && !chainageErrors.toMeters
  const chainageStatus = bounds ? '' : !chosen ? 'Chọn khiếm khuyết để xem phạm vi lý trình.'
    : !scopeRoad ? 'Chưa xác định phạm vi lý trình của phiên bản tuyến.'
    : !validSet ? 'Bộ phân đoạn tham chiếu chưa được công bố hoặc đã bị thay thế.'
    : chainageQuery.isError ? `Không đọc được phạm vi lý trình. ${exportError(chainageQuery.error)}`
    : 'Đang tải phạm vi lý trình…'
  const preflight = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => preflight.current?.abort(), [formScope, requested, chosen, apiForm, formSegmentId, isCreateModalOpen])
  const handleSaveDraft=async()=>{if(creating||!isPM)return;const start=formScope;const check=new AbortController();preflight.current=check;setCreating(true);setCreateError('');try{if(readScope!==`${actor}:${requested}`||loading||!projects.some(p=>p.id===formRouteId))throw new Error('Chọn dự án từ nguồn đọc.');if(fastHeld&&apiForm.mode!=='FAST_TRACK')throw new Error('Đang có lệnh Fast Track cho khiếm khuyết này; mở biểu mẫu đang giữ lệnh, không tạo package Normal khác.');const old=repairWorkflowService.pendingCreation(formRouteId);let result:string
    if(old){result=await repairWorkflowService.createAndPropose(formRouteId,old.input)}else{
      if(!fastHeld&&!canSubmitChainage)throw new Error(chainageStatus||chainageErrors.fromMeters||chainageErrors.toMeters||'Nhập đủ lý trình từ và đến.')
      if(!['NORMAL','FAST_TRACK'].includes(apiForm.mode))throw new Error('Chọn luồng đề xuất theo contract.');if(!selectedDefect||!road||!formPackageName.trim()||!formTechnicalMethod.trim()||!apiForm.checklistVersion.trim()||[apiForm.fromMeters,apiForm.toMeters,apiForm.offsetFromMeters,apiForm.offsetToMeters].some(v=>!v.trim()))throw new Error('Nhập khiếm khuyết, phương án, checklist, căn cứ và phạm vi thực tế; không lấy số đo từ ảnh.');if(formSegmentId&&!currentRouteSegments.some(s=>s.id===formSegmentId))throw new Error('Phân đoạn chưa công bố.');const f={defectId:selectedDefect.id,physicalRoadId:road.roadSectionId,routeVersionId:road.currentVersionId,segmentSetId:formSegmentId,fromMeters:Number(apiForm.fromMeters),toMeters:Number(apiForm.toMeters),offsetFromMeters:Number(apiForm.offsetFromMeters),offsetToMeters:Number(apiForm.offsetToMeters),repairPlan:formTechnicalMethod,checklistVersion:apiForm.checklistVersion,reason:formPackageName};if(apiForm.mode==='FAST_TRACK'){const {defectId,physicalRoadId,routeVersionId,...input}=f;const r=await fastTrackService.prepareItem({id:defectId,defectId,projectId:formRouteId} as any,{...input,segmentSetId:formSegmentId||null,layoutRevisionId:null,slabId:null},check.signal);result=r.packageId}else result=await repairWorkflowService.createAndPropose(formRouteId,f,check.signal)}
    if(check.signal.aborted||formCurrent.current!==start)return;setOpen(false);showToast('Đã gửi đề xuất sửa chữa.');setRevision(n=>n+1)
  }catch(e){if(!check.signal.aborted&&formCurrent.current===start)setCreateError(exportError(e))}finally{if(formCurrent.current===start)setCreating(false)}}
  const setAdvRoute=(id:string)=>{const next=new URLSearchParams(params);if(id==='ALL')next.delete('projectId');else next.set('projectId',id);setParams(next,{replace:true});setCurrentPage(1)}
  const ownedProjects=readScope===`${actor}:${requested}`?projects:[]
  const packages=readScope===`${actor}:${requested}`?rows.map(r=>r.view):[],filteredPackages=packages.filter(p=>(activeFilterTab==='ALL'||activeFilterTab==='DRAFT'&&['UNPROPOSED','READY_TO_ASSIGN'].includes(p.status)||p.status===activeFilterTab)&&(!searchTerm||`${p.code} ${p.title} ${p.route_name} ${p.status_label}`.toLowerCase().includes(searchTerm.toLowerCase())))
  const stats={draft:packages.filter(p=>['UNPROPOSED','READY_TO_ASSIGN'].includes(p.status)).length,submitted:packages.filter(p=>p.status==='SUBMITTED').length,decided:packages.filter(p=>p.status==='DECIDED').length,dispatched:packages.filter(p=>p.status==='DISPATCHED').length,total:packages.length}
  const currentProject=ownedProjects.find(p=>p.id===requested)||null,currentRoute=ownedProjects.find(p=>p.id===formRouteId),currentSegment=currentRouteSegments.find(s=>s.id===formSegmentId)
  const openSource=(id:string)=>{const row=rows.find(r=>r.raw.id===id);if(row)navigate(`${basePath}/fast-track?${new URLSearchParams({projectId:row.view.route_id,defectId:row.raw.defectId,open:'prepare'})}`)}
  return {isSupervisor,isPM,basePath,packages,searchTerm,setSearchTerm,activeFilterTab,handleTabChange:(v:typeof activeFilterTab)=>{setTab(v);setCurrentPage(1)},isPDFPreviewModalOpen,setIsPDFPreviewModalOpen,currentPage,setCurrentPage,pageSize,totalPages:Math.max(1,Math.ceil(filteredPackages.length/pageSize)),advRoute:requested,setAdvRoute,advScale,setAdvScale,advContractor,setAdvContractor,selectedPackageForDetail:readScope===`${actor}:${requested}`?selectedPackageForDetail:null,setSelectedPackageForDetail,showToast,isCreateModalOpen:readScope===`${actor}:${requested}`&&isCreateModalOpen,setIsCreateModalOpen,formRouteId,formSegmentId,formPackageName,setFormPackageName,formContractor,setFormContractor,formDurationDays,setFormDurationDays,formTechnicalMethod,setFormTechnicalMethod,currentRoute,currentRouteSegments,currentSegment,unassignedDefects,handleRouteChange,handleSegmentChange:setFormSegmentId,modalCalculations:{count:unassignedDefects.filter(d=>d.selected).length,description:'Một package gắn một khiếm khuyết; phạm vi do PM nhập có căn cứ.'},handleToggleDefect:(id:string)=>setDefects(old=>old.map(d=>({...d,selected:d.id===id&&!d.selected}))),handleUpdateDefectSolution:(id:string,text:string)=>{setFormTechnicalMethod(text);setDefects(old=>old.map(d=>d.id===id?{...d,custom_solution:text}:d))},handleSaveDraft,handleSubmitDraftPackage:openSource,handleDeleteDraft:()=>showToast('Không có API xóa package. Đọc hạng mục và dùng nghiệp vụ hủy/tiếp nối khi có căn cứ.'),handleQuickApprove:(id:string)=>{const row=rows.find(r=>r.raw.id===id);if(row)setSelectedPackageForDetail(row.view)},stats,filteredPackages,paginatedPackages:filteredPackages.slice((currentPage-1)*pageSize,currentPage*pageSize),projects:ownedProjects,currentProject,availableRoutes:ownedProjects.map(p=>({id:p.id,name:p.name,code:p.code})),projectMembers:[],apiError,loading,apiForm,setApiForm,creating,createError,lockedCreate:!!pending||!!fastHeld,createApi:{fields:apiForm,onChange:(key:keyof typeof blank,value:string)=>{setCreateError('');setApiForm(old=>({...old,[key]:value}))},chainage:{bounds,status:chainageStatus,errors:chainageErrors,canSubmit:canSubmitChainage},error:createError||journalError,busy:creating,locked:!!pending||!!fastHeld,onResumeOriginal:fastHeld&&apiForm.mode!=='FAST_TRACK'?()=>navigate(`${basePath}/fast-track?${new URLSearchParams({projectId:formRouteId,defectId:chosen,open:'prepare'})}`):undefined}}
}
