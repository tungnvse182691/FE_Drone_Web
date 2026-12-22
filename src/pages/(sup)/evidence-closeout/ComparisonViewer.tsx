import { FieldTaskMapButton } from '../../../components/maps/FieldTaskMapButton'
import React, { useState } from 'react'
import { Camera, Columns2, SlidersHorizontal } from 'lucide-react'
import { ButtonGroup } from '@/components/arc/button-group/button-group'
import { RgSelect } from '../../../components/ui/FormControls'
import { CaseItem, PhotoRef } from './types'
import { BeforeViewer } from './BeforeViewer'
import { AfterViewer } from './AfterViewer'
import { EvidencePhoto } from './EvidencePhoto'
import { NO_DATA } from './acceptanceLabels'
import { FieldRepairProjection, fieldPhotoGps, groupSubmissionPhotos, photoLabels } from '../../(pm)/field-tasks/FieldSubmissionBlock'

export interface ComparisonViewerProps {
  currentItem: CaseItem
  viewMode: 'side' | 'slider'
  setViewMode: (mode: 'side' | 'slider') => void
  sliderPosition: number
  setSliderPosition: (pos: number) => void
  isPMView?: boolean
}

export const ComparisonViewer: React.FC<ComparisonViewerProps> = ({
  currentItem,
  viewMode,
  setViewMode,
  sliderPosition,
  setSliderPosition,
  isPMView: _isPMView
}) => {
  const [chosen, setChosen] = useState<{ submission?: string | null; before?: string; after?: string }>({})
  const refs = [currentItem.before_ref, currentItem.after_ref, ...(currentItem.other_refs || [])]
    .filter((ref): ref is PhotoRef => ref?.source === 'SUBMISSION')
  const groups = groupSubmissionPhotos(refs)
  const before = groups.find(group => group.role === 'BEFORE')?.files ?? []
  const after = groups.find(group => group.role === 'AFTER')?.files ?? []
  const selected = chosen.submission === currentItem.submission_id ? chosen : {}
  const beforeRef = before.find(ref => ref.fileId === selected.before) ?? before[0] ?? null
  const afterRef = after.find(ref => ref.fileId === selected.after) ?? after[0] ?? null
  const displayItem = {
    ...currentItem,
    before_ref: beforeRef,
    before_gps: fieldPhotoGps(beforeRef?.coordinates),
    after_ref: afterRef,
    after_gps: fieldPhotoGps(afterRef?.coordinates),
  }
  const canCompare = before.length > 0 && after.length > 0
  const displayedMode = canCompare ? viewMode : 'side'
  return (
    <section className="rg-holo-card p-5 space-y-4">
      {currentItem.map_read && currentItem.package_id && <div className="flex justify-end"><FieldTaskMapButton task={currentItem.map_read.task} submission={currentItem.map_read.submission} repair={{packageId:currentItem.package_id,itemId:currentItem.id,submissionId:currentItem.submission_id ?? null,attemptId:currentItem.map_read.attemptId}}/></div>}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--rg-border)]">
        <div>
          <h2 className="font-bold text-base text-[var(--rg-text)] flex items-center gap-2 font-display">
            <Camera className="w-4 h-4 text-[#f97316]" />
            <span>Hình ảnh đối chứng trước và sau thi công</span>
          </h2>
        </div>

        {canCompare && (
          <ButtonGroup
            label="Chế độ đối chứng ảnh"
            size="sm"
            collapseLabels={false}
            items={[
              {
                id: 'side',
                label: 'Song song',
                icon: <Columns2 className={viewMode === 'side' ? 'text-[#f97316]' : ''} />,
                onSelect: () => setViewMode('side'),
              },
              {
                id: 'slider',
                label: 'Vuốt trượt',
                icon: <SlidersHorizontal className={viewMode === 'slider' ? 'text-[#f97316]' : ''} />,
                onSelect: () => setViewMode('slider'),
              },
            ]}
          />
        )}
      </div>

      {currentItem.submission_id && (currentItem.chainage !== NO_DATA || currentItem.current_repair) && <div className="text-xs">
        {currentItem.chainage !== NO_DATA && <p>Khoảng cách quan sát từ đầu tuyến · {currentItem.chainage}</p>}
        {currentItem.current_repair && <FieldRepairProjection
          submission={{ id: currentItem.submission_id, currentRepair: currentItem.current_repair }}
          showMissingDecisions={false}
        />}
      </div>}
      {/* CHẾ ĐỘ 1: XEM SONG SONG */}
      {displayedMode === 'side' && (
        <div className={canCompare ? 'grid grid-cols-1 lg:grid-cols-2 gap-5' : 'space-y-3'}>
          {!!before.length && <BeforeViewer currentItem={displayItem} />}
          {!!after.length && <AfterViewer currentItem={displayItem} />}
          {!after.length && currentItem.after_photo_required && <p className="text-xs text-[var(--text-secondary)]">Bản nộp thiếu ảnh sau sửa chữa.</p>}
          {!refs.length && !currentItem.after_photo_required && <p className="text-xs text-[var(--text-secondary)]">
            {currentItem.load_notes?.some(note => note.startsWith('Không đọc được bản nộp') || note.startsWith('Không đọc được nhiệm vụ'))
              ? 'Không đọc được hồ sơ ảnh. Xem chi tiết lỗi tải bản nộp bên dưới.' : 'Chưa có ảnh trong bản nộp hiện hành.'}
          </p>}
        </div>
      )}

      {/* CHẾ ĐỘ 2: VUỐT TRƯỢT SO SÁNH */}
      {displayedMode === 'slider' && (
        <div className="space-y-3">
          <div className="relative w-full h-[min(70vh,640px)] min-h-[320px] rounded-xl overflow-hidden shadow-xs select-none bg-slate-900 border border-[var(--border)]">
            {/* Ảnh sau sửa (Lớp nền) */}
            <div className="absolute inset-0">
              <EvidencePhoto projectId={currentItem.project_id} photo={displayItem.after_ref} alt="Sau khi hoàn thành sửa chữa" emptyText="Chưa có ảnh sau" zoomable={false} fit="contain" />
            </div>

            {/* Ảnh trước sửa (Lớp phủ được cắt theo sliderPosition) */}
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `polygon(0 0, ${sliderPosition}% 0, ${sliderPosition}% 100%, 0 100%)` }}
            >
              <div className="absolute inset-0">
                <EvidencePhoto projectId={currentItem.project_id} photo={displayItem.before_ref} alt="Trước khi sửa chữa" emptyText="Chưa có ảnh trước" zoomable={false} fit="contain" />
              </div>
              {/* Nhãn TRƯỚC SỬA */}
              <div className="absolute top-3 left-3 bg-rose-600/90 text-white font-medium text-xs px-2.5 py-1 rounded-md shadow-xs backdrop-blur-xs flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                <span>Trước khi sửa</span>
              </div>
            </div>

            {/* Nhãn SAU SỬA */}
            <div className="absolute top-3 right-3 bg-emerald-600/90 text-white font-medium text-xs px-2.5 py-1 rounded-md shadow-xs backdrop-blur-xs flex items-center gap-1.5">
              <span>Ảnh sau sửa chữa</span>
            </div>

            {/* Vạch chia Slider */}
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.5)] cursor-ew-resize flex items-center justify-center"
              style={{ left: `${sliderPosition}%`, transform: 'translateX(-50%)' }}
            >
              <div className="w-7 h-7 rounded-full bg-[var(--surface-raised)] text-[var(--foreground)] shadow-md border border-[#F97316] flex items-center justify-center text-xs font-bold pointer-events-none">
                ↔
              </div>
            </div>

            {/* Thanh kéo input ngầm */}
            <input
              type="range"
              min="0"
              max="100"
              value={sliderPosition}
              onChange={(e) => setSliderPosition(Number(e.target.value))}
              className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
            />
          </div>

          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] bg-[var(--surface-subtle)] p-2.5 rounded-lg border border-[var(--border)]">
            <span>← Kéo sang trái: Xem ảnh sau khi sửa</span>
            <span className="font-mono font-medium text-[var(--foreground)]">Tỷ lệ: {sliderPosition}%</span>
            <span>Kéo sang phải: Xem ảnh trước khi sửa →</span>
          </div>
        </div>
      )}
      {(['before', 'after'] as const).map(role => {
        const images = role === 'before' ? before : after
        const label = role === 'before' ? photoLabels.BEFORE : photoLabels.AFTER
        if (images.length < 2) return null
        return (
          <div key={role} className="max-w-sm">
            <RgSelect
              label={label}
              value={role === 'before' ? (displayItem.before_ref?.fileId ?? '') : (displayItem.after_ref?.fileId ?? '')}
              onValueChange={value => setChosen({ ...selected, submission: currentItem.submission_id, [role]: value })}
              options={images.map((ref, index) => ({ value: ref.fileId, label: `${label} ${index + 1}` }))}
            />
          </div>
        )
      })}
      {groups.filter(group => group.role === 'MEASUREMENT' || group.role === 'UNKNOWN').map(({ role, label, files }) => (
        <section key={role} aria-label={label} data-evidence-purpose={role} className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
          <h3 className="text-xs font-semibold text-[var(--text-secondary)]">{label} ({files.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {files.map(ref => {
              const gps = fieldPhotoGps(ref.coordinates)
              return <div key={ref.fileId} className="space-y-1">
                <div className="h-48 rounded-lg overflow-hidden border border-[var(--border)] bg-slate-900">
                  <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt={label} fit="contain" />
                </div>
                {gps !== 'Chưa có tọa độ' && <p className="text-xs text-[var(--text-secondary)]">Tọa độ GPS · {gps}</p>}
              </div>
            })}
          </div>
        </section>
      ))}
    </section>
  )
}
export default ComparisonViewer
