import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import {
  projectRouteSetupService,
  parseRouteSetupError,
  type ProjectRouteCandidate,
  type ProjectRouteSelectionDto,
  type ProjectRouteW39Detail,
} from '../../../api/services/projectRouteSetupService'
import { formatQuantity } from '../../../utils/formatQuantity'

type Props = {
  projectId: string
  routeId?: string
  routeName?: string
  sectionNames?: Record<string, string>
  onClose: () => void
  onSaved?: (routeId: string) => void
}

type DraftRow = ProjectRouteSelectionDto & {
  label: string
  lengthMeters: number | null
}

function makeKey() {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `route-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function RouteSetupDialog({ projectId, routeId, routeName, sectionNames, onClose, onSaved }: Props) {
  const queryClient = useQueryClient()
  const isReplace = Boolean(routeId)
  const labelFor = (cand: Pick<ProjectRouteCandidate, 'roadSectionId' | 'name' | 'code'>) =>
    sectionNames?.[cand.roadSectionId] || (cand.name !== 'Đoạn đường' ? cand.name : '') || cand.code || routeName || 'Đoạn đường'

  const [candidates, setCandidates] = useState<ProjectRouteCandidate[]>([])
  const [routeDetail, setRouteDetail] = useState<ProjectRouteW39Detail | null>(null)
  const [selected, setSelected] = useState<DraftRow[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [errorOrdinal, setErrorOrdinal] = useState<number | undefined>(undefined)
  const [needsConflictReload, setNeedsConflictReload] = useState(false)
  const [successMsg, setSuccessMsg] = useState('')

  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null)
  const initializedRef = useRef(false)

  const loadData = useCallback(async (preserveDraft: boolean, signal?: AbortSignal) => {
    setLoading(true)
    setLoadError('')
    try {
      const [candidateList, w39] = await Promise.all([
        projectRouteSetupService.listCandidates(projectId, signal),
        routeId ? projectRouteSetupService.readRoute(projectId, routeId, signal) : Promise.resolve(null),
      ])
      if (signal?.aborted) return
      setCandidates(candidateList)
      setRouteDetail(w39)
      setNeedsConflictReload(false)

      if (!preserveDraft && !initializedRef.current) {
        initializedRef.current = true
        if (w39 && w39.sections.length > 0) {
          const seen = new Set<string>()
          const initial: DraftRow[] = []
          for (const sec of w39.sections) {
            const secId = sec.roadSectionId || sec.sectionId || ''
            if (!secId || seen.has(secId)) continue
            seen.add(secId)
            const cand = candidateList.find(c => c.roadSectionId === secId)
            const verId = cand?.roadSectionVersionId ?? sec.roadSectionVersionId ?? ''
            const setId = cand?.segmentSetId ?? sec.segmentSetId ?? ''
            if (verId && setId) {
              initial.push({
                roadSectionId: secId,
                roadSectionVersionId: verId,
                segmentSetId: setId,
                reverseSection: Boolean(sec.reverseSection),
                label: cand ? labelFor(cand) : (sectionNames?.[secId] || routeName || 'Đoạn đường'),
                lengthMeters: cand?.lengthMeters ?? null,
              })
            }
          }
          if (initial.length) setSelected(initial)
        } else if (!routeId) {
          const readyCandidates = candidateList.filter(c => c.ready)
          if (readyCandidates.length === 1) {
            const only = readyCandidates[0]
            setSelected([{
              roadSectionId: only.roadSectionId,
              roadSectionVersionId: only.roadSectionVersionId!,
              segmentSetId: only.segmentSetId!,
              reverseSection: false,
              label: labelFor(only),
              lengthMeters: only.lengthMeters,
            }])
          }
        }
      }
    } catch (error) {
      if (signal?.aborted) return
      setLoadError(parseRouteSetupError(error).message)
    } finally {
      if (!signal?.aborted) setLoading(false)
    }
  }, [projectId, routeId])

  useEffect(() => {
    initializedRef.current = false
    const controller = new AbortController()
    void loadData(false, controller.signal)
    return () => controller.abort()
  }, [loadData])

  const addCandidate = (candidate: ProjectRouteCandidate) => {
    if (!candidate.ready || !candidate.roadSectionVersionId || !candidate.segmentSetId) return
    setSubmitError('')
    setErrorOrdinal(undefined)
    setSelected(prev => [
      ...prev,
      {
        roadSectionId: candidate.roadSectionId,
        roadSectionVersionId: candidate.roadSectionVersionId!,
        segmentSetId: candidate.segmentSetId!,
        reverseSection: false,
        label: labelFor(candidate),
        lengthMeters: candidate.lengthMeters,
      },
    ])
  }

  const removeRow = (index: number) => {
    setSubmitError('')
    setErrorOrdinal(undefined)
    setSelected(prev => prev.filter((_, i) => i !== index))
  }

  const moveRow = (index: number, delta: -1 | 1) => {
    const next = index + delta
    if (next < 0 || next >= selected.length) return
    setSubmitError('')
    setErrorOrdinal(undefined)
    setSelected(prev => {
      const copy = [...prev]
      const [item] = copy.splice(index, 1)
      copy.splice(next, 0, item)
      return copy
    })
  }

  const toggleReverse = (index: number) => {
    setSubmitError('')
    setErrorOrdinal(undefined)
    setSelected(prev => prev.map((row, i) => (i === index ? { ...row, reverseSection: !row.reverseSection } : row)))
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selected.length || submitting || needsConflictReload) return
    setSubmitting(true)
    setSubmitError('')
    setErrorOrdinal(undefined)
    setSuccessMsg('')

    const payloadSections: ProjectRouteSelectionDto[] = selected.map(row => ({
      roadSectionId: row.roadSectionId,
      roadSectionVersionId: row.roadSectionVersionId,
      segmentSetId: row.segmentSetId,
      reverseSection: row.reverseSection,
    }))
    const fingerprint = JSON.stringify({ projectId, routeId: routeId ?? '', sections: payloadSections })
    if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== fingerprint) {
      idempotencyRef.current = { fingerprint, key: makeKey() }
    }
    const key = idempotencyRef.current.key

    try {
      const result = isReplace && routeId
        ? await projectRouteSetupService.replaceRoute(projectId, routeId, payloadSections, routeDetail?.etag ?? '', key)
        : await projectRouteSetupService.createRoute(projectId, payloadSections, key)

      idempotencyRef.current = null
      setRouteDetail(result.route)
      setSuccessMsg(isReplace ? 'Đã cập nhật tuyến vận hành và đọc lại W39.' : 'Đã tạo tuyến vận hành mới và đọc lại W39.')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['b6-routes'] }),
        queryClient.invalidateQueries({ queryKey: ['b6-route'] }),
        queryClient.invalidateQueries({ queryKey: ['pm12'] }),
      ])
      onSaved?.(result.receipt.routeId)
    } catch (error) {
      const parsed = parseRouteSetupError(error)
      setSubmitError(parsed.message)
      setErrorOrdinal(parsed.ordinal)
      if (parsed.conflict) {
        setNeedsConflictReload(true)
        idempotencyRef.current = null
      }
    } finally {
      setSubmitting(false)
    }
  }

  const title = isReplace ? 'Cập nhật tuyến vận hành' : 'Thiết lập tuyến vận hành'
  const selectedIds = new Set(selected.map(s => s.roadSectionId))

  return (
    <PageModalSlot
      presentation="dialog"
      size="lg"
      isOpen
      onClose={onClose}
      title={title}
      backLabel="Đóng"
      breadcrumbs={[{ label: 'Tim tuyến & Phân đoạn' }, { label: title }]}
    >
      <form className="segment-dialog route-setup-dialog" onSubmit={handleSubmit}>
        <div>
          <strong>{routeName || (isReplace ? 'Cập nhật nguồn phân đoạn của tuyến' : 'Tạo tuyến mới từ phân đoạn đã công bố')}</strong>
          <p>Chọn các đoạn đường đã công bố theo đúng thứ tự nối tiếp và chiều di chuyển. Máy chủ sẽ kiểm tra tính liên tục trước khi lưu.</p>
        </div>

        {routeDetail?.sourceCurrent === false && (
          <p role="status" className="route-setup-warn">
            Nguồn hình học của tuyến này đã thay đổi. Hãy kiểm tra lại danh sách đoạn bên dưới và bấm cập nhật để đồng bộ phiên bản mới.
          </p>
        )}

        {loading && <p role="status">Đang tải danh sách đoạn ứng viên…</p>}

        {loadError && (
          <div role="alert" className="route-setup-alert">
            <span>{loadError}</span>
            <button type="button" className="btn" onClick={() => void loadData(true)}>Thử lại</button>
          </div>
        )}

        {!loading && !loadError && (
          <>
            <section className="route-setup-section" aria-label="Đoạn ứng viên từ máy chủ">
              <div className="route-setup-head">
                <h3>Đoạn ứng viên ({candidates.length})</h3>
                <button type="button" className="btn" disabled={submitting} onClick={() => void loadData(true)}>Tải lại nguồn</button>
              </div>
              {!candidates.length ? (
                <p>Chưa có đoạn ứng viên nào từ máy chủ. Hãy công bố bộ phân đoạn trước khi thiết lập tuyến.</p>
              ) : (
                <ul className="route-setup-list">
                  {candidates.map(cand => {
                    const alreadyAdded = selectedIds.has(cand.roadSectionId)
                    return (
                      <li key={cand.roadSectionId} className="route-setup-item">
                        <div className="route-setup-item-info">
                          <strong>{labelFor(cand)}</strong>
                          <small>
                            {cand.lengthMeters !== null ? `${formatQuantity(cand.lengthMeters)} m` : 'Chưa có chiều dài'}
                            {cand.widthsLabel ? ` · Rộng ${cand.widthsLabel}` : ''}
                            {cand.routeIds.length > 0 ? ` · Đang thuộc ${cand.routeIds.length} tuyến` : ''}
                            {!cand.ready ? ' · Thiếu phiên bản hình học hoặc bộ phân đoạn' : ''}
                          </small>
                          {cand.warnings.length > 0 && (
                            <small className="route-setup-warn-text">{cand.warnings.join(' · ')}</small>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn"
                          disabled={!cand.ready || alreadyAdded || submitting}
                          onClick={() => addCandidate(cand)}
                        >
                          {alreadyAdded ? 'Đã chọn' : '+ Chọn'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="route-setup-section" aria-label="Thứ tự đoạn trong tuyến">
              <div className="route-setup-head">
                <h3>Thứ tự nối tuyến ({selected.length} đoạn)</h3>
              </div>
              {!selected.length ? (
                <p>Chưa chọn đoạn nào. Bấm "+ Chọn" ở danh sách ứng viên phía trên.</p>
              ) : (
                <ol className="route-setup-list">
                  {selected.map((row, index) => (
                    <li
                      key={`${row.roadSectionId}-${index}`}
                      className={`route-setup-item${errorOrdinal === index ? ' route-setup-item-error' : ''}`}
                    >
                      <div className="route-setup-item-info">
                        <strong>{index + 1}. {labelFor({ roadSectionId: row.roadSectionId, name: row.label, code: '' })}</strong>
                        <small>
                          {row.lengthMeters !== null ? `${formatQuantity(row.lengthMeters)} m` : '—'}
                          {' · '}
                          {row.reverseSection ? 'Ngược chiều gốc' : 'Thuận chiều gốc'}
                        </small>
                      </div>
                      <div className="route-setup-row-actions">
                        <label className="route-setup-reverse">
                          <input
                            type="checkbox"
                            checked={row.reverseSection}
                            disabled={submitting}
                            onChange={() => toggleReverse(index)}
                          />
                          <span>Đảo chiều</span>
                        </label>
                        <button type="button" className="btn" aria-label={`Đưa đoạn ${index + 1} lên`} disabled={index === 0 || submitting} onClick={() => moveRow(index, -1)}>↑</button>
                        <button type="button" className="btn" aria-label={`Đưa đoạn ${index + 1} xuống`} disabled={index === selected.length - 1 || submitting} onClick={() => moveRow(index, 1)}>↓</button>
                        <button type="button" className="btn" aria-label={`Bỏ đoạn ${index + 1}`} disabled={submitting} onClick={() => removeRow(index)}>−</button>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}

        {submitError && <p role="alert" className="route-setup-alert">{submitError}</p>}
        {successMsg && <p role="status" className="route-setup-success">{successMsg}</p>}

        <div className="alignment-actions segment-dialog-actions">
          <button type="button" className="btn" disabled={submitting} onClick={onClose}>Đóng</button>
          {needsConflictReload && (
            <button type="button" className="btn" disabled={loading} onClick={() => void loadData(true)}>
              Tải lại phiên bản mới
            </button>
          )}
          <button
            type="submit"
            className="btn alignment-primary"
            disabled={loading || submitting || !selected.length || needsConflictReload || (isReplace && !routeDetail?.etag)}
          >
            {submitting ? 'Đang gửi và đọc lại W39…' : isReplace ? 'Lưu thay đổi tuyến' : 'Tạo tuyến vận hành'}
          </button>
        </div>
      </form>
    </PageModalSlot>
  )
}
