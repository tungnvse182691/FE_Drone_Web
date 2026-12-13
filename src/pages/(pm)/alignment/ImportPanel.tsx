import React from 'react'
import { FileUp, FileText, Sparkles } from 'lucide-react'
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
  const [file, setFile] = React.useState<File | null>(null)
  return (
    <div className="flex flex-col gap-4">
      <div className="border-b border-[var(--border-subtle)] pb-3">
        <Tabs value={importTab} onValueChange={(v) => onSetImportTab(v as 'FILE' | 'MANUAL')}>
          <TabsList>
            <TabsTrigger value="FILE">
              <span className="inline-flex items-center gap-1.5">
                <FileUp className="w-4 h-4" />
                <span>Tệp tim tuyến</span>
              </span>
            </TabsTrigger>
            <TabsTrigger value="MANUAL">
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4" />
                <span>Nhập tọa độ</span>
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* TAB 1: FILE UPLOAD & PRESET */}
      {importTab === 'FILE' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-[var(--text-secondary)]">Chọn hoặc kéo thả tệp GeoJSON hay bản nháp RoadGuard (.geojson, .json).</p>
          <RgFileDropzone
            label="Chọn tệp tim tuyến"
            inputAriaLabel="Tệp trắc địa tim tuyến"
            accept=".geojson,.json"
            file={file}
            onFileSelect={setFile}
          />
          <div className="flex justify-end">
            <ArcButton type="button" disabled={!file} onClick={() => { if (file) onProcessGeoJsonFile(file) }}>
              Xác nhận nhập tuyến
            </ArcButton>
          </div>
        </div>
      )}

      {/* TAB 2: MANUAL COORDINATES TEXT */}
      {importTab === 'MANUAL' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-secondary)]">
              Nhập tọa độ nguồn [X, Y]:
            </span>
            <button
              type="button"
              onClick={() => onSetManualCoordsText(activeProject.defaultManualText)}
              className="text-[11px] text-[var(--accent-ink)] hover:underline flex items-center gap-1 cursor-pointer font-semibold"
            >
              <Sparkles className="w-3 h-3" />
              <span>Xóa bản nhập</span>
            </button>
          </div>

          <RgTextarea
            aria-label="Nhập tọa độ nguồn [X, Y]"
            rows={7}
            value={manualCoordsText}
            onValueChange={onSetManualCoordsText}
            className="font-mono text-xs"
            placeholder="Mỗi dòng: X, Y theo hệ tọa độ nguồn"
          />

          <div className="flex justify-end">
            <ArcButton
              type="button"
              size="sm"
              onClick={() => onProcessManualCoordinates(manualCoordsText)}
              className="gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Giữ bản nhập tọa độ</span>
            </ArcButton>
          </div>
        </div>
      )}
    </div>
  )
}
