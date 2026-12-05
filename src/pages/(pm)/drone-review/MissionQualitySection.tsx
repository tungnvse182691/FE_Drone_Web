import React from 'react'
import { Icon } from '../../../components/ui/Icon'

export interface MissionQualitySectionProps {
  coveragePercentage?: number
  hasBlindspot?: boolean
  setCurrentFrame?: (f: number) => void
  showToast?: (msg: string) => void
  totalPhotos?: number
  aiDetectionsCount?: number
  reviewedCount?: number
  totalCount?: number
  approvedCount?: number
  rejectedCount?: number
  pendingCount?: number
  reviewProgressPercent?: number
  statisticsComplete?: boolean
  baseline?: string
}

export const MissionQualitySection: React.FC<MissionQualitySectionProps> = ({
  aiDetectionsCount = Number.NaN,
  reviewedCount = Number.NaN,
  totalCount = Number.NaN,
  approvedCount = Number.NaN,
  rejectedCount = Number.NaN,
  pendingCount = Number.NaN,
  reviewProgressPercent = Number.NaN,
  statisticsComplete = true,
  baseline
}) => {
  return (
    <section className="bg-white border border-[#E2E5E9] rounded-xl p-3 shadow-2xs">
      <div className={`grid grid-cols-2 ${baseline ? 'md:grid-cols-3' : ''} gap-3 items-center md:divide-x divide-slate-100`}>
        {/* Chỉ số 2: Tiến độ thẩm định AI */}
        <div className="flex flex-col gap-1 pt-2 md:pt-0 pl-0 md:pl-3 pr-0 md:pr-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Tiến độ thẩm định
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                statisticsComplete && pendingCount === 0
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {!statisticsComplete ? 'Dữ liệu chưa đầy đủ' : !Number.isFinite(pendingCount) ? 'Chưa cập nhật' : statisticsComplete && pendingCount === 0 ? 'HOÀN TẤT' : 'ĐANG RÀ SOÁT'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-lg font-bold text-[#1A1D20] font-mono">
              {Number.isFinite(reviewedCount) ? reviewedCount : 'Chưa cập nhật'} / {Number.isFinite(totalCount) ? totalCount : 'Chưa cập nhật'}
            </span>
            <span className="text-xs text-slate-400">mục ({Number.isFinite(reviewProgressPercent) ? reviewProgressPercent : 'Chưa cập nhật'}%)</span>
          </div>
          <div className="w-full bg-[var(--surface-subtle)] h-1.5 rounded-full overflow-hidden mt-0.5">
            <div
              className="bg-[var(--accent)] h-full rounded-full transition-all"
              style={{ width: Number.isFinite(reviewProgressPercent) ? `${Math.max(0,Math.min(100,reviewProgressPercent))}%` : '0%' }}
            ></div>
          </div>
        </div>

        {/* Chỉ số 3: Phân loại kết quả */}
        <div className="flex flex-col gap-1 pt-2 md:pt-0 pl-0 md:pl-3 pr-0 md:pr-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
              Phân loại kết quả{!statisticsComplete && ' · chưa đầy đủ'}
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
              {Number.isFinite(totalCount) ? totalCount : 'Chưa cập nhật'} PHÁT HIỆN
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-bold text-emerald-700">Hợp lệ: {Number.isFinite(approvedCount) ? approvedCount : 'Chưa cập nhật'}</span>
            <span className="text-xs text-slate-400">•</span>
            <span className="text-sm font-bold text-slate-600">Báo sai: {Number.isFinite(rejectedCount) ? rejectedCount : 'Chưa cập nhật'}</span>
          </div>
          <span className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
            <Icon name="pending" size={13} className="text-amber-600 shrink-0" />
            <span>Chờ duyệt: {Number.isFinite(pendingCount) ? pendingCount : 'Chưa cập nhật'} mục</span>
          </span>
        </div>

        {baseline && <div className="flex flex-col gap-1 pt-2 md:pt-0 md:pl-3">
          <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">Mốc Baseline</span>
          <p role="status" className="text-xs font-semibold text-brand-dark">{baseline}</p>
        </div>}
      </div>
    </section>
  )
}
