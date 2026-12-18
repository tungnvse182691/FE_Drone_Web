import React from 'react'

export const LegalAuditStrip: React.FC = () => {
  return (
    <div className="bg-[var(--surface)] rounded-xl border border-[var(--line)] p-4 shadow-xs flex justify-between gap-4 text-xs flex-row items-center">
      <div className="flex items-start gap-3 flex-1">
        <span className="material-symbols-outlined text-[20px] text-[var(--brand)] shrink-0 mt-0.5">
          verified_user
        </span>
        <div className="space-y-0.5">
          <span className="text-sm text-[var(--ink)] block font-bold">
            Tiêu chuẩn pháp lý & Toàn vẹn chứng từ số
          </span>
          <p className="text-[var(--muted)] text-xs">
            Manifest ghi lại snapshot, nguồn và tệp của yêu cầu xuất. Kiểm tra tính đầy đủ và đối chiếu mã băm nội dung khi tải hồ sơ.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0 bg-[var(--soft)] border border-[var(--line)] px-3.5 py-2 rounded-lg self-auto">
        <span className="material-symbols-outlined text-[18px] text-[var(--good)] shrink-0">
          check_circle
        </span>
        <div className="flex flex-col">
          <span className="font-semibold text-[var(--ink)] text-xs">SHA-256: đối chiếu từng nội dung tải</span>
          <span className="tabular-nums text-[10px] text-[var(--muted)]">Chưa kết luận tính đầy đủ từ trạng thái job</span>
        </div>
      </div>
    </div>
  )
}
