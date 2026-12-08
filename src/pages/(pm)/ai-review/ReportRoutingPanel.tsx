import { drawerName, drawerReportLabel, formatCaseDate, formatRoutingMissingReason } from "./drawerPresentation"
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { useCaseNavigationState } from './CaseNavigationGuard'
import { routingMapService, routingError, type RoutingCandidatesResult, type RoutingDecision, type RoutingDecisionAttestation } from '../../../api/services/routingMapService'
import { useAuthStore } from '../../../store/authStore'
import type { TriageCase } from '../../../types/domain'
import { RoleCode } from '../../../types/enums'
import { useCaseReportMedia, evidenceGps } from './useCaseReportMedia'
const RoutingMapView = lazy(() =>
  import('./RoutingMapView').then((m) => ({ default: m.RoutingMapView })),
)
import { useToastStore } from '../../../store/toastStore'
import { RgCheckbox, RgSelect, RgTextarea } from '../../../components/ui/FormControls'

const OUTCOME_LABEL: Record<string, string> = { NEEDS_LOCATION_EVIDENCE: 'Cần bổ sung vị trí/ảnh', OUTSIDE_COMPANY_SCOPE: 'Ngoài phạm vi công ty' }
const STATE_LABEL: Record<string, string> = { EFFECTIVE: 'Đang hiệu lực', REVIEW_REQUIRED: 'Cần xét lại (nguồn đã đổi)', SUPERSEDED: 'Đã được thay thế' }
type Cands = { key: string; loading?: boolean; error?: string; data?: RoutingCandidatesResult }

export function ReportRoutingPanel({ caseId, caseVersion, caseStatus, routingDisposition, onCaseChanged, onNotify, children }: {
  caseId: string
  caseVersion?: string | null
  caseStatus?: string
  routingDisposition?: TriageCase['routingDisposition']
  onCaseChanged?: () => void
  onNotify?: (message: string) => void
  children: (map: React.ReactNode, decision: React.ReactNode) => React.ReactNode
}) {
  const epoch = useAuthStore(s => s.authEpoch), role = useAuthStore(s => s.user?.role)
  const isSup = role === RoleCode.SUPERVISOR
  const media = useCaseReportMedia()
  const ready = media?.caseId === caseId && !media.reportsLoading && !media.reportsError
  const selected = ready ? media!.selected : null
  const reports = ready ? media!.reports : []
  const gps = evidenceGps(selected?.evidence)
  const target = selected ? { reportId: selected.reportId, evidenceId: selected.evidence.evidenceId } : reports.length === 1 ? { reportId: reports[0].reportId, evidenceId: null as string | null } : null
  const tKey = target ? `${epoch}:${caseId}:${caseVersion}:${target.reportId}:${target.evidenceId}` : ''
  const [cands, setCands] = useState<Cands>({ key: '' }), [reloadC, setReloadC] = useState(0)
  const mapBox = useRef<HTMLDivElement>(null)
  const [focus, setFocus] = useState<{ key: string; serial: number } | null>(null)
  const activeFocus = focus?.key === tKey ? focus : null
  const scrollMap = () => mapBox.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })

  useEffect(() => { if (media?.mapRequest) { setFocus(old => ({ key: tKey, serial: (old?.serial || 0) + 1 })); scrollMap() } }, [media?.mapRequest, tKey])

  useEffect(() => {
    if (!target) { setCands({ key: '' }); return }
    const controller = new AbortController(), key = tKey
    setCands({ key, loading: true })
    routingMapService.readCandidates(caseId, target.reportId, target.evidenceId, controller.signal)
      .then(data => { if (!controller.signal.aborted) setCands({ key, data }) })
      .catch(e => { if (!controller.signal.aborted) setCands({ key, error: routingError(e) }) })
    return () => controller.abort()
  }, [tKey, reloadC])
  const cur = cands.key === tKey ? cands : { key: '' } as Cands

  const map = (isSup || role === RoleCode.PROJECT_MANAGER) && <section className="min-w-0 bg-[var(--surface-raised)] rounded-xl border border-[var(--border)] p-3 space-y-2 text-xs" data-testid="routing-panel" data-case-id={caseId}>
    <h3 className="flex min-h-7 items-center text-xs font-bold text-[var(--foreground)]">{isSup ? 'Bản đồ tuyến công ty & đối chiếu vị trí ảnh' : 'Đối chiếu vị trí ảnh với tuyến của dự án'}</h3>
    <div ref={mapBox}>
      <Suspense fallback={<div className="h-[220px] w-full rounded-xl bg-[var(--surface-sunken)] animate-pulse" aria-hidden="true" />}>
        <RoutingMapView key={caseId} company={isSup} selectionKey={tKey} gps={gps.located ? { lat: gps.lat!, lng: gps.lng! } : null} focus={activeFocus} />
      </Suspense>
    </div>
    {!ready && <p role="status" className="text-[var(--text-secondary)]">{media?.reportsError || 'Đang đọc phản ánh để chọn ảnh…'}</p>}
    {ready && !target && <p className="text-[var(--text-secondary)]">{reports.length ? 'Hãy chọn một ảnh/bằng chứng của phản ánh để đối chiếu.' : 'Hồ sơ chưa có phản ánh để đối chiếu.'}</p>}
    {target && <p data-testid="routing-target" className="break-all text-[var(--foreground)]">Đang đối chiếu: {drawerReportLabel(reports, target.reportId)} · {gps.located ? 'Tọa độ ảnh: ' + gps.text : target.evidenceId ? 'Ảnh chưa có tọa độ' : 'Chưa có ảnh'}</p>}
    {cur.error && <p role="alert" className="text-[var(--danger)]">{cur.error} <button type="button" className="underline cursor-pointer" onClick={() => setReloadC(n => n + 1)}>Thử lại</button></p>}
  </section>
  return children(map, isSup && <RoutingDecisionBlock key={JSON.stringify([epoch, caseId, caseVersion])} caseId={caseId} caseVersion={caseVersion || ''} caseStatus={caseStatus} routingDisposition={routingDisposition} target={target} evaluationVersion={cur.data?.evaluationVersion} onCaseChanged={onCaseChanged} onNotify={onNotify} />)
}

