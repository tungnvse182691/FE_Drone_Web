import { useSearchParams } from 'react-router-dom'
import { flightSession } from '../../api/services/pm12FlightService'
import { useAuthStore } from '../../store/authStore'
import { CreateFlightMission } from './create-survey/CreateFlightMission'

export function CreateSurvey() {
  const [params] = useSearchParams()
  const session = flightSession(useAuthStore())
  if (!session) return <p role="alert">Chỉ Quản lý dự án được giao chuyến bay.</p>
  return <CreateFlightMission key={JSON.stringify([session, params.toString()])} session={session}
    requestedProject={params.get('projectId') ?? params.get('project') ?? ''}
    requestedRoute={params.get('routeId') ?? ''} verificationParams={params} />
}

export default CreateSurvey
