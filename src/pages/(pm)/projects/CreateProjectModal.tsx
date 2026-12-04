import React, { useMemo } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  FileText,
  FolderPlus,
  Paperclip,
  Upload,
  UserCog,
  X,
} from 'lucide-react'
import { Button as ArcButton } from '@/components/arc/button/button'
import { PageModalSlot } from '../../../components/ui/PageSubView'
import { ErrorState } from '../../../components/ui/StateBlocks'
import { validateHandoverFile } from '../../../api/services/handoverUploadService'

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

  const isFormValid = useMemo(() => {
    if (validateHandoverFile(handoverFile)) return false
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
    handoverFile,
  ])

  const crsInvalid = !pendingCreate && !['32648', '32649'].includes(engineeringCrs)
  const busy = pendingCreate || isSubmitting
  const codeError = !!errorMessage && errorMessage.toLowerCase().includes('mã dự án')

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
      <form onSubmit={onSubmit} className="max-w-4xl rg-holo-card p-6 space-y-5 text-xs">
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
          <section className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[var(--rg-text)]">
              <FolderPlus className="w-4 h-4 text-[#f97316]" />
              <span>Thông tin dự án</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="rg-label" htmlFor="project-code">
                  Mã dự án <span className="text-rose-500">*</span>
                </label>
                <input
                  id="project-code"
                  type="text"
                  required
                  maxLength={50}
                  value={projectCode}
                  onChange={handleCodeChange}
                  placeholder="VD: PRJ-QL1A-03"
                  aria-invalid={codeError}
                  className={`rg-field w-full font-mono font-bold ${codeError ? 'border-rose-500' : ''}`}
                />
              </div>
              <div className="md:col-span-2">
                <label className="rg-label" htmlFor="project-name">
                  Tên công trình dự án <span className="text-rose-500">*</span>
                </label>
                <input
                  id="project-name"
                  type="text"
                  required
                  maxLength={255}
                  value={projectName}
                  onChange={(e) => onChangeProjectName(e.target.value)}
                  placeholder="VD: Quốc lộ 1A - Đoạn Diễn Châu"
                  className="rg-field w-full"
                />
              </div>
              <div className="md:col-span-3">
                <label className="rg-label" htmlFor="project-region">
                  Khu vực địa bàn quản lý
                </label>
                <input
                  id="project-region"
                  type="text"
                  value={projectRegion}
                  onChange={(e) => onChangeProjectRegion(e.target.value)}
                  placeholder="VD: Nghệ An - Hà Tĩnh"
                  className="rg-field w-full"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[var(--rg-text)]">
              <UserCog className="w-4 h-4 text-[#f97316]" />
              <span>Phụ trách &amp; hệ tọa độ</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="rg-label" htmlFor="project-pm">
                  Chỉ định 1 PM chính <span className="text-rose-500">*</span>
                </label>
                <select
                  id="project-pm"
                  required
                  value={projectPM}
                  onChange={(e) => onChangeProjectPM(e.target.value)}
                  className="rg-field w-full font-medium"
                >
                  <option value="">Chọn PM chính</option>
                  {pendingCreate &&
                    projectPM &&
                    !pmOptions.some((option) => option.id === projectPM) && (
                      <option value={projectPM}>PM của yêu cầu đang đối chiếu</option>
                    )}
                  {pmOptions.length === 0 ? (
                    <option value="">
                      {pmLoading ? 'Đang tải danh sách PM...' : 'Không có PM đủ điều kiện'}
                    </option>
                  ) : (
                    pmOptions.map((pm) => (
                      <option key={pm.id} value={pm.id}>
                        {pm.name} ({pm.email})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="rg-label" htmlFor="project-crs">
                  CRS kỹ thuật dự án <span className="text-rose-500">*</span>
                </label>
                <select
                  id="project-crs"
                  required
                  aria-label="CRS kỹ thuật dự án"
                  aria-invalid={crsInvalid}
                  aria-describedby="project-crs-error"
                  value={engineeringCrs}
                  onChange={(event) => onChangeEngineeringCrs?.(event.target.value)}
                  className={`rg-field w-full ${crsInvalid ? 'border-rose-500' : ''}`}
                >
                  <option value="">Chọn CRS theo hồ sơ tọa độ</option>
                  <option value="32648">WGS 84 / UTM múi 48 Bắc — EPSG:32648</option>
                  <option value="32649">WGS 84 / UTM múi 49 Bắc — EPSG:32649</option>
                </select>
              </div>
            </div>
            {crsInvalid && (
              <p id="project-crs-error" role="alert" className="text-[11px] font-medium text-rose-500">
                Bắt buộc chọn CRS kỹ thuật trước khi tạo dự án.
              </p>
            )}
          </section>

          <section className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 space-y-3">
            <div className="flex items-center gap-2 font-display font-bold text-sm text-[var(--rg-text)]">
              <Calendar className="w-4 h-4 text-[#f97316]" />
              <span>Thời hạn nghiệm thu &amp; hiệu lực bảo hành</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="rg-label" htmlFor="project-handover">
                  Ngày bàn giao đưa vào sử dụng <span className="text-rose-500">*</span>
                </label>
                <input
                  id="project-handover"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => onChangeStartDate(e.target.value)}
                  className="rg-field w-full"
                />
              </div>
              <div>
                <label className="rg-label" htmlFor="project-warranty-end">
                  Ngày hết hạn bảo hành <span className="text-rose-500">*</span>
                </label>
                <input
                  id="project-warranty-end"
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => onChangeEndDate(e.target.value)}
                  aria-invalid={isDateInvalid}
                  className={`rg-field w-full ${isDateInvalid ? 'border-rose-500' : ''}`}
                />
              </div>
            </div>
            {isDateInvalid && (
              <div
                className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-500 flex items-start gap-2"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Ngày hết hạn bảo hành (<code className="font-mono">{endDate}</code>) không được nhỏ
                  hơn ngày nghiệm thu bàn giao (<code className="font-mono">{startDate}</code>).
                </span>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[var(--rg-border)] bg-[var(--rg-surface-subtle)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-[var(--rg-text)]">
                <Paperclip className="w-4 h-4 text-[#f97316]" />
                <span>Tài liệu / Biên bản bàn giao ban đầu</span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/35">
                Bắt buộc
              </span>
            </div>
            <label
              htmlFor="project-handover-file"
              className={`flex items-center justify-center gap-2 p-4 border-2 border-dashed rounded-xl text-[var(--rg-text-secondary)] transition-colors ${
                busy
                  ? 'border-[var(--rg-border)] opacity-60 cursor-not-allowed'
                  : 'border-[var(--rg-border)] hover:border-[#f97316] cursor-pointer bg-[var(--rg-surface)]'
              }`}
            >
              <input
                id="project-handover-file"
                data-testid="project-handover-file"
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  onChangeHandoverFile?.(e.target.files?.[0] || null)
                  e.target.value = ''
                }}
              />
              <Upload className="w-4 h-4 text-[#f97316]" />
              <span>{handoverFile ? 'Chọn tệp khác' : 'Chọn biên bản bàn giao (PDF)'}</span>
            </label>
            {handoverFile ? (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--rg-surface)] border border-[var(--rg-border)] text-xs">
                <div className="flex items-center gap-2 truncate">
                  <FileText className="w-4 h-4 text-[#f97316] shrink-0" />
                  <span
                    className="truncate font-medium text-[var(--rg-text)]"
                    data-testid="project-handover-name"
                  >
                    {handoverFile.name}
                  </span>
                  <span className="text-[var(--rg-text-muted)] shrink-0 font-mono">
                    {(handoverFile.size / 1048576).toFixed(2)} MB
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onChangeHandoverFile?.(null)}
                  className="text-[var(--rg-text-muted)] hover:text-rose-500 transition-colors p-1 cursor-pointer"
                  title="Bỏ tệp"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <p className="text-[11px] text-rose-500 text-center" role="note">
                Chưa chọn biên bản bàn giao — không thể khởi tạo dự án.
              </p>
            )}
            {handoverFile && validateHandoverFile(handoverFile) && (
              <p className="text-[11px] text-rose-500" role="alert">
                {validateHandoverFile(handoverFile)}
              </p>
            )}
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
          </section>
        </fieldset>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--rg-border)]">
          <ArcButton type="button" variant="secondary" size="sm" disabled={isSubmitting} onClick={onClose}>
            Hủy bỏ
          </ArcButton>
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
        </div>
      </form>
    </PageModalSlot>
  )
}

export default CreateProjectModal
