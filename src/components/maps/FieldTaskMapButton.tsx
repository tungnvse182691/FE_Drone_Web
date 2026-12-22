import React, { lazy, Suspense, useState } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '../arc/button/button'
import { AppDialog } from '../ui/OverlayKit'
import { useAuthStore } from '../../store/authStore'
import type { FieldTaskDetail, FieldSubmission } from '../../api/services/fieldTaskReadService'
import type { FieldMapRepairScope } from '../../utils/fieldTaskMapData'
const LocationMap = lazy(() => import('./FieldTaskLocationMap'))
export interface FieldTaskMapProps { task: FieldTaskDetail; submission: FieldSubmission | null; repair?: FieldMapRepairScope }
export function FieldTaskMapButton(props: FieldTaskMapProps) {
  const epoch=useAuthStore(s=>s.authEpoch)
  const role=useAuthStore(s=>s.user?.role)
  const [opened,setOpened]=useState<string>()
  const scope=JSON.stringify([epoch,props.task.projectId,props.task.id,props.task.routeVersionId,props.task.segmentSetId,props.submission?.id,props.submission?.revision,props.repair])
  if (role !== 'PROJECT_MANAGER' && role !== 'SUPERVISOR') return null
  return <>
    <Button type="button" size="sm" variant="secondary" onClick={()=>setOpened(scope)}><MapPin size={16}/>Xem vị trí trên bản đồ</Button>
    {opened===scope && <AppDialog open title="Vị trí trên bản đồ" size="xl" onOpenChange={open=>{if(!open)setOpened(undefined)}}>
      <Suspense fallback={<p role="status">Đang mở bản đồ…</p>}><LocationMap key={scope} {...props}/></Suspense>
    </AppDialog>}
  </>
}
