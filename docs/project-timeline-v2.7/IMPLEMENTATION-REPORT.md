# IMPLEMENTATION REPORT — HOÀNG HẢI PROJECT TIMELINE V2.7

## 1. Kiến trúc triển khai
Thay thế hoàn toàn trang Nhật ký hoạt động cũ (`AuditTrail` / `ProjectAuditTrail`) bằng trang **Tiến trình dự án V2.7** tại `src/pages/(pm)/project-timeline/` dùng chung cho cả **PM** và **SUP** theo phân quyền thực tế:

- `ProjectTimelinePage.tsx`: Trang chính hiển thị timeline dọc 7 mốc xen kẽ trái/phải chuẩn V2.7, kết nối trực tiếp `OfficeProject` context (`?projectId=...` + `useRecordProject`), hỗ trợ tạm dừng hiệu ứng (tự động dừng khi tab/component ẩn hoặc `prefers-reduced-motion: reduce`), và đồng bộ `?stage=&branch=` vào URL để Browser Back khôi phục đúng ngữ cảnh.
- `FlowConnector.tsx`: Component dây dẫn mảnh `2px` tái sử dụng (`main` wire, `event` wire, `WorkflowBranch` stem + elbow) với trạng thái `filled` (xanh lá có dòng chảy), `moving` (vàng có dòng chảy), `blocked` (đỏ ngữ nghĩa tĩnh), `idle` (trung tính luôn hiển thị ở cả Light & Dark Mode).
- `TimelineNodeIcon.tsx`: Icon nghiệp vụ chỉ đặt tại node trung tâm `34px`, không đặt icon vào card hai bên.
- `TimelineRecordLink.tsx`: Liên kết React Router gắn trực tiếp vào tiêu đề hồ sơ (`.pt-record-link` kèm mũi tên `↗`), không có nút sao chép URL hay nút "Mở trang" lặp lại; tự động hạ về text thường khi thiếu ID hoặc ngoài quyền RBAC.
- `TimelineDetailDialog.tsx`: Modal lớn giữa màn hình (`max 960 × 750px`, cuộn độc lập, overlay, đóng bằng Escape/nút đóng) dùng `@radix-ui/react-dialog`, header gọn chỉ giữ số mốc + tiêu đề nghiệp vụ + nút đóng.
- `stageDetails/StageBasicDetails.tsx`: Nội dung chuyên biệt cho mốc **01 (Bàn giao)**, **02 (Xác nhận tim tuyến)**, **07 (Đóng vận hành)**.
- `stageDetails/DroneStageDetail.tsx`: Nội dung chuyên biệt cho mốc **03 (Bay Drone và thu thập dữ liệu)** — nhóm theo `PLAN` → `TASK`, giữ nhánh bổ sung theo `parentTaskId`/`supplementTaskId` thật, tách riêng nút chevron đóng/mở với link tiêu đề, lazy-load `datasets` khi mở nhánh.
- `stageDetails/OperationsStageDetails.tsx`: Nội dung chuyên biệt cho mốc **04 (Phân tích & thẩm định)**, **05 (Điều phối & sửa chữa)**, **06 (Nghiệm thu)** — lazy-load độc lập từng nguồn để lỗi cục bộ không làm trắng popup.
- `TimelineEventHistory.tsx`: Chuỗi lịch sử sự kiện thật từ `projectReportingService.timeline()` gắn dây dẫn `2px`, tái sử dụng bản dịch hành động tiếng Việt và hiển thị nguyên cảnh báo `availability`.
- `timelineStatusAdapter.ts`: Logic tổng hợp trạng thái data-aware thuần (không dùng biến `currentStep` đơn lẻ; hỗ trợ nhiều nhánh song song; phân biệt `completed`, `in_progress`, `waiting`, `not_started`, `blocked`, `supplement_required`, `rejected`, `cancelled`, `unknown`).
- `timelineRouteMap.ts`: Bộ sinh route an toàn bằng `URLSearchParams` & `encodeURIComponent`, đối chiếu 1:1 với `src/App.tsx` cho PM & SUP.

## 2. Khác biệt so với HTML V2.7 Reference (có lý do kỹ thuật/nghiệp vụ)
1. **Bỏ thanh nhập "Địa chỉ Web để thử liên kết" và các nút mô phỏng (`Thêm đợt khảo sát`, `Đặt lại mô phỏng`, `Bắt đầu thu thập`, `Yêu cầu bay bổ sung`):** Trong production, Backend là nguồn xác nhận duy nhất; Timeline chỉ đọc, tổng hợp và điều hướng React Router nội bộ.
2. **Không hardcode UUID ví dụ:** Toàn bộ liên kết sử dụng ID thật từ DTO máy chủ; khi thiếu ID, tiêu đề không gắn link giả.
3. **Bổ sung trạng thái `Cần bổ sung / Chặn` và `Chưa xác minh`:** Bảo đảm tuân thủ kỷ luật dữ liệu thật (API lỗi hoặc thiếu quyền không bị gán nhầm là "Chưa thực hiện" hay "Hoàn thành").
4. **Tích hợp bộ chọn dự án toàn cục `OfficeProjectSelect`:** Dùng chung thanh chọn dự án trên Global Header của `origin/main` (commit `5549010`), tránh tạo bộ lọc dự án trùng lặp.
