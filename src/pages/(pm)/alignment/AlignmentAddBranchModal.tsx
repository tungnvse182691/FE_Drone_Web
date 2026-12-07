import React, { useState, useEffect } from 'react'
import { FileCode2, MapPin, Save } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { RgInput, RgNumberField, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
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
        <p
          role="note"
          className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300"
        >
          <strong>Chỉ xem trước cục bộ (chưa lưu máy chủ):</strong> Tuyến nhánh tạo tại đây chỉ dùng để xem trước hình học trên trình duyệt và chưa được lưu/trình/công bố lên máy chủ.
        </p>
        {errorMessage && <ErrorState title="Dữ liệu tuyến nhánh" message={errorMessage} />}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <RgInput
            label="Tên tuyến nhánh"
            required
            value={name}
            onValueChange={setName}
            placeholder="Ví dụ: Tuyến nhánh kết nối ĐT.725..."
          />

          <div className="p-4 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[var(--foreground)] flex items-center gap-1.5 text-xs">
                <MapPin className="w-4 h-4 text-[var(--accent)]" />
                <span>Danh sách tọa độ GPS [Kinh độ, Vĩ độ] *</span>
              </span>
              <ArcButton type="button" variant="ghost" size="sm" onClick={handleLoadSampleCoords}>
                <FileCode2 className="w-3.5 h-3.5" />
                <span>Nạp mẫu GPS</span>
              </ArcButton>
            </div>

            <RgTextarea
              aria-label="Danh sách tọa độ GPS"
              rows={5}
              required
              value={branchCoordsText}
              onValueChange={setBranchCoordsText}
              placeholder={`Dán danh sách tọa độ (mỗi dòng 1 điểm [Kinh độ, Vĩ độ]):\n108.105400, 16.258900\n108.112000, 16.264000\n108.118500, 16.269500`}
              className="font-mono text-[11px]"
            />

            {parsedPoints.length >= 2 ? (
              <div className="space-y-1.5 bg-[var(--accent-subtle)] border border-[var(--accent-border)] p-3 rounded-xl text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--foreground)]">
                    Đã nhận diện {parsedPoints.length} điểm GPS
                  </span>
                  <span className="font-mono font-bold text-[var(--accent-ink)]">
                    Chiều dài:{' '}
                    {autoCalculatedLengthKm >= 1
                      ? `${autoCalculatedLengthKm.toFixed(2)} km`
                      : `${Math.round(autoCalculatedLengthKm * 1000)} m`}
                  </span>
                </div>
                {detectedStation && (
                  <div className="flex items-center justify-between text-[var(--text-secondary)] text-[11px]">
                    <span>Điểm rẽ từ tim trục chính:</span>
                    <strong className="text-[var(--foreground)] font-mono">
                      {detectedStation.stationText} (cách {detectedStation.distanceMeters}m)
                    </strong>
                  </div>
                )}
              </div>
            ) : (
              <span className="text-[11px] text-[var(--text-muted)] block">
                Nhập tối thiểu 2 điểm tọa độ để tự động tính chiều dài và vị trí tách làn.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <RgNumberField
              mode="input"
              label="Bề rộng W (m)"
              required
              unit="m"
              step={0.5}
              min={3.0}
              max={60.0}
              value={roadWidthMText}
              onValueChange={(raw) => {
                setRoadWidthMText(raw)
                const v = parseFloat(raw)
                if (!isNaN(v)) setRoadWidthM(v)
              }}
            />
            <RgNumberField
              mode="input"
              label="Số làn xe"
              required
              unit="làn"
              min={1}
              max={8}
              value={laneCountText}
              onValueChange={(raw) => {
                setLaneCountText(raw)
                const v = parseInt(raw)
                if (!isNaN(v)) setLaneCount(v)
              }}
            />
          </div>

          <RgInput
            label="Vật liệu mặt đường"
            value={surfaceMaterial}
            onValueChange={setSurfaceMaterial}
          />

          <StickyFormFooter>
            <ArcButton type="button" variant="secondary" size="sm" onClick={onClose}>
              Hủy
            </ArcButton>
            <ArcButton type="submit" variant="primary" size="sm">
              <Save className="w-3.5 h-3.5" />
              <span>Thêm nhánh xem trước (chưa lưu)</span>
            </ArcButton>
          </StickyFormFooter>
        </form>
      </div>
    </PageModalSlot>
  )
}
