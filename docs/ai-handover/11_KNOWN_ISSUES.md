# 11 — KNOWN ISSUES: Các Vấn Đề Tồn Tại, Giới Hạn Backend & Nợ Kỹ Thuật

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`
> Tài liệu ghi nhận trung thực mọi giới hạn hiện tại; không che giấu lỗi hay đánh dấu production-ready khi chưa có kiểm chứng live backend đầy đủ.

---

## 1. Bảng Tổng hợp Vấn đề Tồn tại

| ID | Mức độ | Bằng chứng thực tế | File / Scope ảnh hưởng | Tác động | Hành động khuyến nghị | Trạng thái xác minh |
|---|---|---|---|---|---|---|
| **KI-01** | **High** (Backend Bottleneck) | `docs/contracts/openapi.json` không có `/api/v1/dashboard/pm/summary`; Benchmark F đo `/pm/dashboard` cần `70` req (6 dự án), `198` req (20 dự án), `440` req (50 dự án). | `src/api/services/dashboardService.ts`, `src/pages/(pm)/PMDashboard.tsx` | Cold load PM Dashboard tăng tuyến tính theo số dự án $N$ khi quy mô lớn. | Triển khai `GET /api/v1/dashboard/pm/summary` phía Backend theo đặc tả `artifacts/v2-wave4-forms-2026-12-05/backend-performance-proposal.md` (giảm `~70 → 2–3` req). | `VERIFIED` (FE đã tối ưu tối đa trong phạm vi OpenAPI hiện tại) |
| **KI-02** | **High** (Verification Gap) | Toàn bộ benchmark gần nhất (`V2`, `V3`, `V4`, `P0`, `V5`) chạy trên production build (`vite preview`) với fixture hợp lệ chuẩn Candidate3 do không có tài khoản đăng nhập staging/prod trong phiên tự động. | Toàn bộ luồng có xác thực PM/SUP | Chưa có số liệu TTFB thực tế và kiểm chứng cookie `SameSite`/`Secure` end-to-end trên backend thật. | Nhóm tiếp nhận chạy smoke test bằng tài khoản test thật (PM + SUP) trên môi trường staging/Vercel production ngay khi nhận bàn giao. | `IMPLEMENTED BUT NOT VERIFIED` (Live Backend) |
| **KI-03** | **Medium** (Backend Bottleneck) | `GET /api/v1/cases` chỉ nhận 1 `projectId` mỗi lần gọi (`triageService.ts`). | `src/api/services/triageService.ts` | Khi PM có $N$ dự án, mở Inbox hoặc PM Dashboard cần tối thiểu $N$ request `/cases?projectId=...`. | Đề xuất Backend hỗ trợ `projectIds[]` hoặc tự phạm vi hóa theo tài khoản PM khi bỏ trống `projectId`. | `VERIFIED` |
| **KI-04** | **Medium** (Backend / Enrichment) | `ProjectList` hiện render tức thì từ `projectCatalogQuery` + `projectOverviewsQuery`, nhưng dữ liệu enrichment (`pm_name`, `kml_status`, `repair_batches`) vẫn phải chạy nền qua `fetchProjectsUncached` (`work-package`, `primary-project-manager`, `repair-packages`). | `src/pages/(pm)/ProjectList.tsx`, `src/api/services/projectService.ts` | Danh sách hiển thị ngay nhưng các cột phụ (PM chính, trạng thái KML) cần vài trăm ms đến vài giây để điền đầy ở nền. | Đề xuất Backend bổ sung `primaryPmName`, `geometryStatus`, `repairPackageCount` vào `GET /api/v1/projects/overviews`. | `VERIFIED` |
| **KI-05** | **Low** (Test Harness Coupling) | `tests/caseVersionEtag.test.mjs` strip top-level imports và inject bindings cố định cho `triageService.ts`. | `src/api/services/triageService.ts`, `tests/caseVersionEtag.test.mjs` | Thêm top-level import mới vào `triageService.ts` mà không cập nhật test harness sẽ làm fail test. | Kiểm tra `tests/caseVersionEtag.test.mjs` trước khi thêm import mới vào `triageService.ts`. | `VERIFIED` |
| **KI-06** | **Low** (Chunk Size Warning) | `dist/assets/maplibre-*.js` (`~1.07 MB` / `291 KB gzip`) và `AlignmentSegments-*.js` (`~359 KB`) vượt ngưỡng cảnh báo `500 kB` của Vite. | `vite.config.ts`, các màn hình MapLibre | Chỉ tải lazy khi vào route bản đồ (không ảnh hưởng `/login` hay Dashboard). | Giữ nguyên lazy-loading; không đưa vào `appPreloader.ts` hay vendor chunk chung. | `VERIFIED` |
| **KI-07** | **Low** (Unused Dependency) | `package.json` có `"tedious": "^20.3.8"` (driver SQL Server cho Node, không dùng trong browser bundle). | `package.json` | Không vào bundle Vite nhưng làm nặng `npm install`. | Kiểm tra các script trong `tools/` trước khi gỡ bỏ khỏi `package.json`. | `KNOWN ISSUE` |

---

## 2. Trạng thái Login / Auth tại HEAD `66d8260`

- **Các lỗi đã được sửa và kiểm chứng bằng unit test + Playwright fixture (`3e9a803`, `a9db592`, `010230d`):**
  - Đã xóa biến `currentSessionUser` trùng lặp & bỏ fallback `RoleCode.PROJECT_MANAGER`.
  - Đã sửa vòng lặp kẹt `SessionRecoveryPanel` (`expireSession(null)` trước `navigate('/login')`).
  - Đã xóa banner lỗi trên `<LoginHeader />` và gỡ `toast.error` trùng lặp khi đăng nhập thất bại.
  - Đã khắc phục logo vỡ bằng ES module import `src/assets/brand-logo.webp` và áp dụng ảnh nền drone gốc `src/assets/login-drone-bg.webp`.
  - Đã mở khóa render form `/login` ngay khi `status === 'checking'` (giảm từ `3.1–3.6s` xuống `~350ms`).
- **Điểm cần xác minh live:** Kiểm thử đăng nhập thật (PM + SUP + đổi mật khẩu lần đầu + gia hạn phiên 401 + logout) trên Vercel domain thật (`vercel.json` proxy `/api/v1`) để xác nhận cookie `HttpOnly` đi qua rewrite proxy ổn định.
