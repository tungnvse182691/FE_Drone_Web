import React from 'react'
import { Button } from '../../../components/ui/Button'
import { Icon } from '../../../components/ui/Icon'
import { ProjectRouteConfig, AvailablePilot } from './types'
import { warrantyDueError, warrantyHint, warrantyMaxDateTime } from '../../../utils/warrantyDeadline'
import { formatKm2 } from '../../../utils/accessPoint'
import { FormField, FormSection, RgSelect, StickyFormFooter } from '../../../components/ui/FormControls'

interface CreateSurveyFormProps {
  projects: ProjectRouteConfig[]
  projectId: string
  onProjectChange: (id: string) => void
  currentProject: ProjectRouteConfig
  startKm: string
  setStartKm: (val: string) => void
  endKm: string
  setEndKm: (val: string) => void
  altitudeMode: 'preset' | 'custom'
  setAltitudeMode: (mode: 'preset' | 'custom') => void
  presetAltitude: string
  setPresetAltitude: (val: string) => void
  customAltitude: string
  setCustomAltitude: (val: string) => void
  gsdCmPx: string
  overlap: string
  setOverlap: (val: string) => void
  overlapMode: 'preset' | 'custom'
  setOverlapMode: (mode: 'preset' | 'custom') => void
  customOverlapForward: string
  setCustomOverlapForward: (val: string) => void
  customOverlapSide: string
  setCustomOverlapSide: (val: string) => void
  showOverlapHelp: boolean
  setShowOverlapHelp: (val: boolean) => void
  scheduleField?: string
  scheduleFieldError?: string | null
  fieldErrors?: {
    scope?: string
    surveyType?: string
    plannedAt?: string
    dueAt?: string
    operatorId?: string
    warrantyId?: string
    recurrence?: string
  }
  plannedAtWarning?: string
  onBlurField?: (field: 'surveyType' | 'plannedAt' | 'dueAt' | 'operatorId') => void
  scheduleControls?: React.ReactNode
  corridorMap: React.ReactNode
  usesSelectedWarranty?: boolean
  date: string
  setDate: (val: string) => void
  dueAt?: string
  setDueAt?: (value:string)=>void
  commandBusy?: boolean
  recoveryLabel?: string
  resultVerified?: boolean
  onViewResult?: () => void
  scopeError?: string
  scopeSummary?: string
  targetBand?: string
  onTargetBandChange?: (value:string)=>void
  commandBlockedReason?: string
  operatorError?: string
  operatorLoading?: boolean
  onRetryOperators?: ()=>void
  surveyType: 'PERIODIC' | 'AD_HOC' | 'BASELINE' | ''
  setSurveyType: (t: 'PERIODIC' | 'AD_HOC' | 'BASELINE' | '') => void
  pilots: AvailablePilot[]
  pilotId: string
  setPilotId: (val: string) => void
  notes: string
  setNotes: (val: string) => void
  hasBaseline?: boolean
  hasActivePeriodic?: boolean
  hasActiveAdHoc?: boolean
  conflictReason?: string | null
  errorMessage?: string | null
  errorActions?: React.ReactNode
  onClearError?: () => void
  onSubmit: (e: React.FormEvent) => void
  onCancel: () => void
}

