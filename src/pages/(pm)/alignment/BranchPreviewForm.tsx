import React, { useState, useEffect } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { RgInput, RgNumberField, RgTextarea, StickyFormFooter } from '../../../components/ui/FormControls'
import { BranchItem } from './types'
import {
  parseBranchCoordinates,
  branchKmPoints,
  branchJunction,
  prepareBranchPreview,
} from './alignmentBranchHelpers'

export interface BranchPreviewFormProps {
  isOpen: boolean
  onClose: () => void
  onAddBranch: (branch: BranchItem) => void
  currentCoords: [number, number][]
  currentKmPoints: number[]

}

export const BranchPreviewForm: React.FC<BranchPreviewFormProps> = ({
  isOpen,
  onClose,
  onAddBranch,
  currentCoords = [],
  currentKmPoints = [],
}) => {
  const [name, setName] = useState('')
  const [roadWidthMText, setRoadWidthMText] = useState<string>('')
  const [laneCountText, setLaneCountText] = useState<string>('')
  const [surfaceMaterial, setSurfaceMaterial] = useState<string>('')
  const [branchCoordsText, setBranchCoordsText] = useState<string>('')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setName('')
      setBranchCoordsText('')
      setErrorMessage(null)
      setRoadWidthMText('')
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
    <PageModalSlot presentation="dialog" size="md"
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
      <form onSubmit={handleSubmit} className="panel max-w-xl grid gap-4 p-5">
        <p role="note">Chỉ xem trước cục bộ (chưa lưu máy chủ). Nhánh này chưa được trình hoặc công bố.</p>
        <RgInput label="Tên nhánh" required value={name} onValueChange={setName}/>
        <RgTextarea label="Tọa độ GPS (kinh độ, vĩ độ), mỗi dòng một điểm" rows={5} required value={branchCoordsText} onValueChange={setBranchCoordsText}/>
        {parsedPoints.length >= 2 && <p>{parsedPoints.length} điểm · {Math.round(autoCalculatedLengthKm * 1000)} m · {detectedStation?.stationText || 'Chưa có điểm rẽ'}</p>}
        <div className="grid grid-cols-2 gap-3">
          <RgNumberField mode="input" label="Bề rộng" required unit="m" min={0.1} value={roadWidthMText} onValueChange={setRoadWidthMText}/>
          <RgNumberField mode="input" label="Số làn xe" required min={1} max={8} value={laneCountText} onValueChange={setLaneCountText}/>
        </div>
        <RgInput label="Vật liệu mặt đường" value={surfaceMaterial} onValueChange={setSurfaceMaterial}/>
        {errorMessage && <p role="alert">{errorMessage}</p>}
        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" onClick={onClose}>Hủy</ArcButton>
          <ArcButton type="submit">Thêm nhánh xem trước</ArcButton>
        </StickyFormFooter>
      </form>
    </PageModalSlot>
  )
}
