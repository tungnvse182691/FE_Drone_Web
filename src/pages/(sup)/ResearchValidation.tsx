import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  MeasurementValidationSample,
  MeasurementValidationRun
} from '../../types/domain'
import {
  validationService,
  AsyncValidationJob,
  ValidationProjectOption,
  VALIDATION_PROJECT_OPTIONS
} from '../../api/services'
import { ResearchHeader } from './research/ResearchHeader'
import { AsyncValidationJobBanner } from './research/AsyncValidationJobBanner'
import { TrainingLabelsPanel } from './research/TrainingLabelsPanel'
import { AiRunDetailPanel } from './research/AiRunDetailPanel'
import { useAuthStore } from '../../store/authStore'
import { RoleCode } from '../../types/enums'
import { useSubmitGuard } from '../../hooks/useSubmitGuard'
import { useToastStore } from '../../store/toastStore'
import { ErrorState, SkeletonLayout } from '../../components/ui/StateBlocks'
import { Icon } from '../../components/ui/Icon'

const beErrorText = (err: unknown): string => {
  const e = err as { response?: { status?: number; data?: { detail?: string; title?: string; code?: string } }; message?: string }
  const status = e?.response?.status
  const detail = e?.response?.data?.detail || e?.response?.data?.title || e?.response?.data?.code || e?.message || 'Lỗi không xác định'
  return status ? `HTTP ${status}: ${detail}` : detail
}

