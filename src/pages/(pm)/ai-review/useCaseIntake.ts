import { useQuery, useQueryClient } from '@tanstack/react-query'
import { warmOfficeQuery } from '../../../api/officeWarmup'
import { webQueryClient } from '../../../api/queryClient'
import { discardCaseReports } from '../../../api/queryClient'
import { useCaseReporterInfo } from './useCaseReporterInfo'
import { caseScopeService } from '../../../api/services/caseScopeService'
import { refreshCaseInbox } from '../../../api/services/caseReportQueries'
import type { TriageGeometryPins } from '../../../api/services/triageGeometryService'
import { readEligibleTriageProjects } from '../../../api/services/triageProjectEligibility'
import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { hasCitizenIntake } from '../../../utils/citizenIntake'
import { triageService, CaseListReadError, isCaseReadCanceled, type CaseProjectOption, type PendingTriage, type CaseTriageInput } from '../../../api/services/triageService'
import type { TriageCase } from './types'

export const CASE_STATUSES = ['UNASSIGNED','OPEN','AWAITING_EVIDENCE','CONCLUDED','LINKED']
const isCitizenInboxCase = (item: TriageCase) => hasCitizenIntake(item) || item.case_status === 'LINKED'
const caseProjectQuery = (actor: string) => ({
  queryKey: ['case-inbox-projects', actor] as const,
  queryFn: ({ signal }: { signal: AbortSignal }) => triageService.getTriageProjects(signal),
})

function caseListQuery(actor: string, projectFilter: string, statusFilter: string, projects?: CaseProjectOption[]) {
  const projectIds = projects?.map(project => project.id).sort()
  const listKey = ['case-inbox', actor, projectFilter, statusFilter, projectIds] as const
  return {
    queryKey: listKey,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      if (statusFilter !== 'ALL' && !CASE_STATUSES.includes(statusFilter)) throw new Error('Bộ lọc trạng thái không hợp lệ.')
      if (!projects) throw new Error('Chưa đọc được danh mục dự án.')
      try {
        const items = await triageService.getCases({ projectId: projectFilter, status: statusFilter }, signal, projects, false)
        return { items, projects, partial: false }
      } catch (error) {
        if (!(error instanceof CaseListReadError)) throw error
        signal.throwIfAborted()
        const denied = error.failures.some(({ cause }) => [401, 403, 404].includes(cause?.response?.status))
        if (!denied && webQueryClient.getQueryData(listKey)) throw error
        return { items: error.items, projects, partial: true }
      }
    },
  }
}

