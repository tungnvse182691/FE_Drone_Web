import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../../store/authStore'
import { readRepairLocation, type RepairLocationPins } from '../../../api/services/repairLocationInstructions'
import { serializeTaskLocation } from '../../../utils/taskLocationInstructions'

export function RepairLocationPanel({projectId,itemId,obligationId,pins,human='',observed,label='Phạm vi sửa chữa được giao'}:{projectId:string;itemId:string;obligationId:string;pins:RepairLocationPins;human?:string;observed?:number|null;label?:string}) {
  const epoch = useAuthStore(s=>s.authEpoch)
  const result = useQuery({queryKey:['repair-task-location',epoch,projectId,itemId,obligationId,pins],queryFn:()=>readRepairLocation(projectId,itemId,obligationId,pins),retry:false,staleTime:0})
  const location = result.data?.location
  let error = ''
  try { if(result.data) serializeTaskLocation(location ?? null,human) } catch(e) {error=(e as Error).message.includes('1000') ? 'Chỉ dẫn quá dài, vui lòng rút gọn nội dung' : (e as Error).message}
  return <section className="space-y-1 rounded-lg border border-[var(--border)] p-3 text-xs">
    <h6 className="font-semibold">{label}</h6>
    {result.isPending && <p role="status">Đang đọc phạm vi…</p>}
    {result.isError && <p role="alert">Không đối chiếu được phạm vi chính thức. Hãy đọc lại nguồn giao việc.</p>}
    {location && <><p>Phạm vi dọc {location.fromMeters} – {location.toMeters} m · Độ lệch ngang {location.offsetFromMeters} – {location.offsetToMeters} m</p></>}
    {!location && result.data?.issue && <p role="alert">{result.data.issue}</p>}
    {typeof observed==='number' && Number.isFinite(observed) && <p>Khoảng cách quan sát từ đầu tuyến: {observed} m.</p>}
    {error && <p role="alert">{error}</p>}
  </section>
}
