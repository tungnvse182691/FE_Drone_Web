import React from 'react'

/** Restored original workflow cards; no client-selected business mode. */
export const DispatchModeSelector: React.FC = () => {
  const workMode = null as string | null
  return (
    <div>
      <label className="block text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider mb-3">
        Phân loại luồng xử lý hiện trường
      </label>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Tab 1: Gom lô đo đạc (MEASURE_ONLY) */}
        <div
          aria-disabled="true"
          className={`rg-holo-card relative flex flex-col justify-between rounded-[20px] overflow-hidden transition-all duration-300 hover:-translate-y-0.5 ${
            workMode === 'MEASURE_ONLY' ? 'ring-2 ring-[var(--accent)] -translate-y-0.5' : ''
          }`}
        >
          <div className="h-[3px] w-full bg-[var(--accent)]" />

          <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 gap-3">
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent)] ring-4 ring-[var(--accent-subtle)] shrink-0" />
                  <span className="font-bold text-sm text-[var(--foreground)]">Gom lô đo đạc</span>
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-[var(--accent-subtle)] text-[var(--accent-ink)] border border-[var(--accent-border)]">
                  Chưa cập nhật
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Gom nhiều khiếm khuyết cùng tuyến để đội Crew đo 1 lượt, nghiêm cấm tự ý sửa khi chưa lập phương án.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs font-semibold pt-3 border-t border-[var(--border-subtle)] text-[var(--accent-ink)]">
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[10px] font-bold">
                Chỉ đo đạc
              </span>
              <button type="button" disabled className="sr-only">Chưa thể chọn từ màn hình này</button>
              <span className="w-4 h-4 rounded-full border-2 border-[var(--accent)] flex items-center justify-center">
                {workMode === 'MEASURE_ONLY' && <span className="w-2 h-2 rounded-full bg-[var(--accent)]"></span>}
              </span>
            </div>
          </div>
        </div>

        {/* Tab 2: Đo và Sửa ngay (INSPECT_AND_REPAIR) */}
        <div
          aria-disabled="true"
          className={`rg-holo-card relative flex flex-col justify-between rounded-[20px] overflow-hidden transition-all duration-300 hover:-translate-y-0.5 ${
            workMode === 'INSPECT_AND_REPAIR' ? 'ring-2 ring-emerald-600 -translate-y-0.5' : ''
          }`}
        >
          <div className="h-[3px] w-full bg-emerald-600" />

          <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 gap-3">
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 ring-4 ring-emerald-500/20 shrink-0" />
                  <span className="font-bold text-sm text-[var(--foreground)]">Đo và Sửa ngay</span>
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                  Chưa cập nhật
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Chỉ áp dụng cho 1 lỗi mức Thấp đơn lẻ thỏa mãn chính sách xử lý nhanh. Cho phép mang vật liệu vá nguội trực tiếp.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs font-semibold pt-3 border-t border-[var(--border-subtle)] text-emerald-700">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold">
                Kiểm tra và sửa
              </span>
              <button type="button" disabled className="sr-only">Chưa thể chọn từ màn hình này</button>
              <span className="w-4 h-4 rounded-full border-2 border-emerald-600 flex items-center justify-center">
                {workMode === 'INSPECT_AND_REPAIR' && <span className="w-2 h-2 rounded-full bg-emerald-600"></span>}
              </span>
            </div>
          </div>
        </div>

        {/* Tab 3: Xử lý khẩn cấp (EMERGENCY) */}
        <div
          aria-disabled="true"
          className={`rg-holo-card relative flex flex-col justify-between rounded-[20px] overflow-hidden transition-all duration-300 hover:-translate-y-0.5 ${
            workMode === 'EMERGENCY' ? 'ring-2 ring-rose-600 -translate-y-0.5' : ''
          }`}
        >
          <div className="h-[3px] w-full bg-rose-600" />

          <div className="p-4 sm:p-5 flex flex-col justify-between flex-1 gap-3">
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-600 ring-4 ring-rose-500/20 shrink-0" />
                  <span className="font-bold text-sm text-[var(--foreground)]">Xử lý khẩn cấp</span>
                </div>
                <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-800 border border-rose-200">
                  Chưa cập nhật
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Khắc phục tạm thời để thông xe nhanh, phân luồng an toàn khẩn cấp, không đóng lỗi gốc trên hệ thống.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs font-semibold pt-3 border-t border-[var(--border-subtle)] text-rose-700">
              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-bold">
                Điều động khẩn cấp
              </span>
              <button type="button" disabled className="sr-only">Chưa thể chọn từ màn hình này</button>
              <span className="w-4 h-4 rounded-full border-2 border-rose-600 flex items-center justify-center">
                {workMode === 'EMERGENCY' && <span className="w-2 h-2 rounded-full bg-rose-600"></span>}
              </span>
            </div>
          </div>
        </div>
      </div>
      <p className="text-xs text-slate-500 mt-3">Chưa hỗ trợ chọn chế độ nghiệp vụ từ các thẻ này.</p>
    </div>
  )
}