export async function warmCaseInbox(signal: AbortSignal) {
  const { authEpoch, user } = useAuthStore.getState()
  const actor = `${authEpoch}:${user?.id}:${user?.role}`
  const projects = await warmOfficeQuery(caseProjectQuery(actor), signal)
  const list = await warmOfficeQuery(caseListQuery(actor, 'ALL', 'ALL', projects), signal)
  if (list.partial) throw new Error('Danh sách hồ sơ chưa đầy đủ.')
}
export function caseIntakeError(error: any): string {
  if (!error?.response) return error?.message || 'Không thể đọc hồ sơ.'
  const {status,data,headers} = error.response
  console.warn('[Case intake]', {status, code: data?.code, correlationId: data?.correlationId || headers?.['x-correlation-id']})
  if (status === 401) return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
  if (status === 403) return 'Bạn không có quyền thực hiện thao tác này trên hồ sơ.'
  if (status === 404) return 'Không tìm thấy hồ sơ.'
  if (status === 409 || status === 412) return 'Thông tin hồ sơ đã thay đổi. Vui lòng đọc lại để đối chiếu.'
  if (status === 400 || status === 422) return 'Thông tin yêu cầu chưa hợp lệ. Vui lòng kiểm tra lại.'
  return 'Không thể xử lý yêu cầu về hồ sơ. Vui lòng thử lại.'
}
export function useCaseIntake(defaultProjectFilter = 'UNASSIGNED') {
  const [params,setParams] = useSearchParams(), auth = useAuthStore()
  const location = useLocation(), navigate = useNavigate()
  const isSupervisor = auth.user?.role === RoleCode.SUPERVISOR
  const isProjectManager = auth.user?.role === RoleCode.PROJECT_MANAGER
  const pendingCommand = (id: string) => isSupervisor ? triageService.pendingTriage(id) : isProjectManager ? caseScopeService.pending(id) : null
  const actorScope = `${auth.authEpoch}:${auth.user?.id}:${auth.user?.role}`
  const projectFilter = params.get('projectId') || (isSupervisor ? defaultProjectFilter : 'ALL'), statusFilter = params.get('status') || 'ALL', caseId = params.get('caseId') || ''
  const listPrefix = ['case-inbox', actorScope] as const
  const detailScope = `${actorScope}:${caseId}`
  const queryClient = useQueryClient()
  const selection = useRef(detailScope); selection.current = detailScope
  const loadedScope = useRef('')
  const confirmedCase = useRef<{ scope: string; value: TriageCase } | null>(null)
  const detailRead = useRef<AbortController | null>(null)
  const [detailReload,setDetailReload] = useState(0)
  const catalog = useQuery({
    ...caseProjectQuery(actorScope),
    enabled: isSupervisor || isProjectManager,
  })
  const options = caseListQuery(actorScope, projectFilter, statusFilter, catalog.data)
  const listKey = options.queryKey
  const list = useQuery({
    ...options,
    enabled: !!catalog.data,
  })
  const listLoading = catalog.isLoading || list.isLoading
  const listError = catalog.isError || list.data?.partial || list.isError ? 'Không thể tải đầy đủ danh sách hồ sơ. Vui lòng thử lại.' : ''
  const [snapshot,setSnapshot] = useState<{scope:string;value:TriageCase} | null>(null), [detailLoading,setDetailLoading] = useState(false), [detailError,setDetailError] = useState('')
  const [triageOpen,setTriageOpen] = useState(false), [projectId,setProjectId] = useState(''), [baseVersion,setBaseVersion] = useState('')
  const [held,setHeld] = useState<PendingTriage | null>(null), [busy,setBusy] = useState(false), [commandError,setCommandError] = useState(''), [message,setMessage] = useState('')
  const [reviewed,setReviewed] = useState<TriageCase | null>(null), [comparison,setComparison] = useState('')
  const [targetProjects, setTargetProjects] = useState<{scope: string; items: CaseProjectOption[]} | null>(null)
  const [targetLoading, setTargetLoading] = useState(false), [targetError, setTargetError] = useState(''), [targetReload, setTargetReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setTargetProjects(null); setTargetError(''); setTargetLoading(triageOpen)
    if (triageOpen && isSupervisor) readEligibleTriageProjects(controller.signal).then(items => { if (!controller.signal.aborted) setTargetProjects({scope: detailScope, items}) })
      .catch(error => { if (!controller.signal.aborted) setTargetError(caseIntakeError(error)) })
      .finally(() => { if (!controller.signal.aborted) setTargetLoading(false) })
    return () => controller.abort()
  }, [triageOpen, detailScope, targetReload, isSupervisor])
  const eligibleProjects = isProjectManager ? list.data?.projects.filter(p => p.id === snapshot?.value.project_id && snapshot.scope === detailScope) ?? [] : targetProjects?.scope === detailScope ? targetProjects.items : []
  const running = useRef(false)
  const requestedTriage = useRef('')
  useEffect(()=>{
    const controller = new AbortController()
    detailRead.current = controller
    const changedScope = loadedScope.current !== detailScope
    if (changedScope) {
      loadedScope.current = detailScope
      setSnapshot(null);setTriageOpen(false);setHeld(null);setBusy(false);running.current=false;setProjectId('');setBaseVersion('');setCommandError('');setMessage('');setReviewed(null);setComparison('')
    }
    setDetailError('');setDetailLoading(!!caseId)
    if(!caseId)return()=>controller.abort()
    if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(caseId)){setDetailError('Case ID không hợp lệ; không dùng mã hiển thị thay ID.');setDetailLoading(false);return()=>controller.abort()}
    ;(async()=>{
      const confirmed = confirmedCase.current
      confirmedCase.current = null
      const value = confirmed?.scope === detailScope ? confirmed.value : await triageService.getCaseById(caseId,controller.signal)
      if(!value || controller.signal.aborted)return
      if (isProjectManager && !isCitizenInboxCase(value)) throw new Error('Hồ sơ này không có phản ánh người dân đang liên kết.')
      setSnapshot({scope:detailScope,value})
      if (changedScope || !triageOpen) setBaseVersion(value.etag || value.version || '')
      if (value.case_status === 'LINKED') return
      const pending=pendingCommand(caseId)
      if(pending){setHeld(pending);setProjectId(pending.body.projectId);setBaseVersion(pending.version)}
      if(requestedTriage.current === caseId && (pending || isSupervisor && value.case_status === 'UNASSIGNED' && !value.project_id || isProjectManager && !!value.project_id && ['OPEN','AWAITING_EVIDENCE'].includes(value.case_status || ''))) {setTriageOpen(true);requestedTriage.current=''}
    })().catch(e => {
      if (controller.signal.aborted || isCaseReadCanceled(e)) return
      if ([401, 403, 404].includes(e?.response?.status)) {
        setSnapshot(null)
        discardCaseReports(queryClient, auth.authEpoch, caseId, e)
      }
      setDetailError(caseIntakeError(e))
    }).finally(() => { if (!controller.signal.aborted) setDetailLoading(false) })
    return()=>controller.abort()
  },[detailScope,detailReload])
  const selected = snapshot?.scope === detailScope ? snapshot.value : null
  const projects = catalog.data ?? []
  const items = useCaseReporterInfo(auth.authEpoch, list.data?.items, list.dataUpdatedAt)
  const cases = useMemo(() => {
    if (!items || !catalog.data) return []
    if (!isProjectManager) return items
    return items.filter(isCitizenInboxCase).map(item => item.case_status === 'LINKED' ? item : ({
      ...item,
      source: 'CITIZEN' as const,
      source_label: 'Phản ánh từ người dân',
    }))
  }, [items, isProjectManager, catalog.data])
  const canTriage = !detailLoading && !detailError && (isSupervisor && selected?.case_status === 'UNASSIGNED' && !selected.project_id || isProjectManager && !!selected?.project_id && ['OPEN','AWAITING_EVIDENCE'].includes(selected.case_status || ''))
  const openCase = (id: string, triage = false, clearReport = id !== caseId) => {
    requestedTriage.current = triage ? id : ''
    const next = new URLSearchParams(params)
    if (id) next.set('caseId', id)
    else next.delete('caseId')
    if (clearReport) {
      next.delete('reportId')
      next.delete('decisionId')
      next.delete('evidenceId')
    }
    if (next.toString() === params.toString()) return
    if (!id && location.state?.caseInboxOrigin) {
      void navigate(-1)
      return
    }
    const { caseInboxOrigin, caseInboxScroll, ...listState } = location.state ?? {}
    setParams(next, {
      replace: !!caseId,
      state: !id ? listState : caseId ? location.state : { ...listState, caseInboxOrigin: true, caseInboxScroll: window.scrollY },
    })
  }
  const openLinkedMaster = (master: TriageCase) => {
    confirmedCase.current = { scope: `${actorScope}:${master.id}`, value: master }
    openCase(master.id, false, true)
    if (caseId === master.id) setDetailReload(n => n + 1)
  }
  const retry = () => {
    if (catalog.isError) void catalog.refetch()
    void queryClient.invalidateQueries({ queryKey: listPrefix })
  }
  const patchReadback = (value: TriageCase) => {
    detailRead.current?.abort()
    setDetailLoading(false)
    setDetailError('')
    setSnapshot({ scope: detailScope, value })
    void refreshCaseInbox(queryClient, listPrefix, () => {
      for (const [key, cached] of queryClient.getQueriesData<NonNullable<typeof list.data>>({ queryKey: listPrefix })) {
        if (!cached?.items.some(item => item.id === value.id)) continue
        const project = key[2], status = key[3]
        const fits = (project === 'ALL' || (project === 'UNASSIGNED' ? !value.project_id : project === value.project_id)) &&
          (status === 'ALL' || status === value.case_status)
        const items = fits
          ? cached.items.map(item => item.id === value.id ? { ...item, ...value, project_name: cached.projects.find(p => p.id === value.project_id)?.name ?? value.project_name } : item)
          : cached.items.filter(item => item.id !== value.id)
        queryClient.setQueryData(key, { ...cached, items }, { updatedAt: queryClient.getQueryState(key)?.dataUpdatedAt })
      }
    })
  }
  const filter=(key:'projectId'|'status',value:string)=>{const next=new URLSearchParams(params);next.set(key,value);next.delete('caseId');setParams(next)}
  const openTriage=()=>{if(!canTriage && !held)return;setProjectId(held?.body.projectId || (isProjectManager ? selected?.project_id : '') || '');setBaseVersion(held?.version || selected?.etag || selected?.version || '');setCommandError('');setTriageOpen(true)}
  const execute=async(method?:CaseTriageInput['verificationMethod'],reason?:string,retry=false,geometryPins?: TriageGeometryPins,grounds?:{reportId:string;evidenceId?:string;roadSectionId?:string;routingEvaluationVersion?:string})=>{
    if(running.current || !isSupervisor && !isProjectManager || !selected || !retry && !canTriage)return
    const scope=detailScope,current=()=>selection.current===scope && useAuthStore.getState().authEpoch===auth.authEpoch
    running.current=true;setBusy(true);setCommandError('')
    try{
      const old=pendingCommand(caseId)
      if(retry && !old)throw new Error('Không có lệnh triage đang chờ.')
      const input:CaseTriageInput=retry ? {...old!.body,version:old!.version} : {projectId:isProjectManager ? selected.project_id : projectId,verificationMethod:method,reason,version:baseVersion,...geometryPins,...(isSupervisor?grounds:undefined)}
      if(!retry && isSupervisor && (targetLoading || targetError || !eligibleProjects.some(p=>p.id===projectId)))throw new Error('Chọn dự án từ danh sách server hiện tại.')
      const value=await (isProjectManager ? caseScopeService.request(caseId,input) : triageService.triageCase(caseId,input))
      if(!current())return
      patchReadback(value);setBaseVersion(value.etag || value.version || '');setHeld(null);setTriageOpen(false);setMessage(isProjectManager ? 'Đã cập nhật phương thức/phạm vi Case. Đọc lại nguồn trước khi ghi nhận khiếm khuyết.' : 'Đã điều phối hồ sơ vào dự án.')
    }catch(e){if(current()){setCommandError(caseIntakeError(e));try{setHeld(pendingCommand(caseId))}catch{setCommandError('Không đọc được journal triage; chưa gửi lệnh mới.')}}}
    finally{if(current()){running.current=false;setBusy(false)}}
  }
  const review=async()=>{
    if(running.current)return
    const scope=detailScope;setBusy(true);running.current=true
    try{const fresh=await triageService.getCaseById(caseId);if(selection.current!==scope)return;if(!fresh)throw new Error('Chưa đọc được hồ sơ đối chiếu.');setReviewed(fresh);setComparison(fresh.case_status === 'UNASSIGNED' && !fresh.project_id ? 'Đã đọc lại hồ sơ chưa phân công. Kiểm tra nội dung trước khi tiếp tục; các lựa chọn của bạn được giữ nguyên.' : 'Hồ sơ đã được cập nhật hoặc phân công. Kiểm tra lại nội dung; các lựa chọn của bạn được giữ nguyên.')}
    catch(e){if(selection.current===scope)setCommandError(caseIntakeError(e))}finally{if(selection.current===scope){setBusy(false);running.current=false}}
  }
  const acceptReviewed=()=>{if(!reviewed || busy)return;if(isProjectManager){if(reviewed.project_id!==held?.body.projectId || !['OPEN','AWAITING_EVIDENCE'].includes(reviewed.case_status || ''))return;caseScopeService.revise(caseId)}else triageService.reviseTriage(caseId);setHeld(null);setSnapshot({scope:detailScope,value:reviewed});setBaseVersion(reviewed.etag || reviewed.version || '');setReviewed(null);setCommandError('');setComparison('Đã dùng hồ sơ vừa đọc. Kiểm tra lựa chọn và tự xác nhận điều phối khi phù hợp.')}
  const applyReadback = (value: TriageCase) => {
    if (selection.current !== detailScope || value.id !== caseId || snapshot?.scope !== detailScope || value.project_id !== snapshot.value.project_id) return
    patchReadback(value)
  }
  const setCases: Dispatch<SetStateAction<TriageCase[]>> = update => queryClient.setQueryData<NonNullable<typeof list.data>>(listKey,
    old => old && { ...old, items: typeof update === 'function' ? update(old.items) : update },
    { updatedAt: queryClient.getQueryState(listKey)?.dataUpdatedAt })
  return {eligibleProjects,targetLoading: isSupervisor && (targetLoading || triageOpen && !targetError && targetProjects?.scope !== detailScope),targetError,retryTargets:()=>setTargetReload(n=>n+1),applyReadback,setCases,caseId,selected,cases,projects,isSupervisor,isProjectManager,projectFilter,statusFilter,listLoading,listError,detailLoading,detailError,triageOpen,projectId,setProjectId,held,busy,commandError,message,comparison,reviewed,canTriage,openCase,openLinkedMaster,filter,openTriage,closeTriage:()=>{if(!busy)setTriageOpen(false)},execute,review,acceptReviewed,retryDetail:()=>setDetailReload(n=>n+1),retry}
}
