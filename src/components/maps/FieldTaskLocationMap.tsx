import React, { useEffect, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { droneSourceGps, defectSourcesService } from '../../api/services/defectSourcesService'
import { readTaskMapGeometry, proposedOffsetPoint } from '../../api/services/fieldTaskMapService'
import { fieldMapPhotos, proposedMapOffsets, validMapPoint } from '../../utils/fieldTaskMapData'
import { RouteMap, type RouteGpsMarker } from './TaskRouteMap'
import type { FieldTaskMapProps } from './FieldTaskMapButton'
import { EvidencePhoto } from '../../pages/(sup)/evidence-closeout/EvidencePhoto'
import { fieldPhotoGps, fieldTime } from '../../pages/(pm)/field-tasks/FieldSubmissionBlock'
const emptyCoords: [number,number][]=[]
const emptySegments: Awaited<ReturnType<typeof readTaskMapGeometry>>['segments']=[]
const kinds={BEFORE:{label:'Ảnh trước sửa chữa',color:'#9333ea'},AFTER:{label:'Ảnh sau sửa chữa',color:'#16a34a'},MEASUREMENT:{label:'Ảnh đo đạc',color:'#ea580c'}}
export default function FieldTaskLocationMap({task,submission,repair}:FieldTaskMapProps) {
  const epoch=useAuthStore(s=>s.authEpoch)
  const geometry=useQuery({queryKey:['field-task-map-geometry',epoch,task.projectId,task.id,task.routeVersionId,task.segmentSetId],queryFn:({signal})=>readTaskMapGeometry(task,signal),retry:false,refetchOnWindowFocus:false})
  const sources=useInfiniteQuery({
    queryKey:['defect-sources',epoch,task.projectId,task.defectId],
    queryFn:({signal,pageParam})=>defectSourcesService.page(task.projectId,task.defectId,pageParam,signal),
    initialPageParam:undefined as string|undefined,
    getNextPageParam:(last,_pages,_param,prior)=>last.nextCursor&&!prior.includes(last.nextCursor)?last.nextCursor:undefined,
    enabled:!!task.defectId,staleTime:30_000,retry:false,refetchOnWindowFocus:false,
  })
  const gps=droneSourceGps(sources.data?.pages.flatMap(page=>page.items) ?? [])
  useEffect(()=>{if(!gps&&sources.hasNextPage&&!sources.isFetching&&!sources.isError)void sources.fetchNextPage()},[gps,sources.hasNextPage,sources.isFetching,sources.isError,sources.fetchNextPage])
  const [navigation,setNavigation]=useState<{points:[number,number][]}>()
  const photos=useMemo(()=>fieldMapPhotos(task,submission,repair),[task,submission,repair])
  const [selected,setSelected]=useState<string>()
  const photo=photos.find(p=>p.fileId===selected)
  const markers=useMemo(()=>{
    const result:RouteGpsMarker[]=[]
    if (gps) {const [lat,lng]=gps.split(',').map(Number);if(validMapPoint([lng,lat]))result.push({point:[lng,lat],label:'Khiếm khuyết',defect:true,color:'#dc2626'})}
    for (const [i,p] of photos.entries()) {
      const kind=kinds[p.purpose as keyof typeof kinds]
      result.push({point:[p.coordinates!.longitude,p.coordinates!.latitude],label:kind.label+' '+(i+1),color:kind.color,active:selected===p.fileId,onClick:()=>{setSelected(p.fileId);setNavigation({points:[[p.coordinates!.longitude,p.coordinates!.latitude]]})}})
    }
    if (geometry.data) for (const [i,offset] of proposedMapOffsets(task,repair?.itemId).entries()) {
      const point=proposedOffsetPoint(geometry.data.geometry,offset)
      if(point)result.push({point,label:'PM đề xuất'+(i?' · Cuối':''),color:'#2563eb'})
    }
    return result
  },[gps,photos,geometry.data,task,repair?.itemId,selected])
  const coords=geometry.data?.coords ?? emptyCoords
  const segments=geometry.data?.segments ?? emptySegments
  return <div className="space-y-3 text-sm text-[var(--foreground)]">
    {geometry.data?.name && <p className="font-semibold">{geometry.data.name}</p>}
    <p>GPS khiếm khuyết · <span className="font-mono">{gps ?? 'Chưa xác định'}</span></p>
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs">{[{label:'Khiếm khuyết',color:'#dc2626'},...Object.values(kinds),{label:'PM đề xuất',color:'#2563eb'}].map(k=>{const points=markers.filter(m=>m.color===k.color).map(m=>m.point);return <button key={k.label} type="button" disabled={!points.length} onClick={()=>setNavigation({points})} className="inline-flex items-center gap-1.5 enabled:hover:underline disabled:opacity-40 disabled:cursor-not-allowed"><span aria-hidden="true" className="size-2.5 rounded-full" style={{backgroundColor:k.color}}/>{k.label}</button>})}</div>
    {geometry.isPending && <p role="status">Đang đọc tuyến đã ghim…</p>}
    {geometry.isError && <p role="alert">Không đọc được hình học tuyến của nhiệm vụ. <button type="button" className="underline" onClick={()=>void geometry.refetch()}>Thử lại</button></p>}
    {!!geometry.data?.warnings.length && <p role="alert">{geometry.data.warnings.join(' ')} <button type="button" className="underline" onClick={()=>void geometry.refetch()}>Thử lại</button></p>}
    {sources.isError && <p role="alert">Không đọc được GPS ảnh nguồn. <button type="button" className="underline" onClick={()=>void sources.refetch()}>Thử lại</button></p>}
    {(coords.length>0 || markers.length>0) && <RouteMap readOnly singlePoint={false} coords={coords} segments={segments} markers={markers} navigation={navigation} sourcesReady={!geometry.isPending&&!sources.isFetching&&(!!gps||!sources.hasNextPage||sources.isError)} reference={null} start={null} end={null} onPick={()=>{}}/>}
    {!geometry.isPending&&!sources.isLoading&&!coords.length&&!markers.length && <p>Chưa có tọa độ vị trí hoặc GPS ảnh hợp lệ.</p>}
    {photo && <div className="rounded-xl border border-[var(--border)] p-3 space-y-2">
      <p className="font-semibold">{kinds[photo.purpose as keyof typeof kinds].label}</p>
      <div className="h-64 sm:h-80"><EvidencePhoto key={photo.fileId} projectId={task.projectId} photo={photo} alt="Minh chứng tại vị trí đã chọn" fit="contain" zoomable={false}/></div>
      <p>{fieldPhotoGps(photo.coordinates)}</p>{photo.capturedAt&&<p>Chụp lúc {fieldTime(photo.capturedAt)}</p>}
    </div>}
  </div>
}
