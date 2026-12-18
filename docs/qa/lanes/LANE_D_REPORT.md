# Báo cáo Lane D — Tổng quan và Thông báo

## Commit và phạm vi

- Base: `8d7aad5`
- Commit: `ee9e999`
- Nhánh: `feat/ui-v2-lane-d`
- File đã sửa: `src/pages/(pm)/PMDashboard.tsx`, `src/pages/(sup)/SupDashboard.tsx`, `src/pages/(pm)/NotificationsHandoffHub.tsx`, `src/pages/(pm)/dashboard/operationsDashboard.css`.
- File thêm: `src/features/overview-v2/presentation.ts`, `src/features/overview-v2/NoticeFeed.tsx`.
- Giữ nguyên các export hiện hữu. Không sửa router, BE, API client hoặc dữ liệu.

## BA và API — 4 màn hình

| Màn hình | API và hợp đồng | Kết quả |
| --- | --- | --- |
| PM Tổng quan | `GetPortfolioOperationsSummary`, `ListProjectOperationsPriorities`, `ListProjectOperationsSchedule` | KPI lấy từ tổng server, hàng việc dùng cursor và giữ thứ tự BE |
| SUP Tổng quan | `GetPortfolioOperationsSummary`, hàng ưu tiên/gói theo phạm vi SUP | Có số liệu theo dự án, trạng thái bảo hành và liên kết đúng role |
| PM Thông báo | `ListOperationsNotifications`, `ReadNotice`, `NoticeBatch` | Tìm kiếm, lọc chưa đọc, đọc từng tin và đọc tất cả |
| SUP Thông báo | Cùng bộ API với quyền SUP | Liên kết hồ sơ theo scope, chấm chưa đọc đồng bộ cache chuông |

Không tự cộng KPI từ trang hiện tại. UUID bị loại khỏi nhãn hiển thị. Thời gian hiển thị `HH:mm dd/MM/yyyy`. Lỗi 403, 409, 412, 428, CSRF, ETag và Idempotency-Key tiếp tục do service hợp đồng xử lý.

## Checklist

- [x] Espresso light, mục tiêu 1280×720.
- [x] PM/SUP giữ project scope và quyền server.
- [x] Tách rỗng thật khỏi rỗng do lọc/tìm kiếm.
- [x] Đọc một tin và đọc tất cả dùng luồng cache hiện hữu.
- [x] Link nguồn dùng metadata/scope từ BE.
- [x] Giữ MapLibre dùng chung, không tự chọn tuyến đầu tiên ở portfolio.
- [x] Gỡ import `records.css` và `officeSupport.css` khỏi hub.

## Ghi chú tích hợp

Expand, Escape, `map.resize()` và attribution vẫn thuộc component MapLibre dùng chung. Không thay đổi router hay API source. CSS mới chỉ áp dụng cho wrapper overview và inbox Lane D.

## Log kiểm chứng

- `npx --no-install tsc --noEmit` — PASS.
- `npm run build` — PASS.
- Node focused tests — 39/39 PASS.
- Vitest — không có binary Vitest trong checkout này.
- Không chạy browser, deploy hoặc BE verification theo phạm vi Lane D.