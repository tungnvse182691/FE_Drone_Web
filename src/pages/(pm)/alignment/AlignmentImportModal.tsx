import React from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { AssignedProjectOption } from './types'
import { OperationsMapCanvas } from '../project-overview/OperationsMapCanvas'
import { calculateCoordsLengthKm } from './alignmentGeometryHelpers'
import { formatQuantity } from '../../../utils/formatQuantity'
import { ImportPanel } from './ImportPanel'

const emptyPins: [] = []
const ignorePinSelection = () => {}

export interface AlignmentImportModalProps {
  importDisabled?: boolean
  importStatus?: string
  importPreview?: [number, number][]
  onApplyImportPreview: () => void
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
  importPreview,
  onApplyImportPreview,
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
  const previewData = React.useMemo(() => importPreview && {
    type: 'FeatureCollection' as const,
    features: [{
      type: 'Feature' as const, properties: { kind: 'centerline', active: true },
      geometry: { type: 'LineString' as const, coordinates: importPreview },
    }],
  }, [importPreview])
  return (
    <PageModalSlot presentation="dialog" size="lg"
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: onClose },
        { label: 'Thiết lập tim tuyến' },
      ]}
      title="Nhập tim tuyến từ GeoJSON hoặc tọa độ"
      subtitle={`Dự án: ${activeProject?.name || 'Đang chọn'}`}
      backLabel="Quay lại bản đồ"
      actions={
        <ArcButton variant="secondary" size="sm" onClick={onClose}>
          Đóng
        </ArcButton>
      }
    >
      <div className="max-w-2xl panel p-6 space-y-4">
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
        {isOpen && importPreview && previewData && <section className="rg-geo-import space-y-3" aria-label="Xem trước tim tuyến nhập">
          {importPreview.length > 1 ? <>
            <OperationsMapCanvas
              data={previewData} focusLine={importPreview} pins={emptyPins} selectedId="" onSelect={ignorePinSelection}
              legend={false}
            />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div><dt>Số điểm</dt><dd className="font-semibold">{formatQuantity(importPreview.length)}</dd></div>
              <div><dt>Chiều dài ước tính</dt><dd className="font-semibold">{formatQuantity(calculateCoordsLengthKm(importPreview) * 1000)} m</dd></div>
            </dl>
          </> : <p role="status" className="text-sm">Hệ tọa độ của tệp chưa có bản đồ xem trước.</p>}
          <ArcButton size="sm" type="button" disabled={importDisabled} onClick={onApplyImportPreview}>Dùng làm bản nhập</ArcButton>
        </section>}
        {importStatus && (
          <p role="status" className="text-xs font-medium text-[#f97316]">
            {importStatus}
          </p>
        )}
      </div>
    </PageModalSlot>
  )
}
