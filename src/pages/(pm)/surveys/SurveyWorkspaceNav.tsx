import { Link, useLocation, useSearchParams } from 'react-router-dom'

export function SurveyWorkspaceNav({ flights = false }: { flights?: boolean }) {
  const [params] = useSearchParams()
  const { state } = useLocation()
  const plans = new URLSearchParams(params)
  plans.delete('flightMode')
  const missions = new URLSearchParams(plans)
  missions.set('flightMode', 'b6')

  return <nav className="pm-flight-segment justify-self-start" aria-label="Khảo sát và chuyến bay">
    <Link to={{ search: plans.toString() }} state={state} aria-current={!flights ? 'page' : undefined}>
      Kế hoạch và nhiệm vụ
    </Link>
    <Link to={{ search: missions.toString() }} state={state} aria-current={flights ? 'page' : undefined}>
      Chuyến bay
    </Link>
  </nav>
}
