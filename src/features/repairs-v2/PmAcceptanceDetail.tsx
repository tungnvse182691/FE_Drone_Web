import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import type { Pm12Session } from '../../api/pm12'
import { repairId } from '../../api/services/pmRepairPackageService'
import { ErrorState } from '../../components/ui/StateBlocks'
import { CaseNavigationGuard } from '../../pages/(pm)/ai-review/CaseNavigationGuard'
import { PmRepairDetail } from '../../pages/(pm)/repair-proposals/PmRepairDetail'
import { displayCode } from '../../pages/(pm)/repair-proposals/pmRepairControls'

export function PmAcceptanceDetail({ session, project, id }: { session: Pm12Session; project: string | null; id: string }) {
  const { state } = useLocation()
  const navigate = useNavigate()
  const client = useQueryClient()
  if (!repairId(project) || !repairId(id)) {
    return <ErrorState title="Thiếu mã dự án hoặc gói sửa chữa" message="Mở hồ sơ từ danh sách nghiệm thu." />
  }
  const record = state?.repairPackage
  const sameRecord = record?.id === id && record.projectId === project
  const search = typeof state?.acceptanceListSearch === 'string'
    ? state.acceptanceListSearch : new URLSearchParams({ projectId: project }).toString()
  const onBack = () => navigate({ pathname: '/pm/acceptance', search }, { state: { acceptanceCursor: state?.acceptanceCursor } })
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['pm12', ...session, 'SearchOperationsPackages'] })
    void client.invalidateQueries({ queryKey: ['pm12', ...session, 'SearchOperationsResults'] })
    void client.invalidateQueries({ queryKey: ['pm12', ...session, 'GetPortfolioOperationsSummary'] })
    void client.invalidateQueries({ queryKey: ['pm13-dashboard-counter', ...session, project] })
  }
  return <CaseNavigationGuard recordParameter="repairPackageId">
    <div className="repair-package repairs-evidence pm-acceptance-detail">
      <PmRepairDetail session={session} project={project} id={id}
        packageCode={sameRecord ? displayCode(record.code) : undefined}
        revision={sameRecord ? record.revision : undefined}
        planRevisionId={sameRecord ? record.planRevisionId : undefined}
        taskId={sameRecord ? record.taskId : undefined}
        onBack={onBack} onChange={refresh} />
    </div>
  </CaseNavigationGuard>
}
