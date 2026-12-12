import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { RgSelect } from '../../../components/ui/FormControls'
import { Button as ArcButton } from '@/components/arc/button/button'
import { useAuthStore } from '../../../store/authStore'
import { pendingPavement, pendingAsBuilt, replayPavement, replayAsBuilt, completePavement, completeAsBuilt } from '../../../api/services/pavementCommands'
import { alignmentService } from '../../../api/services/alignmentService'
import { mapPublicationService } from '../../../api/services/mapPublicationService'
import { pavementService } from '../../../api/services/pavementService'
import { buildSavedPavement } from './savedPavementDisplay'
import { displayStatus, layerLabel, pavementSizeLabel, readableTime } from './alignmentLabels'

interface Props {
  projectId: string
  roadSectionId: string
  routeVersionId: string
  segmentSetId: string
  readOnly: boolean
}

export function LegacyPavementPanel({ projectId, roadSectionId, routeVersionId, segmentSetId, readOnly }: Props) {
  const [params, setParams] = useSearchParams()
  const actor = useAuthStore(state => state.user?.id)
  const epoch = useAuthStore(state => state.authEpoch)
  const layoutId = params.get('layoutId') || ''
  const publicationId = params.get('publicationId') || ''
  const [open, setOpen] = useState(Boolean(layoutId || publicationId))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pins = { projectId, roadSectionId, routeVersionId, segmentSetId }
  const publicationPins = { projectId, routeVersionId, segmentSetId, layoutRevisionId: layoutId }
  const key = ['legacy-pavement', epoch, actor, projectId, roadSectionId, routeVersionId, segmentSetId]
  const enabled = open && Boolean(actor && roadSectionId && routeVersionId && segmentSetId)
  const layouts = useQuery({
    queryKey: [...key, 'list'],
    queryFn: () => pavementService.list(pins),
    enabled: enabled && !layoutId && !publicationId,
    retry: false,
  })
  const layout = useQuery({
    queryKey: [...key, 'layout', layoutId],
    queryFn: async () => {
      const { snapshot: value } = await pavementService.readConfiguration(projectId, layoutId)
      await pavementService.layoutRoute(projectId, value, roadSectionId, routeVersionId, segmentSetId)
      return value
    },
    enabled: enabled && Boolean(layoutId),
    retry: false,
  })
  const manifest = useQuery({
    queryKey: [...key, 'publication', layoutId, publicationId],
    queryFn: () => mapPublicationService.read(publicationPins, publicationId),
    enabled: enabled && Boolean(publicationId && layout.data),
    retry: false,
  })
  const matches = (held: { pins: { routeVersionId: string; segmentSetId: string; roadSectionId?: string } } | null) =>
    held?.pins.routeVersionId === routeVersionId && held.pins.segmentSetId === segmentSetId &&
      (!held.pins.roadSectionId || held.pins.roadSectionId === roadSectionId)
  const journal = (() => {
    if (!open || !actor || readOnly) return null
    try {
      const planned = pendingPavement(projectId)
      const asBuilt = pendingAsBuilt(projectId)
      const publication = mapPublicationService.pending(projectId)
      if (planned) return { kind: 'planned' as const, held: planned, layoutId: planned.receipt?.id }
      if (asBuilt) return { kind: 'asBuilt' as const, held: asBuilt, layoutId: asBuilt.receipt?.id || asBuilt.sourcePlanId }
      if (publication?.pins.projectId === projectId) return { kind: 'publication' as const, held: publication, layoutId: publication.pins.layoutRevisionId, publicationId: publication.receipt?.publicationId }
      return null
    } catch (cause) {
      return { kind: 'error' as const, message: (cause as Error).message }
    }
  })()

  const openLayout = (id: string, publication = '') => {
    setParams(current => {
      if (current.get('roadSectionId') !== roadSectionId || current.get('routeVersionId') !== routeVersionId ||
          current.get('segmentSetId') !== segmentSetId || useAuthStore.getState().authEpoch !== epoch ||
          useAuthStore.getState().user?.id !== actor) return current
      const next = new URLSearchParams(current)
      if (id) next.set('layoutId', id)
      else next.delete('layoutId')
      if (publication) next.set('publicationId', publication)
      else next.delete('publicationId')
      return next
    })
  }

  const recover = async () => {
    if (!journal || journal.kind === 'error' || journal.held.rejected || busy || readOnly) return
    setBusy(true)
    setError('')
    try {
      if (!matches(journal.held)) {
        const target = journal.held.pins
        let sectionId = 'roadSectionId' in target ? target.roadSectionId : ''
        if (!sectionId) {
          const pkg = await alignmentService.fetchGeometryPackage(projectId, {
            routeVersionId: target.routeVersionId, segmentSetId: target.segmentSetId,
          })
          if (pkg?.schemaVersion !== 'anh01.geometry.v1' || pkg.projectId !== projectId ||
              pkg.route?.projectId !== projectId || pkg.route.routeVersionId !== target.routeVersionId ||
              pkg.segmentSet?.id !== target.segmentSetId || pkg.segmentSet.routeVersionId !== target.routeVersionId) {
            throw new Error('Chưa đọc được đúng phạm vi của lệnh BTXM đang chờ.')
          }
          sectionId = pkg.route.roadSectionId ?? ''
        }
        if (!sectionId) throw new Error('Lệnh BTXM đang chờ thiếu tuyến đường.')
        setParams(current => {
          if (useAuthStore.getState().authEpoch !== epoch || useAuthStore.getState().user?.id !== actor ||
              current.get('roadSectionId') !== params.get('roadSectionId') ||
              current.get('routeVersionId') !== params.get('routeVersionId') ||
              current.get('segmentSetId') !== params.get('segmentSetId')) return current
          const next = new URLSearchParams(current)
          next.delete('draftId'); next.delete('newDraftSectionId'); next.delete('newDraftVersionId')
          next.set('roadSectionId', sectionId); next.set('routeVersionId', target.routeVersionId)
          next.set('segmentSetId', target.segmentSetId)
          if (journal.layoutId) next.set('layoutId', journal.layoutId)
          else next.delete('layoutId')
          if (journal.kind === 'publication' && journal.publicationId) next.set('publicationId', journal.publicationId)
          else next.delete('publicationId')
          return next
        })
        return
      }
      if (journal.kind === 'publication') {
        const held = mapPublicationService.pending(projectId)
        if (!held || !matches(held)) throw new Error('Lệnh công bố đã đổi phạm vi.')
        const source = await pavementService.read(projectId, held.pins.layoutRevisionId)
        if (useAuthStore.getState().authEpoch !== epoch) return
        const result = await mapPublicationService.replay(source, roadSectionId)
        openLayout(source.id, result.publicationId)
      } else {
        const held = journal.kind === 'planned' ? pendingPavement(projectId) : pendingAsBuilt(projectId)
        if (!matches(held)) throw new Error('Lệnh BTXM đã đổi phạm vi.')
        const result = await (journal.kind === 'planned' ? replayPavement(projectId) : replayAsBuilt(projectId))
        const route = await pavementService.layoutRoute(projectId, result, roadSectionId, routeVersionId, segmentSetId)
        if (useAuthStore.getState().authEpoch !== epoch) return
        const configuration = journal.kind === 'asBuilt' ? (await pavementService.readConfiguration(projectId, result.id)).configuration : result
        if (useAuthStore.getState().authEpoch !== epoch) return
        buildSavedPavement(result, configuration?.layout ?? null, route.engineeringSrid, route.stationOriginMeters, route)
        if (journal.kind === 'planned') completePavement(projectId, result)
        else completeAsBuilt(projectId, result)
        openLayout(result.id)
      }
    } catch (cause) {
      const failure = cause as Error & { response?: { status: number; data?: { code?: string } } }
      setError(failure.response ? `Không đọc lại được lệnh BTXM (HTTP ${failure.response.status} ${failure.response.data?.code ?? ''}).` : failure.message)
    } finally {
      setBusy(false)
    }
  }

  const readError = layouts.error || layout.error || manifest.error
  return (
    <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className="rg-panel text-sm">
      <summary className="cursor-pointer font-semibold">Hồ sơ BTXM lịch sử</summary>
      {open && <div className="mt-3 space-y-2 text-sm text-[var(--text-secondary)]">
        {(layouts.isLoading || layout.isLoading || manifest.isLoading) && <p role="status">Đang đọc hồ sơ lịch sử…</p>}
        {layouts.data?.length === 0 && <p>Tuyến và bộ phân đoạn này chưa có hồ sơ BTXM.</p>}
        {layouts.data && layouts.data.length > 0 && !layoutId && <RgSelect
          label="Chọn hồ sơ"
          placeholder="Chọn theo loại và thời gian lưu"
          value=""
          options={layouts.data.map(row => ({ value: row.layoutId, label: `${displayStatus(row.kind)} · ${readableTime(row.createdAt)}` }))}
          onValueChange={id => openLayout(id)}
        />}
        {layout.data && <>
          <p>{displayStatus(layout.data.kind)} · {pavementSizeLabel(layout.data)} · {layout.data.geometry.slabs.length.toLocaleString('vi-VN')} tấm</p>
          <details>
            <summary className="cursor-pointer">Danh sách tấm đã lưu</summary>
            <ul className="mt-2 max-h-40 space-y-1 overflow-auto">
              {layout.data.geometry.slabs.map(slab => <li key={slab.key}>Tấm {slab.key}{slab.lengthMeters != null && slab.widthMeters != null
                ? ` · ${slab.lengthMeters.toLocaleString('vi-VN')} × ${slab.widthMeters.toLocaleString('vi-VN')} m`
                : slab.dimensionUnknownReason ? ` · ${slab.dimensionUnknownReason}` : ''}</li>)}
            </ul>
          </details>
        </>}
        {layoutId && <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => openLayout('')}>Về danh sách hồ sơ</ArcButton>}
        {manifest.data && <div>
          <p>{manifest.data.sampleOnly ? 'Bản đồ xem thử đã lưu' : 'Bản đồ đã công bố'}</p>
          <ul className="mt-1 space-y-1">{manifest.data.layers.map(layer => <li key={layer.key}>{layerLabel(layer.key)} · {displayStatus(layer.status)} · {layer.count.toLocaleString('vi-VN')}</li>)}</ul>
        </div>}
        {publicationId && !layoutId && <p role="alert">Thiếu hồ sơ BTXM nguồn của bản đồ đã ghim.</p>}
        {!enabled && !journal && <p>Chọn tuyến và bộ phân đoạn để đọc hồ sơ đã lưu.</p>}
        {journal?.kind === 'error' && <p role="alert">{journal.message}</p>}
        {journal && journal.kind !== 'error' && (journal.held.rejected
          ? <p role="status">Yêu cầu lịch sử đã bị từ chối và được giữ để đối chiếu.</p>
          : <ArcButton type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void recover()}>{busy ? 'Đang đối chiếu…' : matches(journal.held) ? 'Đối chiếu lệnh lịch sử đang chờ' : 'Mở hồ sơ của lệnh đang chờ'}</ArcButton>)}
        {readError && <p role="alert">{readError.message}</p>}
        {error && <p role="alert">{error}</p>}
      </div>}
    </details>
  )
}
