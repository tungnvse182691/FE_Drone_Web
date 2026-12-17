import { CaseNavigationGuard } from '../../pages/(pm)/ai-review/CaseNavigationGuard'
import { DispatchPage } from './DispatchPage'

export function DispatchGuard() {
  return <CaseNavigationGuard recordParameter="reportId"><DispatchPage /></CaseNavigationGuard>
}
