import React from 'react'
import type { RepairItem } from '../../../api/services/repairWorkflowService'
import { SourceDefectPanel } from '../../(pm)/repair-proposals/SourceDefectPanel'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RepairItemDetail } from './types'

export interface DefectPhotoModalProps {
  viewingPhotoItem: RepairItemDetail | null
  projectId: string
  packageId: string
  sourceItem?: RepairItem
  onClose: () => void
}

export const DefectPhotoModal: React.FC<DefectPhotoModalProps> = ({
  viewingPhotoItem,
  projectId,
  packageId,
  sourceItem,
  onClose,
}) => {
  return (
    <PageModalSlot
      isOpen={Boolean(viewingPhotoItem)}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Chi tiết gói đề xuất', onClick: onClose },
        { label: viewingPhotoItem ? `Hồ sơ nguồn · ${viewingPhotoItem.item_code}` : 'Hồ sơ nguồn' },
      ]}
      title={viewingPhotoItem ? `Hồ sơ nguồn · ${viewingPhotoItem.item_code}` : 'Hồ sơ nguồn'}
      subtitle={viewingPhotoItem ? `Phạm vi nghĩa vụ · ${viewingPhotoItem.chainage}` : undefined}
      backLabel="Quay lại bảng hạng mục"
    >
      {sourceItem && (
        <SourceDefectPanel key={sourceItem.id} projectId={projectId} packageId={packageId} items={[sourceItem]} autoLoad showProposalSummary />
      )}
    </PageModalSlot>
  )
}
export default DefectPhotoModal
