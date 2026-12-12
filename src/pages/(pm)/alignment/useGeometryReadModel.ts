import { geometrySubmissionService, type GeometrySubmission } from '../../../api/services/geometrySubmissionService'
import { useSearchParams } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { readProjectCatalog } from '../../../api/services/projectCatalog'
import { alignmentService, type RoadGeometryVersionView } from '../../../api/services/alignmentService'
import { useAuthStore } from '../../../store/authStore'
import {RoleCode} from '../../../types/enums'

/** Read-only discovery for the restored alignment screen. No local approval or draft authority. */
export function useGeometryReadModel(projectId: string) {
  const [params, setParams] = useSearchParams()
  const [submission, setSubmission] = useState<GeometrySubmission | null>(null), [submissionError, setSubmissionError] = useState(''), [submissionLoading, setSubmissionLoading] = useState(true), [submissionScope, setSubmissionScope] = useState('')
  const scope = `${projectId}:${useAuthStore(s => s.authEpoch)}`
  const activeSubmission = submissionScope === scope ? submission : null
  const historicalLayout = !!params.get('layoutId') && !!params.get('roadSectionId') && !!params.get('routeVersionId') && activeSubmission?.status === 'CONFIRMED' && (params.get('roadSectionId') !== activeSubmission.roadSectionId || params.get('routeVersionId') !== activeSubmission.confirmedRouteVersionId)
  const explicitRoad = params.get('roadSectionId') || '', explicitVersion = params.get('routeVersionId') || ''
  const explicitGeometry = !!explicitRoad && !!explicitVersion
  const explicitDraft = params.get('draftId') || ''
  const newSectionDraft=params.get('newDraftSectionId')||''
  const newDraftVersion=params.get('newDraftVersionId')||''
  const [newDraftBusy,setNewDraftBusy]=useState(false),[newDraftError,setNewDraftError]=useState('')
  const opening=useRef(false),entryScope=useRef(scope);entryScope.current=scope
  const submissionSelected = !!activeSubmission && !historicalLayout && (!explicitGeometry || explicitDraft === activeSubmission.draftId && explicitRoad === activeSubmission.roadSectionId && explicitVersion === activeSubmission.confirmedRouteVersionId)
  const draftId = explicitDraft || (submissionSelected && activeSubmission?.status !== 'CONFIRMED' ? activeSubmission?.draftId || '' : '')
  const roadReference = explicitGeometry ? explicitRoad : ''
  const versionReference = explicitGeometry ? explicitVersion : ''
  const epoch = useAuthStore(state => state.authEpoch)
  const [projects, setProjects] = useState<Array<{projectId: string; name: string; projectCode: string}>>([])
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [reload, setReload] = useState(0)
  const [context, setContext] = useState<Awaited<ReturnType<typeof alignmentService.readProjectContext>> | null>(null)
  const [contextLoading, setContextLoading] = useState(false), [contextError, setContextError] = useState(''), [contextScope, setContextScope] = useState('')
  const activeContext = contextScope === scope ? context : null
  const currentRoutes = activeContext?.roadSections.filter(section => !!section.currentVersionId) || []
  const [geometry, setGeometry] = useState<RoadGeometryVersionView | null>(null)
  const [geometryLoading, setGeometryLoading] = useState(false), [geometryError, setGeometryError] = useState('')
  const [profiles, setProfiles] = useState<Awaited<ReturnType<typeof alignmentService.fetchCrsProfiles>>>([])
  const [profileError, setProfileError] = useState('')
  const [profilesLoading, setProfilesLoading] = useState(false)
  const [draft, setDraft] = useState<Awaited<ReturnType<typeof alignmentService.getGeometryDraft>> | null>(null)
  const [readiness, setReadiness] = useState<Awaited<ReturnType<typeof alignmentService.readDraftReadiness>> | null>(null)
  const [draftLoading, setDraftLoading] = useState(false), [draftError, setDraftError] = useState('')
  useEffect(() => {
    let active=true;setSubmissionLoading(true);setSubmissionError('');setSubmission(null);setSubmissionScope('')
    if(!projectId){setSubmissionLoading(false);return}
    geometrySubmissionService.read(projectId, { fresh: true }).then(value=>{if(active){setSubmission(value);setSubmissionScope(scope)}}).catch(e=>{if(active)setSubmissionError(`Không đọc được hồ sơ trình: HTTP ${e?.response?.status || ''} ${e?.response?.data?.code || e.message}`)}).finally(()=>{if(active)setSubmissionLoading(false)})
    return()=>{active=false}
  },[scope,reload])
  useEffect(() => {
    setProfiles([]); setProfileError('')
    if (!projectId) { setProfilesLoading(false); return }
    const controller = new AbortController()
    const { signal } = controller
    setProfilesLoading(true)
    alignmentService.fetchCrsProfiles(projectId, signal).then(value => { if (!signal.aborted) setProfiles(value) })
      .catch(() => { if (!signal.aborted) setProfileError('Không tải được hồ sơ CRS từ máy chủ.') })
      .finally(() => { if (!signal.aborted) setProfilesLoading(false) })
    return () => controller.abort()
  }, [projectId, epoch, reload])
  useEffect(() => {
    let active = true
    setDraft(null); setReadiness(null); setDraftError(''); setDraftLoading(false)
    if (!projectId) return
    if (draftId) {
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(draftId)) { setDraftError('ID bản nháp không hợp lệ.'); return () => { active = false } }
      setDraftLoading(true)
      ;(async () => {
        const result = await alignmentService.getGeometryDraft(projectId, draftId, explicitRoad || (submissionSelected ? activeSubmission?.roadSectionId : undefined))
        if (!active) return
        if (submissionSelected && activeSubmission && (result.data.status !== activeSubmission.status || result.data.roadSectionId !== activeSubmission.roadSectionId || result.etag !== `"${activeSubmission.version}"` || result.data.version !== activeSubmission.version)) throw new Error('GET draft không khớp lookup hồ sơ trình.')
        setDraft(result)
        const value = await alignmentService.readDraftReadiness(projectId, draftId)
        if (active) setReadiness(value)
      })().catch(() => { if (active) setDraftError('Không đọc đầy đủ bản nháp hoặc readiness. Dữ liệu đã đọc được giữ nguyên; hãy kiểm tra ID/quyền và thử lại.') })
        .finally(() => { if (active) setDraftLoading(false) })
    }
    return () => { active = false }
  }, [projectId, draftId, epoch, reload, activeSubmission, historicalLayout])
  useEffect(()=>{
    if(!activeSubmission || historicalLayout || activeSubmission.status === 'CONFIRMED' || explicitGeometry)return
    const next=new URLSearchParams(params);next.set('draftId',activeSubmission.draftId)
    if (params.get('draftId') !== activeSubmission.draftId || params.get('roadSectionId') !== roadReference || params.get('routeVersionId') !== versionReference) { next.delete('segmentSetId'); next.delete('layoutId'); next.delete('publicationId') }
    next.delete('roadSectionId'); next.delete('routeVersionId')
    if(next.toString()!==params.toString())setParams(next,{replace:true})
  },[activeSubmission,params,historicalLayout])
  const attempt = useRef(0)
  const selection = useRef({ projectId, epoch, roadReference, versionReference, draftId })
  selection.current = { projectId, epoch, roadReference, versionReference, draftId }
  useEffect(() => {
    attempt.current++; setGeometry(null); setGeometryError(''); setGeometryLoading(false)
    return () => { attempt.current++ }
  }, [projectId, epoch])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError(''); setProjects([])
    void readProjectCatalog(controller.signal, reload > 0)
      .then(({ items }) => { if (!controller.signal.aborted) setProjects(items) })
      .catch(() => {if (!controller.signal.aborted) setError('Không thể tải danh sách dự án. Vui lòng thử lại.')})
      .finally(() => {if (!controller.signal.aborted) setLoading(false)})
    return () => controller.abort()
  }, [epoch, reload])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setContext(null); setContextScope(''); setContextError(''); setContextLoading(!!projectId)
    if (projectId && projects.some(project => project.projectId === projectId)) {
      alignmentService.readProjectContext(projectId, signal).then(value => {if (!signal.aborted) {
        setContext(value); setContextScope(scope)
        setGeometryError(error => error === 'Không thể tải phạm vi tuyến. Vui lòng kiểm tra quyền đọc.' ? '' : error)
      }})
        .catch(() => {if (!signal.aborted) setContextError('Không thể tải phạm vi tuyến. Vui lòng kiểm tra quyền đọc.')})
        .finally(() => { if (!signal.aborted) setContextLoading(false) })
    }
    else if (!loading) { setContextLoading(false); if (projectId) setContextError('Dự án không thuộc danh sách server được phép đọc.') }
    return () => controller.abort()
  }, [projectId, epoch, projects, loading, reload])
  useEffect(() => {
    if (submissionLoading || submissionError || activeSubmission?.status !== 'CONFIRMED' || explicitDraft !== activeSubmission.draftId || explicitRoad || explicitVersion) return
    if (!activeSubmission.roadSectionId || !activeSubmission.confirmedRouteVersionId) return
    const next = new URLSearchParams(params)
    next.set('roadSectionId', activeSubmission.roadSectionId); next.set('routeVersionId', activeSubmission.confirmedRouteVersionId)
    setParams(next, {replace: true})
  }, [activeSubmission, submissionLoading, submissionError, explicitDraft, explicitRoad, explicitVersion])
  useEffect(() => {
    if (!activeContext || contextLoading || contextError || submissionLoading || submissionError || explicitRoad || explicitVersion || explicitDraft || newSectionDraft) return
    if (activeSubmission && activeSubmission.status !== 'CONFIRMED') return
    if (currentRoutes.length !== 1) return
    const route = currentRoutes[0], next = new URLSearchParams(params)
    next.set('roadSectionId', route.roadSectionId); next.set('routeVersionId', route.currentVersionId)
    if (activeSubmission?.status === 'CONFIRMED' && activeSubmission.roadSectionId === route.roadSectionId && activeSubmission.confirmedRouteVersionId === route.currentVersionId) next.set('draftId', activeSubmission.draftId)
    setParams(next, {replace: true})
  }, [activeContext, contextLoading, contextError, submissionLoading, submissionError, activeSubmission, explicitRoad, explicitVersion, explicitDraft, newSectionDraft])
  const invalidate = () => {attempt.current++;setGeometry(null);setGeometryError('');setGeometryLoading(false)}
  const read = async (roadId: string, versionId: string, signal?: AbortSignal) => {
    const currentAttempt = ++attempt.current, actorEpoch = epoch, selectedProject = projectId, selectedDraft = draftId, selectedRoad = roadReference, selectedVersion = versionReference
    const current = () => !signal?.aborted && attempt.current === currentAttempt && selection.current.projectId === selectedProject && selection.current.epoch === actorEpoch && selection.current.draftId === selectedDraft && selection.current.roadReference === selectedRoad && selection.current.versionReference === selectedVersion
    setGeometry(null);setGeometryError('');setGeometryLoading(true)
    try {
      const value = await alignmentService.readConfirmedGeometry(selectedProject, roadId, versionId, signal)
      if (!current()) return
      if (value.projectId !== selectedProject || value.routeVersionId !== versionId || value.roadSectionId !== roadId || selectedDraft && value.sourceDraftId !== selectedDraft) throw new Error('Sai reference')
      const currentRef = activeContext?.roadSections.find(section => section.roadSectionId === roadId && section.currentVersionId === versionId)
      if (currentRef && value.isCurrent !== true) throw new Error('Reference hiện hành trả geometry không hiện hành; dữ liệu không nhất quán.')
      setGeometry(value)
    } catch (e) {if (current()) setGeometryError((e as Error).message.includes('không nhất quán') ? (e as Error).message : 'Không thể tải hình học đúng tuyến và phiên bản đã chọn.')}
    finally {if (current()) setGeometryLoading(false)}
  }
  useEffect(() => {
    if ((contextLoading || loading) && !historicalLayout || !activeContext && !explicitGeometry) { invalidate(); return }
    if (!!explicitRoad !== !!explicitVersion) { invalidate(); setGeometryError('Cần đủ cặp tuyến và phiên bản; không tự chọn thay reference thiếu.'); return }
    if (!projectId || !roadReference || !versionReference) { invalidate(); return }
    const controller = new AbortController()
    void read(roadReference, versionReference, controller.signal)
    return () => { attempt.current++; controller.abort() }
  }, [projectId, epoch, draftId, roadReference, versionReference, reload, activeContext, contextLoading, loading])
  const openDraft = (id: string) => {
    invalidate()
    const next = new URLSearchParams(params)
    next.delete('newDraftSectionId');next.delete('newDraftVersionId')
    if (id) next.set('draftId', id); else next.delete('draftId')
    next.delete('roadSectionId'); next.delete('routeVersionId'); next.delete('segmentSetId'); next.delete('layoutId'); next.delete('publicationId'); setParams(next)
  }
  const openGeometry = (roadId: string, versionId: string) => {
    const next = new URLSearchParams(params)
    if (roadId !== roadReference || versionId !== versionReference) { next.delete('segmentSetId'); next.delete('layoutId'); next.delete('publicationId') }
    next.delete('newDraftSectionId');next.delete('newDraftVersionId')
    next.delete('draftId')
    if (activeSubmission?.status === 'CONFIRMED' && activeSubmission.roadSectionId === roadId && activeSubmission.confirmedRouteVersionId === versionId) next.set('draftId', activeSubmission.draftId)
    next.set('roadSectionId', roadId); next.set('routeVersionId', versionId); setParams(next)
  }
  const openConfirmed = (id: string, geometry: RoadGeometryVersionView) => {
    const next = new URLSearchParams(params)
    next.delete('newDraftSectionId');next.delete('newDraftVersionId')
    if (id !== draftId || geometry.roadSectionId !== roadReference || geometry.routeVersionId !== versionReference) { next.delete('segmentSetId'); next.delete('layoutId'); next.delete('publicationId') }
    next.set('draftId', id); next.set('roadSectionId', geometry.roadSectionId!); next.set('routeVersionId', geometry.routeVersionId)
    setParams(next)
  }
  const newDraftAllowed=useAuthStore(s=>s.user?.role)===RoleCode.PROJECT_MANAGER && activeContext?.accessRole==='PM' && activeContext.status!=='CLOSED' && !contextLoading && !contextError && !submissionLoading && !submissionError && submissionScope===scope && (!activeSubmission || activeSubmission.status === 'CONFIRMED') && (!draftId || draft?.data.status === 'CONFIRMED' && draft.data.id === draftId)
  const newDraftTargetValid=!newSectionDraft || !!newDraftVersion && !!activeContext?.roadSections.some(r=>r.roadSectionId===newSectionDraft&&r.currentVersionId===newDraftVersion)
  const openNewSectionDraft=async(sectionId:string)=>{
    if(!newDraftAllowed||opening.current)return
    const auth=useAuthStore.getState(),selectedScope=scope,selectedRoad=roadReference,selectedVersion=versionReference
    const current=()=>entryScope.current===selectedScope&&useAuthStore.getState().authEpoch===auth.authEpoch&&useAuthStore.getState().user?.id===auth.user?.id&&selection.current.roadReference===selectedRoad&&selection.current.versionReference===selectedVersion
    opening.current=true;setNewDraftBusy(true);setNewDraftError('')
    try{
      const [fresh,lookup]=await Promise.all([alignmentService.readProjectContext(projectId),geometrySubmissionService.read(projectId, { fresh: true })])
      if(!current())return
      const section=fresh.roadSections.find(r=>r.roadSectionId===sectionId&&r.currentVersionId)
      if(fresh.projectId!==projectId||fresh.accessRole!=='PM'||fresh.status==='CLOSED'||lookup && lookup.status!=='CONFIRMED'||!section||sectionId!==selectedRoad||section.currentVersionId!==selectedVersion)throw new Error('Quyền, hồ sơ trình hoặc phiên bản tuyến đã thay đổi. Hãy đọc lại trước khi lập nháp.')
      invalidate();setContext(fresh);setContextScope(scope)
      const next=new URLSearchParams();next.set('newDraftSectionId',sectionId);next.set('newDraftVersionId',section.currentVersionId);setParams(next)
    }catch(e:any){if(current())setNewDraftError(e?.response?`Không kiểm tra được điều kiện lập nháp: HTTP ${e.response.status} ${e.response.data?.code||''}`:e.message)}
    finally{opening.current=false;if(entryScope.current===selectedScope)setNewDraftBusy(false)}
  }
  return {newSectionDraft,newDraftVersion,newDraftAllowed,newDraftTargetValid,newDraftBusy,newDraftError,openNewSectionDraft,submission:activeSubmission,submissionError,submissionLoading,submissionReady:submissionScope===scope, draftId,roadReference,versionReference,openDraft,openGeometry,openConfirmed,setReadiness,draft,readiness,draftLoading,draftError,profiles,profilesLoading,profileError,projects,loading,error,context:activeContext,currentRoutes,contextLoading,contextError,geometry,geometryLoading,geometryError,read,invalidate,retry:()=>setReload(value=>value+1)}
}
