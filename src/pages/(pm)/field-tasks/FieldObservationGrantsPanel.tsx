import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { RgInput, RgSelect, RgTextarea } from '../../../components/ui/FormControls'
import { ErrorState, SkeletonLayout } from '../../../components/ui/StateBlocks'
import { useAuthStore } from '../../../store/authStore'
import { useToastStore } from '../../../store/toastStore'
import { useSubmitGuard } from '../../../hooks/useSubmitGuard'
import { RoleCode } from '../../../types/enums'
import { fastTrackService } from '../../../api/services/fastTrackService'
import { triageGeometryService, type TriageSegment } from '../../../api/services/triageGeometryService'
import { useDefectTypeNames } from '../../../api/services/defectTypeNames'
import { fastTrackTypeName } from '../fast-track/defectPresentation'
import { formatStopConditionLabel } from '../ai-review/drawerPresentation'
import { truncateKmDisplay } from '../../../utils/projectDistanceDisplay'
import {
  computeGrantStatus,
  fieldGrantErrorText,
  fieldObservationGrantService,
  formatMeasurementCodeLabel,
  GRANT_STATUS_LABEL,
  grantDistanceError,
  grantOffsetError,
  grantPeriodError,
  isPolicySupportedForFieldDiscovery,
  isTaskStatusEligibleForGrant,
  type FieldObservationGrantDto,
} from '../../../api/services/fieldObservationGrantService'
import { fieldTime } from './FieldSubmissionBlock'

export interface FieldObservationGrantsPanelProps {
  projectId: string
  taskId: string
  pointExecution?: boolean
  taskCode?: string | null
  taskStatus?: string | null
  taskDueAt?: string | null
  taskRouteVersionId?: string | null
  taskSegmentSetId?: string | null
  assignments: Array<{ id: string; assignedToUserId: string; assignedAt?: string; endedAt?: string | null }>
  resolveUserName?: (userId: string, assignmentId?: string) => string
}

interface GrantFormDraft {
  policyRevisionId: string
  setId: string
  segmentId: string
  fromMeters: string
  toMeters: string
  offsetFromMeters: string
  offsetToMeters: string
  repairPlan: string
  startsAt: string
  endsAt: string
}

const EMPTY_DRAFT: GrantFormDraft = {
  policyRevisionId: '',
  setId: '',
  segmentId: '',
  fromMeters: '',
  toMeters: '',
  offsetFromMeters: '',
  offsetToMeters: '',
  repairPlan: '',
  startsAt: '',
  endsAt: '',
}

const formatMetersDisplay = (value: number) => truncateKmDisplay(value).replace(/\.00$/, '')

function toVnDateTimeLocal(iso?: string | null): string {
  if (!iso || !Number.isFinite(Date.parse(iso))) return ''
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (t: string) => parts.find(p => p.type === t)?.value || ''
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`
}

function vnDateTimeLocalToIso(localValue: string): string {
  if (!localValue) return ''
  if (/[zZ]|[+-]\d{2}:\d{2}$/.test(localValue)) {
    const ms = Date.parse(localValue)
    return Number.isFinite(ms) ? new Date(ms).toISOString() : ''
  }
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(localValue)
    ? `${localValue}:00+07:00`
    : `${localValue}+07:00`
  const ms = Date.parse(normalized)
  return Number.isFinite(ms) ? new Date(ms).toISOString() : ''
}

function segmentDisplayLabel(seg: TriageSegment, index: number): string {
  const num = Number.isFinite(seg.sequence) ? seg.sequence : index + 1
  if (seg.startStationMeters != null && seg.endStationMeters != null) {
    return `Phân đoạn #${num} · ${formatMetersDisplay(seg.startStationMeters)} – ${formatMetersDisplay(seg.endStationMeters)} m`
  }
  return `Phân đoạn #${num}`
}

function readDraft(storageKey: string): GrantFormDraft {
  try {
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return EMPTY_DRAFT
    const parsed = JSON.parse(raw) as Partial<GrantFormDraft>
    return { ...EMPTY_DRAFT, ...parsed }
  } catch {
    return EMPTY_DRAFT
  }
}

