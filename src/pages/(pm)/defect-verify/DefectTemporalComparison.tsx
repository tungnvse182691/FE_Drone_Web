import React, { useState, useRef, useCallback, useEffect } from 'react'
import { Defect } from '../../../types/domain'
import { Icon } from '../../../components/ui/Icon'

interface DefectTemporalComparisonProps {
  defect: Defect
}

export const DefectTemporalComparison: React.FC<DefectTemporalComparisonProps> = ({ defect }) => {
  const hasPreviousEpoch = Boolean(defect.previous_epoch_image_url || defect.previous_epoch_bbox)

  const [sliderPos, setSliderPos] = useState<number>(50)
  const [isDraggingSlider, setIsDraggingSlider] = useState<boolean>(false)
  const [comparisonMode, setComparisonMode] = useState<'SPLIT_SLIDER' | 'SIDE_BY_SIDE'>('SPLIT_SLIDER')
  const [prevImgFailed, setPrevImgFailed] = useState<boolean>(false)
  const [currImgFailed, setCurrImgFailed] = useState<boolean>(false)
  const sliderContainerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setPrevImgFailed(false)
    setCurrImgFailed(false)
  }, [defect.id, defect.previous_epoch_image_url, defect.image_url])

  const epochPrevLabel = defect.previous_epoch_label || 'Chu kỳ khảo sát trước (T-1)'
  const epochCurrLabel =
    defect.current_epoch_label ||
    `Chu kỳ hiện tại (${defect.fixture_version || 'Chưa cập nhật'} • Đợt #${(defect.run_id || '').slice(0, 8).toUpperCase()})`
  const prevBbox = defect.previous_epoch_bbox
  const defectTypeVi =
    defect.defect_type === 'POTHOLE' ? 'Ổ gà mặt đường' : 'Vết nứt mặt đường'

  const handleSliderMove = useCallback((clientX: number) => {
    if (!sliderContainerRef.current) return
    const rect = sliderContainerRef.current.getBoundingClientRect()
    const x = clientX - rect.left
    const percent = Math.min(Math.max(0, (x / rect.width) * 100), 100)
    setSliderPos(Math.round(percent))
  }, [])

  useEffect(() => {
    if (!isDraggingSlider) return

    const handleWindowMouseMove = (e: MouseEvent) => {
      e.preventDefault()
      handleSliderMove(e.clientX)
    }
    const handleWindowMouseUp = () => setIsDraggingSlider(false)
    const handleWindowTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) handleSliderMove(e.touches[0].clientX)
    }
    const handleWindowTouchEnd = () => setIsDraggingSlider(false)

    window.addEventListener('mousemove', handleWindowMouseMove)
    window.addEventListener('mouseup', handleWindowMouseUp)
    window.addEventListener('touchmove', handleWindowTouchMove, { passive: false })
    window.addEventListener('touchend', handleWindowTouchEnd)

    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove)
      window.removeEventListener('mouseup', handleWindowMouseUp)
      window.removeEventListener('touchmove', handleWindowTouchMove)
      window.removeEventListener('touchend', handleWindowTouchEnd)
    }
  }, [isDraggingSlider, handleSliderMove])

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    setIsDraggingSlider(true)
    handleSliderMove(e.clientX)
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches[0]) {
      setIsDraggingSlider(true)
      handleSliderMove(e.touches[0].clientX)
    }
  }

  const renderMissingEvidence = (label: string) => <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 text-slate-500 gap-2"><Icon name="image_not_supported" size={28} /><p className="text-xs">{label} · Chưa cập nhật</p></div>

  return (
    <div className="space-y-4">
      {hasPreviousEpoch ? (
        <div className="space-y-4">
          {/* Header trạng thái so sánh & chuyển đổi chế độ */}
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border)] flex-wrap">
            <div className="flex items-center gap-2">
              <Icon name="compare" size={18} className="text-[var(--accent-ink)]" />
              <div>
                <span className="text-xs font-bold text-[var(--foreground)] block">
                  So sánh đối chiếu ảnh đa kỳ từ CSDL
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {epochPrevLabel} ↔ {epochCurrLabel}
                </span>
              </div>
            </div>

            <div className="flex items-center bg-[var(--surface-subtle)] p-0.5 rounded-lg border border-[var(--border)] text-xs">
              <button
                type="button"
                onClick={() => setComparisonMode('SPLIT_SLIDER')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all font-semibold cursor-pointer ${
                  comparisonMode === 'SPLIT_SLIDER'
                    ? 'bg-[var(--surface-raised)] text-[var(--accent-ink)] shadow-2xs border border-[var(--border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                }`}
              >
                <Icon name="splitscreen" size={14} />
                <span>Thanh trượt</span>
              </button>
              <button
                type="button"
                onClick={() => setComparisonMode('SIDE_BY_SIDE')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-all font-semibold cursor-pointer ${
                  comparisonMode === 'SIDE_BY_SIDE'
                    ? 'bg-[var(--surface-raised)] text-[var(--accent-ink)] shadow-2xs border border-[var(--border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--foreground)]'
                }`}
              >
                <Icon name="view_column" size={14} />
                <span>Song song (2 cột)</span>
              </button>
            </div>
          </div>

          {/* CHẾ ĐỘ 1: SPLIT SLIDER */}
          {comparisonMode === 'SPLIT_SLIDER' && (
            <div className="space-y-2">
              <div
                ref={sliderContainerRef}
                onMouseDown={handleMouseDown}
                onTouchStart={handleTouchStart}
                className="relative rounded-xl overflow-hidden border border-slate-300 bg-black aspect-video select-none cursor-ew-resize group shadow-md"
              >
                {/* Lớp 1: Kỳ trước (T-1) */}
                {defect.previous_epoch_image_url && !prevImgFailed ? (
                  <img
                    src={defect.previous_epoch_image_url}
                    alt="Kỳ trước"
                    onError={() => setPrevImgFailed(true)}
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                ) : (
                  renderMissingEvidence(epochPrevLabel)
                )}

                {/* Khung bao kỳ trước */}
                {prevBbox && (<div
                  className="absolute border-2 border-emerald-400 bg-emerald-400/15 rounded pointer-events-none"
                  style={{
                    left: `${prevBbox.x * 100}%`,
                    top: `${prevBbox.y * 100}%`,
                    width: `${prevBbox.width * 100}%`,
                    height: `${prevBbox.height * 100}%`
                  }}
                >
                  <span className="bg-emerald-700 text-white text-[9px] font-bold px-1.5 py-0.5 rounded absolute -top-4 left-0 whitespace-nowrap">
                    Kỳ T-1 ({prevBbox.width.toFixed(2)}×{prevBbox.height.toFixed(2)})
                  </span>
                </div>)}

                <div className="absolute top-3 left-3 bg-[#1A1D20]/85 text-white backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] font-medium border border-white/10 pointer-events-none z-10 flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span>{epochPrevLabel}</span>
                </div>

                {/* Lớp 2: Kỳ này (T0) */}
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{ clipPath: `inset(0 0 0 ${sliderPos}%)` }}
                >
                  {defect.image_url && !currImgFailed ? (
                    <img
                      src={defect.image_url}
                      alt="Kỳ này"
                      onError={() => setCurrImgFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                  ) : (
                    renderMissingEvidence(epochCurrLabel)
                  )}
                  <div
                    className="absolute border-2 border-[#f97316] bg-[#f97316]/20 rounded"
                    style={{
                      left: `${defect.bounding_box.x * 100}%`,
                      top: `${defect.bounding_box.y * 100}%`,
                      width: `${defect.bounding_box.width * 100}%`,
                      height: `${defect.bounding_box.height * 100}%`
                    }}
                  >
                    <span className="bg-[#c2410c] text-white text-[9px] font-bold px-1.5 py-0.5 rounded absolute -top-4 left-0 whitespace-nowrap">
                      Kỳ T0: {defectTypeVi} ({Math.round(defect.confidence_score * 100)}%)
                    </span>
                  </div>
                </div>

                <div className="absolute top-3 right-3 bg-[#1A1D20]/85 text-white backdrop-blur-xs px-2.5 py-1 rounded-md text-[11px] font-medium border border-white/10 pointer-events-none z-10 flex items-center gap-1.5 shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
                  <span>{epochCurrLabel}</span>
                </div>

                {/* Thanh kẻ chia đôi */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#f97316] shadow-[0_0_10px_rgba(249,115,22,0.8)] z-20 pointer-events-none"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div
                    onMouseDown={handleMouseDown}
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-[var(--surface-raised)] border-2 border-[var(--accent)] shadow-xl flex items-center justify-center text-[var(--accent-ink)] pointer-events-auto cursor-ew-resize"
                  >
                    <Icon name="compare_arrows" size={18} />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 px-2 pt-1 flex-wrap">
                <div className="flex-1 flex items-center gap-2 min-w-[220px]">
                  <span className="text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">T-1</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={sliderPos}
                    onChange={(e) => setSliderPos(Number(e.target.value))}
                    className="w-full h-1.5 bg-[var(--surface-muted)] rounded-lg appearance-none cursor-pointer accent-[#f97316]"
                  />
                  <span className="text-[11px] font-bold text-[var(--foreground)] whitespace-nowrap">T0</span>
                </div><div className="flex gap-1">{[25,50,75].map(position => <button key={position} type="button" onClick={() => setSliderPos(position)} className="px-2 py-1 border border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--hover-bg)] rounded text-xs">{position === 50 ? '50% (Cân bằng)' : `${position}%`}</button>)}</div>
              </div>
            </div>
          )}

          {/* CHẾ ĐỘ 2: SIDE BY SIDE */}
          {comparisonMode === 'SIDE_BY_SIDE' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>{epochPrevLabel}</span>
                  </span>
                </div>
                <div className="relative rounded-lg overflow-hidden border border-[#E2E5E9] aspect-video bg-black">
                  {defect.previous_epoch_image_url && !prevImgFailed ? (
                    <img
                      src={defect.previous_epoch_image_url}
                      alt="Kỳ trước"
                      onError={() => setPrevImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    renderMissingEvidence(epochPrevLabel)
                  )}
                  {prevBbox && (<div
                    className="absolute border-2 border-emerald-400 bg-emerald-400/20 rounded pointer-events-none"
                    style={{
                      left: `${prevBbox.x * 100}%`,
                      top: `${prevBbox.y * 100}%`,
                      width: `${prevBbox.width * 100}%`,
                      height: `${prevBbox.height * 100}%`
                    }}
                  />)}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--foreground)] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse"></span>
                    <span>{epochCurrLabel}</span>
                  </span>
                </div>
                <div className="relative rounded-lg overflow-hidden border-2 border-[#f97316] aspect-video bg-black">
                  {defect.image_url && !currImgFailed ? (
                    <img
                      src={defect.image_url}
                      alt="Kỳ này"
                      onError={() => setCurrImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    renderMissingEvidence(epochCurrLabel)
                  )}
                  <div
                    className="absolute border-2 border-[#f97316] bg-[#f97316]/20 rounded pointer-events-none"
                    style={{
                      left: `${defect.bounding_box.x * 100}%`,
                      top: `${defect.bounding_box.y * 100}%`,
                      width: `${defect.bounding_box.width * 100}%`,
                      height: `${defect.bounding_box.height * 100}%`
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Bảng đối chiếu khung nhận diện giữa 2 đợt trong CSDL */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-[var(--surface-subtle)] rounded-lg border border-[var(--border)] text-xs">
            <div>
              <span className="text-[var(--text-muted)] text-[11px] block">Khung bao Chu kỳ T-1</span>
              <span className="font-mono font-bold text-[var(--text-secondary)]">{prevBbox ? `(${prevBbox.x.toFixed(2)}, ${prevBbox.y.toFixed(2)}, ${prevBbox.width.toFixed(2)}, ${prevBbox.height.toFixed(2)})` : 'Chưa cập nhật'}</span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] text-[11px] block">Khung bao Chu kỳ T0</span>
              <span className="font-mono font-bold text-[var(--foreground)]">
                ({defect.bounding_box.x.toFixed(2)}, {defect.bounding_box.y.toFixed(2)},{' '}
                {defect.bounding_box.width.toFixed(2)}, {defect.bounding_box.height.toFixed(2)})
              </span>
            </div>
            <div>
              <span className="text-[var(--text-muted)] text-[11px] block">Độ tin cậy AI (T0)</span>
              <span className="font-mono font-bold text-[var(--accent-ink)]">
                {(defect.confidence_score * 100).toFixed(1)}% ({defect.fixture_version || 'Chưa cập nhật'})
              </span>
            </div>
          </div>
        </div>
      ) : (
        /* TRƯỜNG HỢP CHỈ CÓ 1 CHU KỲ TRONG CSDL (BASELINE T0) */
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--border)] flex-wrap">
            <div className="flex items-center gap-2">
              <Icon name="history_toggle_off" size={18} className="text-[var(--text-muted)]" />
              <span className="text-xs font-semibold text-[var(--foreground)]">
                Ghi nhận mốc chuẩn Baseline từ CSDL ({epochCurrLabel})
              </span>
            </div>
            <span className="text-[10px] font-bold text-[var(--text-secondary)] bg-[var(--surface-subtle)] px-2 py-0.5 rounded border border-[var(--border)]">
              Mốc chuẩn T0
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-[var(--text-muted)] block">
                Dữ liệu khảo sát kỳ trước (T-1)
              </span>
              <div className="rounded-lg border border-dashed border-[var(--border)] aspect-video bg-[var(--surface-subtle)] flex flex-col items-center justify-center p-4 text-center space-y-2">
                <div className="w-9 h-9 rounded-full bg-[var(--surface-muted)] flex items-center justify-center text-[var(--text-muted)]">
                  <Icon name="database" size={18} />
                </div>
                <div>
                  <span className="font-semibold text-xs text-[var(--text-secondary)] block">
                    Chưa có dữ liệu kỳ trước để so sánh
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">
                    Hồ sơ hiện tại chưa cung cấp nguồn kỳ trước hợp lệ.
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--foreground)]">{epochCurrLabel}</span>
              </div>
              <div className="relative rounded-lg overflow-hidden border border-[var(--border)] aspect-video bg-black">
                {defect.image_url && !currImgFailed ? (
                  <img
                    src={defect.image_url}
                    alt="Ảnh mốc chuẩn Baseline"
                    onError={() => setCurrImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  renderMissingEvidence(epochCurrLabel)
                )}
                <div
                  className="absolute border-2 border-[#f97316] bg-[#f97316]/20 rounded pointer-events-none"
                  style={{
                    left: `${defect.bounding_box.x * 100}%`,
                    top: `${defect.bounding_box.y * 100}%`,
                    width: `${defect.bounding_box.width * 100}%`,
                    height: `${defect.bounding_box.height * 100}%`
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default DefectTemporalComparison
