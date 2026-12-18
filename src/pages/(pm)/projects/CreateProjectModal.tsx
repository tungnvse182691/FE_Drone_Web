import React, { useMemo, useState } from 'react'
import { AlertTriangle, FolderPlus } from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { AppDialog } from '../../../components/ui/OverlayKit'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { validateHandoverFile } from '../../../api/services/handoverUploadService'
import { RgFileDropzone } from '../../../components/ui/RgFileDropzone'
import {
  RgDatePicker,
  RgInput,
  RgSelect,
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
  errorMessage = null,
  onSubmit,
}) => {
  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const sanitized = e.target.value.toUpperCase().replace(/\s+/g, '')
    onChangeProjectCode(sanitized)
  }

  const isDateInvalid = useMemo(() => {
    if (!startDate || !endDate) return false
    return new Date(endDate).getTime() < new Date(startDate).getTime()
  }, [startDate, endDate])

  const [currentStep, setStep] = useState(0)
  const step = pendingCreate ? 1 : currentStep
  const labels = ['Thông tin', 'PDF bàn giao', 'PM chính', 'Xem lại']
  const crsInvalid = !pendingCreate && !['32648', '32649'].includes(engineeringCrs)
  const codeError = !!errorMessage && errorMessage.toLowerCase().includes('mã dự án')
  const manager = pmOptions.find(option => option.id === projectPM && option.status === 'ACTIVE')
  const infoReady = !crsInvalid && !!projectName.trim() && projectName.trim().length <= 255 &&
    !!projectCode.trim() && projectCode.trim().length <= 50 && !!startDate && !!endDate && !isDateInvalid
  const fileReady = !validateHandoverFile(handoverFile)
  const managerReady = !!manager && !!projectPM.trim() && projectPM !== '-- Để trống --'
  const reviewing = pendingCreate || step === 3
  const isFormValid = !isSubmitting && fileReady && (pendingCreate || (infoReady && managerReady))
  const busy = pendingCreate || isSubmitting

  function submit(event: React.FormEvent) {
    if (reviewing && isFormValid) return onSubmit(event)
    event.preventDefault()
    if (!reviewing && [infoReady, fileReady, managerReady][step]) setStep(step + 1)
  }

  return (
    <AppDialog open={isOpen} title="Tạo dự án" className="office-project-dialog"
      preventClose={isSubmitting} onOpenChange={open => { if (!open) onClose() }}>
      <form onSubmit={submit} className="project-form">
        {!pendingCreate && <ol className="project-steps">
          {labels.map((label, index) => <li key={label} aria-current={step === index ? 'step' : undefined}>
            {index + 1}. {label}
          </li>)}
        </ol>}
        {errorMessage && <ErrorState title="Trạng thái yêu cầu tạo dự án" message={errorMessage} />}
        {pmError && !pendingCreate && (
          <div className="project-notice" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <p>{pmError} <button type="button" onClick={onRetryPms}>Thử lại danh sách PM</button></p>
          </div>
        )}
        {step === 0 && (
          <fieldset className="project-fields" disabled={busy}>
            <RgInput
              id="project-code"
              label="Mã dự án"
              required
              maxLength={50}
              value={projectCode}
              onChange={handleCodeChange}
              placeholder="VD: PRJ-QL1A-03"
              error={codeError ? 'Kiểm tra lại mã dự án.' : undefined}
              className="font-mono font-bold"
            />
            <div className="min-w-0">
              <RgInput
                id="project-name"
                label="Tên công trình dự án"
                required
                maxLength={255}
                value={projectName}
                onValueChange={onChangeProjectName}
                placeholder="VD: Quốc lộ 1A - Đoạn Diễn Châu"
              />
            </div>
            <div className="col-span-2">
              <RgInput
                id="project-region"
                label="Khu vực địa bàn quản lý"
                value={projectRegion}
                onValueChange={onChangeProjectRegion}
                placeholder="VD: Nghệ An - Hà Tĩnh"
              />
            </div>
            <RgDatePicker compactCalendar
              id="project-handover"
              label="Ngày bàn giao đưa vào sử dụng"
              required
              disabled={busy}
              value={startDate}
              onValueChange={onChangeStartDate}
            />
            <RgDatePicker compactCalendar
              id="project-warranty-end"
              label="Ngày hết hạn bảo hành"
              required
              disabled={busy}
              value={endDate}
              onValueChange={onChangeEndDate}
              minDate={startDate || undefined}
              error={
                isDateInvalid
                  ? `Ngày hết hạn (${endDate}) không được nhỏ hơn ngày bàn giao (${startDate}).`
                  : undefined
              }
            />
            <div className="col-span-2">
              <RgSelect
                id="project-crs"
                label="CRS kỹ thuật dự án"
                required
                disabled={busy}
                value={engineeringCrs}
                onValueChange={(val) => onChangeEngineeringCrs?.(val)}
                placeholder="Chọn CRS theo hồ sơ tọa độ"
                error={crsInvalid ? 'Bắt buộc chọn CRS kỹ thuật trước khi tạo dự án.' : undefined}
                options={[
                  { value: '', label: 'Chọn CRS theo hồ sơ tọa độ' },
                  { value: '32648', label: 'WGS 84 / UTM múi 48 Bắc — EPSG:32648' },
                  { value: '32649', label: 'WGS 84 / UTM múi 49 Bắc — EPSG:32649' },
                ]}
              />
            </div>
          </fieldset>
        )}
        {step === 1 && (
          <div>
            <RgFileDropzone
              label="Biên bản bàn giao (PDF)"
              description="Kéo thả hoặc nhấn để chọn tệp biên bản bàn giao"
              accept="application/pdf,.pdf"
              maxSize={20 * 1024 * 1024}
              disabled={isSubmitting}
              inputId="project-handover-file"
              inputTestId="project-handover-file"
              inputAriaLabel="Biên bản bàn giao (PDF)"
              file={handoverFile ?? null}
              onFileSelect={(f) => onChangeHandoverFile?.(f)}
              error={handoverFile ? validateHandoverFile(handoverFile) || undefined : undefined}
            />
            {handoverFile ? (
              <span className="sr-only" data-testid="project-handover-name">
                {handoverFile.name}
              </span>
            ) : (
              <p className="project-note" role="note">
                Chưa chọn biên bản bàn giao — không thể khởi tạo dự án.
              </p>
            )}
            {pendingCreate && (
              <p className="project-notice">
                Có yêu cầu tạo dự án đang chờ đối chiếu: chọn lại đúng tệp PDF đã dùng lần trước.
              </p>
            )}
          </div>
        )}
        {step === 2 && (
          <RgSelect
            id="project-pm"
            label="Chỉ định 1 PM chính"
            required
            disabled={busy}
            value={projectPM}
            onValueChange={onChangeProjectPM}
            placeholder="Chọn PM chính"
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
        )}
        {reviewing && (
          <dl className="project-summary">
            <div><dt>Mã dự án</dt><dd>{projectCode}</dd></div>
            <div><dt>Tên dự án</dt><dd>{projectName}</dd></div>
            <div><dt>Địa bàn</dt><dd>{projectRegion || '—'}</dd></div>
            <div><dt>CRS kỹ thuật</dt><dd>EPSG:{engineeringCrs}</dd></div>
            <div><dt>Ngày bàn giao</dt><dd>{startDate}</dd></div>
            <div><dt>Hết hạn bảo hành</dt><dd>{endDate}</dd></div>
            <div><dt>PDF bàn giao</dt><dd>{handoverFile?.name || 'Chưa chọn'}</dd></div>
            <div><dt>PM chính</dt><dd>{manager?.name || (pendingCreate ? 'Theo yêu cầu đang đối chiếu' : 'Cần chọn lại PM')}</dd></div>
          </dl>
        )}
        {isSubmitting && stepLabel && <p role="status">{stepLabel}</p>}
        <footer className="project-actions">
          <ArcButton type="button" variant="secondary" size="sm" disabled={isSubmitting} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
          {!pendingCreate && step > 0 && (
            <ArcButton type="button" variant="secondary" size="sm" disabled={isSubmitting}
              onClick={() => setStep(step - 1)}>Quay lại</ArcButton>
          )}
          {!reviewing ? (
            <ArcButton type="submit" size="sm" variant="primary" disabled={busy || ![infoReady, fileReady, managerReady][step]}>
              Tiếp tục
            </ArcButton>
          ) : (
            <ArcButton type="submit" variant="primary" size="sm" loading={isSubmitting} disabled={!isFormValid}>
              <FolderPlus className="w-4 h-4" />
              <span>
                {pendingCreate
                  ? receivedCreate
                    ? 'Đọc lại kết quả'
                    : 'Gửi lại đúng yêu cầu'
                  : 'Khởi tạo dự án'}
              </span>
            </ArcButton>
          )}
        </footer>
      </form>
    </AppDialog>
  )
}

export default CreateProjectModal