export const FieldObservationGrantsPanel: React.FC<FieldObservationGrantsPanelProps> = ({
  projectId,
  taskId,
  taskCode,
  pointExecution = false,
  taskStatus,
  taskDueAt,
  taskRouteVersionId,
  taskSegmentSetId,
  assignments,
  resolveUserName,
}) => {
  const epoch = useAuthStore(s => s.authEpoch)
  const user = useAuthStore(s => s.user)
  const isPM = user?.role === RoleCode.PROJECT_MANAGER
  const queryClient = useQueryClient()
  const createGuard = useSubmitGuard()
  const revokeGuard = useSubmitGuard()
  const { names: typeNames } = useDefectTypeNames()

  const draftKey = `rg_grant_draft:${user?.id || 'anon'}:${projectId}:${taskId}`
  const grantsKey = [pointExecution ? 'point-execution-grants' : 'field-observation-grants', epoch, user?.id, user?.role, projectId, taskId] as const
  const grantsQuery = useQuery({
    queryKey: grantsKey,
    queryFn: ({ signal }) => fieldObservationGrantService.list(projectId, taskId, signal, pointExecution),
    enabled: !!projectId && !!taskId,
    staleTime: 0,
    retry: false,
  })

  const activeAssignments = useMemo(
    () => assignments.filter(a => !a.endedAt),
    [assignments],
  )
  const taskStatusEligible = isTaskStatusEligibleForGrant(taskStatus)
  const canOpenCreateForm = isPM && taskStatusEligible && activeAssignments.length > 0

  const [showCreateForm, setShowCreateForm] = useState(false)
  const [assignmentId, setAssignmentId] = useState('')
  const [draft, setDraft] = useState<GrantFormDraft>(() => readDraft(draftKey))
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState('')
  const [validateRanges, setValidateRanges] = useState(false)
  const toMetersRef = useRef<HTMLInputElement>(null)
  const offsetToRef = useRef<HTMLInputElement>(null)
  const endsAtRef = useRef<HTMLInputElement>(null)

  const [revokingGrantId, setRevokingGrantId] = useState<string | null>(null)
  const [revokeReason, setRevokeReason] = useState('')
  const [revokeBusy, setRevokeBusy] = useState(false)
  const [revokeError, setRevokeError] = useState('')

  // Reset draft when switching task/project
  useEffect(() => {
    setDraft(readDraft(draftKey))
    setShowCreateForm(false)
    setCreateError('')
    setValidateRanges(false)
  }, [draftKey])

  // Auto-select unique active assignment
  useEffect(() => {
    if (activeAssignments.length === 1) {
      setAssignmentId(activeAssignments[0].id)
    } else if (!activeAssignments.some(a => a.id === assignmentId)) {
      setAssignmentId('')
    }
  }, [activeAssignments, assignmentId])

  const selectedAssignment = useMemo(
    () => activeAssignments.find(a => a.id === assignmentId) ?? (activeAssignments.length === 1 ? activeAssignments[0] : undefined),
    [activeAssignments, assignmentId],
  )

  const updateDraft = (patch: Partial<GrantFormDraft>) => {
    setDraft(prev => {
      const next = { ...prev, ...patch }
      try {
        sessionStorage.setItem(draftKey, JSON.stringify(next))
      } catch {
        // ignore storage quota errors
      }
      return next
    })
  }

  // Default time window when opening form if empty (VN time)
  useEffect(() => {
    if (!showCreateForm) return
    setDraft(prev => {
      let changed = false
      const next = { ...prev }
      if (!next.startsAt) {
        const nowMs = Date.now()
        const assignedMs = selectedAssignment?.assignedAt ? Date.parse(selectedAssignment.assignedAt) : NaN
        const startMs = Number.isFinite(assignedMs) && assignedMs > nowMs ? assignedMs : nowMs
        next.startsAt = toVnDateTimeLocal(new Date(startMs).toISOString())
        changed = true
      }
      if (!next.endsAt && taskDueAt && Number.isFinite(Date.parse(taskDueAt)) && Date.parse(taskDueAt) > Date.now()) {
        next.endsAt = toVnDateTimeLocal(taskDueAt)
        changed = true
      }
      if (taskSegmentSetId && next.setId !== taskSegmentSetId) {
        next.setId = taskSegmentSetId
        next.segmentId = ''
        changed = true
      }
      return changed ? next : prev
    })
  }, [showCreateForm, selectedAssignment?.assignedAt, taskDueAt, taskSegmentSetId])

  // Policies query (only PUBLISHED & supported for Field Discovery)
  const policiesQuery = useQuery({
    queryKey: ['grant-form-policies', epoch, projectId],
    queryFn: ({ signal }) => fastTrackService.getPolicies(projectId, undefined, signal),
    enabled: isPM && showCreateForm && !!projectId,
    staleTime: 60_000,
    retry: false,
  })
  const eligiblePolicies = useMemo(
    () => (policiesQuery.data ?? []).filter(isPolicySupportedForFieldDiscovery),
    [policiesQuery.data],
  )
  const selectedPolicy = useMemo(
    () => eligiblePolicies.find(p => p.id === draft.policyRevisionId),
    [eligiblePolicies, draft.policyRevisionId],
  )

  // Routes query — lock strictly to the task's current route version
  const routesQuery = useQuery({
    queryKey: ['grant-form-routes', epoch, projectId],
    queryFn: ({ signal }) => triageGeometryService.routes(projectId, signal),
    enabled: isPM && (showCreateForm || (grantsQuery.data?.length ?? 0) > 0) && !!projectId,
    staleTime: 60_000,
    retry: false,
  })
  const taskRoad = useMemo(() => {
    const routes = routesQuery.data ?? []
    if (taskRouteVersionId) {
      return routes.find(r => r.currentVersionId === taskRouteVersionId) ?? null
    }
    return routes.length === 1 ? routes[0] : null
  }, [routesQuery.data, taskRouteVersionId])

  const setsQuery = useQuery({
    queryKey: ['grant-form-sets', epoch, projectId, taskRoad?.roadSectionId, taskRoad?.currentVersionId],
    queryFn: ({ signal }) => triageGeometryService.sets(projectId, taskRoad!, signal),
    enabled: isPM && showCreateForm && !!taskRoad,
    staleTime: 60_000,
    retry: false,
  })

  const availableSets = useMemo(() => {
    const sets = setsQuery.data ?? []
    if (taskSegmentSetId) {
      return sets.filter(s => s.id === taskSegmentSetId)
    }
    return sets
  }, [setsQuery.data, taskSegmentSetId])

  // Auto-select unique published segment set (or pinned set)
  useEffect(() => {
    if (!showCreateForm) return
    if (taskSegmentSetId && availableSets.some(s => s.id === taskSegmentSetId) && draft.setId !== taskSegmentSetId) {
      updateDraft({ setId: taskSegmentSetId, segmentId: '' })
    } else if (!taskSegmentSetId && availableSets.length === 1 && !draft.setId) {
      updateDraft({ setId: availableSets[0].id, segmentId: '' })
    }
  }, [showCreateForm, taskSegmentSetId, availableSets, draft.setId])

  const effectiveSetId = taskSegmentSetId || draft.setId
  const packageQuery = useQuery({
    queryKey: ['grant-form-package', epoch, projectId, taskRoad?.roadSectionId, effectiveSetId],
    queryFn: ({ signal }) => triageGeometryService.package(projectId, taskRoad!, effectiveSetId, signal),
    enabled: isPM && showCreateForm && !!taskRoad && !!effectiveSetId,
    staleTime: 60_000,
    retry: false,
  })
  const segments = useMemo(
    () => (packageQuery.data?.segments ?? []).slice().sort((a, b) => a.sequence - b.sequence),
    [packageQuery.data?.segments],
  )
  const selectedSegment = useMemo(
    () => segments.find(s => s.id === draft.segmentId) ?? null,
    [segments, draft.segmentId],
  )

  const handleSegmentChange = (nextSegmentId: string) => {
    const seg = segments.find(s => s.id === nextSegmentId)
    if (seg && seg.startStationMeters != null && seg.endStationMeters != null) {
      updateDraft({
        segmentId: nextSegmentId,
        fromMeters: String(seg.startStationMeters),
        toMeters: String(seg.endStationMeters),
      })
    } else {
      updateDraft({ segmentId: nextSegmentId })
    }
  }

  const startsAtIso = vnDateTimeLocalToIso(draft.startsAt)
  const endsAtIso = vnDateTimeLocalToIso(draft.endsAt)
  const segmentBounds = selectedSegment
    ? { min: selectedSegment.startStationMeters, max: selectedSegment.endStationMeters }
    : undefined

  const distanceError = draft.fromMeters !== '' && draft.toMeters !== ''
    ? grantDistanceError(Number(draft.fromMeters), Number(draft.toMeters), segmentBounds)
    : validateRanges
      ? 'Vui lòng nhập đầy đủ lý trình bắt đầu và kết thúc.'
      : ''
  const offsetError = draft.offsetFromMeters !== '' && draft.offsetToMeters !== ''
    ? grantOffsetError(Number(draft.offsetFromMeters), Number(draft.offsetToMeters))
    : validateRanges
      ? 'Vui lòng nhập đầy đủ độ lệch ngang từ và đến.'
      : ''
  const periodError = draft.startsAt && draft.endsAt
    ? grantPeriodError(startsAtIso, endsAtIso, {
        assignedAt: selectedAssignment?.assignedAt,
        dueAt: taskDueAt,
      })
    : validateRanges
      ? 'Vui lòng chọn đầy đủ thời gian hiệu lực.'
      : ''

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isPM || !taskRoad || !selectedAssignment || createBusy) return
    const curDistErr = grantDistanceError(
      draft.fromMeters === '' ? NaN : Number(draft.fromMeters),
      draft.toMeters === '' ? NaN : Number(draft.toMeters),
      segmentBounds,
    )
    const curOffsetErr = grantOffsetError(
      draft.offsetFromMeters === '' ? NaN : Number(draft.offsetFromMeters),
      draft.offsetToMeters === '' ? NaN : Number(draft.offsetToMeters),
    )
    const curPeriodErr = grantPeriodError(startsAtIso, endsAtIso, {
      assignedAt: selectedAssignment.assignedAt,
      dueAt: taskDueAt,
    })
    if (curDistErr || curOffsetErr || curPeriodErr) {
      setCreateError('')
      setValidateRanges(true)
      const ref = curDistErr ? toMetersRef : curOffsetErr ? offsetToRef : endsAtRef
      ref.current?.focus()
      return
    }
    if (!createGuard.acquire()) return
    setCreateBusy(true)
    setCreateError('')
    try {
      await fieldObservationGrantService.create(
        projectId,
        taskId,
        {
          assignmentId: selectedAssignment.id,
          policyRevisionId: draft.policyRevisionId,
          segmentId: draft.segmentId,
          scope: {
            physicalRoadId: taskRoad.roadSectionId,
            routeVersionId: taskRoad.currentVersionId,
            segmentSetId: effectiveSetId || null,
            layoutRevisionId: null,
            slabId: null,
            fromMeters: Number(draft.fromMeters),
            toMeters: Number(draft.toMeters),
            offsetFromMeters: Number(draft.offsetFromMeters),
            offsetToMeters: Number(draft.offsetToMeters),
          },
          repairPlan: draft.repairPlan,
          startsAt: startsAtIso,
          endsAt: endsAtIso,
        },
        undefined,
        {
          min: segmentBounds?.min,
          max: segmentBounds?.max,
          assignedAt: selectedAssignment.assignedAt,
          dueAt: taskDueAt,
        },
        pointExecution,
      )
      if (useAuthStore.getState().authEpoch !== epoch) return
      try {
        sessionStorage.removeItem(draftKey)
      } catch {
        // ignore
      }
      useToastStore.getState().show('success', 'Đã cấp quyền sửa nhanh theo chuyến.', 'amber')
      setShowCreateForm(false)
      setDraft(EMPTY_DRAFT)
      setValidateRanges(false)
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
      useToastStore.getState().show('success', 'Đã thu hồi quyền sửa nhanh theo chuyến.', 'amber')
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
  const routeNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of routesQuery.data ?? []) {
      map.set(r.roadSectionId, r.name?.trim() || r.code || 'Tuyến hiện hành')
    }
    return map
  }, [routesQuery.data])
  const segmentLabelById = useMemo(() => {
    const map = new Map<string, string>()
    segments.forEach((seg, idx) => map.set(seg.id, segmentDisplayLabel(seg, idx)))
    return map
  }, [segments])

  return (
    <section
      data-testid="field-observation-grants-panel"
      className="rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-3 text-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[var(--foreground)]">
            Quyền sửa nhanh theo chuyến ({grants.length})
          </h4>
          <p className="text-[11px] text-[var(--text-muted)]">
            Cho phép đội hiện trường ghi nhận và đề xuất sửa nhanh lỗi phát sinh trong phạm vi tuyến và thời hạn được cấp trước.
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
              disabled={!showCreateForm && !canOpenCreateForm}
              onClick={() => {
                setShowCreateForm(v => !v)
                setCreateError('')
              }}
              data-testid="toggle-create-grant-btn"
            >
              {showCreateForm ? 'Đóng biểu mẫu' : 'Cấp quyền sửa nhanh theo chuyến'}
            </ArcButton>
          )}
        </div>
      </div>

      {isPM && !canOpenCreateForm && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-2">
          {!activeAssignments.length
            ? 'Nhiệm vụ chưa có đội hiện trường được phân công hiệu lực nên chưa thể cấp quyền sửa nhanh theo chuyến.'
            : 'Chỉ cấp quyền sửa nhanh theo chuyến khi nhiệm vụ đang ở trạng thái đã giao, đã nhận việc, đang thực hiện hoặc yêu cầu bổ sung.'}
        </p>
      )}

      {grantsQuery.isPending && <SkeletonLayout variant="table" />}
      {grantsQuery.isError && (
        <ErrorState
          title="Không đọc được danh sách quyền sửa nhanh theo chuyến"
          message={fieldGrantErrorText(grantsQuery.error)}
          onRetry={() => void grantsQuery.refetch()}
        />
      )}

      {isPM && showCreateForm && (
        <form
          onSubmit={e => void handleCreateGrant(e)}
          data-testid="create-grant-form"
          className="rounded-xl border border-[var(--accent-border)] bg-[var(--surface-raised)] p-4 space-y-4"
        >
          <div>
            <h5 className="text-sm font-bold text-[var(--foreground)]">Cấp quyền sửa nhanh theo chuyến</h5>
            <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
              Tuyến và phân công được khóa theo nhiệm vụ gốc. Độ phủ tuyến bảo hành sẽ được hệ thống kiểm tra tự động khi đội hiện trường nộp ghi nhận phát sinh hoặc bắt đầu thi công.
            </p>
          </div>

          {/* Tóm tắt ngữ cảnh nhiệm vụ tự động */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border)] p-3 text-[11px]">
            <div>
              <span className="text-[var(--text-muted)] block">Nhiệm vụ gốc</span>
              <strong className="text-[var(--foreground)]">{taskCode || 'Nhiệm vụ hiện hành'}</strong>
              {taskDueAt && (
                <span className="block text-[10px] text-[var(--text-muted)]">Hạn: {fieldTime(taskDueAt)}</span>
              )}
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Đội hiện trường phụ trách</span>
              <strong className="text-[var(--foreground)]">
                {selectedAssignment
                  ? (resolveUserName ? resolveUserName(selectedAssignment.assignedToUserId, selectedAssignment.id) : 'Đội hiện trường đang phụ trách')
                  : 'Chưa xác định'}
              </strong>
            </div>
            <div>
              <span className="text-[var(--text-muted)] block">Tuyến áp dụng</span>
              <strong className="text-[var(--foreground)]">
                {routesQuery.isPending
                  ? 'Đang tải tuyến…'
                  : taskRoad
                    ? (taskRoad.name?.trim() || taskRoad.code)
                    : 'Không khớp phiên bản tuyến hiện hành'}
              </strong>
            </div>
          </div>

          {!routesQuery.isPending && !taskRoad && (
            <p role="alert" className="text-xs text-[var(--danger)] bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">
              Phiên bản tuyến của nhiệm vụ không còn là phiên bản hiện hành nên chưa thể cấp quyền sửa nhanh theo chuyến.
            </p>
          )}

          {activeAssignments.length > 1 && (
            <RgSelect
              label="Đội hiện trường phụ trách"
              required
              placeholder="Chọn phân công đang hiệu lực…"
              value={assignmentId}
              disabled={createBusy}
              onValueChange={setAssignmentId}
              options={activeAssignments.map(a => ({
                value: a.id,
                label: resolveUserName ? resolveUserName(a.assignedToUserId, a.id) : 'Đội hiện trường',
              }))}
            />
          )}

          {/* Chính sách áp dụng */}
          <div className="space-y-2">
            <RgSelect
              label="Chính sách sửa nhanh áp dụng"
              required
              placeholder={
                policiesQuery.isPending
                  ? 'Đang tải chính sách…'
                  : eligiblePolicies.length
                    ? 'Chọn chính sách đã ban hành…'
                    : 'Chưa có chính sách phù hợp'
              }
              value={draft.policyRevisionId}
              disabled={createBusy || policiesQuery.isPending || eligiblePolicies.length === 0}
              onValueChange={v => updateDraft({ policyRevisionId: v })}
              options={eligiblePolicies.map(p => ({
                value: p.id,
                label: `${fastTrackTypeName(p.defectTypeCode, typeNames)} · Phiên bản ${p.revision} · Danh sách kiểm tra ${p.checklistVersion}`,
              }))}
            />

            {policiesQuery.isError && (
              <p role="alert" className="text-xs text-[var(--danger)]">
                Không tải được danh sách chính sách sửa nhanh.{' '}
                <button type="button" className="underline font-semibold" onClick={() => void policiesQuery.refetch()}>
                  Thử lại
                </button>
              </p>
            )}

            {!policiesQuery.isPending && !policiesQuery.isError && eligiblePolicies.length === 0 && (
              <div role="alert" className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                <p>
                  Dự án chưa có chính sách sửa nhanh đã ban hành và hỗ trợ ghi nhận lỗi phát sinh. Dữ liệu bạn đã nhập sẽ được giữ lại khi quay về.
                </p>
                <Link
                  to={`/pm/fast-track?view=policy&projectId=${encodeURIComponent(projectId)}`}
                  className="inline-block underline font-semibold text-[var(--accent-ink)]"
                >
                  Mở cấu hình chính sách
                </Link>
              </div>
            )}

            {selectedPolicy && (
              <div
                data-testid="selected-grant-policy-summary"
                className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 text-[11px] space-y-1 text-[var(--text-secondary)]"
              >
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    Loại hư hỏng: <strong className="text-[var(--foreground)]">{fastTrackTypeName(selectedPolicy.defectTypeCode, typeNames)}</strong>
                  </span>
                  <span>
                    Phiên bản: <strong className="text-[var(--foreground)]">Lần ban hành {selectedPolicy.revision}</strong>
                  </span>
                  <span>
                    Danh sách kiểm tra: <strong className="text-[var(--foreground)]">{selectedPolicy.checklistVersion}</strong>
                  </span>
                </div>
                {selectedPolicy.measurements?.length > 0 && (
                  <p>
                    Giới hạn đo:{' '}
                    <span className="text-[var(--foreground)]">
                      {selectedPolicy.measurements
                        .map(m => `${formatMeasurementCodeLabel(m.code)} (${m.minimum != null ? `từ ${m.minimum}` : ''}${m.minimum != null && m.maximum != null ? ' đến ' : ''}${m.maximum != null ? `tối đa ${m.maximum}` : ''} ${m.unit})`)
                        .join('; ')}
                    </span>
                  </p>
                )}
                {selectedPolicy.stopConditions?.length > 0 && (
                  <p>
                    Điều kiện dừng thi công:{' '}
                    <span className="text-[var(--foreground)]">
                      {selectedPolicy.stopConditions.map(formatStopConditionLabel).join('; ')}
                    </span>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Bộ phân đoạn & Phân đoạn áp dụng */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <RgSelect
              label="Bộ phân đoạn đã công bố"
              required
              placeholder={
                !taskRoad
                  ? 'Chưa xác định tuyến'
                  : setsQuery.isPending
                    ? 'Đang tải bộ phân đoạn…'
                    : availableSets.length
                      ? 'Chọn bộ phân đoạn đã công bố…'
                      : 'Tuyến chưa có bộ phân đoạn đã công bố'
              }
              value={effectiveSetId}
              disabled={createBusy || !taskRoad || !!taskSegmentSetId || setsQuery.isPending || availableSets.length === 0}
              onValueChange={v => updateDraft({ setId: v, segmentId: '', fromMeters: '', toMeters: '' })}
              options={availableSets.map((s, idx) => ({
                value: s.id,
                label: taskSegmentSetId ? 'Bộ phân đoạn đang ghim theo nhiệm vụ' : `Bộ phân đoạn đã công bố ${idx + 1}`,
              }))}
            />

            <RgSelect
              label="Phân đoạn áp dụng"
              required
              placeholder={
                !effectiveSetId
                  ? 'Chọn bộ phân đoạn trước'
                  : packageQuery.isPending
                    ? 'Đang tải danh sách phân đoạn…'
                    : segments.length
                      ? 'Chọn phân đoạn và khoảng lý trình…'
                      : 'Bộ phân đoạn chưa có phân đoạn hợp lệ'
              }
              value={draft.segmentId}
              disabled={createBusy || !effectiveSetId || packageQuery.isPending || segments.length === 0}
              onValueChange={handleSegmentChange}
              options={segments.map((seg, idx) => ({
                value: seg.id,
                label: segmentDisplayLabel(seg, idx),
              }))}
            />
          </div>

          {(setsQuery.isError || packageQuery.isError) && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              Không tải được dữ liệu phân đoạn đã công bố.{' '}
              <button
                type="button"
                className="underline font-semibold"
                onClick={() => {
                  void setsQuery.refetch()
                  if (effectiveSetId) void packageQuery.refetch()
                }}
              >
                Thử lại
              </button>
            </p>
          )}

          {selectedSegment && selectedSegment.startStationMeters != null && selectedSegment.endStationMeters != null && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Phạm vi phân đoạn đã chọn: <strong>{formatMetersDisplay(selectedSegment.startStationMeters)} – {formatMetersDisplay(selectedSegment.endStationMeters)} m</strong> (có thể điều chỉnh gọn trong khoảng này).
            </p>
          )}

          {/* Phạm vi lý trình & Độ lệch ngang */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid grid-cols-2 gap-2">
              <RgInput
                label="Lý trình từ (m)"
                type="number"
                step="any"
                required
                value={draft.fromMeters}
                disabled={createBusy || !draft.segmentId}
                onValueChange={v => updateDraft({ fromMeters: v })}
                placeholder="VD: 0"
              />
              <RgInput
                label="Lý trình đến (m)"
                ref={toMetersRef}
                error={validateRanges || (draft.fromMeters !== '' && draft.toMeters !== '') ? distanceError || undefined : undefined}
                type="number"
                step="any"
                required
                value={draft.toMeters}
                disabled={createBusy || !draft.segmentId}
                onValueChange={v => updateDraft({ toMeters: v })}
                placeholder="VD: 180"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <RgInput
                label="Độ lệch ngang từ (m)"
                type="number"
                step="any"
                required
                value={draft.offsetFromMeters}
                disabled={createBusy}
                onValueChange={v => updateDraft({ offsetFromMeters: v })}
                placeholder="Nhập theo thực địa"
              />
              <RgInput
                label="Độ lệch ngang đến (m)"
                ref={offsetToRef}
                error={validateRanges || (draft.offsetFromMeters !== '' && draft.offsetToMeters !== '') ? offsetError || undefined : undefined}
                type="number"
                step="any"
                required
                value={draft.offsetToMeters}
                disabled={createBusy}
                onValueChange={v => updateDraft({ offsetToMeters: v })}
                placeholder="Nhập theo thực địa"
              />
            </div>
          </div>

          {/* Thời gian hiệu lực theo giờ Việt Nam */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <RgInput
              label="Hiệu lực từ (giờ Việt Nam)"
              type="datetime-local"
              required
              value={draft.startsAt}
              disabled={createBusy}
              onValueChange={v => updateDraft({ startsAt: v })}
            />
            <RgInput
              label="Hiệu lực đến (giờ Việt Nam)"
              ref={endsAtRef}
              error={validateRanges || (draft.startsAt && draft.endsAt) ? periodError || undefined : undefined}
              type="datetime-local"
              required
              value={draft.endsAt}
              disabled={createBusy}
              onValueChange={v => updateDraft({ endsAt: v })}
            />
          </div>

          <RgTextarea
            label="Phương án sửa chữa áp dụng"
            description="Tối đa 1.000 ký tự."
            required
            rows={2}
            maxLength={1000}
            value={draft.repairPlan}
            disabled={createBusy}
            onValueChange={v => updateDraft({ repairPlan: v })}
            placeholder="Mô tả phương án sửa chữa áp dụng khi phát hiện lỗi đạt chuẩn sửa nhanh…"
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
              disabled={
                createBusy ||
                !selectedAssignment ||
                !draft.policyRevisionId ||
                !taskRoad ||
                !effectiveSetId ||
                !draft.segmentId ||
                draft.fromMeters === '' ||
                draft.toMeters === '' ||
                draft.offsetFromMeters === '' ||
                draft.offsetToMeters === '' ||
                !draft.repairPlan.trim() ||
                !draft.startsAt ||
                !draft.endsAt
              }
              data-testid="create-grant-submit"
            >
              Xác nhận cấp quyền
            </ArcButton>
          </div>
        </form>
      )}

      {!grantsQuery.isPending && !grantsQuery.isError && grants.length === 0 && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Nhiệm vụ này chưa được cấp quyền sửa nhanh theo chuyến nào.
        </p>
      )}

      {grants.length > 0 && (
        <div className="space-y-2.5">
          {grants.map(grant => {
            const status = computeGrantStatus(grant)
            const canRevoke = isPM && status !== 'REVOKED'
            const isRevoking = revokingGrantId === grant.id
            const crewName = grant.crewId && resolveUserName
              ? resolveUserName(grant.crewId, grant.assignmentId)
              : 'Đội hiện trường'
            const defectTypeLabel = grant.defectTypeCode
              ? fastTrackTypeName(grant.defectTypeCode, typeNames)
              : 'Theo chính sách áp dụng'
            const routeName = routeNameById.get(grant.scope.physicalRoadId) || taskRoad?.name?.trim() || 'Tuyến hiện hành'
            const segmentLabel = segmentLabelById.get(grant.segmentId) || `Phân đoạn đã chọn`

            return (
              <article
                key={grant.id}
                data-testid="field-grant-card"
                className="rounded-xl border border-[var(--border)] bg-[var(--surface-raised)] p-3 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--foreground)]">{defectTypeLabel}</span>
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
                    Đội được cấp quyền: <strong className="text-[var(--foreground)]">{crewName}</strong>
                  </p>
                  <p>
                    Thời gian hiệu lực:{' '}
                    <span className="text-[var(--foreground)]">{fieldTime(grant.startsAt)} → {fieldTime(grant.endsAt)}</span>
                  </p>
                  <p>
                    Tuyến & phân đoạn:{' '}
                    <span className="text-[var(--foreground)]">{routeName} · {segmentLabel}</span>
                  </p>
                  <p>
                    Phạm vi áp dụng:{' '}
                    <span className="text-[var(--foreground)]">
                      {formatMetersDisplay(grant.scope.fromMeters)} – {formatMetersDisplay(grant.scope.toMeters)} m · Độ lệch ngang {formatMetersDisplay(grant.scope.offsetFromMeters)} – {formatMetersDisplay(grant.scope.offsetToMeters)} m
                    </span>
                  </p>
                  {grant.checklistVersion && (
                    <p>
                      Danh sách kiểm tra: <span className="text-[var(--foreground)]">{grant.checklistVersion}</span>
                    </p>
                  )}
                </div>

                <p className="text-[11px] text-[var(--foreground)] bg-[var(--surface-subtle)] rounded-lg p-2 border border-[var(--border-subtle)]">
                  <strong>Phương án sửa chữa áp dụng:</strong> {grant.repairPlan}
                </p>

                {grant.measurements && grant.measurements.length > 0 && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    <strong>Giới hạn đo:</strong>{' '}
                    {grant.measurements
                      .map(m => `${formatMeasurementCodeLabel(m.code)} (${m.minimum != null ? `từ ${m.minimum}` : ''}${m.minimum != null && m.maximum != null ? ' – ' : ''}${m.maximum != null ? `tối đa ${m.maximum}` : ''} ${m.unit})`)
                      .join('; ')}
                  </p>
                )}

                {grant.stopConditions && grant.stopConditions.length > 0 && (
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    <strong>Điều kiện dừng thi công:</strong>{' '}
                    {grant.stopConditions.map(formatStopConditionLabel).join('; ')}
                  </p>
                )}

                {grant.revokedAt && (
                  <p className="text-[11px] text-[var(--danger)]">
                    Đã thu hồi lúc {fieldTime(grant.revokedAt)}{grant.revokeReason ? ` · Lý do: ${grant.revokeReason}` : ''}
                  </p>
                )}

                {isRevoking && (
                  <AppDialog open onOpenChange={open => { if (!open) setRevokingGrantId(null) }}
                    title="Thu hồi quyền sửa nhanh" size="sm" preventClose={revokeBusy}
                    footer={<>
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
                    </>}>
                    <div data-testid="revoke-grant-form" className="space-y-2">
                      <RgTextarea
                        label="Lý do thu hồi quyền sửa nhanh"
                        description="Bắt buộc, tối đa 1.000 ký tự."
                        required
                        rows={2}
                        maxLength={1000}
                        value={revokeReason}
                        disabled={revokeBusy}
                        onValueChange={setRevokeReason}
                        placeholder="Nêu rõ lý do thu hồi quyền…"
                      />
                      {revokeError && <p role="alert" className="text-[11px] text-[var(--danger)]">{revokeError}</p>}
                    </div>
                  </AppDialog>
                )}
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
