import React, { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  Calendar,
  FolderPlus,
  Paperclip,
  UserCog,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { validateHandoverFile } from '../../../api/services/handoverUploadService'
import { RgFileDropzone } from '../../../components/ui/RgFileDropzone'
import { formatViDateShort, type FieldErrorMap } from '../../../utils/serverValidation'
import {
  FormSection,
  RgDatePicker,
  RgInput,
  RgSelect,
  StickyFormFooter,
} from '../../../components/ui/FormControls'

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

  const isFormValid = useMemo(() => {
    if (fileValidationError) return false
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
    pendingCreate,
    pmOptions,
    fileValidationError,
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
    (handoverFile
      ? fileValidationError || undefined
      : showField('file')
        ? 'Vui lòng đính kèm biên bản bàn giao định dạng PDF (tối đa 20 MB).'
        : undefined)

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmitting) return
    setSubmitAttempted(true)
    if (!isFormValid) return
    onSubmit(e)
  }

  return (
    <PageModalSlot
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      breadcrumbs={[
        { label: 'Danh mục dự án', onClick: isSubmitting ? undefined : onClose },
        { label: 'Khởi tạo dự án mới' },
      ]}
      title="Khởi tạo dự án bảo hành mới"
      subtitle="Thiết lập thông tin bàn giao, hệ tọa độ UTM và chỉ định 1 PM chính."
      backLabel="Quay lại danh mục"
    >
      <form noValidate onSubmit={handleFormSubmit} className="max-w-4xl rg-holo-card p-6 space-y-5 text-xs">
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

        <fieldset disabled={busy} className="space-y-4 border-0 p-0 m-0 min-w-0">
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

          <FormSection
            title="Tài liệu / Biên bản bàn giao ban đầu"
            icon={<Paperclip className="w-4 h-4" />}
            badge={
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/35">
                Bắt buộc
              </span>
            }
          >
            <RgFileDropzone
              label="Biên bản bàn giao (PDF)"
              description="Kéo thả hoặc nhấn để chọn tệp biên bản bàn giao"
              accept="application/pdf,.pdf"
              maxSize={20 * 1024 * 1024}
              disabled={busy}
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
              <span className="sr-only" data-testid="project-handover-name">
                {handoverFile.name}
              </span>
            ) : !showField('file') ? (
              <p className="text-[11px] text-[var(--text-muted)] text-center" role="note">
                Cần đính kèm biên bản bàn giao định dạng PDF trước khi khởi tạo dự án.
              </p>
            ) : null}
            {pendingCreate && (
              <p className="text-[11px] text-amber-500">
                Có yêu cầu tạo dự án đang chờ đối chiếu: chọn lại đúng tệp PDF đã dùng lần trước.
              </p>
            )}
            {isSubmitting && stepLabel && (
              <p className="text-[11px] text-[#f97316] font-medium" role="status">
                {stepLabel}
              </p>
            )}
          </FormSection>
        </fieldset>

        <StickyFormFooter>
          <ArcButton type="button" variant="secondary" size="sm" disabled={isSubmitting} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          <ArcButton type="submit" variant="primary" size="sm" loading={isSubmitting} disabled={isSubmitting}>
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
