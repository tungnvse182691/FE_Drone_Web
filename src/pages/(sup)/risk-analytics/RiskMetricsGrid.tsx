import React from 'react'
import { ProjectConfig, AsyncExportJob, ExportRecord } from './types'
import { AsyncExportWorkerCard } from './AsyncExportWorkerCard'

interface RiskMetricsGridProps {
  currentProject: ProjectConfig
  activeJob: AsyncExportJob | null
  handleCancelActiveJob: () => void
  handleDownloadFile: (fileName: string) => void
  processedRecords: ExportRecord[]
  exportRecords: ExportRecord[]
  setSelectedRecordForDetail: (r: ExportRecord) => void
  setIsPreviewModalOpen: (open: boolean) => void
}

export const RiskMetricsGrid: React.FC<RiskMetricsGridProps> = ({
  currentProject,
  activeJob,
  handleCancelActiveJob,
  handleDownloadFile,
  processedRecords,
  exportRecords,
  setSelectedRecordForDetail,
  setIsPreviewModalOpen
}) => {
  return (
    <div className="space-y-4">
      {/* 4-COLUMN CORE KPI METRICS GRID */}
      <div className="grid gap-4 grid-cols-4">
        {/* KPI 1: HIỆU QUẢ XỬ LÝ HƯ HỎNG */}
        <div className="rounded-xl p-5 flex flex-col justify-between bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs tracking-wider text-[var(--muted)] flex items-center gap-1.5 uppercase">
                <span className="material-symbols-outlined text-[18px] text-[var(--info)]">speed</span>
                <span>Hiệu quả xử lý hư hỏng</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--soft)] text-[var(--info)] text-[11px] font-semibold border border-[var(--line)]">
                {currentProject.met01_change}
              </span>
            </div>
            <div className="pt-1">
              <span className="text-3xl font-bold tracking-tight text-[var(--ink)]">
                {currentProject.met01_ratio}%
              </span>
              <p className="text-xs text-[var(--muted)] mt-1 font-medium">
                {currentProject.met01_completed_text}
              </p>
            </div>
          </div>

          <div className="pt-4 space-y-1.5">
            <div className="w-full bg-[var(--soft)] h-2 rounded-full overflow-hidden">
              <div
                className="bg-[var(--info)] h-full rounded-full transition-all duration-700"
                style={{ width: `${currentProject.met01_ratio}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-[11px] text-[var(--muted)] font-medium">
              <span>Tiến độ cam kết SLA</span>
              <span className="font-semibold text-[var(--ink)]">Mục tiêu: ≥ {currentProject.met01_target}%</span>
            </div>
          </div>
        </div>

        {/* KPI 2: THỜI GIAN THẨM DUYỆT TRUNG BÌNH */}
        <div className="rounded-xl p-5 flex flex-col justify-between bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs tracking-wider text-[var(--muted)] flex items-center gap-1.5 uppercase">
                <span className="material-symbols-outlined text-[18px] text-[var(--brand)]">schedule</span>
                <span>Thời gian thẩm duyệt</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--tint)] text-[var(--brand)] text-[11px] font-semibold border border-[var(--accent)]">
                {currentProject.met04_change}
              </span>
            </div>
            <div className="pt-1">
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-bold tracking-tight text-[var(--ink)]">
                  {currentProject.met04_mtta}
                </span>
                <span className="text-sm font-semibold text-[var(--muted)]">ngày</span>
              </div>
              <p className="text-xs text-[var(--muted)] mt-1 font-medium">
                Mục tiêu trung bình: ≤ 4.0 ngày / đợt
              </p>
            </div>
          </div>

          <div className="pt-4">
            <div className="bg-[var(--soft)] border border-[var(--line)] rounded-lg p-2.5 flex justify-between items-center text-xs">
              <div className="flex flex-col">
                <span className="text-[10px] text-[var(--muted)] font-medium uppercase">Giám sát duyệt</span>
                <span className="tabular-nums font-bold text-[var(--ink)]">{currentProject.met04_sup_days} ngày</span>
              </div>
              <span className="text-[var(--border-strong)]">|</span>
              <div className="flex flex-col text-right">
                <span className="text-[10px] text-[var(--muted)] font-medium uppercase">PM XỬ LÝ NHANH</span>
                <span className="tabular-nums font-bold text-[var(--brand)]">{currentProject.met04_pm_days} ngày</span>
              </div>
            </div>
          </div>
        </div>

        {/* KPI 3: ĐỘ BỀN KẾT CẤU & TỶ LỆ TÁI PHÁT */}
        <div
          className={`rounded-xl p-5 flex flex-col justify-between border shadow-xs transition-all duration-200 ${
            currentProject.met08_recurrence >= 5.0
              ? 'bg-[var(--soft)] text-[var(--ink)] border-[var(--line)]'
              : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
          }`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs tracking-wider text-[var(--muted)] flex items-center gap-1.5 uppercase">
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    currentProject.met08_recurrence >= 5.0 ? 'text-[var(--bad)]' : 'text-[var(--good)]'
                  }`}
                >
                  {currentProject.met08_recurrence >= 5.0 ? 'warning' : 'verified'}
                </span>
                <span>Kiểm soát lún nứt</span>
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                  currentProject.met08_recurrence >= 5.0
                    ? 'bg-[var(--soft)] text-[var(--bad)] border-[var(--line)]'
                    : 'bg-[var(--soft)] text-[var(--good)] border-[var(--line)]'
                }`}
              >
                {currentProject.met08_recurrence >= 5.0 ? 'CẢNH BÁO' : 'ĐẠT CHUẨN'}
              </span>
            </div>
            <div className="pt-1">
              <div className="flex items-baseline gap-1">
                <span
                  className={`text-3xl font-bold tracking-tight ${
                    currentProject.met08_recurrence >= 5.0 ? 'text-[var(--bad)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {currentProject.met08_recurrence}%
                </span>
                <span className="text-xs text-[var(--muted)] font-medium">tái phát</span>
              </div>
              <p className="text-xs text-[var(--muted)] mt-1 font-medium">
                {currentProject.met08_note}
              </p>
            </div>
          </div>

          <div className="pt-4">
            <div
              className={`inline-flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded-lg text-xs font-medium border ${
                currentProject.met08_recurrence >= 5.0
                  ? 'bg-[var(--soft)] border-[var(--line)] text-[var(--bad)]'
                  : 'bg-[var(--soft)] border-[var(--line)] text-[var(--good)]'
              }`}
            >
              <span className="material-symbols-outlined text-[15px]">
                {currentProject.met08_recurrence >= 5.0 ? 'report' : 'check_circle'}
              </span>
              <span>
                {currentProject.met08_recurrence >= 5.0
                  ? 'Vượt ngưỡng kỹ thuật (≥ 5.0%)'
                  : 'Đạt chuẩn kỹ thuật (< 5.0%)'}
              </span>
            </div>
          </div>
        </div>

        {/* KPI 4: TÍNH TOÀN VẸN HỒ SƠ SỐ (SHA-256) */}
        <div className="rounded-xl p-5 flex flex-col justify-between bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-xs tracking-wider text-[var(--muted)] flex items-center gap-1.5 uppercase">
                <span className="material-symbols-outlined text-[18px] text-[var(--good)]">verified_user</span>
                <span>Toàn vẹn hồ sơ số</span>
              </span>
              <span className="px-2 py-0.5 rounded-md bg-[var(--soft)] text-[var(--good)] text-[11px] font-semibold border border-[var(--line)] tabular-nums">
                SHA-256
              </span>
            </div>
            <div className="pt-1">
              <span className="text-3xl font-bold tracking-tight text-[var(--ink)]">
                {currentProject.met11_integrity}%
              </span>
              <p className="text-xs text-[var(--muted)] mt-1 font-medium">
                {currentProject.met11_items_text}
              </p>
            </div>
          </div>

          <div className="pt-4">
            <div className="inline-flex items-center justify-center gap-1.5 w-full bg-[var(--soft)] border border-[var(--line)] py-1.5 px-3 rounded-lg text-xs font-medium text-[var(--muted)]">
              <span className="material-symbols-outlined text-[15px] text-[var(--good)]">shield_with_heart</span>
              <span className="truncate">TCVN 8819:2011 • Đạt chuẩn</span>
            </div>
          </div>
        </div>
      </div>

      {/* ASYNC EXPORT WORKER QUEUE CARD */}
      <AsyncExportWorkerCard
        currentProject={currentProject}
        activeJob={activeJob}
        handleCancelActiveJob={handleCancelActiveJob}
        handleDownloadFile={handleDownloadFile}
        processedRecords={processedRecords}
        exportRecords={exportRecords}
        setSelectedRecordForDetail={setSelectedRecordForDetail}
        setIsPreviewModalOpen={setIsPreviewModalOpen}
      />
    </div>
  )
}
