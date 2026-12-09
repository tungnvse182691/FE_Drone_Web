import React, { lazy, Suspense, useState, useEffect } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { useAuthStore } from '../../../store/authStore'

const MapPicker = lazy(() => import('./ProposalChainageMap'))
export interface ProposalChainagePickerProps {
  projectId: string; defectId: string; segmentSetId: string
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
      <MapPin size={16} /> Chọn phạm vi trên bản đồ
    </Button>
    {open && <AppDialog open onOpenChange={() => setOpenedScope(undefined)} title="Chọn phạm vi trên tuyến" size="xl" description="Chọn điểm đầu và điểm cuối trên tim tuyến; kiểm tra lý trình hiệu chỉnh rồi xác nhận.">
      <Suspense fallback={<p role="status">Đang mở bản đồ…</p>}>
        <MapPicker key={scope} {...props} onConfirm={range => {
          if (props.disabled || useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.role !== 'PROJECT_MANAGER') return
          props.onConfirm(range); setOpenedScope(undefined)
        }} />
      </Suspense>
    </AppDialog>}
  </>
}
