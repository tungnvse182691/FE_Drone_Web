import { parseTaskLocation, locationDifference } from '../../../utils/taskLocationInstructions'
import type { FieldTaskDetail, FieldSubmission } from '../../../api/services/fieldTaskReadService'

export function TaskLocationSummary({task,submission,itemId}:{task:FieldTaskDetail;submission?:FieldSubmission|null;itemId?:string|null}) {
  const parsed = parseTaskLocation(task.instructions ?? '',task.mode)
  const repair = parsed.location?.kind === 'repair' && parsed.location.itemId === itemId && parsed.location.routeVersionId === task.routeVersionId && parsed.location.segmentSetId === (task.segmentSetId ?? null) ? parsed.location : null
  const point = parsed.location?.kind === 'measure' ? parsed.location : null
  const observed = submission?.taskId === task.id && submission.id === task.latestSubmissionId ? submission.locationProof?.observedChainageMeters : null
  const difference = point ? locationDifference(point,observed) : null
  // A repair header is only a copy; official scope is displayed by the repair dossier.
  return <div className="space-y-1 whitespace-pre-wrap">
    {point && <><p>Vị trí PM đề xuất · Lý trình {point.stationMeters} m · Dọc từ đầu tuyến {point.geometricOffsetMeters} m{point.segmentSequence ? ` · Phân đoạn ${point.segmentSequence}` : ''}</p>
      {difference !== null && <p role={difference ? 'status' : undefined}>Vị trí Crew khai báo {observed} m · Chênh đề xuất {difference} m. Đối chiếu thực tế trước khi thẩm định.</p>}</>}
    {repair && <p>Phạm vi PM giao trong chỉ dẫn: {repair.fromMeters} – {repair.toMeters} m · Ngang {repair.offsetFromMeters} – {repair.offsetToMeters} m. Đối chiếu với hồ sơ hạng mục hiện hành.</p>}
    {parsed.location?.kind === 'repair' && !repair && <p role="alert">Phạm vi trong chỉ dẫn không khớp hạng mục hoặc phiên bản tuyến hiện hành.</p>}
    <p>Chỉ dẫn: {parsed.human || 'Chưa có chỉ dẫn.'}</p>
  </div>
}