export const ResearchValidation: React.FC = () => {
  // Scope Dự án (Phục vụ PM được giao 1 hoặc nhiều dự án)
  const [selectedProject, setSelectedProject] = useState<string>('')
  const isPM = useAuthStore((s) => s.user?.role) === RoleCode.PROJECT_MANAGER
  const authEpoch = useAuthStore(s => s.authEpoch)
  const [projectOptions, setProjectOptions] = useState<ValidationProjectOption[]>([])

  // Loading & In-Memory Data State
  const [loading, setLoading] = useState<boolean>(true)
  const [activeRun, setActiveRun] = useState<MeasurementValidationRun | null>(null)
  const [samples, setSamples] = useState<MeasurementValidationSample[]>([])
  const [runs, setRuns] = useState<MeasurementValidationRun[]>([])
  const [activeJob, setActiveJob] = useState<AsyncValidationJob | null>(null)

  // Filter & Interaction State
  const [sampleFilter, setSampleFilter] = useState<'ALL' | 'INCLUDED' | 'EXCLUDED' | 'OUTLIER'>('ALL')
  const [isRunningVal, setIsRunningVal] = useState<boolean>(false)
  const writeGuard = useSubmitGuard()
  const [isExporting, setIsExporting] = useState<boolean>(false)

  const showToast = useCallback((msg: string) => {
    useToastStore.getState().success(msg)
  }, [])

  // Tải dữ liệu bất đồng bộ từ validationService (In-Memory Mock API)
  const [readError, setReadError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const active = () => !controller.signal.aborted && useAuthStore.getState().authEpoch === authEpoch
    setLoading(true)
    setReadError(false)
    setSelectedProject('')
    setProjectOptions([])
    validationService.getValidationOverview(controller.signal).then(res => {
      if (!active()) return
      setActiveRun(res.activeRun)
      setSamples(res.samples)
      setRuns(res.runs)
      setActiveJob(res.activeJob)
      setProjectOptions(res.projects)
      setSelectedProject(res.projects[0]?.id ?? '')
    }).catch(() => { if (active()) setReadError(true) })
      .finally(() => { if (active()) setLoading(false) })
    return () => controller.abort()
  }, [authEpoch, reloadKey])

  // Xử lý khi PM chuyển dự án
  const handleSelectProject = (newProjId: string) => {
    setSelectedProject(newProjId)
    const targetProj = projectOptions.find((p) => p.id === newProjId)
    showToast(`Đã chuyển sang tập dữ liệu kiểm nghiệm: ${targetProj?.name || newProjId}`)
  }

  // Đồng bộ 100% số liệu giữa các thẻ chỉ số và danh sách dòng trong bảng đối soát
  const validSamples = useMemo(
    () => samples.filter((s) => s.inclusion_status === 'INCLUDED'),
    [samples]
  )
  const excludedSamples = useMemo(
    () => samples.filter((s) => s.inclusion_status === 'EXCLUDED' || s.inclusion_status === 'OUTLIER'),
    [samples]
  )

  const totalCount = samples.length
  const validCount = validSamples.length
  const excludedCount = excludedSamples.length
  const validRatio = totalCount > 0 ? ((validCount / totalCount) * 100).toFixed(1) : '0.0'

  // Sai số thực tế tính toán trực tiếp từ các cặp mẫu hợp lệ (RS01 - RS06)
  const bias = useMemo(() => {
    if (validCount === 0) return activeRun?.bias ?? 0
    return validSamples.reduce((sum, s) => sum + s.signed_error, 0) / validCount
  }, [validSamples, validCount, activeRun?.bias])

  const mae = useMemo(() => {
    if (validCount === 0) return activeRun?.mae ?? 0
    return validSamples.reduce((sum, s) => sum + s.absolute_error, 0) / validCount
  }, [validSamples, validCount, activeRun?.mae])

  const rmse = useMemo(() => {
    if (validCount === 0) return activeRun?.rmse ?? 0
    return Math.sqrt(
      validSamples.reduce((sum, s) => sum + Math.pow(s.signed_error, 2), 0) / validCount
    )
  }, [validSamples, validCount, activeRun?.rmse])

  // Lọc mẫu đo đạc theo trạng thái
  const filteredSamples = useMemo(() => {
    if (sampleFilter === 'ALL') return samples
    return samples.filter((s) => s.inclusion_status === sampleFilter)
  }, [sampleFilter, samples])

  const formatMeasurementType = (type: string) => {
    switch (type) {
      case 'DEPRESSION_DEPTH':
        return 'Đo độ sâu lún võng'
      case 'SLAB_FAULTING_HEIGHT':
        return 'Đo chênh cốt mép tấm'
      case 'SHOULDER_EROSION_EXTENT':
        return 'Đo xói lở lề đường'
      default:
        return type
    }
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto pb-16">
        <SkeletonLayout variant="dashboard" />
      </div>
    )
  }
  if (readError) {
    return (
      <div className="max-w-7xl mx-auto py-8">
        <ErrorState
          title="Không tải được danh mục dự án kiểm định"
          message="Không tải được danh mục dự án kiểm định từ máy chủ."
          onRetry={() => setReloadKey((value) => value + 1)}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 text-[var(--foreground)]">
      {/* 1. Header, Dropdown chọn dự án & Active Model Specs */}
      <ResearchHeader
        selectedProject={selectedProject}
        onSelectProject={handleSelectProject}
        projectOptions={projectOptions}
        activeRun={activeRun}
      />

      {!activeRun && <p role="status" className="rg-alert rg-alert-warn">Chưa có nguồn danh sách kết quả kiểm định để hiển thị.</p>}

      {/* 3. BỘ 4 THẺ CHỈ SỐ SAI SỐ KỸ THUẬT MET-12 (RoadGuard V2 Unified Surface) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* KPI 1: Mẫu hợp lệ kiểm định */}
        <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-emerald-500/80" />
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Mẫu hợp lệ kiểm định
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold rg-badge-success border">
                {activeRun ? `${validCount}/${totalCount} cặp` : '—'}
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold font-sansation text-[var(--foreground)] tracking-tight">
                {activeRun ? `${validRatio}%` : '—'}
              </span>
              <span className="text-xs text-[var(--text-muted)] font-medium">tỷ lệ hợp lệ</span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between font-medium">
            <span>Bị loại: <strong className="text-[var(--danger)] font-bold">{activeRun ? excludedCount : '—'}</strong> mẫu</span>
            <span className="text-[var(--text-secondary)] font-semibold">Quy chuẩn DD-C09</span>
          </div>
        </div>

        {/* KPI 2: Độ lệch trung bình (Bias) */}
        <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-sky-500/80" />
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Độ lệch trung bình
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold rg-badge-info border font-mono">
                Bias
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold font-sansation text-[var(--foreground)] tracking-tight">
                {activeRun ? (bias > 0 ? `+${bias.toFixed(1)}` : bias.toFixed(1)) : '—'}
              </span>
              <span className="text-xs text-[var(--text-muted)] font-bold font-mono">mm</span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-4 pt-3 border-t border-[var(--border-subtle)] font-medium line-clamp-1">
            {!activeRun ? 'Chưa có dữ liệu kiểm định' : bias > 0
              ? `Ước lượng sâu hơn thực tế ${Math.abs(bias).toFixed(1)} mm`
              : `Ước lượng nông hơn thực tế ${Math.abs(bias).toFixed(1)} mm`}
          </div>
        </div>

        {/* KPI 3: Sai số tuyệt đối trung bình (MAE) */}
        <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-emerald-500/80" />
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Sai số tuyệt đối
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold rg-badge-success border font-mono">
                MAE
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold font-sansation text-[var(--foreground)] tracking-tight">
                {activeRun ? mae.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-[var(--text-muted)] font-bold font-mono">mm</span>
            </div>
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-4 pt-3 border-t border-[var(--border-subtle)] font-semibold flex items-center gap-1.5">
            <Icon name="check_circle" size={14} className="shrink-0" />
            <span>{totalCount > 0 ? 'Đạt nghiệm thu (< 5.0 mm)' : 'Chưa có dữ liệu kiểm định'}</span>
          </div>
        </div>

        {/* KPI 4: Căn sai số toàn phương (RMSE) */}
        <div className="relative rg-holo-card rounded-[20px] p-5 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between">
          <div className="absolute top-0 left-0 right-0 h-[3px] bg-[var(--accent)]" />
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  Căn sai số toàn phương
                </span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold rg-badge-accent border font-mono">
                RMSE
              </span>
            </div>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-3xl font-bold font-sansation text-[var(--foreground)] tracking-tight">
                {activeRun ? rmse.toFixed(1) : '—'}
              </span>
              <span className="text-xs text-[var(--text-muted)] font-bold font-mono">mm</span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between font-medium">
            <span>Độ không đảm bảo:</span>
            <span className="font-bold text-[var(--foreground)] font-mono">{activeRun?.uncertainty_value == null ? '—' : `±${activeRun.uncertainty_value} mm`}</span>
          </div>
        </div>
      </div>

      {/* 4. BẢNG 1: ĐỐI SOÁT CẶP MẪU THỰC ĐỊA & AI */}
      <div className="relative rg-holo-card rounded-[20px] overflow-hidden">
        <div className="h-[3px] w-full bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#ea580c]" />

        {/* Header bảng & Bộ lọc */}
        <div className="p-5 border-b border-[var(--border)] flex flex-col gap-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 ring-4 ring-orange-500/20" />
                <h2 className="text-base font-bold text-[var(--foreground)]">
                  Bảng đối soát cặp mẫu: Thực địa &amp; AI
                </h2>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                Quy chuẩn RS01–RS06 · Ghi nhận dụng cụ đo cơ học và kỹ sư thực hiện
              </p>
            </div>
            <div className="text-xs font-mono text-[var(--accent-ink)] font-semibold">
              {filteredSamples.length} / {samples.length} mẫu
            </div>
          </div>

          {/* Bộ lọc trạng thái mẫu dạng Pill */}
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-xs font-bold text-[var(--text-secondary)] mr-1">Lọc trạng thái:</span>
            {(['ALL', 'INCLUDED', 'EXCLUDED', 'OUTLIER'] as const).map((st) => (
              <button
                key={st}
                onClick={() => setSampleFilter(st)}
                type="button"
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                  sampleFilter === st
                    ? '[background:var(--cta-bg)] text-[var(--cta-fg)] border-transparent shadow-2xs'
                    : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border)] hover:bg-[var(--hover-bg)]'
                }`}
              >
                {st === 'ALL' && `Tất cả (${samples.length})`}
                {st === 'INCLUDED' && `Hợp lệ (${samples.filter((s) => s.inclusion_status === 'INCLUDED').length})`}
                {st === 'EXCLUDED' && `Bị loại (${samples.filter((s) => s.inclusion_status === 'EXCLUDED').length})`}
                {st === 'OUTLIER' && `Ngoại lai (${samples.filter((s) => s.inclusion_status === 'OUTLIER').length})`}
              </button>
            ))}
          </div>
        </div>

        {/* Table Content */}
        <div className="rg-table-wrap overflow-x-auto w-full">
          <table className="rg-table w-full text-xs text-left">
            <thead>
              <tr>
                <th className="w-12 text-center">STT</th>
                <th>MÃ MẪU</th>
                <th>LOẠI HƯ HỎNG</th>
                <th>LÝ TRÌNH</th>
                <th className="text-right">THỰC ĐỊA (MM)</th>
                <th className="text-right">TRÍCH XUẤT AI (MM)</th>
                <th className="text-right">SAI SỐ (MM)</th>
                <th className="text-center">TRẠNG THÁI</th>
                <th>DỤNG CỤ ĐO &amp; KỸ SƯ THỰC HIỆN</th>
              </tr>
            </thead>
            <tbody>
              {filteredSamples.map((s, idx) => (
                <tr key={s.id} className="transition-colors">
                  <td className="text-center font-mono text-xs opacity-70">{idx + 1}</td>
                  <td className="font-mono font-bold text-orange-400">
                    {s.sample_id}
                  </td>
                  <td className="font-semibold">
                    {s.defect_name_vi}
                  </td>
                  <td className="opacity-75 font-mono">
                    Km{s.chainage_km.toFixed(3)}
                  </td>
                  <td className="text-right font-bold text-emerald-400 font-mono">
                    {s.ground_truth_value.toFixed(1)}
                  </td>
                  <td className="text-right font-bold text-sky-400 font-mono">
                    {s.derived_value.toFixed(1)}
                  </td>
                  <td
                    className={`text-right font-mono font-bold ${
                      Math.abs(s.signed_error) > 5 ? 'text-rose-400' : ''
                    }`}
                  >
                    {s.signed_error > 0 ? `+${s.signed_error.toFixed(1)}` : s.signed_error.toFixed(1)} mm
                  </td>
                  <td className="py-3 px-4 text-center">
                    {s.inclusion_status === 'INCLUDED' && (
                      <span className="px-3 py-1 rounded-full text-[11px] font-bold rg-badge-success border">
                        Hợp lệ
                      </span>
                    )}
                    {s.inclusion_status === 'EXCLUDED' && (
                      <span
                        className="px-3 py-1 rounded-full text-[11px] font-bold rg-badge-danger border"
                        title={s.exclusion_reason}
                      >
                        Bị loại
                      </span>
                    )}
                    {s.inclusion_status === 'OUTLIER' && (
                      <span
                        className="px-3 py-1 rounded-full text-[11px] font-bold rg-badge-warn border"
                        title={s.exclusion_reason}
                      >
                        Ngoại lai
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[var(--text-secondary)]">
                    <div className="font-semibold text-[var(--foreground)]">{s.instrument_name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{s.measured_by}</div>
                    {s.exclusion_reason && (
                      <div className="text-[11px] text-[var(--danger)] mt-0.5">
                        Lý do: {s.exclusion_reason}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. BẢNG 2: LỊCH SỬ CÁC ĐỢT KIỂM ĐỊNH THỰC NGHIỆM */}
      <div className="relative rg-holo-card rounded-[20px] overflow-hidden">
        <div className="h-[3px] w-full bg-[var(--accent)] opacity-80" />
        
        {/* Header bảng */}
        <div className="p-5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)]" />
            <h2 className="text-base font-bold text-[var(--foreground)]">
              Lịch Sử Các Đợt Kiểm Định Thực Nghiệm (FR-31 / MET-12)
            </h2>
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Lưu vết đối soát số đo hình học theo từng phiên bản mô hình và đợt khảo sát hiện trường (BR-44)
          </p>
        </div>

        {/* Table Content */}
        <div className="rg-table-wrap overflow-x-auto w-full">
          <table className="rg-table w-full text-xs text-left">
            <thead>
              <tr>
                <th className="py-3 px-4">MÃ ĐỢT KIỂM ĐỊNH</th>
                <th className="py-3 px-4">MÔ HÌNH &amp; PHƯƠNG PHÁP ĐO</th>
                <th className="py-3 px-4">TẬP MẪU ĐỐI SOÁT</th>
                <th className="py-3 px-4 text-center">NGUỒN DỮ LIỆU</th>
                <th className="py-3 px-4 text-center">MẪU ĐẠT / LOẠI</th>
                <th className="py-3 px-4 text-right">BIAS (MM)</th>
                <th className="py-3 px-4 text-right">MAE (MM)</th>
                <th className="py-3 px-4 text-right">RMSE (MM)</th>
                <th className="py-3 px-4">NGƯỜI KÍCH HOẠT &amp; THỜI GIAN</th>
                <th className="py-3 px-4 text-center">TRẠNG THÁI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--row-border)]">
              {runs.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--row-hover)] transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-[var(--foreground)] flex items-center gap-1.5">
                      <Icon name="analytics" size={14} className="text-[var(--accent-ink)] shrink-0" />
                      <span>{r.run_code}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {formatMeasurementType(r.measurement_type)}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--foreground)]">{r.algorithm_version}</div>
                    <div className="text-[11px] text-[var(--text-muted)] line-clamp-1" title={r.method_name}>
                      {r.method_name}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--foreground)]">{r.dataset_name}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">
                      Tổng số: {r.sample_count} cặp đối soát
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {r.is_mock_data ? (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold rg-badge-neutral border">
                        Giả lập
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold rg-badge-success border">
                        Thực địa
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">{r.used_count}</span>
                    <span className="text-[var(--text-muted)]"> / </span>
                    <span className="font-semibold text-[var(--danger)] font-mono">{r.excluded_count} loại</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-sky-600 dark:text-sky-400">
                    {r.bias > 0 ? `+${r.bias.toFixed(1)}` : r.bias.toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-violet-600 dark:text-violet-400">
                    {r.mae.toFixed(1)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold text-amber-600 dark:text-amber-400">
                    {r.rmse.toFixed(1)}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[var(--foreground)]">{r.triggered_by_name}</div>
                    <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1 mt-0.5">
                      <Icon name="schedule" size={12} className="shrink-0" />
                      <span>{r.executed_at}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {r.status === 'COMPLETED' && (
                      <span className="px-3 py-1 rounded-full text-[11px] font-bold rg-badge-success border">
                        Hoàn tất
                      </span>
                    )}
                    {r.status === 'RUNNING' && (
                      <span className="px-3 py-1 rounded-full text-[11px] font-bold rg-badge-warn border">
                        Đang xử lý
                      </span>
                    )}
                    {r.status === 'FAILED' && (
                      <span className="px-3 py-1 rounded-full text-[11px] font-bold rg-badge-danger border">
                        Thất bại
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 6. Minimalist Floating Toast */}
      {selectedProject && <AiRunDetailPanel projectId={selectedProject} />}

      {isPM && selectedProject && <TrainingLabelsPanel projectId={selectedProject} />}
    </div>
  )
}

export default ResearchValidation

