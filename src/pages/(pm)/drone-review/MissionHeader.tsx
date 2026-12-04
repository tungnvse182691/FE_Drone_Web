import { Link } from 'react-router-dom'
import { Icon } from '../../../components/ui/Icon'
import { MissionQualitySection, type MissionQualitySectionProps } from './MissionQualitySection'

interface MissionHeaderProps extends MissionQualitySectionProps {
  basePath: string
  missionTitle?: string
  taskCode?: string
  missionStatus?: 'PENDING_AI_REVIEW' | 'BASELINE_LOCKED' | 'SCHEDULED' | 'PROCESSING_AI'
  detailHref?: string
  listHref: string
  listState?: { surveyListY: number }
  canLeave: () => boolean
}

export function MissionHeader({ basePath, missionTitle, taskCode, missionStatus, detailHref, listHref, listState, canLeave, ...progress }: MissionHeaderProps) {
  const status = missionStatus === 'BASELINE_LOCKED' ? 'Đã khóa mốc tham chiếu'
    : missionStatus === 'PROCESSING_AI' ? 'Đang nhận diện AI'
      : missionStatus === 'PENDING_AI_REVIEW' ? 'Chờ thẩm định AI' : undefined
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border border-brand-border bg-brand-surface px-4 py-3">
      <div className="min-w-0 flex-1 basis-72">
        <nav aria-label="Điều hướng thẩm định" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-brand-navy">
          <Link to={listHref} state={listState} onClick={event => { if (!canLeave()) event.preventDefault() }} className="flex items-center gap-1 hover:underline">
            <Icon name="arrow_back" size={14} /> Đợt bay Drone
          </Link>
          {detailHref && basePath === '/pm' && <Link to={detailHref} onClick={event => { if (!canLeave()) event.preventDefault() }}
            className="hover:underline">Chi tiết nhiệm vụ</Link>}
        </nav>
        <h1 className="mt-1 text-xl font-bold text-brand-dark">Thẩm định AI</h1>
        <p className="break-words text-xs text-slate-600">
          {[taskCode, missionTitle, basePath === '/sup' ? 'Giám sát chỉ xem' : status].filter(Boolean).join(' · ')}
        </p>
      </div>
      <MissionQualitySection {...progress} />
    </header>
  )
}
