# 13 — VISUAL BASELINE: Danh Mục Ảnh Tham Chiếu Giao Diện

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`
> Toàn bộ ảnh bên dưới được sao chép trực tiếp vào `./references/screenshots/` bằng đường dẫn tương đối để gói tài liệu hoạt động độc lập trên mọi máy.

---

## 1. Ảnh Baseline Đã Xác Minh (Production Build — Fixture Chuẩn Candidate3)

| Màn hình | Route | Vai trò | Theme | Viewport | Commit chụp | Nguồn dữ liệu | Ảnh tham chiếu | Ràng buộc trực quan bắt buộc |
|---|---|---|---|---|---|---|---|---|
| **Login mặc định** | `/login` | Anonymous | Dark | `1440×900` | `3e9a803` (giữ nguyên tới `66d8260`) | Fixture | [login-default.png](./references/screenshots/login-default.png) | Ảnh nền drone quét đường gốc (`1152×648`), cả 2 logo tròn (`256×256`) sắc nét, Header dính `top: 0`, thẻ glass viền cam laser `#f97316`, `0` alert giả. |
| **Login trạng thái lỗi (`401`)** | `/login` | Anonymous | Dark | `1440×900` | `3e9a803` | Fixture | [login-error.png](./references/screenshots/login-error.png) | **Duy nhất 1** inline alert bên trong thẻ Login, Header không bị đẩy (`header_top === 0`), `0` Toast trùng lặp. |
| **Login Mobile** | `/login` | Anonymous | Dark | `390×844` | `3e9a803` | Fixture | [login-mobile.png](./references/screenshots/login-mobile.png) | `0` tràn ngang (`scrollWidth <= innerWidth`), form dễ bấm, logo rõ nét. |
| **PM Dashboard** | `/pm/dashboard` | `PROJECT_MANAGER` | Dark | `1440×900` | `3e9a803` | Fixture 6 dự án | [pm-dashboard.png](./references/screenshots/pm-dashboard.png) | Obsidian Sidebar + Topbar kính nhẹ, 4 KPI cards đồng bộ `.rg-holo-card`, lỗi section phản ánh cô lập kèm nút `Thử lại` mà không chặn đồng hồ SLA hay KPI khác. |
| **Supervisor Dashboard** | `/sup/dashboard` | `SUPERVISOR` | Dark | `1440×900` | `3e9a803` | Fixture 6 dự án | [sup-dashboard.png](./references/screenshots/sup-dashboard.png) | Hiển thị đúng tổng số dự án, tổng chiều dài `25,2 km`, số lỗi mở từ batch `/projects/overviews`, nhãn `Zero Money` ở footer rail. |

---

## 2. Các Màn hình Chưa Có Ảnh Baseline Riêng trong Gói Portable (`NOT CAPTURED`)

Các màn hình sau đã hoạt động và pass unit/build/benchmark nhưng chưa chụp ảnh tĩnh riêng trong thư mục `./references/screenshots/`:
- Light Mode cho toàn bộ các route (cần chụp bổ sung khi đội tiếp nhận chạy kiểm thử staging).
- `/pm/projects`, `/pm/ai-inbox`, `/pm/surveys`, `/pm/proposals`, `/sup/acceptance`, `/pm/alignment` (MapLibre GIS), `/pm/surveys/:id` (AI Video Review).

> **Quy tắc cập nhật:** Khi thay đổi bố cục lớn hoặc bổ sung màn hình mới, chụp ảnh mới trên production build (che/không dùng dữ liệu nhạy cảm thật) và thay thế vào `./references/screenshots/` kèm cập nhật cột Commit trong bảng này.
