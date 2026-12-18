import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../../store/authStore'
import { projectCatalogQuery } from '../../api/services/projectQueries'
import { flightError, flightSession } from '../../api/services/pm12FlightService'
import type { Pm12Session } from '../../api/pm12'
import { ErrorState } from '../../components/ui/StateBlocks'
import { CaseNavigationGuard } from './ai-review/CaseNavigationGuard'
import { FlightOperationsList } from './surveys/FlightOperationsList'
import { SurveyWorkspaceNav } from './surveys/SurveyWorkspaceNav'
import { showFlightList } from './surveys/surveyListNavigation'
import { SurveyRecords } from './SurveyRecords'

export function SurveyRequests() {
  const [params] = useSearchParams()
  const session = flightSession(useAuthStore())
  const record = params.has('surveyRecordId')
  const flights = !!session && showFlightList(params)
  return <div className="pm-flight-stack survey-workspace">
    {session && !record && <SurveyWorkspaceNav flights={flights} />}
    {flights
      ? <FlightRequests key={JSON.stringify(session)} session={session} />
      : <CaseNavigationGuard recordParameter="surveyRecordId"><SurveyRecords /></CaseNavigationGuard>}
  </div>
}

function FlightRequests({ session }: { session: Pm12Session }) {
  const catalog = useQuery(projectCatalogQuery(...session))
  if (catalog.isError) return <ErrorState title="Không đọc được dự án" message={flightError(catalog.error)}
    onRetry={() => void catalog.refetch()} />
  return catalog.data ? <FlightOperationsList session={session} projects={catalog.data} />
    : <p role="status">Đang đọc dự án…</p>
}

export default SurveyRequests
