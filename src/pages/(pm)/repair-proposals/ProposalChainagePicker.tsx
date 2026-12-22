import React, { lazy, Suspense, useState, useEffect } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useAuthStore } from '../../../store/authStore'

import type { ProposedLocation } from '../../../utils/taskLocationInstructions'
const MapPicker = lazy(() => import('./ProposalChainageMap'))
export interface ProposalChainagePickerProps {
  projectId: string; defectId: string; segmentSetId: string
  selectedDefectOnly?: boolean
  onPointConfirm?: (point: ProposedLocation) => void
  bounds?: { min: number; max: number }; disabled?: boolean
  onConfirm: (range: { fromMeters: string; toMeters: string }) => void
}
export function ProposalChainagePicker(props: ProposalChainagePickerProps) {
  const epoch = useAuthStore(s => s.authEpoch)
  const isPm = useAuthStore(s => s.user?.role === 'PROJECT_MANAGER')
  const scope = JSON.stringify([epoch, props.projectId, props.defectId, props.segmentSetId])
  const [openedScope, setOpenedScope] = useState<string>()
  useEffect(() => { setOpenedScope(undefined) }, [scope, props.disabled])
  if (!isPm) return null
  const open = openedScope === scope && !props.disabled
  return <>
    <Button type="button" variant="secondary" size="sm" disabled={props.disabled || !props.projectId || !props.defectId} onClick={() => setOpenedScope(scope)}>
      <MapPin size={16} /> {props.onPointConfirm ? 'Chọn vị trí cần đo trên bản đồ' : 'Chọn phạm vi trên bản đồ'}
    </Button>
    {open && <AppDialog open onOpenChange={() => setOpenedScope(undefined)} title={props.onPointConfirm ? 'Vị trí cần đo' : 'Chọn phạm vi trên tuyến'} size="xl" description={props.onPointConfirm ? 'Chọn một điểm trên tim tuyến; kiểm tra lý trình rồi xác nhận.' : 'Chọn điểm đầu và điểm cuối trên tim tuyến; kiểm tra lý trình rồi xác nhận.'}>
      <Suspense fallback={<p role="status">Đang mở bản đồ…</p>}>
        <MapPicker key={scope} {...props} onConfirm={range => {
          if (props.disabled || useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.role !== 'PROJECT_MANAGER') return
          props.onConfirm(range); setOpenedScope(undefined)
        }} onPointConfirm={props.onPointConfirm ? point => {
          if (props.disabled || useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.role !== 'PROJECT_MANAGER') return
          props.onPointConfirm?.(point); setOpenedScope(undefined)
        } : undefined} />
      </Suspense>
    </AppDialog>}
  </>
}
