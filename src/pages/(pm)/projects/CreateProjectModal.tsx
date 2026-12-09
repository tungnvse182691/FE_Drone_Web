import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  FolderPlus,
  Loader2,
  Paperclip,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCog,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import {
  validateHandoverFile,
  type HandoverStaged,
  type HandoverUploadProgress,
} from '../../../api/services/handoverUploadService'
import { RgFileDropzone } from '../../../components/ui/RgFileDropzone'
import { formatViDateShort, type FieldErrorMap } from '../../../utils/serverValidation'
import {
  FormSection,
  RgDatePicker,
  RgInput,
  RgSelect,
  StickyFormFooter,
} from '../../../components/ui/FormControls'

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export interface PmOption {
  id: string
  name: string
  email: string
  status?: string
}

export interface CreateProjectModalProps {
  isOpen: boolean
  onClose: () => void
  engineeringCrs?: string
  onChangeEngineeringCrs?: (value: string) => void
  projectName: string
  onChangeProjectName: (val: string) => void
  projectCode: string
  onChangeProjectCode: (val: string) => void
  projectRegion: string
  onChangeProjectRegion: (val: string) => void
  projectPM: string
  onChangeProjectPM: (val: string) => void
  pmOptions?: PmOption[]
  startDate: string
  onChangeStartDate: (val: string) => void
  endDate: string
  onChangeEndDate: (val: string) => void
  handoverFile?: File | null
  onChangeHandoverFile?: (file: File | null) => void
  stagedHandover?: HandoverStaged | null
  handoverUploadProgress?: HandoverUploadProgress | null
  handoverUploadError?: string | null
  isStagingHandover?: boolean
  onStageHandover?: () => void
  stepLabel?: string
  pmLoading?: boolean
  pmError?: string | null
  onRetryPms?: () => void
  pendingCreate?: boolean
  receivedCreate?: boolean
  isSubmitting?: boolean
  handoverDateError?: string
  warrantyEndDateError?: string
  fieldErrors?: FieldErrorMap<'code' | 'name' | 'description' | 'primaryPmId' | 'engineeringUtmSrid' | 'handoverDate' | 'warrantyEndDate' | 'handoverFile'>
  errorMessage?: string | null
  onSubmit: (e: React.FormEvent) => void
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  isOpen,
  onClose,
  engineeringCrs = '',
  onChangeEngineeringCrs,
  projectName,
  onChangeProjectName,
  projectCode,
  onChangeProjectCode,
  projectRegion,
  onChangeProjectRegion,
  projectPM,
  onChangeProjectPM,
  pmOptions = [],
  startDate,
  onChangeStartDate,
  endDate,
  onChangeEndDate,
  handoverFile = null,
  onChangeHandoverFile,
  stagedHandover = null,
  handoverUploadProgress = null,
  handoverUploadError = null,
  isStagingHandover = false,
  onStageHandover,
  stepLabel = '',
  pmLoading = false,
  pmError = null,
  onRetryPms,
  pendingCreate = false,
  receivedCreate = false,
  isSubmitting = false,
  handoverDateError,
  warrantyEndDateError,
  fieldErrors = {},
  errorMessage = null,
  onSubmit,
}) => {
  const formRef = useRef<HTMLFormElement>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [submitAttempted, setSubmitAttempted] = useState(false)

  useEffect(() => {
    if (!isOpen) {
      setTouched({})
      setSubmitAttempted(false)
    }
  }, [isOpen])

  const markTouched = (field: string) => setTouched((prev) => (prev[field] ? prev : { ...prev, [field]: true }))
  const showField = (field: string) => submitAttempted || Boolean(touched[field])

  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.toUpperCase().replace(/\s+/g, '')
    onChangeProjectCode(sanitized)
  }

  const isDateInvalid = useMemo(() => {
    if (!startDate || !endDate) return false
    return new Date(endDate).getTime() < new Date(startDate).getTime()
  }, [startDate, endDate])

  const fileValidationError = validateHandoverFile(handoverFile)
  const hasVerifiedHandover = Boolean(
    stagedHandover &&
      handoverFile &&
      stagedHandover.fileName === handoverFile.name &&
      stagedHandover.sizeBytes === handoverFile.size &&
      stagedHandover.fileId &&
      stagedHandover.etag,
  )
  const requirePreVerification = Boolean(onStageHandover) && !pendingCreate

  const isFormValid = useMemo(() => {
    if (fileValidationError) return false
    if (requirePreVerification && !hasVerifiedHandover) return false
    if (isStagingHandover) return false
    if (pendingCreate) return !isSubmitting
    return (
      ['32648', '32649'].includes(engineeringCrs) &&
      projectName.trim().length > 0 &&
      projectName.trim().length <= 255 &&
      projectCode.trim().length > 0 &&
      projectCode.trim().length <= 50 &&
      pmOptions.some((option) => option.id === projectPM && option.status === 'ACTIVE') &&
      projectPM.trim().length > 0 &&
      projectPM !== '-- Để trống --' &&
      startDate.length > 0 &&
      endDate.length > 0 &&
      !isDateInvalid &&
      !isSubmitting
    )
  }, [
    engineeringCrs,
    projectName,
    projectCode,
    projectPM,
    startDate,
    endDate,
    isDateInvalid,
    isSubmitting,
    isStagingHandover,
    pendingCreate,
    pmOptions,
    fileValidationError,
    requirePreVerification,
    hasVerifiedHandover,
  ])

  const busy = pendingCreate || isSubmitting
  const codeFieldError =
    fieldErrors.code ||
    (errorMessage && errorMessage.toLowerCase().includes('mã dự án') ? errorMessage : undefined) ||
    (!pendingCreate && showField('code')
      ? !projectCode.trim()
        ? 'Vui lòng nhập mã dự án (ví dụ: PRJ-QL1A-03).'
        : projectCode.trim().length > 50
          ? 'Mã dự án tối đa 50 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined)

  const nameFieldError =
    fieldErrors.name ||
    (!pendingCreate && showField('name')
      ? !projectName.trim()
        ? 'Vui lòng nhập tên công trình dự án.'
        : projectName.trim().length > 255
          ? 'Tên công trình tối đa 255 ký tự. Vui lòng rút gọn.'
          : undefined
      : undefined)

  const pmActive = pmOptions.some((option) => option.id === projectPM && option.status === 'ACTIVE')
  const pmFieldError =
    fieldErrors.primaryPmId ||
    (!pendingCreate && showField('pm')
      ? !projectPM.trim() || projectPM === '-- Để trống --'
        ? 'Vui lòng chọn 1 Chỉ huy trưởng (PM chính) phụ trách dự án.'
        : !pmActive
          ? 'PM đã chọn chưa ở trạng thái đang hoạt động. Vui lòng chọn PM hợp lệ từ danh sách.'
          : undefined
      : undefined)

  const crsFieldError =
    fieldErrors.engineeringUtmSrid ||
    (!pendingCreate && showField('crs') && !['32648', '32649'].includes(engineeringCrs)
      ? 'Vui lòng chọn hệ tọa độ CRS kỹ thuật (EPSG:32648 hoặc EPSG:32649).'
      : undefined)

  const startFieldError =
    fieldErrors.handoverDate ||
    handoverDateError ||
    (!pendingCreate && showField('startDate') && !startDate
      ? 'Vui lòng chọn ngày bàn giao đưa vào sử dụng.'
      : undefined)

  const endFieldError =
    fieldErrors.warrantyEndDate ||
    warrantyEndDateError ||
    (isDateInvalid
      ? `Ngày hết hạn (${formatViDateShort(endDate)}) không được trước ngày bàn giao (${formatViDateShort(startDate)}). Vui lòng chọn từ ${formatViDateShort(startDate)} trở đi.`
      : !pendingCreate && showField('endDate') && !endDate
        ? 'Vui lòng chọn ngày hết hạn bảo hành.'
        : undefined)

  const handoverFieldError =
    fieldErrors.handoverFile ||
    handoverUploadError ||
    (handoverFile
      ? fileValidationError ||
        (requirePreVerification && !hasVerifiedHandover && submitAttempted
          ? 'Vui lòng tải lên và chờ xác minh biên bản bàn giao (VERIFIED) trước khi khởi tạo dự án.'
          : undefined)
      : showField('file')
        ? 'Vui lòng đính kèm biên bản bàn giao định dạng PDF (tối đa 20 MB).'
        : undefined)

  const uploadPhase = hasVerifiedHandover
    ? 'verified'
    : handoverUploadError
      ? 'error'
      : handoverUploadProgress?.phase || 'idle'

  const transferPercent =
    uploadPhase === 'uploading' &&
    handoverUploadProgress?.totalParts &&
    handoverUploadProgress.totalParts > 0
      ? Math.min(
          100,
          Math.round(((handoverUploadProgress.uploadedParts ?? 0) / handoverUploadProgress.totalParts) * 100),
        )
      : null

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting || isStagingHandover) return
    setSubmitAttempted(true)
    if (!isFormValid) {
      requestAnimationFrame(() => {
        const firstInvalid = formRef.current?.querySelector<HTMLElement>(
          '[aria-invalid="true"], [data-invalid="true"], [data-handover-verify-btn="true"]',
        )
        firstInvalid?.focus()
        firstInvalid?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
      return
    }
    onSubmit(e)
  }

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={isSubmitting || isStagingHandover ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Danh mục dự án', onClick: isSubmitting || isStagingHandover ? undefined : onClose },
        { label: 'Khởi tạo dự án mới' },
      ]}
      title="Khởi tạo dự án bảo hành mới"
      subtitle="Thiết lập thông tin bàn giao, hệ tọa độ UTM, chỉ định 1 PM chính và xác minh biên bản PDF."
      backLabel="Quay lại danh mục"
    >
      <form noValidate onSubmit={handleFormSubmit} ref={formRef} className="w-full max-w-6xl rg-holo-card p-6 space-y-5 text-xs">
        {errorMessage && (
          <ErrorState title="Trạng thái yêu cầu tạo dự án" message={errorMessage} />
        )}

        {pmError && (
          <div
            className="rounded-xl border border-amber-500/40 bg-amber-500/12 p-3.5 flex items-start gap-2.5 text-[var(--rg-text)]"
            role="alert"
          >
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <p className="min-w-0 break-words">
              {pmError}{' '}
              <button
                type="button"
                onClick={onRetryPms}
                className="font-semibold underline text-[#f97316] cursor-pointer"
              >
                Thử lại danh sách PM
              </button>
            </p>
          </div>
        )}

        <fieldset disabled={busy} className="border-0 p-0 m-0 min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] gap-5 items-start">
            <div className="space-y-4 min-w-0">
              <FormSection
                title="Thông tin dự án"
                subtitle="Khai báo mã hiệu, tên công trình và địa bàn phụ trách."
                icon={<FolderPlus className="w-4 h-4" />}
              >
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <RgInput
                    id="project-code"
                    label="Mã dự án"
                    required
                    maxLength={50}
                    value={projectCode}
                    onChange={handleCodeChange}
                    onBlur={() => markTouched('code')}
                    placeholder="VD: PRJ-QL1A-03"
                    description="Tối đa 50 ký tự, không chứa khoảng trắng."
                    error={codeFieldError}
                    className="font-mono font-bold"
                  />
                  <div className="md:col-span-2">
                    <RgInput
                      id="project-name"
                      label="Tên công trình dự án"
                      required
                      maxLength={255}
                      value={projectName}
                      onValueChange={onChangeProjectName}
                      onBlur={() => markTouched('name')}
                      placeholder="VD: Quốc lộ 1A - Đoạn Diễn Châu"
                      description="Tối đa 255 ký tự."
                      error={nameFieldError}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <RgInput
                      id="project-region"
                      label="Khu vực địa bàn quản lý (tùy chọn)"
                      value={projectRegion}
                      onValueChange={onChangeProjectRegion}
                      placeholder="VD: Nghệ An - Hà Tĩnh"
                      error={fieldErrors.description}
                    />
                  </div>
                </div>
              </FormSection>

              <FormSection
                title="Phụ trách & hệ tọa độ"
                subtitle="Chọn Chỉ huy trưởng PM chính và chuẩn CRS kỹ thuật cho tim tuyến."
                icon={<UserCog className="w-4 h-4" />}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <RgSelect
                    id="project-pm"
                    label="Chỉ định 1 PM chính"
                    required
                    disabled={busy}
                    value={projectPM}
                    onValueChange={(val) => {
                      markTouched('pm')
                      onChangeProjectPM(val)
                    }}
                    placeholder="Chọn PM chính"
                    error={pmFieldError}
                    options={[
                      {
                        value: '',
                        label:
                          pmOptions.length === 0
                            ? pmLoading
                              ? 'Đang tải danh sách PM...'
                              : 'Không có PM đủ điều kiện'
                            : 'Chọn PM chính',
                      },
                      ...(pendingCreate &&
                      projectPM &&
                      !pmOptions.some((option) => option.id === projectPM)
                        ? [{ value: projectPM, label: 'PM của yêu cầu đang đối chiếu' }]
                        : []),
                      ...pmOptions.map((pm) => ({
                        value: pm.id,
                        label: `${pm.name} (${pm.email})`,
                      })),
                    ]}
                  />
                  <RgSelect
                    id="project-crs"
                    label="CRS kỹ thuật dự án"
                    required
                    disabled={busy}
                    value={engineeringCrs}
                    onValueChange={(val) => {
                      markTouched('crs')
                      onChangeEngineeringCrs?.(val)
                    }}
                    placeholder="Chọn CRS theo hồ sơ tọa độ"
                    error={crsFieldError}
                    options={[
                      { value: '', label: 'Chọn CRS theo hồ sơ tọa độ' },
                      { value: '32648', label: 'WGS 84 / UTM múi 48 Bắc — EPSG:32648' },
                      { value: '32649', label: 'WGS 84 / UTM múi 49 Bắc — EPSG:32649' },
                    ]}
                  />
                </div>
              </FormSection>

              <FormSection
                title="Thời hạn nghiệm thu & hiệu lực bảo hành"
                icon={<Calendar className="w-4 h-4" />}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <RgDatePicker
                    id="project-handover"
                    label="Ngày bàn giao đưa vào sử dụng"
                    required
                    disabled={busy}
                    value={startDate}
                    onValueChange={(val) => {
                      markTouched('startDate')
                      onChangeStartDate(val)
                    }}
                    error={startFieldError}
                  />
                  <RgDatePicker
                    id="project-warranty-end"
                    label="Ngày hết hạn bảo hành"
                    required
                    disabled={busy}
                    value={endDate}
                    onValueChange={(val) => {
                      markTouched('endDate')
                      onChangeEndDate(val)
                    }}
                    minDate={startDate || undefined}
                    error={endFieldError}
                  />
                </div>
              </FormSection>
            </div>

            <div className="space-y-4 min-w-0 lg:sticky lg:top-4">
              <FormSection
                title="Tài liệu / Biên bản bàn giao ban đầu"
                subtitle="Tải lên tệp PDF và chờ máy chủ xác minh (VERIFIED) trước khi khởi tạo dự án."
                icon={<Paperclip className="w-4 h-4" />}
                badge={
                  hasVerifiedHandover ? (
                    <span
                      data-testid="handover-status-badge"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Đã xác minh
                    </span>
                  ) : (
                    <span
                      data-testid="handover-status-badge"
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/35"
                    >
                      Bắt buộc
                    </span>
                  )
                }
              >
                <RgFileDropzone
                  label="Biên bản bàn giao (PDF)"
                  description="Kéo thả hoặc nhấn để chọn tệp biên bản bàn giao (PDF, tối đa 20 MB)"
                  accept="application/pdf,.pdf"
                  maxSize={20 * 1024 * 1024}
                  disabled={busy || isStagingHandover}
                  inputId="project-handover-file"
                  inputTestId="project-handover-file"
                  inputAriaLabel="Biên bản bàn giao (PDF)"
                  file={handoverFile ?? null}
                  onFileSelect={(f) => {
                    markTouched('file')
                    onChangeHandoverFile?.(f)
                  }}
                  error={handoverFieldError}
                />

                {handoverFile ? (
                  <>
                    <span className="sr-only" data-testid="project-handover-name">
                      {handoverFile.name}
                    </span>

                    {!fileValidationError && onStageHandover && !pendingCreate && (
                      <div
                        data-testid="handover-verification-panel"
                        className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-bg-subtle)] p-3.5 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-[var(--rg-text)] truncate" title={handoverFile.name}>
                              {handoverFile.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Dung lượng: {formatFileSize(handoverFile.size)} · Định dạng PDF
                            </p>
                          </div>
                          <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-[var(--rg-border)] bg-[var(--rg-surface)] text-[var(--rg-text-secondary)]">
                            {uploadPhase === 'verified'
                              ? 'VERIFIED'
                              : uploadPhase === 'verifying' || uploadPhase === 'completing'
                                ? 'Đang xác minh'
                                : uploadPhase === 'uploading' || uploadPhase === 'creating' || uploadPhase === 'hashing'
                                  ? 'Đang tải lên'
                                  : uploadPhase === 'error'
                                    ? 'Chưa đạt'
                                    : 'Chưa tải lên'}
                          </span>
                        </div>

                        {(uploadPhase === 'hashing' || uploadPhase === 'creating' || uploadPhase === 'uploading') && (
                          <div className="space-y-1.5" role="status" data-testid="handover-transfer-progress">
                            <div className="flex items-center justify-between text-[11px] text-[#f97316] font-medium">
                              <span className="inline-flex items-center gap-1.5">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                {handoverUploadProgress?.label || 'Đang tải biên bản lên kho lưu trữ…'}
                              </span>
                              {transferPercent !== null && (
                                <span className="font-mono">{transferPercent}%</span>
                              )}
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--rg-border)] overflow-hidden">
                              <div
                                className="h-full bg-[#f97316] transition-all duration-200"
                                style={{ width: `${transferPercent ?? 25}%` }}
                              />
                            </div>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Đang truyền dữ liệu lên kho lưu trữ. Hoàn tất tải lên chưa đồng nghĩa tài liệu đã được xác minh.
                            </p>
                          </div>
                        )}

                        {(uploadPhase === 'completing' || uploadPhase === 'verifying') && (
                          <div
                            className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 flex items-start gap-2 text-[11px] text-amber-700 dark:text-amber-300"
                            role="status"
                            data-testid="handover-verifying-state"
                          >
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 mt-0.5" />
                            <div className="space-y-0.5">
                              <p className="font-semibold">
                                {handoverUploadProgress?.label || 'Đã tải lên — đang xác minh tài liệu trên máy chủ…'}
                              </p>
                              <p className="text-[11px] opacity-90">
                                Nút khởi tạo dự án chỉ mở khóa sau khi tài liệu đạt trạng thái xác minh hợp lệ (VERIFIED).
                              </p>
                            </div>
                          </div>
                        )}

                        {uploadPhase === 'verified' && stagedHandover && (
                          <div
                            className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2.5 flex items-start gap-2 text-[11px] text-emerald-700 dark:text-emerald-300"
                            role="status"
                            data-testid="handover-verified-state"
                          >
                            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                            <div className="space-y-0.5 min-w-0">
                              <p className="font-semibold">
                                Tài liệu bàn giao đã được xác minh và gắn vào hồ sơ khởi tạo dự án.
                              </p>
                              <p className="text-[10px] font-mono opacity-85 truncate">
                                SHA-256: {stagedHandover.sha256.slice(0, 16)}…
                              </p>
                            </div>
                          </div>
                        )}

                        {uploadPhase !== 'verified' && !isStagingHandover && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Tải lên và xác minh tệp PDF trước khi bấm Khởi tạo dự án.
                            </p>
                            <ArcButton
                              type="button"
                              variant={uploadPhase === 'error' ? 'secondary' : 'primary'}
                              size="sm"
                              disabled={busy || isStagingHandover}
                              onClick={onStageHandover}
                              data-handover-verify-btn="true"
                              data-testid="handover-verify-btn"
                            >
                              {uploadPhase === 'error' ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Thử tải lên & xác minh lại</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>Tải lên & xác minh PDF</span>
                                </>
                              )}
                            </ArcButton>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : !showField('file') ? (
                  <p className="text-[11px] text-[var(--text-muted)]" role="note">
                    Chọn biên bản bàn giao PDF, tải lên và chờ trạng thái Đã xác minh trước khi khởi tạo dự án. Nếu đổi tệp khác, hệ thống sẽ xóa trạng thái xác minh cũ.
                  </p>
                ) : null}

                {pendingCreate && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Có yêu cầu tạo dự án đang chờ đối chiếu: chọn lại đúng tệp PDF đã dùng lần trước để đọc lại hoặc gửi lại cùng khóa yêu cầu.
                  </p>
                )}
                {isSubmitting && stepLabel && (
                  <p className="text-[11px] text-[#f97316] font-medium" role="status">
                    {stepLabel}
                  </p>
                )}
              </FormSection>
            </div>
          </div>
        </fieldset>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" disabled={isSubmitting || isStagingHandover} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton
            type="submit"
            variant="primary"
            size="sm"
            loading={isSubmitting}
            disabled={isSubmitting || isStagingHandover || (requirePreVerification && !hasVerifiedHandover && Boolean(handoverFile) && !fileValidationError && submitAttempted)}
          >
            <FolderPlus className="w-4 h-4" />
            <span>
              {pendingCreate
                ? receivedCreate
                  ? 'Đọc lại kết quả'
                  : 'Gửi lại đúng yêu cầu'
                : 'Khởi tạo dự án'}
            </span>
          </ArcButton>
        </StickyFormFooter>
      </form>
    </PageModalSlot>
  )
}

export default CreateProjectModal
