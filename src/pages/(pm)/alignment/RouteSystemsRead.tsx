import React, {useEffect,useState} from 'react'
import {alignmentService,type RouteSystemView} from '../../../api/services/alignmentService'
import {useAuthStore} from '../../../store/authStore'

export function RouteSystemsRead({projectId}:{projectId:string}) {
  const epoch=useAuthStore(state=>state.authEpoch),scope=`${epoch}:${projectId}`
  const [read,setRead]=useState<{scope:string;items:RouteSystemView[];error:string}|null>(null),[reload,setReload]=useState(0)
  useEffect(()=>{
    let active=true;setRead(null)
    if(!projectId)return()=>{active=false}
    alignmentService.fetchRouteSystems(projectId).then(items=>{if(active)setRead({scope,items,error:''})}).catch(()=>{if(active)setRead({scope,items:[],error:'Không tải được danh sách hệ tuyến. Vui lòng thử lại.'})})
    return()=>{active=false}
  },[scope,reload])
  const current=read?.scope===scope?read:null
  if (!projectId || (current && !current.error && !current.items.length)) return null
  return <div aria-label="Hệ tuyến dự án" className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
    <span className="font-semibold text-slate-800">Hệ tuyến:</span>
    {!current&&<span role="status">Đang tải hệ tuyến…</span>}
    {current?.error&&<><span role="alert" className="text-rose-700">{current.error}</span><button type="button" onClick={()=>setReload(n=>n+1)} className="underline">Thử tải lại hệ tuyến</button></>}
    {current&&!current.error&&current.items.map(item=><span key={item.id} className="rounded border border-slate-200 bg-slate-50 px-2 py-1">{[item.code,item.name].filter(Boolean).join(' — ')||'Chưa có mã hoặc tên hệ tuyến'}</span>)}
  </div>
}
