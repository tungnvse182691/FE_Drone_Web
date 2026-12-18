import React from 'react'
import { FileUp, FileText, Trash2, FileCheck } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/arc/tabs/tabs'
import { RgTextarea } from '../../../components/ui/FormControls'
import { AssignedProjectOption } from './types'
import { RgFileDropzone } from '../../../components/ui/RgFileDropzone'

export interface ImportPanelProps {
  importTab: 'FILE' | 'MANUAL'
  onSetImportTab: (tab: 'FILE' | 'MANUAL') => void
  onLoadPreset: (name: string, dist: number) => void
  onProcessGeoJsonFile: (file: File) => void
  manualCoordsText: string
  onSetManualCoordsText: (text: string) => void
  onProcessManualCoordinates: (text: string) => void
  activeProject: AssignedProjectOption
}

export const ImportPanel: React.FC<ImportPanelProps> = ({
  importTab,
  onSetImportTab,
  onLoadPreset: _onLoadPreset,
  onProcessGeoJsonFile,
  manualCoordsText,
  onSetManualCoordsText,
  onProcessManualCoordinates,
  activeProject,
}) => {
  return (
    <div className="flex flex-col gap-4">
      <div className="border-b border-[var(--line)] pb-3">
        <Tabs value={importTab} onValueChange={(v) => onSetImportTab(v as 'FILE' | 'MANUAL')}>
          <TabsList>
            <TabsTrigger value="FILE">
              <span className="inline-flex items-center gap-1.5">
                <FileUp className="w-4 h-4" />
                <span>Tệp GeoJSON / RoadGuard Draft</span>
              </span>
            </TabsTrigger>
            <TabsTrigger value="MANUAL">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                <span>Dán GeoJSON / tọa độ</span>
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* TAB 1: FILE UPLOAD & PRESET */}
      {importTab === 'FILE' && (
        <div className="flex flex-col gap-3">
          <p className="text-xs text-[var(--muted)] leading-relaxed mb-1">
            Chọn tệp tim tuyến GeoJSON hoặc RoadGuard Draft.
          </p>

          <RgFileDropzone
            label="Tải tệp trắc địa tim tuyến"
            description="Kéo thả hoặc chọn tệp GeoJSON, JSON"
            inputAriaLabel="Tệp trắc địa tim tuyến"
            accept=".geojson,.json"
            note="Kiểm tra một tim tuyến GeoJSON LineString; chưa lưu bản nháp."
            onFileSelect={(file) => {
              if (file) onProcessGeoJsonFile(file)
            }}
          />
        </div>
      )}

      {/* TAB 2: MANUAL COORDINATES TEXT */}
      {importTab === 'MANUAL' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--muted)]">
              GeoJSON [lng, lat] (kinh độ, vĩ độ) hoặc tọa độ nguồn [X, Y]
            </span>
            <button
              type="button"
              onClick={() => onSetManualCoordsText(activeProject.defaultManualText)}
              className="text-[11px] text-[var(--brand)] hover:underline flex items-center gap-1 cursor-pointer font-semibold"
            >
              <Trash2 className="w-3 h-3" />
              <span>Xóa bản nhập</span>
            </button>
          </div>

          <RgTextarea
            aria-label="Nhập tọa độ nguồn [X, Y]"
            rows={7}
            value={manualCoordsText}
            onValueChange={onSetManualCoordsText}
            className="font-mono text-xs"
            placeholder="Dán một GeoJSON LineString hoặc nhập X, Y theo từng dòng"
          />

          <div className="flex justify-end">
            <ArcButton
              type="button"
              size="sm"
              onClick={() => onProcessManualCoordinates(manualCoordsText)}
              className="gap-1.5"
            >
              <FileCheck className="w-3.5 h-3.5" />
              <span>Kiểm tra nội dung nhập</span>
            </ArcButton>
          </div>
        </div>
      )}
    </div>
  )
}