function RoutingDecisionBlock({ caseId, caseVersion, caseStatus, routingDisposition, target, evaluationVersion, onCaseChanged, onNotify }: { caseId: string; caseVersion: string; caseStatus?: string; routingDisposition?: TriageCase['routingDisposition']; target: { reportId: string; evidenceId: string | null } | null; evaluationVersion?: string; onCaseChanged?: () => void; onNotify?: (message: string) => void }) {
  const epoch = useAuthStore(s => s.authEpoch)
  const media = useCaseReportMedia()
  const reports = media?.caseId === caseId ? media.reports : []
  const [history, setHistory] = useState<{ scope: string; items?: RoutingDecision[]; error?: string } | null>(null), [reload, setReload] = useState(0)
  const [outcome, setOutcome] = useState<'' | 'NEEDS_LOCATION_EVIDENCE' | 'OUTSIDE_COMPANY_SCOPE'>(''), [reason, setReason] = useState('')
  const [scopeReason, setScopeReason] = useState(''), [conflict, setConflict] = useState('')
  const [per, setPer] = useState<Record<string, { evidenceId: string; loc: string; resp: string; refs: string[]; refsKey?: string }>>({})
  const [rc, setRc] = useState<Record<string, Cands>>({})
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [err, setErr] = useState(''), [pendingTick, setPendingTick] = useState(0)
  const scope = `${epoch}:${caseId}:${reload}`
  const unassigned = caseStatus === 'UNASSIGNED'
  useEffect(() => {
    const controller = new AbortController()
    routingMapService.readDecisions(caseId, controller.signal).then(items => { if (!controller.signal.aborted) setHistory({ scope, items }) }).catch(e => { if (!controller.signal.aborted) setHistory({ scope, error: routingError(e) }) })
    return () => controller.abort()
  }, [scope])
  const h = history?.scope === scope ? history : null
  const pending = useMemo(() => { try { return routingMapService.pending(caseId) } catch (e) { return { error: (e as Error).message } as any } }, [caseId, pendingTick, busy])
  useCaseNavigationState(!pending && Boolean(outcome || reason || scopeReason || conflict || Object.keys(per).length), busy)
  const evidenceOf = (r: (typeof reports)[number]) => [...r.originalEvidence, ...r.supplements.flatMap(s => s.evidence)]
  const outside = outcome === 'OUTSIDE_COMPANY_SCOPE'
  const evidenceFor = (r: (typeof reports)[number]) =>
    per[r.reportId]?.evidenceId || (target?.reportId === r.reportId ? target.evidenceId : evidenceOf(r)[0]?.evidenceId) || null
  const evidenceScope = JSON.stringify(reports.map(r => [r.reportId, evidenceFor(r)]))
  const readKey = (reportId: string, evidenceId: string | null) => JSON.stringify([scope, evidenceScope, reportId, evidenceId])
  useEffect(() => {
    if (!outside || !unassigned) return
    const controller = new AbortController()
    const targets = JSON.parse(evidenceScope) as Array<[string, string | null]>
    setRc(Object.fromEntries(targets.map(([reportId, evidenceId]) => [reportId, { key: readKey(reportId, evidenceId), loading: true }])))
    for (const [reportId, evidenceId] of targets) {
      const key = readKey(reportId, evidenceId)
      routingMapService.readCandidates(caseId, reportId, evidenceId, controller.signal)
        .then(data => { if (!controller.signal.aborted) setRc(old => ({ ...old, [reportId]: { key, data } })) })
        .catch(error => { if (!controller.signal.aborted) setRc(old => ({ ...old, [reportId]: { key, error: routingError(error) } })) })
    }
    return () => controller.abort()
  }, [outside, unassigned, scope, evidenceScope])
  const candidatesFor = (r: (typeof reports)[number]) =>
    rc[r.reportId]?.key === readKey(r.reportId, evidenceFor(r)) ? rc[r.reportId] : undefined
  const groupedSourcesFor = (r: (typeof reports)[number]) => {
    const cands = candidatesFor(r)?.data?.candidates ?? []
    return cands.map((x, routeIdx) => {
      const routeTitle = `${drawerName(x.route.roadSectionName)} · ${drawerName(x.route.projectName)}`
      const items = [
        {
          k: 'ROUTE_VERSION|' + x.route.routeVersionId + '|' + x.route.geometryHash,
          t: `Phiên bản tuyến (${x.route.routeVersionId.slice(0, 8)})`,
        },
        ...(x.route.coveragePins || []).map((pin, pinIdx) => ({
          k: 'COVERAGE_MAPPING|' + pin.id + '|' + pin.version,
          t: `Độ phủ #${pinIdx + 1} (${pin.id.slice(0, 8)}${pin.version ? ` · v${String(pin.version).slice(0, 6)}` : ''})`,
        })),
      ]
      return {
        groupKey: `${x.route.routeVersionId}:${routeIdx}`,
        routeTitle,
        items,
      }
    })
  }
  const sourcesFor = (r: (typeof reports)[number]) => groupedSourcesFor(r).flatMap(g => g.items)
  const selectedRefs = (r: (typeof reports)[number]) => {
    const p = per[r.reportId]
    if (!p || p.refsKey !== readKey(r.reportId, evidenceFor(r))) return []
    const available = sourcesFor(r)
    return p.refs.filter(key => available.some(item => item.k === key))
  }
  const attestation = (): RoutingDecisionAttestation => ({
    scopeReason: scopeReason.trim(), conflictResolution: conflict.trim(), temporalBasis: 'SERVER_RECEIVED_AT',
    reports: reports.map(r => {
      const p = per[r.reportId]
      const sourceReferences = selectedRefs(r).map(key => {
        const [kind, id, version] = key.split('|')
        return { kind: kind as 'ROUTE_VERSION' | 'COVERAGE_MAPPING', id, version }
      })
      return { reportId: r.reportId, evidenceId: evidenceFor(r), locationReason: p.loc.trim(), responsibilityReason: p.resp.trim(), sourceReferences }
    })
  })
  const validReason = (value?: string) => !!value?.trim() && value.trim().length <= 2000
  const invalid = !unassigned || !target || !outcome || !validReason(reason) || !caseVersion ||
    outside && (!validReason(scopeReason) || !validReason(conflict) || !reports.length || reports.length > 100 ||
      reports.some(r => {
        const p = per[r.reportId], refs = selectedRefs(r)
        return !validReason(p?.loc) || !validReason(p?.resp) || !refs.length || refs.length > 20
      }))
  const submit = async (replay = false) => {
    if (busy || !replay && invalid) return
    setBusy(true); setErr(''); setMsg('')
    try {
      const old = replay ? routingMapService.pending(caseId) : null
      if (replay && !old) throw new Error('Không có lệnh đang chờ.')
      await (replay
        ? routingMapService.decide(caseId, { outcome: old!.body.outcome as any, reason: old!.body.reason as string, reportId: old!.body.reportId as string, evidenceId: old!.body.evidenceId as string | null, routingEvaluationVersion: old!.body.routingEvaluationVersion as string | undefined, attestation: old!.body.attestation as RoutingDecisionAttestation | undefined }, old!.version)
        : routingMapService.decide(caseId, { outcome: outcome as any, reason, reportId: target!.reportId, evidenceId: target!.evidenceId, routingEvaluationVersion: evaluationVersion, attestation: outside ? attestation() : null }, caseVersion))
      setMsg(`Đã ghi quyết định tiếp nhận. Đang đọc lại hồ sơ…`)
      onNotify?.('Đã ghi quyết định tiếp nhận.')
      setOutcome(''); setReason(''); setReload(n => n + 1); onCaseChanged?.()
    } catch (e) {
      setErr(routingError(e))
      useToastStore.getState().show('error', 'Chưa xác nhận được quyết định tiếp nhận.', 'amber')
    }
    finally { setBusy(false); setPendingTick(n => n + 1) }
  }
  const effective = routingDisposition
  return <section className="min-w-0 break-words rounded-xl border border-[var(--border)] p-3 space-y-2 text-xs" data-testid="routing-decisions">
    <h4 className="font-semibold text-[var(--foreground)]">Quyết định tiếp nhận nội bộ (Giám sát)</h4>
    <p data-testid="decision-current">Hiệu lực hiện tại: {effective?.state === 'REVIEW_REQUIRED' ? 'Cần xét lại (nguồn đã đổi)'
      : effective ? `${effective.outcome ? OUTCOME_LABEL[effective.outcome] : 'Chưa có kết quả'} — ${STATE_LABEL[effective.state] || 'Chưa xác định'}`
      : effective === null ? 'Chưa có quyết định tiếp nhận.' : 'Chưa đọc được hiệu lực từ hồ sơ.'}</p>
    {!h && <p role="status" className="text-[var(--text-secondary)]">Đang đọc lịch sử tiếp nhận…</p>}
    {h?.error && <p role="alert" className="text-[var(--danger)]">{h.error} <button type="button" className="underline cursor-pointer" onClick={() => setReload(n => n + 1)}>Thử lại</button></p>}
    {h?.items && <>
      {h.items.length > 0 && <details><summary className="cursor-pointer">Lịch sử quyết định ({h.items.length})</summary><ul className="space-y-1 mt-1">{h.items.map(d => <li key={d.decisionId} className="border border-[var(--border)] rounded p-1.5 break-words"><b>{OUTCOME_LABEL[d.outcome] || 'Chưa xác định'}</b> · {STATE_LABEL[d.state] || 'Chưa xác định'} · {formatCaseDate(d.decidedAt) || 'Chưa rõ thời gian'} · {drawerReportLabel(reports, d.reportId)}<br />{d.reason}{d.attestation ? <span className="block text-[var(--text-muted)]">Cam kết có căn cứ: {d.attestation.reports.length} phản ánh, {d.attestation.reports.reduce((n, r) => n + r.sourceReferences.length, 0)} nguồn tham chiếu.</span> : null}</li>)}</ul></details>}
    </>}
    {pending?.error && <p role="alert" className="text-[var(--danger)]">{pending.error}</p>}
    {pending && !pending.error && <div className="p-2 rounded bg-amber-500/12 border border-amber-500/30 space-y-1" data-testid="routing-pending">
      <p>{pending.rejected ? 'Lệnh tiếp nhận bị máy chủ từ chối; không tự gửi lại. Đọc lại hồ sơ rồi lập ý định mới.' : 'Có lệnh tiếp nhận chưa rõ kết quả. Chỉ gửi lại đúng yêu cầu đã lưu hoặc đọc lại hồ sơ để đối chiếu.'}</p>
      <div className="flex flex-wrap gap-2">{!pending.rejected && <button type="button" disabled={busy} onClick={() => submit(true)} className="rg-btn">Gửi lại nguyên vẹn</button>}<button type="button" disabled={busy} onClick={() => { setReload(n => n + 1); onCaseChanged?.() }} className="rg-btn">Đọc lại hồ sơ/lịch sử</button>{pending.rejected && <button type="button" disabled={busy} onClick={() => { routingMapService.discardRejected(caseId); setPendingTick(n => n + 1) }} className="rg-btn">Bỏ lệnh bị từ chối</button>}</div></div>}
    {!unassigned && <p className="text-[var(--text-muted)]">Hồ sơ đã phân dự án hoặc đã có kết luận: Giám sát chỉ xem lịch sử, không ghi quyết định tiếp nhận mới.</p>}
    {unassigned && !pending && <fieldset disabled={busy} className="space-y-2 min-w-0 border-0 p-0 m-0">
      <p className="text-[var(--text-secondary)]">Hai kết quả này chỉ là quyết định tiếp nhận nội bộ. Để điều phối vào dự án dùng nút "Điều phối" ở Thông tin hồ sơ. Thiếu GPS không phải ngoài phạm vi.</p>
      <RgSelect
        aria-label="Kết quả tiếp nhận"
        placeholder="Chọn kết quả tiếp nhận"
        value={outcome}
        onValueChange={(v) => setOutcome(v as typeof outcome)}
        options={[
          { value: 'NEEDS_LOCATION_EVIDENCE', label: 'Cần bổ sung vị trí/ảnh (thiếu GPS)' },
          { value: 'OUTSIDE_COMPANY_SCOPE', label: 'Ngoài phạm vi công ty (cần cam kết có căn cứ)' },
        ]}
      />
      {outcome && (
        <RgTextarea
          aria-label="Lý do tiếp nhận"
          rows={2}
          maxLength={2000}
          value={reason}
          onValueChange={setReason}
          placeholder="Lý do (bắt buộc, tối đa 2000 ký tự)"
        />
      )}
      {outside && <div className="space-y-2.5 border border-[var(--border)] rounded-lg p-3 bg-[var(--surface-subtle)]" data-testid="attestation">
        <p className="text-[var(--text-secondary)]">Cam kết phải bao phủ mọi phản ánh đang liên kết ({reports.length}) đúng một lần, kèm nguồn tham chiếu bạn đã xem. Thời điểm tính theo lúc tiếp nhận. Máy chủ không tự xác minh ngoài phạm vi.</p>
        <RgTextarea aria-label="Lý do phạm vi" rows={2} maxLength={2000} value={scopeReason} onValueChange={setScopeReason} placeholder="Lý do phạm vi (bắt buộc)" />
        <RgTextarea aria-label="Xử lý mâu thuẫn" rows={2} maxLength={2000} value={conflict} onValueChange={setConflict} placeholder="Cách xử lý mâu thuẫn giữa các phản ánh (bắt buộc)" />
        {reports.map(r => { const p = per[r.reportId] || { evidenceId: '', loc: '', resp: '', refs: [] }, set = (v: Partial<typeof p>) => setPer(o => ({ ...o, [r.reportId]: { ...p, ...v } })), c = candidatesFor(r), refs = selectedRefs(r), groups = groupedSourcesFor(r)
          return <div key={r.reportId} className="border-t border-[var(--border)] pt-2.5 space-y-2" data-testid="attest-report">
            <p className="font-mono font-semibold text-[var(--foreground)] break-all">{drawerReportLabel(reports, r.reportId)}</p>
            <RgSelect
              aria-label={`Ảnh của ${drawerReportLabel(reports, r.reportId)}`}
              placeholder={evidenceOf(r).length === 0 ? 'Phản ánh chưa có ảnh' : 'Chọn ảnh'}
              value={evidenceFor(r) || ''}
              onValueChange={(v) => set({ evidenceId: v, refs: [] })}
              options={evidenceOf(r).map((ev, index) => ({
                value: ev.evidenceId,
                label: `${ev.supplementId ? 'Ảnh bổ sung' : 'Ảnh gốc'} ${index + 1} · ${evidenceGps(ev).located ? evidenceGps(ev).text : 'Chưa có tọa độ'}`,
              }))}
            />
            <RgTextarea aria-label={`Lý do vị trí · ${drawerReportLabel(reports, r.reportId)}`} rows={1} maxLength={2000} value={p.loc} onValueChange={(v) => set({ loc: v })} placeholder="Căn cứ vị trí (bắt buộc)" />
            <RgTextarea aria-label={`Lý do trách nhiệm · ${drawerReportLabel(reports, r.reportId)}`} rows={1} maxLength={2000} value={p.resp} onValueChange={(v) => set({ resp: v })} placeholder="Căn cứ trách nhiệm (bắt buộc)" />
            {c?.loading && <p role="status" className="text-[var(--text-secondary)]">Đang đọc ứng viên làm nguồn tham chiếu…</p>}
            {c?.error && <p role="alert" className="text-[var(--danger)]">{c.error}</p>}
            {c?.data && (c.data.candidates.length === 0 ? <p className="text-[var(--warning)]">Không có tuyến ứng viên để tham chiếu ({c.data.missingReasons.map(formatRoutingMissingReason).join(', ') || 'đã đọc hết trang'}). Thiếu GPS/nguồn thì máy chủ sẽ không cho kết luận ngoài phạm vi.</p> : (
              <div className="space-y-2" data-testid="attest-source-groups">
                <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                  Nguồn tham chiếu đã xem ({refs.length} đã chọn · bắt buộc chọn ít nhất 1):
                </p>
                {groups.map(group => (
                  <div key={group.groupKey} className="rounded-lg border border-[var(--border)] bg-[var(--surface-raised)] p-2 space-y-1.5">
                    <p className="text-[11px] font-bold text-[var(--foreground)] break-words">{group.routeTitle}</p>
                    <div className="space-y-1 pl-1">
                      {group.items.map(o => (
                        <RgCheckbox
                          key={o.k}
                          checked={refs.includes(o.k)}
                          onCheckedChange={(checked) => set({ refsKey: readKey(r.reportId, evidenceFor(r)), refs: checked ? [...refs, o.k] : refs.filter(k => k !== o.k) })}
                          label={o.t}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div> })}
      </div>}
      {err && <p role="alert" className="text-[var(--danger)]" data-testid="routing-error">{err}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <ArcButton type="button" variant="primary" size="sm" disabled={busy || invalid} onClick={() => submit(false)} data-testid="routing-submit">
          {busy ? 'Đang gửi/đọc lại…' : 'Ghi quyết định tiếp nhận'}
        </ArcButton>
        {!busy && invalid && outcome && (
          <span className="text-[11px] text-[var(--text-muted)]" data-testid="routing-submit-hint">
            {!validReason(reason)
              ? 'Cần nhập lý do tiếp nhận.'
              : outside
                ? 'Cần điền đủ lý do phạm vi, xử lý mâu thuẫn, căn cứ và chọn nguồn tham chiếu cho từng phản ánh.'
                : 'Cần chọn ảnh/phản ánh hợp lệ.'}
          </span>
        )}
      </div>
    </fieldset>}
    {pending && err && <p role="alert" className="text-[var(--danger)]">{err}</p>}
    {msg && <p role="status" className="text-[var(--success)]" data-testid="routing-msg">{msg}</p>}
  </section>
}
