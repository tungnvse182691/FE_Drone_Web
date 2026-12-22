# FULL SYSTEM UI INVENTORY & VISUAL AUDIT — BASELINE `2b018ee`

## 1. Quy mô kiểm kê toàn hệ thống (PM, SUP, Auth, Shared)
- **Tổng route:** 115 route đích (16 redirect), 34 trang độc lập (gồm 2 lab và 404).
- **Tổng điểm mở dialog / drawer / overlay:** 61 (55 thuộc luồng nghiệp vụ chính, 34 `PageSubView`, 1 `TimelineDetailDialog` dùng chung cho các mốc Timeline).
- **Tổng component nguồn trong `src/pages/`:** 305 file `.tsx`.

## 2. Các lỗi nguyên nhân gốc (Root-Cause Defects) đã phát hiện & xử lý

| ID | Mức độ | Vị trí | Lỗi thực tế | Giải pháp nguyên nhân gốc đã triển khai |
|---|---|---|---|---|
| **NAV-01** | P1 | `src/components/layout/Sidebar.tsx` | Link trực tiếp giữ `<span>` khi sidebar thu gọn thành icon rail → lòi chữ bị cắt (`T...`, `Ti...`). | Ẩn `<span>` bằng `truncate group-data-[collapsible=icon]:hidden` và giữ `aria-label={group.title}` + tooltip. |
| **CTA-01** | P1 | `ImageComparisonSlider.tsx` (3 chỗ), `DrawerMergedReportsList.tsx`, `CitizenTriageRow.tsx` | Dùng `bg-[var(--cta-bg)]` đưa `linear-gradient` vào `background-color` → nút bị trong suốt / tàng hình ở Light Mode. | Thay 5/5 vị trí sang `[background:var(--cta-bg)]` / `hover:[background:var(--cta-bg)]`. |
| **ESC-01** | P1 | `src/components/ui/PageSubView.tsx` | Nhấn `Escape` trong dialog/popover con đóng luôn cả `PageSubView` nền bên dưới (ảnh hưởng toàn bộ 34 subview). | Kiểm tra `e.defaultPrevented` và bỏ qua khi có `[role="dialog"], [role="alertdialog"], [data-radix-popper-content-wrapper]` đang mở. |
| **DLG-01** | P1 | `src/components/ui/OverlayKit.tsx`, `FastTrackDispatchModal.tsx` | Kích thước popup chưa đồng bộ chuẩn S/M/L/XL; `FastTrackDispatchModal` thiếu `role="dialog" aria-modal="true"` và hardcode màu `bg-amber-50`, `text-[#C9A227]`, `hover:bg-slate-100`. | Chuẩn hóa `OverlayKit` (`420/640/980/1280px`); chuẩn hóa `FastTrackDispatchModal` sang semantic tokens + ARIA dialog. |
| **RSP-01** | P2 | `src/components/layout/officeLayout.css`, `projectTimeline.css` | Layout chỉ phản ứng theo viewport width, không phản ứng khi Sidebar/Inspector thu hẹp vùng làm việc. | Gắn `container: main-workspace / inline-size` trên `#main-content` và chuyển Timeline sang single-rail bằng `@container main-workspace (max-width: 720px)`. |
| **TL-01** | P1 | `src/pages/(pm)/project-timeline/*` | Timeline cũ dùng 7 mốc kèm progress bar ngang xanh-cam, neon glow, radar pulse, mũi tên navigate trang trí, Job UUID thô, Dataset tách khối dropdown và cảnh báo lịch sử kỹ thuật lặp. | Tái cấu trúc sang **Living Project Timeline V3** (chi tiết tại `07-TIMELINE-V3-DESIGN.md`). |