export const CreateSurveyForm: React.FC<CreateSurveyFormProps> = ({
  scheduleField, scheduleFieldError, fieldErrors = {}, plannedAtWarning = '', onBlurField, scheduleControls, corridorMap, usesSelectedWarranty,
  dueAt='',setDueAt,commandBusy=false,recoveryLabel,resultVerified=false,onViewResult,scopeError='',
  scopeSummary = '', targetBand = '', onTargetBandChange, commandBlockedReason = '', operatorError = '', operatorLoading = false, onRetryOperators,
  projects,
  projectId,
  onProjectChange,
  currentProject,
  startKm,
  setStartKm,
  endKm,
  setEndKm,
  date,
  setDate,
  surveyType,
  setSurveyType,
  pilots,
  pilotId,
  setPilotId,
  hasBaseline = false,
  hasActivePeriodic = false,
  hasActiveAdHoc = false,
  conflictReason = null,
  errorMessage,
  errorActions,
  onClearError,
  onSubmit,
  onCancel
}) => {

  const warranty = currentProject.warrantyWindow
  const dueWarrantyErr = usesSelectedWarranty ? '' : warrantyDueError(warranty, dueAt, 'Hạn hoàn thành nhiệm vụ')
  const surveyTypeErr = fieldErrors.surveyType || undefined
  const plannedAtErr = fieldErrors.plannedAt || (scheduleField === 'plannedAt' ? scheduleFieldError || undefined : undefined)
  const operatorFieldErr = fieldErrors.operatorId || (scheduleField === 'operatorId' ? scheduleFieldError || undefined : undefined)
  const dueAtErr = fieldErrors.dueAt || (scheduleField === 'dueAt' ? scheduleFieldError || undefined : undefined) || dueWarrantyErr || undefined
  const effectiveScopeErr = fieldErrors.scope || scopeError
  return (
    <form noValidate onSubmit={onSubmit} className="space-y-5 font-body">
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="min-w-0 space-y-4">
      <fieldset disabled={commandBusy || !!recoveryLabel} className="relative z-30 min-w-0 border-0 p-0 m-0">
        <FormSection
          title="Phạm vi khảo sát"
          subtitle="Chọn tuyến, dải khảo sát và mốc lý trình đoạn đã công bố."
        >
        {/* Dự án lấy từ Project Selector chung; tại đây chỉ chọn tuyến thuộc dự án đó. */}
        <div>
          <RgSelect
            label="Tuyến khảo sát"
            required
            value={projectId}
            onValueChange={onProjectChange}
            options={projects.map(route => ({
              value: route.id,
              label: `[${route.code}] ${route.name}${route.hasAlignment ? ` · Km ${formatKm2(route.startKm)} → Km ${formatKm2(route.endKm)}` : ' · Chưa có phân đoạn đã công bố'}`,
            }))}
          />

          {currentProject.serverSet && (
            <div className="mt-3">
              <RgSelect
                label="Dải khảo sát"
                required
                value={targetBand}
                onValueChange={(val) => onTargetBandChange?.(val)}
                placeholder="Chọn dải khảo sát"
                options={[
                  { value: '', label: 'Chọn dải khảo sát' },
                  { value: 'SURFACE', label: 'Mặt đường' },
                  { value: 'LEFT_EDGE', label: 'Lề trái' },
                  { value: 'RIGHT_EDGE', label: 'Lề phải' },
                ]}
              />
            </div>
          )}
          {scopeSummary && <p role="status" className="text-xs text-[var(--text-secondary)] break-all mt-1.5">{scopeSummary}</p>}
          {/* Banner cảnh báo nếu dự án chưa có tim tuyến */}
          {!currentProject.hasAlignment && (
            <div className="mt-3 p-3 bg-amber-500/12 rounded-xl border border-amber-500/35 text-xs text-[var(--foreground)] flex items-start gap-2.5 leading-relaxed">
              <Icon name="warning" size={16} className="text-amber-500 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold">Dự án chưa có tim tuyến kỹ thuật:</strong> Dự án này chưa được Chỉ huy trưởng (PM) lập tim tuyến hoặc chưa được Giám sát (Supervisor) phê duyệt. Bạn cần vào màn hình <strong>Tim tuyến & Phân đoạn</strong> để hoàn thiện tim tuyến trước khi ban hành lệnh bay khảo sát.
              </div>
            </div>
          )}
        </div>

        {effectiveScopeErr && <p role="alert" id="survey-create-scope-error" className="text-xs text-[var(--danger)]">{effectiveScopeErr}</p>}
        {/* 1.2 LÝ TRÌNH BẮT ĐẦU & KẾT THÚC */}
        <div className="grid gap-4 sm:grid-cols-2">
          <RgSelect
            label="Lý trình bắt đầu (Km)"
            required
            disabled={!currentProject.serverSet}
            value={startKm}
            onValueChange={setStartKm}
            placeholder="Chọn mốc lý trình"
            options={[
              { value: '', label: 'Chọn mốc lý trình' },
              ...(currentProject.serverSet?.segments.map((s) => ({
                value: String(s.startStationMeters / 1000),
                label: `Km ${formatKm2(s.startStationMeters / 1000)}`,
              })) ?? []),
            ]}
          />
          <RgSelect
            label="Lý trình kết thúc (Km)"
            required
            disabled={!currentProject.serverSet}
            value={endKm}
            onValueChange={setEndKm}
            placeholder="Chọn mốc lý trình"
            options={[
              { value: '', label: 'Chọn mốc lý trình' },
              ...(currentProject.serverSet?.segments.map((s) => ({
                value: String(s.endStationMeters / 1000),
                label: `Km ${formatKm2(s.endStationMeters / 1000)}`,
              })) ?? []),
            ]}
          />
        </div>
        </FormSection>
      </fieldset>
      <FormSection title="Lịch bay và phân công" subtitle="Đặt loại hình, khung giờ UTC+07:00 và chọn Operator hợp lệ.">
        <fieldset disabled={commandBusy || !!recoveryLabel} className="m-0 grid min-w-0 items-start gap-4 border-0 p-0 sm:grid-cols-2">
          <RgSelect
            label="Loại hình khảo sát"
            required
            value={surveyType}
            error={surveyTypeErr}
            onValueChange={(val) => {
              setSurveyType(val as any)
              onBlurField?.('surveyType')
              onClearError?.()
            }}
            placeholder="Chọn loại khảo sát"
            options={[
              { value: '', label: 'Chọn loại khảo sát' },
              {
                value: 'PERIODIC',
                label: `Định kỳ${hasActivePeriodic ? ' — Đã có đợt bay chưa xong' : ''}`,
              },
              {
                value: 'AD_HOC',
                label: `Đột xuất / Sự cố${hasActiveAdHoc ? ' — Đã có đợt bay chưa xong' : ''}`,
              },
              {
                value: 'BASELINE',
                disabled: hasBaseline,
                label: `Khảo sát cơ sở${hasBaseline ? ' — Đã thiết lập mốc Baseline' : ''}`,
              },
            ]}
          />

          <FormField
            label="Lịch bay dự kiến (UTC+07:00)"
            required
            error={plannedAtErr}
          >
            <input
              type="datetime-local"
              aria-label="Ngày bay dự kiến"
              aria-invalid={Boolean(plannedAtErr)}
              aria-describedby={plannedAtErr ? 'survey-create-time-error' : undefined}
              value={date}
              onBlur={() => onBlurField?.('plannedAt')}
              onChange={(e) => setDate(e.target.value)}
              required
              className="rg-input w-full h-10 px-3 text-sm"
            />
            {!plannedAtErr && plannedAtWarning && (
              <p role="status" data-testid="planned-at-warning" className="text-[11px] text-[var(--warning)] mt-1">
                {plannedAtWarning}
              </p>
            )}
          </FormField>

          <div className="space-y-1.5">
            <RgSelect
              label="Phi công điều khiển Drone"
              required
              disabled={operatorLoading}
              value={pilotId}
              onValueChange={(val) => {
                setPilotId(val)
                onBlurField?.('operatorId')
              }}
              placeholder={operatorLoading ? 'Đang tải danh sách phi công…' : 'Chọn phi công điều khiển Drone'}
              error={operatorFieldErr}
              options={[
                {
                  value: '',
                  label: operatorLoading ? 'Đang tải danh sách phi công…' : 'Chọn phi công điều khiển Drone',
                },
                ...pilots.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            {operatorError && (
              <span className="text-[11px] text-[var(--text-muted)] block">
                {operatorError}
                <button
                  type="button"
                  aria-label="Operator hiệu lực"
                  disabled={operatorLoading}
                  onClick={onRetryOperators}
                  className="ml-2 underline text-[var(--accent-ink)] cursor-pointer"
                >
                  Đọc lại Operator
                </button>
              </span>
            )}
          </div>
          {scheduleControls}
          <FormField
            label="Hạn hoàn thành nhiệm vụ (tùy chọn)"
            span="sm:col-span-2"
            hint={
              warranty.status === 'loading' || warranty.status === 'unknown'
                ? warrantyHint({ ...warranty, note: undefined })
                : undefined
            }
            error={dueAtErr}
          >
            <input
              type="datetime-local"
              aria-label="Hạn hoàn thành nhiệm vụ"
              value={dueAt}
              aria-invalid={Boolean(dueAtErr)}
              aria-describedby={dueAtErr ? 'survey-create-due-error' : undefined}
              max={usesSelectedWarranty ? undefined : warrantyMaxDateTime(warranty)}
              onBlur={() => onBlurField?.('dueAt')}
              onChange={(e) => setDueAt?.(e.target.value)}
              className="rg-input w-full h-10 px-3 text-sm"
            />
          </FormField>
        </fieldset>
      </FormSection>
      </div>
      <aside aria-label="Bản đồ phạm vi khảo sát" className="min-w-0 lg:sticky lg:top-4">{corridorMap}</aside>
      </div>

      <div className="space-y-3">
        {!recoveryLabel && conflictReason && <p role="alert" className="text-xs text-[var(--danger)]">{conflictReason}</p>}
        {errorMessage && <p role="alert" className="text-xs text-[var(--danger)]">{errorMessage}</p>}
        {errorMessage && errorActions}
        {commandBlockedReason && <p role="alert" className="text-xs text-[var(--danger)]">{commandBlockedReason}</p>}
        <StickyFormFooter>
          <Button type="button" variant="outline" onClick={onCancel}>
            Hủy bỏ
          </Button>
          <Button
            type={resultVerified ? 'button' : 'submit'}
            onClick={resultVerified ? onViewResult : undefined}
            disabled={commandBusy || !!commandBlockedReason || (!recoveryLabel && (!currentProject.hasAlignment || !!scopeError))}
            title={
              commandBlockedReason || (!currentProject.hasAlignment
                ? 'Dự án chưa có tim tuyến kỹ thuật để lập kế hoạch bay'
                : conflictReason || '')
            }
            icon={<Icon name="flight_takeoff" size={16} className="text-white" />}
          >
            {commandBusy?'Đang tạo/đọc lại…':recoveryLabel || 'Tạo kế hoạch và giao nhiệm vụ'}
          </Button>
        </StickyFormFooter>
      </div>
    </form>
  )
}
