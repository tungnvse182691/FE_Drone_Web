import React, { useEffect, useMemo, useState } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/arc/button/button'
import { RouteMap, type RouteGpsMarker } from '@/components/maps/TaskRouteMap'
import { utm48NToWgs84 } from '@/api/services/alignmentService'
import { defectSourcesService } from '@/api/services/defectSourcesService'
import { exportError } from '@/api/services/projectExportService'
import type { BackendDefectDto } from '@/api/services/surveyService'
import { useAuthStore } from '@/store/authStore'
import {
  chainageAtStation,
  chainageReference,
  metricMapCoordinates,
  stationKmLabel,
} from '@/utils/proposalMapChainage'
import type { ProposedLocation } from '@/utils/taskLocationInstructions'
import { batchLocationAt, batchRecordGps, batchSourceGps, evaluateBatchPointLocation } from './batchPointLocation'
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
  onSelect: (location: ProposedLocation | null, isDroneReference?: boolean) => void
}

/**
 * Bản đồ chọn vị trí đề xuất cho 1 điểm đo trong luồng Giao lô đo đạc:
 * - Tái sử dụng RouteMap + readProposalMapContext + chainageReference + snapChainage của luồng đo lẻ.
 * - Hiển thị một ghim của lỗi đang chỉnh: vị trí hồ sơ hoặc GPS Drone tham khảo từ nguồn AI của chính lỗi đó.
 * - Chọn từ ghim GPS hoặc chỉnh lý trình theo phạm vi tuyến hiện hành.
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
  const [manualStation, setManualStation] = useState('')
  const [stationError, setStationError] = useState('')
  const epoch = useAuthStore((s) => s.authEpoch)
  const context = useQuery({
    queryKey: ['batch-point-location-map', epoch, projectId, defectId, routeVersionId, segmentSetId],
    queryFn: ({ signal }) => readProposalMapContext(projectId, defectId, segmentSetId, signal),
    enabled: Boolean(projectId && defectId && segmentSetId),
    staleTime: 0,
    retry: false,
  })

  const data = context.data
  const matchesRoute = defect.roadSectionVersionId === routeVersionId
  const recordGps = useMemo(() => batchRecordGps(defect.geometry), [defect.geometry])
  const sources = useInfiniteQuery({
    queryKey: ['defect-sources', epoch, projectId, defectId],
    queryFn: ({ signal, pageParam }) => defectSourcesService.page(projectId, defectId, pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last, _pages, _param, prior) => last.nextCursor && !prior.includes(last.nextCursor) ? last.nextCursor : undefined,
    enabled: matchesRoute && !recordGps,
    staleTime: 30_000,
    retry: false,
  })
  const pages = sources.data?.pages
  const gps = useMemo(() => recordGps || batchSourceGps(pages?.[0], pages?.flatMap(page => page.items)), [recordGps, pages])

  const { fetchNextPage, hasNextPage, isError, isFetching, isPending } = sources
  const needsMoreSources = matchesRoute && !gps && hasNextPage
  useEffect(() => {
    if (needsMoreSources && !isFetching && !isError) void fetchNextPage()
  }, [needsMoreSources, isFetching, isError, fetchNextPage])
  const locating = matchesRoute && !gps && !isError && (isPending || needsMoreSources)
  const locationError = matchesRoute && !recordGps && isError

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
    if (!matchesRoute || data.road.currentVersionId !== routeVersionId) {
      return {
        gps: null,
        candidate: null as ProposedLocation | null,
        reason: 'Phiên bản tuyến của hồ sơ lỗi không khớp phạm vi đang chọn.',
        reference: null,
      }
    }
    if (!gps && (locating || locationError)) return null
    if (!gps) {
      return {
        gps: null,
        candidate: null as ProposedLocation | null,
        reason: 'Hồ sơ lỗi chưa có tọa độ GPS hợp lệ để xác định vị trí đề xuất.',
        reference: null,
      }
    }
    return evaluateBatchPointLocation(gps, data.geometry, data.segments)
  }, [data, matchesRoute, routeVersionId, gps, locating, locationError])

  const markers: RouteGpsMarker[] = useMemo(() => {
    if (!evaluation?.gps) return []
    const canSelect = Boolean(evaluation.candidate) && !disabled
    const isSelected = Boolean(selected && selected.stationMeters === evaluation.candidate?.stationMeters)
    return [
      {
        point: [evaluation.gps.lng, evaluation.gps.lat],
        label: evaluation.gps.isDroneReference
          ? 'GPS Drone (tham khảo)'
          : isSelected ? 'Đã chọn vị trí' : canSelect ? 'Chọn vị trí' : 'Vị trí GPS hồ sơ',
        defect: !evaluation.gps.isDroneReference,
        active: isSelected,
        onClick: canSelect
          ? () => {
              if (evaluation.candidate) {
                setStationError('')
                onSelect(evaluation.candidate, evaluation.gps?.isDroneReference)
              }
            }
          : undefined,
      },
    ]
  }, [evaluation, disabled, selected, onSelect])

  function applyStation() {
    if (!data || context.isError || !matchesRoute || data.road.currentVersionId !== routeVersionId) return
    try {
      const at = chainageAtStation(chainageReference(data.geometry), Number(manualStation))
      onSelect(batchLocationAt(at, data.segments))
      setStationError('')
      setManualStation('')
    } catch (failure) {
      setStationError(exportError(failure))
    }
  }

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
            onClick={() => { setStationError(''); onSelect(null) }}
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
                {' '}· {evaluation.gps.isDroneReference ? 'GPS Drone (tham khảo)' : 'GPS hồ sơ'}: <span className="font-mono">{evaluation.gps.lat.toFixed(6)}, {evaluation.gps.lng.toFixed(6)}</span>
              </>
            )}
          </p>

          {locating && <p role="status" className="text-[var(--text-secondary)]">Đang đọc tọa độ của lỗi…</p>}
          {locationError && (
            <p role="alert" className="text-[var(--danger)]">
              Không tải được tọa độ của lỗi: {exportError(sources.error)}{' '}
              <button type="button" className="underline" onClick={() => void (sources.isFetchNextPageError ? fetchNextPage() : sources.refetch())}>Thử lại</button>
            </p>
          )}

          {display?.error && <p role="alert" className="text-[var(--danger)]">{display.error}</p>}

          {display?.coords && (
            <RouteMap
              key={`${projectId}:${defectId}:${routeVersionId}:${segmentSetId}`}
              singlePoint
              pinOnlyMode
              coords={display.coords}
              segments={data.segments}
              markers={markers}
              sourcesReady={!locating && !locationError}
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

          {matchesRoute && data.road.currentVersionId === routeVersionId && selected && (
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

          {!context.isError && matchesRoute && data.road.currentVersionId === routeVersionId && (
            <details className="space-y-2">
              <summary className="rg-link cursor-pointer">Chỉnh lý trình đề xuất</summary>
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1">
                  Lý trình (m)
                  <input className="rg-field" type="number" step="any" placeholder={selected?.stationMeters.toString()}
                    value={manualStation} disabled={disabled} onChange={event => { setManualStation(event.target.value); setStationError('') }} />
                </label>
                <Button type="button" size="sm" variant="secondary" disabled={disabled || !manualStation.trim()} onClick={applyStation}>
                  Áp dụng
                </Button>
              </div>
              {stationError && <p role="alert" className="text-[var(--danger)]">{stationError}</p>}
            </details>
          )}

          {!evaluation?.reason && !selected && evaluation?.candidate && (
            <p className="text-[var(--text-muted)]">
              {evaluation.gps?.isDroneReference
                ? 'Bấm ghim để dùng lý trình tham khảo. Đội đo đạc cần đối chiếu vị trí ngoài hiện trường.'
                : 'Bấm ghim để chọn vị trí đo đề xuất.'}{' '}
              ({stationKmLabel(evaluation.candidate.stationMeters)})
            </p>
          )}
        </>
      )}
    </div>
  )
}

export default BatchPointLocationMap
