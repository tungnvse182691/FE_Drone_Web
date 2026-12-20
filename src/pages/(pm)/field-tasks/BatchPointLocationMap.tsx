import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RouteMap, type RouteGpsMarker } from '@/components/maps/TaskRouteMap'
import { utm48NToWgs84, wgs84ToUtm48N } from '@/api/services/alignmentService'
import { exportError } from '@/api/services/projectExportService'
import type { BackendDefectDto } from '@/api/services/surveyService'
import { useAuthStore } from '@/store/authStore'
import {
  chainageReference,
  metricMapCoordinates,
  snapChainage,
  stationKmLabel,
} from '@/utils/proposalMapChainage'
import type { ProposedLocation } from '@/utils/taskLocationInstructions'
import { defectGpsPoint } from '../drone-review/detectionLocation'
import { readProposalMapContext } from '../repair-proposals/proposalChainageContext'

const meters = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 3 })

export interface BatchPointLocationMapProps {
  projectId: string
  defectId: string
  defect: BackendDefectDto
  routeVersionId: string
  segmentSetId: string
  selected: ProposedLocation | null
  disabled?: boolean
  onSelect: (location: ProposedLocation | null) => void
}

/**
 * Bản đồ chọn vị trí đề xuất cho 1 điểm đo trong luồng Giao lô đo đạc:
 * - Tái sử dụng RouteMap + readProposalMapContext + chainageReference + snapChainage của luồng đo lẻ.
 * - Chỉ hiển thị tuyến của lỗi hiện tại và đúng 1 ghim GPS hồ sơ của lỗi đó (không fallback ảnh/drone/crew).
 * - Chỉ chọn bằng click hoặc kích hoạt bàn phím ngay trên ghim; không click vùng trống tạo vị trí tùy ý.
 */
