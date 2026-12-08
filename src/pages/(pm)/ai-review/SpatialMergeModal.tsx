import { PageModalSlot } from '../../../components/ui/PageSubView'
import { useAuthStore } from '../../../store/authStore'
import { RoleCode } from '../../../types/enums'
import { PossibleReportMatches } from './PossibleReportMatches'
import { useCaseReportMedia } from './useCaseReportMedia'
import type { TriageCase } from './types'

export function SpatialMergeModal({ onClose, selectedCase }: { onClose: () => void; selectedCase: TriageCase }) {
  const role = useAuthStore(state => state.user?.role)
  const epoch = useAuthStore(state => state.authEpoch)
  const media = useCaseReportMedia()
  const selection = media?.caseId === selectedCase.id ? media.selected : null
  const report = selection && media?.reports.find(row => row.reportId === selection.reportId)
  if (role !== RoleCode.PROJECT_MANAGER) return null

  return (
    <PageModalSlot
      isOpen
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hộp thư tiếp nhận', onClick: onClose },
        { label: selectedCase.code },
      ]}
      title="Phản ánh lân cận"
      backLabel="Quay lại hồ sơ"
    >
      <div className="rg-holo-card max-w-4xl space-y-3 p-4 sm:p-6">
        {selectedCase.project_id && selection && report ? (
          <PossibleReportMatches
            key={selection.evidence.evidenceId}
            epoch={epoch}
            projectId={selectedCase.project_id}
            caseId={selectedCase.id}
            report={report}
            evidenceId={selection.evidence.evidenceId}
          />
        ) : <p role="status" className="text-sm text-[var(--text-secondary)]">Chọn một ảnh thuộc hồ sơ đã phân dự án để tìm phản ánh lân cận.</p>}
      </div>
    </PageModalSlot>
  )
}
