import { CalendarDays, Plane } from 'lucide-react'
import { surveyTabSearch } from './surveyListNavigation'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

export function SurveyWorkspaceNav({ flights = false }: { flights?: boolean }) {
  const [params] = useSearchParams()
  const { state } = useLocation()
  const plans = surveyTabSearch(params)
  const missions = new URLSearchParams(plans)
  missions.set('flightMode', 'b6')
  plans.set('flightMode', 'plans')

  return <nav className="pm-flight-segment justify-self-start" aria-label="Khảo sát và chuyến bay">
    <Link to={{ search: plans.toString() }} state={state} aria-current={!flights ? 'page' : undefined}>
      <CalendarDays size={15} aria-hidden /> Kế hoạch và nhiệm vụ
    </Link>
    <Link to={{ search: missions.toString() }} state={state} aria-current={flights ? 'page' : undefined}>
      <Plane size={15} aria-hidden /> Chuyến bay
    </Link>
  </nav>
}
