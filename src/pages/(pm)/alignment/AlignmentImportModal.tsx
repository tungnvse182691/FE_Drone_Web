import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { AssignedProjectOption } from './types'
import { ImportPanel } from './ImportPanel'

export interface AlignmentImportModalProps {
  importDisabled?: boolean
  importStatus?: string
  isOpen: boolean
  onClose: () => void
  importTab: 'FILE' | 'MANUAL'
  onSetImportTab: (tab: 'FILE' | 'MANUAL') => void
  onLoadPreset: (name: string, dist: number) => void
  onProcessGeoJsonFile: (file: File) => void
  manualCoordsText: string
  onSetManualCoordsText: (text: string) => void
  onProcessManualCoordinates: (text: string) => void
  activeProject: AssignedProjectOption
}

export const AlignmentImportModal: React.FC<AlignmentImportModalProps> = ({
  isOpen,
  importStatus = '',
  importDisabled = false,
  onClose,
  importTab,
  onSetImportTab,
  onLoadPreset,
  onProcessGeoJsonFile,
  manualCoordsText,
  onSetManualCoordsText,
  onProcessManualCoordinates,
  activeProject,
}) => {
  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: onClose },
        { label: 'Thiết lập tim tuyến' },
      ]}
      title="Thiết lập tim tuyến & tọa độ"
      subtitle={`Dự án: ${activeProject?.name || 'Đang chọn'}`}
      backLabel="Quay lại bản đồ"
      actions={
        <ArcButton variant="secondary" size="sm" onClick={onClose}>
          Đóng
        </ArcButton>
      }
    >
      <div className="max-w-2xl rg-holo-card p-6 space-y-4">
        <fieldset disabled={importDisabled} className="border-0 p-0 m-0 min-w-0">
          <ImportPanel
            importTab={importTab}
            onSetImportTab={onSetImportTab}
            onLoadPreset={onLoadPreset}
            onProcessGeoJsonFile={onProcessGeoJsonFile}
            manualCoordsText={manualCoordsText}
            onSetManualCoordsText={onSetManualCoordsText}
            onProcessManualCoordinates={onProcessManualCoordinates}
            activeProject={activeProject}
          />
        </fieldset>
        {importStatus && (
          <p role="status" className="text-xs font-medium text-[#f97316]">
            {importStatus}
          </p>
        )}
      </div>
    </PageModalSlot>
  )
}
