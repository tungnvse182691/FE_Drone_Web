import React, { useEffect, useState } from 'react'
import { triageGeometryService, type TriageRouteReference, type TriageGeometryPins, type TriagePublishedSet } from '../../../api/services/triageGeometryService'
import { useAuthStore } from '../../../store/authStore'
export interface InitialGeometrySource {
  roadSectionId?: string | null
  routeVersionId?: string | null
  segmentSetId?: string | null
}
export function TriageGeometryScope({projectId, caseId, initialSource, disabled, onChange, onRoad, forField = false}: {forField?: boolean; projectId: string; caseId: string; initialSource?: InitialGeometrySource | null; disabled?: boolean; onChange: (requiresScope: boolean, pins?: TriageGeometryPins, changedByUser?: boolean) => void; onRoad?: (roadSectionId: string) => void}) {
  const epoch = useAuthStore(s => s.authEpoch), scope = `${epoch}:${caseId}:${projectId}`
  const [choice, setChoice] = useState({scope:'', roadId:'', setId:'', enabled:false, userTouched:false})
  const current = choice.scope === scope ? choice : {scope, roadId:'', setId:'', enabled:false, userTouched:false}
  const [routes, setRoutes] = useState<{scope:string; rows:TriageRouteReference[]} | null>(null)
  const [sets, setSets] = useState<{scope:string; rows:TriagePublishedSet[]} | null>(null)
  const [state, setState] = useState<{scope:string; text:string; error:boolean; pins?: TriageGeometryPins}>({scope:'',text:'',error:false})
  const road = routes?.scope === scope ? routes.rows.find(r => r.roadSectionId === current.roadId) : undefined
  const selection = `${scope}:${current.roadId}:${current.setId}`
  const chooseScope = 'Chọn tuyến và bộ phân đoạn đã công bố'
  const readError = (error: any, source: string) => error?.response?.status === 403 ? `Bạn không có quyền đọc ${source}.` : `Không đọc được ${source}.`
  useEffect(() => { onChange(forField); setRoutes(null); setSets(null); setState({scope:selection,text:'Đang đọc tuyến hiện hành…',error:false})
    const controller = new AbortController()
    if (projectId) triageGeometryService.routes(projectId,controller.signal).then(rows=>{
      if(!controller.signal.aborted){
        setRoutes({scope,rows})
        const matchedRoad = initialSource
          ? rows.find(r => (initialSource.roadSectionId && r.roadSectionId === initialSource.roadSectionId) || (initialSource.routeVersionId && r.currentVersionId === initialSource.routeVersionId))
          : undefined
        if (matchedRoad) {
          setChoice(old => old.scope === scope && old.userTouched ? old : { scope, roadId: matchedRoad.roadSectionId, setId: '', enabled: true, userTouched: false })
        }
        setState({scope:selection,text:rows.length?(forField?'Chọn tuyến và bộ phân đoạn đã công bố.':chooseScope):forField?'Chưa có tuyến hiện hành.':'Chưa có tuyến hiện hành để xác định phạm vi khiếm khuyết.',error:false})
      }
    }).catch(e=>{if(!controller.signal.aborted)setState({scope:selection,text:forField?e.message:readError(e,'tuyến hiện hành'),error:true})})
    return()=>controller.abort()
  },[scope])
  useEffect(()=>{setSets(null);if(!road)return
    const controller=new AbortController();setState({scope:selection,text:forField?'Đang tải bộ phân đoạn đã công bố…':'Đang đọc bộ phân đoạn đã công bố…',error:false})
    triageGeometryService.sets(projectId,road,controller.signal).then(rows=>{
      if(!controller.signal.aborted){
        setSets({scope:`${scope}:${road.roadSectionId}`,rows})
        if (initialSource?.segmentSetId && rows.some(s => s.id === initialSource.segmentSetId)) {
          setChoice(old => old.scope === scope && old.userTouched ? old : { ...old, scope, roadId: road.roadSectionId, setId: initialSource.segmentSetId!, enabled: true })
        }
        setState({scope:selection,text:rows.length?(forField?'Chọn bộ đang công bố.':chooseScope):forField?'Tuyến chưa có bộ phân đoạn đã công bố.':'Tuyến chưa có bộ phân đoạn đã công bố để xác định phạm vi khiếm khuyết.',error:false})
      }
    }).catch(e=>{if(!controller.signal.aborted)setState({scope:selection,text:forField?e.message:readError(e,'bộ phân đoạn đã công bố'),error:true})})
    return()=>controller.abort()
  },[scope,current.roadId,road?.currentVersionId])
  useEffect(()=>{if(!road||!current.setId)return
    const controller=new AbortController();setState({scope:selection,text:forField?'Đang kiểm tra phạm vi đã chọn…':'Đang kiểm tra phạm vi đã chọn…',error:false})
    triageGeometryService.package(projectId,road,current.setId,controller.signal).then(p=>{if(!controller.signal.aborted)setState({scope:selection,text:forField?'Phạm vi đã chọn hợp lệ.':'Phạm vi đã chọn hợp lệ.',error:false,pins:{routeVersionId:p.routeVersionId,segmentSetId:p.segmentSetId,geometryVersion:p.geometryVersion}})}).catch(e=>{if(!controller.signal.aborted)setState({scope:selection,text:forField?`Không đọc được geometry-package: HTTP ${e?.response?.status || ''} ${e?.response?.data?.code || e.message}`:e?.response?readError(e,'thông tin xác thực phạm vi'): 'Dữ liệu tuyến hoặc bộ phân đoạn chưa đủ để xác thực phạm vi.',error:true})})
    return()=>controller.abort()
  },[selection,road?.currentVersionId])
  useEffect(() => { onChange(forField || current.enabled, (forField || current.enabled) && state.scope === selection ? state.pins : undefined) }, [scope, current.enabled, selection, state])
  useEffect(() => { onRoad?.(current.roadId) }, [scope, current.roadId])
  return <div className="space-y-2 min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5">
    {forField ? <p className="font-medium">Phạm vi đo đạc</p> : <label className="flex gap-2 items-center text-[var(--foreground)] cursor-pointer"><input type="checkbox" checked={current.enabled} disabled={disabled||!projectId} onChange={e=>{setChoice({...current,enabled:e.target.checked,userTouched:true});onChange(e.target.checked, e.target.checked && state.scope === selection ? state.pins : undefined)}} />Gắn phạm vi để đi tiếp ghi nhận khiếm khuyết</label>}
    <select aria-label="Tuyến hiện hành điều phối" value={current.roadId} disabled={disabled||!projectId||routes?.scope!==scope} onChange={e=>{onChange(forField || current.enabled, undefined, true);setChoice({...current,roadId:e.target.value,setId:'',userTouched:true})}} className="rg-field w-full min-w-0"><option value="">Chọn tuyến hiện hành</option>{routes?.scope===scope&&routes.rows.map(r=><option key={r.roadSectionId} value={r.roadSectionId}>{r.name?.trim() || 'Chưa có thông tin tên'}</option>)}</select>
    <select aria-label="Bộ phân đoạn công bố điều phối" value={current.setId} disabled={disabled||!road||sets?.scope!==`${scope}:${current.roadId}`} onChange={e=>{onChange(forField || current.enabled, undefined, true);setChoice({...current,setId:e.target.value,userTouched:true})}} className="rg-field w-full min-w-0"><option value="">Chọn bộ phân đoạn đã công bố</option>{sets?.scope===`${scope}:${current.roadId}`&&sets.rows.map((s,index)=><option key={s.id} value={s.id}>{forField ? `Bộ phân đoạn đã công bố ${index + 1}` : `Đã công bố · Chưa có thông tin tên${sets.rows.length > 1 ? ` · Mục ${index + 1}` : ''}`}</option>)}</select>
    <p role={state.error?'alert':'status'} className="break-words text-[var(--text-secondary)]">{state.scope===selection?state.text:'Chưa đọc phạm vi đang chọn.'}</p>
  </div>
}
