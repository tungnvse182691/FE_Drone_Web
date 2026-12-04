import React, { useState } from 'react'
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
    <section className="bg-white rounded-xl p-5 border border-slate-200 shadow-2xs space-y-4">
      {/* Section Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div>
          <h2 className="font-bold text-base text-slate-900 flex items-center gap-2 font-sansation">
            <span className="material-symbols-outlined text-[20px] text-[#C9A227]">photo_camera</span>
            <span>Hình ảnh đối chứng trước và sau thi công</span>
          </h2>
        </div>

        {/* Chế độ xem: Song song hoặc Vuốt trượt */}
        {canCompare && <div className="inline-flex items-center p-0.5 rounded-lg bg-[#F8F9FA] border border-slate-200 gap-1 self-start sm:self-auto">
          <button
            onClick={() => setViewMode('side')}
            type="button"
            className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'side'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]">view_column</span>
            <span>Song song</span>
          </button>

          <button
            onClick={() => setViewMode('slider')}
            type="button"
            className={`px-3 py-1 rounded-md text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
              viewMode === 'slider'
                ? 'bg-white text-slate-900 shadow-2xs font-semibold border border-slate-200'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            <span className="material-symbols-outlined text-[15px] text-[#C9A227]">tune</span>
            <span>Vuốt trượt</span>
          </button>
        </div>}
      </div>

      {currentItem.submission_id && (currentItem.chainage !== NO_DATA || currentItem.current_repair) && <div className="text-xs">
        {currentItem.chainage !== NO_DATA && <p>Lý trình quan sát · {currentItem.chainage}</p>}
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
          {!after.length && currentItem.after_photo_required && <p className="text-xs text-slate-500">Bản nộp thiếu ảnh sau sửa chữa.</p>}
          {!refs.length && !currentItem.after_photo_required && <p className="text-xs text-slate-500">
            {currentItem.load_notes?.some(note => note.startsWith('Không đọc được bản nộp') || note.startsWith('Không đọc được nhiệm vụ'))
              ? 'Không đọc được hồ sơ ảnh. Xem chi tiết lỗi tải bản nộp bên dưới.' : 'Chưa có ảnh trong bản nộp hiện hành.'}
          </p>}
        </div>
      )}

      {/* CHẾ ĐỘ 2: VUỐT TRƯỢT SO SÁNH */}
      {displayedMode === 'slider' && (
        <div className="space-y-3">
          <div className="relative w-full h-[min(70vh,640px)] min-h-[320px] rounded-xl overflow-hidden shadow-xs select-none bg-slate-900 border border-slate-200">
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
              <div className="w-7 h-7 rounded-full bg-white text-slate-800 shadow-md border border-[#C9A227] flex items-center justify-center text-xs font-bold pointer-events-none">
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

          <div className="flex items-center justify-between text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            <span className="text-slate-600">← Kéo sang trái: Xem ảnh sau khi sửa</span>
            <span className="font-mono font-medium text-slate-800">Tỷ lệ: {sliderPosition}%</span>
            <span className="text-slate-600">Kéo sang phải: Xem ảnh trước khi sửa →</span>
          </div>
        </div>
      )}
      {(['before', 'after'] as const).map(role => {
        const images = role === 'before' ? before : after
        const label = role === 'before' ? photoLabels.BEFORE : photoLabels.AFTER
        if (images.length < 2) return null
        return <label key={role} className="block text-xs text-slate-700">
          {label}
          <select aria-label={label} className="rg-field block mt-1"
            value={role === 'before' ? displayItem.before_ref?.fileId : displayItem.after_ref?.fileId}
            onChange={event => setChosen({ ...selected, submission: currentItem.submission_id, [role]: event.target.value })}>
            {images.map((ref, index) => <option key={ref.fileId} value={ref.fileId}>{label} {index + 1}</option>)}
          </select>
        </label>
      })}
      {groups.filter(group => group.role === 'MEASUREMENT' || group.role === 'UNKNOWN').map(({ role, label, files }) => (
        <section key={role} aria-label={label} data-evidence-purpose={role} className="pt-3 border-t border-slate-100 space-y-2">
          <h3 className="text-xs font-semibold text-slate-600">{label} ({files.length})</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {files.map(ref => {
              const gps = fieldPhotoGps(ref.coordinates)
              return <div key={ref.fileId} className="space-y-1">
                <div className="h-48 rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                  <EvidencePhoto projectId={currentItem.project_id} photo={ref} alt={label} fit="contain" />
                </div>
                {gps !== 'Chưa có tọa độ' && <p className="text-xs text-slate-600">Tọa độ GPS · {gps}</p>}
              </div>
            })}
          </div>
        </section>
      ))}
    </section>
  )
}
export default ComparisonViewer
