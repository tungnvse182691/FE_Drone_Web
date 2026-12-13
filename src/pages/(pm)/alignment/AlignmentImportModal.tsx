import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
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
    <AppDialog
      open={isOpen}
      onOpenChange={open => { if (!open) onClose() }}
      title="Nhập tuyến"
      footer={<ArcButton type="button" variant="secondary" onClick={onClose}>Hủy</ArcButton>}
    >
      <div className="space-y-3">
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
          <p role="status" className="text-xs font-medium text-[var(--text-secondary)]">
            {importStatus}
          </p>
        )}
      </div>
    </AppDialog>
  )
}
