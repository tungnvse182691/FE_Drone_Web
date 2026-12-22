import { Link } from 'react-router-dom'
import { ArrowLeft, Eye } from 'lucide-react'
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

export function MissionHeader({
  basePath,
  missionTitle,
  taskCode,
  missionStatus,
  detailHref,
  listHref,
  listState,
  canLeave,
  ...progress
}: MissionHeaderProps) {
  const status =
    missionStatus === 'BASELINE_LOCKED'
      ? 'Đã khóa mốc tham chiếu'
      : missionStatus === 'PROCESSING_AI'
        ? 'Đang nhận diện AI'
        : missionStatus === 'PENDING_AI_REVIEW'
          ? 'Chờ thẩm định AI'
          : undefined

  return (
    <header className="rg-holo-surface flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl border border-[var(--border)] px-4 py-3">
      <div className="min-w-0 flex-1 basis-72">
        <nav aria-label="Điều hướng thẩm định" className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--accent-ink)] ${detailHref && basePath === '/pm' ? '' : 'md:hidden'}`}>
          <Link
            to={listHref}
            state={listState}
            onClick={event => { if (!canLeave()) event.preventDefault() }}
            className="inline-flex items-center gap-1 hover:underline md:hidden"
          >
            <ArrowLeft aria-hidden="true" size={14}/> {basePath === '/sup' ? 'Giám sát Drone' : 'Đợt bay Drone'}
          </Link>
          {detailHref && basePath === '/pm' && (
            <Link
              to={detailHref}
              onClick={event => { if (!canLeave()) event.preventDefault() }}
              className="inline-flex items-center gap-1 hover:underline"
            >
              Chi tiết nhiệm vụ
            </Link>
          )}
        </nav>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="font-headline text-xl font-bold text-[var(--foreground)]">Thẩm định AI</h1>
          {basePath === '/sup' && (
            <div className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
              <Eye aria-hidden="true" size={12}/>
              <span>Giám sát chỉ xem</span>
            </div>
          )}
          {status && (
            <span className="rg-badge-accent rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              {status}
            </span>
          )}
        </div>
        <p className="break-words text-xs text-[var(--text-secondary)] mt-0.5">
          {[taskCode, missionTitle].filter(Boolean).join(' · ')}
        </p>
      </div>
      <MissionQualitySection {...progress} />
    </header>
  )
}