export const BatchPointLocationMap: React.FC<BatchPointLocationMapProps> = ({
  projectId,
  defectId,
  defect,
  routeVersionId,
  segmentSetId,
  selected,
  disabled = false,
  onSelect,
}) => {
  const epoch = useAuthStore((s) => s.authEpoch)
  const context = useQuery({
    queryKey: ['batch-point-location-map', epoch, projectId, defectId, routeVersionId, segmentSetId],
    queryFn: ({ signal }) => readProposalMapContext(projectId, defectId, segmentSetId, signal),
    enabled: Boolean(projectId && defectId && segmentSetId),
    staleTime: 0,
    retry: false,
  })

  const data = context.data

  const display = useMemo(() => {
    if (!data) return null
    const geometry = data.geometry
    const wgs84 = geometry.wgs84Centerline
    if (
      wgs84?.type === 'LineString' &&
      wgs84.coordinates &&
      wgs84.coordinates.length >= 2 &&
      wgs84.coordinates.every(
        (p) =>
          Array.isArray(p) &&
          p.length === 2 &&
          p.every(Number.isFinite) &&
          Math.abs(p[0]) <= 180 &&
          Math.abs(p[1]) <= 90,
      )
    ) {
      return { coords: wgs84.coordinates as [number, number][], error: '' }
    }
    try {
      return { coords: metricMapCoordinates(geometry).map((p) => utm48NToWgs84(...p)), error: '' }
    } catch (e) {
      return { coords: null, error: exportError(e) }
    }
  }, [data])

  const evaluation = useMemo(() => {
    if (!data) return null
    if (defect.roadSectionVersionId !== routeVersionId) {
      return {
        gps: null,
        candidate: null as ProposedLocation | null,
        reason: 'Phiên bản tuyến của hồ sơ lỗi không khớp phạm vi đang chọn.',
        reference: null,
      }
    }
    const gps = defectGpsPoint(defect.geometry)
    if (!gps) {
      return {
        gps: null,
        candidate: null as ProposedLocation | null,
        reason: 'Hồ sơ lỗi chưa có tọa độ GPS hợp lệ để xác định vị trí đề xuất.',
        reference: null,
      }
    }
    if (gps.lng < 102 || gps.lng > 108 || gps.lat < 0 || gps.lat > 84) {
      return {
        gps,
        candidate: null as ProposedLocation | null,
        reason: 'Tọa độ GPS hồ sơ nằm ngoài vùng chiếu hệ tọa độ tuyến (UTM 48N).',
        reference: null,
      }
    }
    let ref: ReturnType<typeof chainageReference>
    try {
      ref = chainageReference(data.geometry)
    } catch (e) {
      return {
        gps,
        candidate: null as ProposedLocation | null,
        reason: exportError(e),
        reference: null,
      }
    }
    try {
      const utm = wgs84ToUtm48N(gps.lng, gps.lat)
      const snapped = snapChainage(ref, [utm.x, utm.y])
      const matchedSegments = data.segments.filter(
        (s) => snapped.stationMeters >= s.startStationMeters && snapped.stationMeters <= s.endStationMeters,
      )
      const candidate: ProposedLocation = {
        kind: 'measure',
        stationMeters: snapped.stationMeters,
        geometricOffsetMeters: snapped.geometricOffsetMeters,
        segmentSequence: matchedSegments.length === 1 ? matchedSegments[0].sequence : null,
      }
      return { gps, candidate, reason: '', reference: ref }
    } catch (e) {
      return {
        gps,
        candidate: null as ProposedLocation | null,
        reason: exportError(e),
        reference: ref,
      }
    }
  }, [data, defect.geometry, defect.roadSectionVersionId, routeVersionId])

  const markers: RouteGpsMarker[] = useMemo(() => {
    if (!evaluation?.gps) return []
    const canSelect = Boolean(evaluation.candidate) && !disabled
    const isSelected = Boolean(selected)
    return [
      {
        point: [evaluation.gps.lng, evaluation.gps.lat],
        label: isSelected ? 'Đã chọn vị trí' : canSelect ? 'Chọn vị trí' : 'Vị trí GPS hồ sơ',
        defect: true,
        active: isSelected,
        onClick: canSelect
          ? () => {
              if (evaluation.candidate) onSelect(evaluation.candidate)
            }
          : undefined,
      },
    ]
  }, [evaluation, disabled, selected, onSelect])

  return (
    <div className="space-y-2.5 text-xs" data-testid="batch-point-location-map">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[var(--foreground)]">Vị trí đề xuất trên tuyến (tùy chọn)</span>
        {selected && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={() => onSelect(null)}
          >
            Bỏ chọn
          </Button>
        )}
      </div>

      {context.isPending && (
        <p role="status" className="text-[var(--text-secondary)]">
          Đang tải bản đồ tuyến và vị trí hồ sơ lỗi…
        </p>
      )}

      {context.isError && (
        <p role="alert" className="text-[var(--danger)]">
          {exportError(context.error)}{' '}
          <button type="button" className="underline cursor-pointer" onClick={() => void context.refetch()}>
            Thử lại
          </button>
        </p>
      )}

      {data && (
        <>
          <p className="text-[var(--text-secondary)]">
            Tuyến: <strong className="text-[var(--foreground)]">{data.road.name || data.road.code}</strong>
            {evaluation?.gps && (
              <>
                {' '}· GPS hồ sơ: <span className="font-mono">{evaluation.gps.lat.toFixed(6)}, {evaluation.gps.lng.toFixed(6)}</span>
              </>
            )}
          </p>

          {display?.error && <p role="alert" className="text-[var(--danger)]">{display.error}</p>}

          {display?.coords && (
            <RouteMap
              key={`${projectId}:${defectId}:${routeVersionId}:${segmentSetId}`}
              singlePoint
              pinOnlyMode
              coords={display.coords}
              segments={data.segments}
              markers={markers}
              sourcesReady={!context.isPending}
              reference={evaluation?.reference ?? null}
              start={null}
              end={null}
              onPick={() => {}}
            />
          )}

          {evaluation?.reason && (
            <p role="alert" data-testid="batch-location-invalid-reason" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-300">
              {evaluation.reason}
            </p>
          )}

          {!evaluation?.reason && selected && (
            <div
              role="status"
              data-testid="batch-location-selected"
              className="rounded-lg border border-[var(--accent-border)] bg-[var(--accent-subtle)] px-3 py-2 space-y-0.5 text-[var(--foreground)]"
            >
              <p className="font-semibold text-[var(--accent-ink)]">Đã chọn vị trí</p>
              <p className="font-mono">
                {stationKmLabel(selected.stationMeters)} · Lý trình: {meters(selected.stationMeters)} m · Dọc tuyến: {meters(selected.geometricOffsetMeters)} m
                {selected.segmentSequence != null ? ` · Phân đoạn ${selected.segmentSequence}` : ''}
              </p>
            </div>
          )}

          {!evaluation?.reason && !selected && evaluation?.candidate && (
            <p className="text-[var(--text-muted)]">
              Nhấn trực tiếp vào ghim GPS hồ sơ trên bản đồ (hoặc chọn bằng bàn phím) để chọn vị trí đề xuất ({stationKmLabel(evaluation.candidate.stationMeters)}).
            </p>
          )}
        </>
      )}
    </div>
  )
}

export default BatchPointLocationMap
