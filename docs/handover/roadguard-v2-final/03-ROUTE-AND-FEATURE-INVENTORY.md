# 03 — Complete Route & Feature Inventory (Verified from `src/App.tsx`)

> **Production Base URL:** `https://fe-drone-web.vercel.app`

| STT | Vai trò | Trang | Route | Link triển khai | Trạng thái đợt Final |
|---|---|---|---|---|---|
| 1 | Public | Đăng nhập | `/login` | `https://fe-drone-web.vercel.app/login` | Đã tích hợp Radial Ripple Theme |
| 2 | Public | Thiết lập mật khẩu / Nhận lời mời | `/accept-invitation`, `/invite/:token`, `/setup-password` | `https://fe-drone-web.vercel.app/accept-invitation` | Không thay đổi (ổn định) |
| 3 | Auth | Đổi mật khẩu bắt buộc | `/force-change-password` | `https://fe-drone-web.vercel.app/force-change-password` | Không thay đổi (ổn định) |
| 4 | PM | Tổng quan PM | `/pm/dashboard` | `https://fe-drone-web.vercel.app/pm/dashboard` | Đã bỏ nút *Xin gia hạn*, bỏ subtitle |
| 5 | SUP | Tổng quan Giám sát | `/sup/dashboard` | `https://fe-drone-web.vercel.app/sup/dashboard` | Đã bỏ subtitle |
| 6 | PM / SUP | Danh mục dự án | `/pm/projects`, `/sup/projects` | `https://fe-drone-web.vercel.app/pm/projects` | Cache-first ổn định, bỏ subtitle |
| 7 | PM / SUP | Chi tiết dự án | `/pm/projects/:id`, `/sup/projects/:id` | Pattern `/pm/projects/:id` | Đã ẩn dòng trạng thái vòng đời dư thừa |
| 8 | PM / SUP | Tim tuyến & Phân đoạn (GIS) | `/pm/alignment`, `/sup/alignment` | `https://fe-drone-web.vercel.app/pm/alignment` | Ổn định, bỏ subtitle |
| 9 | PM / SUP | Đợt bay Drone & Kế hoạch khảo sát | `/pm/surveys`, `/sup/surveys` | `https://fe-drone-web.vercel.app/pm/surveys` | Việt hóa, sửa badge Dark/Light, bỏ *Dữ liệu hành trình* |
| 10 | PM | Tạo khảo sát | `/pm/surveys/create` | `https://fe-drone-web.vercel.app/pm/surveys/create` | Ổn định |
| 11 | PM / SUP | Thẩm định AI Mission (Video + GIS) | `/pm/surveys/:id/review`, `/pm/drone-mission/:id` | Pattern `/pm/surveys/:id/review` | Ổn định (media prefetch + scroll guard) |
| 12 | PM / SUP | Hộp thư tiếp nhận lỗi & Lỗi phát sinh | `/pm/ai-inbox`, `/sup/cases` | `https://fe-drone-web.vercel.app/pm/ai-inbox` | Rút gọn CTA *"Lập phiếu hiện trường"*, giảm card-in-card |
| 13 | PM | Xác minh chi tiết khiếm khuyết | `/pm/defects/:id/verify` | Pattern `/pm/defects/:id/verify` | Sửa 4 banner + `DefectSourcesPanel` Dark Mode |
| 14 | PM / SUP | Đo đạc hiện trường | `/pm/field-tasks`, `/sup/field-tasks` | `https://fe-drone-web.vercel.app/pm/field-tasks` | Thêm `Ngày Giờ Giao` + `Hạn Hoàn Thành`, bỏ *Tham chiếu ảnh*, fix Dark Mode |
| 15 | PM / SUP | Điều phối nhanh (Fast Track) | `/pm/fast-track`, `/sup/fast-track` | `https://fe-drone-web.vercel.app/pm/fast-track` | Fix card nền trắng Dark Mode, rút gọn nút *"Xem nhiệm vụ"* |
| 16 | PM / SUP | Gói sửa chữa | `/pm/proposals`, `/sup/proposals` | `https://fe-drone-web.vercel.app/pm/proposals` | Bỏ 2 cột phụ, thêm tag `Nhanh`/`Chậm`, không cuộn ngang |
| 17 | PM / SUP | Chi tiết gói sửa chữa | `/pm/proposals/:id`, `/sup/proposals/:id` | Pattern `/pm/proposals/:id` | Giảm card-in-card ở Late Claims |
| 18 | PM | Giao đội thi công | `/pm/repair-batches/assign` | `https://fe-drone-web.vercel.app/pm/repair-batches/assign` | Ổn định |
| 19 | PM / SUP | Nghiệm thu & Đóng hồ sơ | `/pm/acceptance`, `/sup/acceptance`, `/sup/evidence-closeout/:id` | `https://fe-drone-web.vercel.app/sup/acceptance` | Fix Dark Mode 4 viewers, bỏ khối *Đối chiếu bản nộp*, đổi Lucide icons |
| 20 | PM / SUP | Điều phối ngoại tuyến | `/pm/offline`, `/sup/offline` | `https://fe-drone-web.vercel.app/pm/offline` | Ổn định |
| 21 | PM / SUP | Nhật ký hoạt động | `/pm/audit-trail`, `/sup/audit-trail` | `https://fe-drone-web.vercel.app/sup/audit-trail` | Fix chữ tối & hover sáng Dark Mode, single-line người thực hiện |
| 22 | PM / SUP | Nhân sự & Phân quyền | `/pm/personnel`, `/sup/personnel` | `https://fe-drone-web.vercel.app/sup/personnel` | Redesign 7 cột + Popover dự án phụ trách |
| 23 | PM / SUP | Kiểm định nghiên cứu | `/pm/rpt-09`, `/sup/rpt-09` | `https://fe-drone-web.vercel.app/sup/rpt-09` | Đồng bộ 4 KPI `rg-holo-card`, bỏ `text-[#1E293B]` & Material Symbols |
| 24 | PM / SUP | Báo cáo & Phân tích rủi ro | `/pm/reports`, `/sup/reports`, `/pm/risk-analytics` | `https://fe-drone-web.vercel.app/sup/reports` | Ổn định |
| 25 | SUP | Đăng ký Drone & Quản trị hệ thống | `/sup/drones`, `/sup/system-control` | `https://fe-drone-web.vercel.app/sup/system-control` | Ổn định |
| 26 | PM / SUP | Hồ sơ cá nhân & Thông báo | `/pm/profile`, `/sup/profile`, `/notifications` | `https://fe-drone-web.vercel.app/pm/profile` | Ổn định |
| 27 | Dev-only | System Lab & Component Lab | `/system-lab`, `/component-lab` | Disabled in production (`LAB_CHUNKS=0`) | Chỉ bật ở DEV |
