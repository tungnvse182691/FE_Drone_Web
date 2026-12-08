import React, { useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { RgInput, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { RoleCode } from '../../../types/enums'
import { fastTrackService } from '../../../api/services/fastTrackService'
import { triageGeometryService } from '../../../api/services/triageGeometryService'
import {
  computeGrantStatus,
  fieldGrantErrorText,
  fieldObservationGrantService,
  GRANT_STATUS_LABEL,
  grantDistanceError,
  grantPeriodError,
  type FieldObservationGrantDto,
} from '../../../api/services/fieldObservationGrantService'
import { fieldTime } from './FieldSubmissionBlock'

export interface FieldObservationGrantsPanelProps {
  projectId: string
  taskId: string
  assignments: Array<{ id: string; assignedToUserId: string; assignedAt?: string; endedAt?: string | null }>
  resolveUserName?: (userId: string, assignmentId?: string) => string
}

export const FieldObservationGrantsPanel: React.FC<FieldObservationGrantsPanelProps> = ({
  projectId,
  taskId,
  assignments,
  resolveUserName,
}) => {
  const epoch = useAuthStore(s => s.authEpoch)
  const user = useAuthStore(s => s.user)
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const queryClient = useQueryClient()
  const createGuard = useSubmitGuard()
  const revokeGuard = useSubmitGuard()

  const grantsKey = ['field-observation-grants', epoch, user?.id, user?.role, projectId, taskId] as const
  const grantsQuery = useQuery({
    queryKey: grantsKey,
    queryFn: ({ signal }) => fieldObservationGrantService.list(projectId, taskId, signal),
    enabled: !!projectId && !!taskId,
    staleTime: 0,
    retry: false,
  })

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [assignmentId, setAssignmentId] = useState('')
  const [policyRevisionId, setPolicyRevisionId] = useState('')
  const [roadId, setRoadId] = useState('')
  const [setId, setSetId] = useState('')
  const [segmentId, setSegmentId] = useState('')
  const [fromMeters, setFromMeters] = useState('0')
  const [toMeters, setToMeters] = useState('100')
  const [offsetFromMeters, setOffsetFromMeters] = useState('0')
  const [offsetToMeters, setOffsetToMeters] = useState('3.5')
  const [repairPlan, setRepairPlan] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState('')
  const [validateRanges, setValidateRanges] = useState(false)
  const toMetersRef = useRef<HTMLInputElement>(null)
  const endsAtRef = useRef<HTMLInputElement>(null)
  const distanceError = grantDistanceError(Number(fromMeters), Number(toMeters))
  const periodError = grantPeriodError(startsAt, endsAt)

  const [revokingGrantId, setRevokingGrantId] = useState<string | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [revokeBusy, setRevokeBusy] = useState(false)
  const [revokeError, setRevokeError] = useState('')

  const policiesQuery = useQuery({
    queryKey: ['grant-form-policies', epoch, projectId],
    queryFn: ({ signal }) => fastTrackService.getPolicies(projectId, undefined, signal),
    enabled: isPM && showCreateForm && !!projectId,
    staleTime: 60_000,
    retry: false,
  })
  const publishedPolicies = useMemo(
    () => (policiesQuery.data ?? []).filter(p => String(p.state).toUpperCase() === 'PUBLISHED'),
    [policiesQuery.data],
  )

  const routesQuery = useQuery({
    queryKey: ['grant-form-routes', epoch, projectId],
    queryFn: ({ signal }) => triageGeometryService.routes(projectId, signal),
    enabled: isPM && showCreateForm && !!projectId,
    staleTime: 60_000,
    retry: false,
  })
  const selectedRoad = useMemo(
    () => (routesQuery.data ?? []).find(r => r.roadSectionId === roadId),
    [routesQuery.data, roadId],
  )

  const setsQuery = useQuery({
    queryKey: ['grant-form-sets', epoch, projectId, selectedRoad?.roadSectionId, selectedRoad?.currentVersionId],
    queryFn: ({ signal }) => triageGeometryService.sets(projectId, selectedRoad!, signal),
    enabled: isPM && showCreateForm && !!selectedRoad,
    staleTime: 60_000,
    retry: false,
  })

  const packageQuery = useQuery({
    queryKey: ['grant-form-package', epoch, projectId, selectedRoad?.roadSectionId, setId],
    queryFn: ({ signal }) => triageGeometryService.package(projectId, selectedRoad!, setId, signal),
    enabled: isPM && showCreateForm && !!selectedRoad && !!setId,
    staleTime: 60_000,
    retry: false,
  })
  const segments = (packageQuery.data as { segments?: Array<{ id?: string; segmentId?: string; code?: string; name?: string }> } | undefined)?.segments ?? []

  const activeAssignments = useMemo(
    () => assignments.filter(a => !a.endedAt),
    [assignments],
  )

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isPM || !selectedRoad || createBusy) return
    if (distanceError || periodError) {
      setCreateError('')
      setValidateRanges(true)
      const invalidField = distanceError ? toMetersRef : endsAtRef
      invalidField.current?.focus()
      return
    }
    if (!createGuard.acquire()) return
    setCreateBusy(true)
    setCreateError('')
    try {
      await fieldObservationGrantService.create(projectId, taskId, {
        assignmentId,
        policyRevisionId,
        segmentId,
        scope: {
          physicalRoadId: selectedRoad.roadSectionId,
          routeVersionId: selectedRoad.currentVersionId,
          segmentSetId: setId || null,
          layoutRevisionId: null,
          slabId: null,
          fromMeters: Number(fromMeters),
          toMeters: Number(toMeters),
          offsetFromMeters: Number(offsetFromMeters),
          offsetToMeters: Number(offsetToMeters),
        },
        repairPlan,
        startsAt,
        endsAt,
      })
      if (useAuthStore.getState().authEpoch !== epoch) return
      useToastStore.getState().show('success', 'Đã cấp quyền Fast Track theo chuyến.', 'amber')
      setShowCreateForm(false)
      setRepairPlan('')
      setValidateRanges(false)
      setSegmentId('')
      await queryClient.invalidateQueries({ queryKey: grantsKey })
    } catch (err) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      setCreateError(fieldGrantErrorText(err))
    } finally {
      createGuard.release()
      if (useAuthStore.getState().authEpoch === epoch) setCreateBusy(false)
    }
  }

  const handleRevokeGrant = async (grant: FieldObservationGrantDto) => {
    if (!isPM || !revokeGuard.acquire()) return
    setRevokeBusy(true)
    setRevokeError('')
    try {
      await fieldObservationGrantService.revoke(
        projectId,
        taskId,
        grant.id,
        revokeReason,
        grant.etag || `"${grant.version}"`,
      )
      if (useAuthStore.getState().authEpoch !== epoch) return
      useToastStore.getState().show('success', 'Đã thu hồi quyền Fast Track theo chuyến.', 'amber')
      setRevokingGrantId(null)
      setRevokeReason('')
      await queryClient.invalidateQueries({ queryKey: grantsKey })
    } catch (err) {
      if (useAuthStore.getState().authEpoch !== epoch) return
      setRevokeError(fieldGrantErrorText(err))
      void grantsQuery.refetch()
    } finally {
      revokeGuard.release()
      if (useAuthStore.getState().authEpoch === epoch) setRevokeBusy(false)
    }
  }

  const grants = grantsQuery.data ?? []

  return (
    <section
      data-testid="field-observation-grants-panel"
      className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[var(--foreground)]">
            Quyền Fast Track theo chuyến ({grants.length})
          </h4>
          <p className="text-[11px] text-[var(--text-muted)]">
            Cho phép Crew ghi nhận lỗi phát sinh đạt chuẩn Fast Track trong phạm vi tuyến và thời hạn được PM cấp trước.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ArcButton
            type="button"
            size="sm"
            variant="secondary"
            disabled={grantsQuery.isFetching}
            onClick={() => void grantsQuery.refetch()}
          >
            Tải lại
          </ArcButton>
          {isPM && (
            <ArcButton
              type="button"
              size="sm"
              variant={showCreateForm ? 'secondary' : 'primary'}
              onClick={() => {
                setShowCreateForm(v => !v)
                setCreateError('')
              }}
              data-testid="toggle-create-grant-btn"
            >
              {showCreateForm ? 'Đóng form cấp quyền' : 'Cấp quyền Fast Track'}
            </ArcButton>
          )}
        </div>
      </div>

      {grantsQuery.isPending && <SkeletonLayout variant="table" />}
      {grantsQuery.isError && (
        <ErrorState
          title="Không đọc được danh sách quyền Fast Track theo chuyến"
          message={fieldGrantErrorText(grantsQuery.error)}
          onRetry={() => void grantsQuery.refetch()}
        />
      )}

      {isPM && showCreateForm && (
        <form
          onSubmit={e => void handleCreateGrant(e)}
          data-testid="create-grant-form"
          className="rounded-xl border border-[var(--accent-border)] bg-[var(--surface-raised)] p-3.5 space-y-3"
        >
          <p className="font-semibold text-[var(--foreground)]">Cấp mới quyền Fast Track theo chuyến</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <RgSelect
              label="Phân công Crew hiện hành (assignmentId)"
              required
              placeholder={activeAssignments.length ? 'Chọn phân công...' : 'Chưa có phân công hiệu lực'}
              value={assignmentId}
              disabled={createBusy || activeAssignments.length === 0}
              onValueChange={setAssignmentId}
              options={activeAssignments.map(a => ({
                value: a.id,
                label: `${resolveUserName ? resolveUserName(a.assignedToUserId, a.id) : a.assignedToUserId.slice(0, 8)} · ${a.id.slice(0, 8)}`,
              }))}
            />
            <RgSelect
              label="Phiên bản chính sách Fast Track (PUBLISHED)"
              required
              placeholder={
                policiesQuery.isPending
                  ? 'Đang tải chính sách...'
                  : publishedPolicies.length
                    ? 'Chọn chính sách...'
                    : 'Dự án chưa có chính sách PUBLISHED'
              }
              value={policyRevisionId}
              disabled={createBusy || publishedPolicies.length === 0}
              onValueChange={setPolicyRevisionId}
              options={publishedPolicies.map(p => ({
                value: p.id,
                label: `${p.defectTypeCode} · Checklist ${p.checklistVersion} (r${p.revision ?? '?'})`,
              }))}
            />
            <RgSelect
              label="Tuyến hiện hành"
              required
              placeholder={routesQuery.isPending ? 'Đang tải tuyến...' : 'Chọn tuyến...'}
              value={roadId}
              disabled={createBusy || !(routesQuery.data?.length)}
              onValueChange={v => {
                setRoadId(v)
                setSetId('')
                setSegmentId('')
              }}
              options={(routesQuery.data ?? []).map(r => ({
                value: r.roadSectionId,
                label: r.name?.trim() || r.roadSectionId.slice(0, 8),
              }))}
            />
            <RgSelect
              label="Bộ phân đoạn đã công bố"
              required
              placeholder={setsQuery.isPending ? 'Đang tải bộ phân đoạn...' : 'Chọn bộ phân đoạn...'}
              value={setId}
              disabled={createBusy || !selectedRoad || !(setsQuery.data?.length)}
              onValueChange={v => {
                setSetId(v)
                setSegmentId('')
              }}
              options={(setsQuery.data ?? []).map((s, idx) => ({
                value: s.id,
                label: `Bộ phân đoạn đã công bố ${idx + 1} (${s.id.slice(0, 8)})`,
              }))}
            />
            {segments.length > 0 ? (
              <RgSelect
                label="Phân đoạn áp dụng (segmentId)"
                required
                placeholder="Chọn phân đoạn..."
                value={segmentId}
                disabled={createBusy}
                onValueChange={setSegmentId}
                options={segments.map((seg, idx) => {
                  const id = seg.id || seg.segmentId || ''
                  return { value: id, label: seg.name || seg.code || `Phân đoạn ${idx + 1} (${id.slice(0, 8)})` }
                })}
              />
            ) : (
              <RgInput
                label="Mã phân đoạn (segmentId UUID)"
                required
                value={segmentId}
                disabled={createBusy}
                onValueChange={setSegmentId}
                placeholder="Nhập UUID phân đoạn thuộc bộ đã công bố"
              />
            )}
            <div className="grid grid-cols-2 gap-2">
              <RgInput label="Từ (mét)" type="number" required value={fromMeters} disabled={createBusy} onValueChange={setFromMeters} />
              <RgInput label="Đến (mét)" ref={toMetersRef} error={validateRanges ? distanceError : undefined} type="number" required value={toMeters} disabled={createBusy} onValueChange={setToMeters} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <RgInput label="Offset từ (m)" type="number" required value={offsetFromMeters} disabled={createBusy} onValueChange={setOffsetFromMeters} />
              <RgInput label="Offset đến (m)" type="number" required value={offsetToMeters} disabled={createBusy} onValueChange={setOffsetToMeters} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <RgInput label="Hiệu lực từ (startsAt)" type="datetime-local" required value={startsAt} disabled={createBusy} onValueChange={setStartsAt} />
              <RgInput label="Hiệu lực đến (endsAt)" ref={endsAtRef} error={validateRanges ? periodError : undefined} type="datetime-local" required value={endsAt} disabled={createBusy} onValueChange={setEndsAt} />
            </div>
          </div>

          <RgTextarea
            label="Phương án sửa chữa áp dụng (repairPlan)"
            required
            rows={2}
            maxLength={2000}
            value={repairPlan}
            disabled={createBusy}
            onValueChange={setRepairPlan}
            placeholder="Mô tả phương án sửa chữa cho lỗi phát sinh đạt chuẩn Fast Track..."
          />

          {createError && <p role="alert" className="text-xs text-[var(--danger)]">{createError}</p>}

          <div className="flex justify-end gap-2">
            <ArcButton type="button" size="sm" variant="secondary" disabled={createBusy} onClick={() => setShowCreateForm(false)}>
              Hủy
            </ArcButton>
            <ArcButton
              type="submit"
              size="sm"
              variant="primary"
              loading={createBusy}
              disabled={createBusy || !assignmentId || !policyRevisionId || !selectedRoad || !segmentId || !repairPlan.trim() || !startsAt || !endsAt}
              data-testid="create-grant-submit"
            >
              Xác nhận cấp quyền
            </ArcButton>
          </div>
        </form>
      )}

      {!grantsQuery.isPending && !grantsQuery.isError && grants.length === 0 && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Nhiệm vụ này chưa được cấp quyền Fast Track theo chuyến nào.
        </p>
      )}

      {grants.length > 0 && (
        <div className="space-y-2.5">
          {grants.map(grant => {
            const status = computeGrantStatus(grant)
            const canRevoke = isPM && status !== 'REVOKED'
            const isRevoking = revokingGrantId === grant.id
            return (
              <article
                key={grant.id}
                data-testid="field-grant-card"
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[var(--foreground)]">
                      GRANT-{grant.id.slice(0, 8).toUpperCase()}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                        status === 'ACTIVE'
                          ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                          : status === 'REVOKED'
                            ? 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/30'
                            : 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {GRANT_STATUS_LABEL[status]}
                    </span>
                  </div>
                  {canRevoke && !isRevoking && (
                    <ArcButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setRevokingGrantId(grant.id)
                        setRevokeReason('')
                        setRevokeError('')
                      }}
                      data-testid="revoke-grant-open-btn"
                    >
                      Thu hồi quyền
                    </ArcButton>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                  <p>
                    Nhân sự / Assignment:{' '}
                    <span className="font-mono text-[var(--foreground)]">
                      {grant.crewId && resolveUserName
                        ? resolveUserName(grant.crewId, grant.assignmentId)
                        : grant.crewId || grant.assignmentId}
                    </span>
                  </p>
                  <p>
                    Thời hạn: <span className="font-mono text-[var(--foreground)]">{fieldTime(grant.startsAt)} → {fieldTime(grant.endsAt)}</span>
                  </p>
                  <p>
                    Phạm vi tuyến: <span className="font-mono">{grant.scope.fromMeters}m → {grant.scope.toMeters}m (offset {grant.scope.offsetFromMeters}m → {grant.scope.offsetToMeters}m)</span>
                  </p>
                  <p>
                    Policy Revision: <span className="font-mono">{grant.policyRevisionId}</span>
                    {grant.checklistVersion ? ` · Checklist ${grant.checklistVersion}` : ''}
                  </p>
                </div>

                <p className="text-[11px] text-[var(--foreground)] bg-[var(--surface-subtle)] rounded-lg p-2 border border-[var(--border-subtle)]">
                  <strong>Phương án sửa chữa:</strong> {grant.repairPlan}
                </p>

                {grant.measurements && grant.measurements.length > 0 && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    <strong>Số đo yêu cầu:</strong>{' '}
                    {grant.measurements.map(m => `${m.code} (${m.unit}${m.minimum != null || m.maximum != null ? `: ${m.minimum ?? '—'}..${m.maximum ?? '—'}` : ''})`).join(', ')}
                  </p>
                )}

                {grant.stopConditions && grant.stopConditions.length > 0 && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    <strong>Điều kiện dừng (Stop Conditions):</strong> {grant.stopConditions.join(', ')}
                  </p>
                )}

                {grant.revokedAt && (
                  <p className="text-[11px] text-[var(--danger)]">
                    Đã thu hồi lúc {fieldTime(grant.revokedAt)}{grant.revokeReason ? ` · Lý do: ${grant.revokeReason}` : ''}
                  </p>
                )}

                {isRevoking && (
                  <div className="rounded-lg border border-rose-500/30 bg-rose-500/8 p-2.5 space-y-2" data-testid="revoke-grant-form">
                    <RgTextarea
                      label="Lý do thu hồi quyền Fast Track (bắt buộc)"
                      required
                      rows={2}
                      maxLength={2000}
                      value={revokeReason}
                      disabled={revokeBusy}
                      onValueChange={setRevokeReason}
                      placeholder="Nêu rõ lý do thu hồi quyền..."
                    />
                    {revokeError && <p role="alert" className="text-[11px] text-[var(--danger)]">{revokeError}</p>}
                    <div className="flex justify-end gap-2">
                      <ArcButton type="button" size="sm" variant="secondary" disabled={revokeBusy} onClick={() => setRevokingGrantId(null)}>
                        Hủy
                      </ArcButton>
                      <ArcButton
                        type="button"
                        size="sm"
                        variant="primary"
                        loading={revokeBusy}
                        disabled={revokeBusy || !revokeReason.trim()}
                        onClick={() => void handleRevokeGrant(grant)}
                        data-testid="revoke-grant-submit"
                      >
                        Xác nhận thu hồi
                      </ArcButton>
                    </div>
                  </div>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
