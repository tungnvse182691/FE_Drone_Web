import React, { useState, useEffect } from 'react'
import { FileCode2, MapPin, Save } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { BranchItem } from './types'
import {
  parseBranchCoordinates,
  branchKmPoints,
  branchJunction,
  prepareBranchPreview,
} from './alignmentBranchHelpers'

export interface AlignmentAddBranchModalProps {
  isOpen: boolean
  onClose: () => void
  onAddBranch: (branch: BranchItem) => void
  mainlineLengthKm: number
  stationOriginKm: number
  currentCoords?: [number, number][]
  currentKmPoints?: number[]
  onStartPickOnMap?: (
    initCoords: [number, number][],
    onFinish: (coords: [number, number][]) => void,
  ) => void
}

export const AlignmentAddBranchModal: React.FC<AlignmentAddBranchModalProps> = ({
  isOpen,
  onClose,
  onAddBranch,
  currentCoords = [],
  currentKmPoints = [],
}) => {
  const [name, setName] = useState('')
  const [, setRoadWidthM] = useState<number>(Number.NaN)
  const [roadWidthMText, setRoadWidthMText] = useState<string>('')
  const [, setLaneCount] = useState<number>(Number.NaN)
  const [laneCountText, setLaneCountText] = useState<string>('')
  const [surfaceMaterial, setSurfaceMaterial] = useState<string>('')
  const [branchCoordsText, setBranchCoordsText] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setName('')
      setBranchCoordsText('')
      setErrorMessage(null)
      setRoadWidthM(Number.NaN)
      setRoadWidthMText('')
      setLaneCount(Number.NaN)
      setLaneCountText('')
      setSurfaceMaterial('')
    }
  }, [isOpen])

  let parsedPoints: [number, number][] = []
  try {
    parsedPoints = parseBranchCoordinates(branchCoordsText)
  } catch {
    /* Submit reports the precise invalid field. */
  }
  const points = branchKmPoints(parsedPoints)
  const autoCalculatedLengthKm = parsedPoints.length ? points[points.length - 1] : Number.NaN
  const detectedStation = branchJunction(parsedPoints, currentCoords, currentKmPoints)

  const handleLoadSampleCoords = () =>
    setErrorMessage('Không nạp tuyến mẫu. Hãy nhập tọa độ nhánh có nguồn; không tự nối hoặc bo cong.')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)
    try {
      const branch = prepareBranchPreview(
        {
          id: 'br-' + crypto.randomUUID(),
          name,
          coords: parseBranchCoordinates(branchCoordsText),
          roadWidthM: Number(roadWidthMText),
          laneCount: Number(laneCountText),
          surfaceMaterial,
        },
        currentCoords,
        currentKmPoints,
      )
      onAddBranch(branch)
      setBranchCoordsText('')
      onClose()
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Không kiểm tra được dữ liệu nhánh.')
    }
  }

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={onClose}
      breadcrumbs={[
        { label: 'Hình học tuyến', onClick: onClose },
        { label: 'Tạo tuyến nhánh' },
      ]}
      title="Tạo tuyến nhánh mới"
      subtitle="Xem trước tim tuyến nhánh bằng tọa độ WGS84 — cục bộ trước khi trình."
      backLabel="Quay lại"
    >
      <div className="max-w-2xl rg-holo-card p-6 space-y-4 text-xs">
        {errorMessage && <ErrorState title="Dữ liệu tuyến nhánh" message={errorMessage} />}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label className="rg-label">Tên tuyến nhánh *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rg-field w-full font-medium"
              placeholder="Ví dụ: Tuyến nhánh kết nối ĐT.725..."
            />
          </div>

          <div className="p-4 rounded-xl bg-[var(--rg-surface-subtle)] border border-[var(--rg-border)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[var(--rg-text)] flex items-center gap-1.5 text-xs">
                <MapPin className="w-4 h-4 text-[#f97316]" />
                <span>Danh sách tọa độ GPS [Kinh độ, Vĩ độ] *</span>
              </span>
              <ArcButton type="button" variant="ghost" size="sm" onClick={handleLoadSampleCoords}>
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Nạp mẫu GPS</span>
              </ArcButton>
            </div>

            <textarea
              rows={5}
              required
              value={branchCoordsText}
              onChange={(e) => setBranchCoordsText(e.target.value)}
              placeholder={`Dán danh sách tọa độ (mỗi dòng 1 điểm [Kinh độ, Vĩ độ]):\n108.105400, 16.258900\n108.112000, 16.264000\n108.118500, 16.269500`}
              className="rg-field w-full font-mono text-[11px]"
            />

            {parsedPoints.length >= 2 ? (
              <div className="space-y-1.5 bg-[#f97316]/10 border border-[#f97316]/35 p-3 rounded-xl text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--rg-text)]">
                    Đã nhận diện {parsedPoints.length} điểm GPS
                  </span>
                  <span className="font-mono font-bold text-[#f97316]">
                    Chiều dài:{' '}
                    {autoCalculatedLengthKm >= 1
                      ? `${autoCalculatedLengthKm.toFixed(2)} km`
                      : `${Math.round(autoCalculatedLengthKm * 1000)} m`}
                  </span>
                </div>
                {detectedStation && (
                  <div className="flex items-center justify-between text-[var(--rg-text-secondary)] text-[11px]">
                    <span>Điểm rẽ từ tim trục chính:</span>
                    <strong className="text-[var(--rg-text)] font-mono">
                      {detectedStation.stationText} (cách {detectedStation.distanceMeters}m)
                    </strong>
                  </div>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-[var(--rg-text-muted)] block">
                Nhập tối thiểu 2 điểm tọa độ để tự động tính chiều dài và vị trí tách làn.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="rg-label">Bề rộng W (m) *</label>
              <input
                type="number"
                step="0.5"
                min="3.0"
                max="60.0"
                required
                value={roadWidthMText}
                onChange={(e) => {
                  setRoadWidthMText(e.target.value)
                  const v = parseFloat(e.target.value)
                  if (!isNaN(v)) setRoadWidthM(v)
                }}
                className="rg-field w-full font-mono font-bold"
              />
            </div>
            <div>
              <label className="rg-label">Số làn xe *</label>
              <input
                type="number"
                min="1"
                max="8"
                required
                value={laneCountText}
                onChange={(e) => {
                  setLaneCountText(e.target.value)
                  const v = parseInt(e.target.value)
                  if (!isNaN(v)) setLaneCount(v)
                }}
                className="rg-field w-full font-mono font-bold"
              />
            </div>
          </div>

          <div>
            <label className="rg-label">Vật liệu mặt đường</label>
            <input
              type="text"
              value={surfaceMaterial}
              onChange={(e) => setSurfaceMaterial(e.target.value)}
              className="rg-field w-full"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
            <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
              Hủy
            </ArcButton>
            <ArcButton type="submit" variant="primary" size="sm">
              <Save className="w-3.5 h-3.5" />
              <span>Thêm nhánh xem trước (chưa lưu)</span>
            </ArcButton>
          </div>
        </form>
      </div>
    </PageModalSlot>
  )
}
