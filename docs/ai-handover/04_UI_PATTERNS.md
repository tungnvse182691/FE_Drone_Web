# 04 — UI PATTERNS: Thư Viện Mẫu Màn Hình Chuẩn RoadGuard V2

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Bảng ánh xạ Pattern → Trang mẫu chuẩn (Gold Standard Reference Pages)

| Pattern | Trang mẫu chuẩn trong source | Trạng thái | Lưu ý quan trọng |
|---|---|---|---|
| **Login & Force Password** | `src/pages/(auth)/Login.tsx` | `VERIFIED` | Nền drone gốc `login-drone-bg.webp`, 1 inline alert trong thẻ Login, Header cố định `top: 0`, không dùng `FormControls.tsx`. |
| **PM Dashboard (Progressive Sections)** | `src/pages/(pm)/PMDashboard.tsx` | `VERIFIED` | 5 section queries độc lập + `projectCatalogQuery` dùng chung, mỗi khối có loading/error/retry riêng. |
| **SUP Dashboard (Batch Overviews + Cache)** | `src/pages/(sup)/SupDashboard.tsx` | `VERIFIED` | `useSupDashboardState` trên TanStack Query + `projectOverviewsQuery`, `0` API calls khi warm revisit. |
| **Project List (Cache-First + Progressive Enrichment)** | `src/pages/(pm)/ProjectList.tsx` | `VERIFIED` | Hiển thị ngay từ `projectCatalogQuery` + `projectOverviewsQuery`, enrichment chạy nền không chặn danh sách. |
| **Table/List Management + Stats + Filters** | `src/pages/(pm)/RepairProposals.tsx` | `VERIFIED` | Giữ sẵn khung `h-[136px]` cho 4 thẻ thống kê khi loading (`CLS = 0.039 <= 0.1`), phân tách `list` / `planning` / `coverage`. |
| **AI Inbox & Triage Split Workspace** | `src/pages/(pm)/AIReviewInbox.tsx` | `VERIFIED` | Deep-link `?caseId=...`, bảo vệ chưa lưu `CaseNavigationGuard`, media load on-demand qua `CaseReportMediaProvider`. |
| **AI Drone Video + Detection Review** | `src/pages/(pm)/DroneMissionAIReview.tsx` | `VERIFIED` | Video native Range `206` độc lập với phân trang ứng viên AI; không chặn video vì hydration chi tiết. |
| **GIS Alignment & Corridor Map** | `src/pages/(pm)/AlignmentSegments.tsx` | `VERIFIED` | Full-bleed workspace (`isFullBleedWorkspace`), MapLibre lazy-loaded, dọn `ResizeObserver` & `map.remove()` khi unmount. |
| **Acceptance & Evidence Closeout** | `src/pages/(sup)/AcceptanceList.tsx`, `EvidenceCloseoutDetail.tsx` | `VERIFIED` | Ảnh chứng cứ chỉ mount khi mở disclosure; `useBlobUrl` thu hồi ObjectURL. |
| **Proposal Approval / Rejection (SUP)** | `src/pages/(sup)/ProposalApprovalDetail.tsx` | `VERIFIED` | Bảo toàn RBAC (`SUPERVISOR` only), `If-Match` ETag + `Idempotency-Key` + readback confirmation. |
| **Notification Center** | `src/pages/(pm)/NotificationsHandoffHub.tsx` | `VERIFIED` | Dùng `useNotificationInbox` (chỉ poll khi tab visible). |
| **Form Creation / Edit Modal** | `src/pages/(pm)/projects/CreateProjectModal.tsx`, `EditProjectModal.tsx` | `VERIFIED` | Inline validation + `useSubmitGuard` chống double-submit + `PartialFailureBanner` nếu đọc lại lỗi. |
| **Confirmation Dialog (Destructive)** | `RgConfirmDialog` (`src/components/ui/OverlayKit.tsx`) | `VERIFIED` | Tuyệt đối không dùng Toast thay cho hộp thoại xác nhận xóa/đóng/từ chối. |
| **Error Recovery** | `SessionRecoveryPanel` (`src/components/ui/StateBlocks.tsx`) | `VERIFIED` | Nút `onRelogin` bắt buộc gọi `useAuthStore.getState().expireSession(null)` trước khi `navigate('/login')`. |

---

## 2. Quy chuẩn chi tiết cho các Pattern chính

### 2.1. Dashboard Pattern (`PMDashboard.tsx` / `SupDashboard.tsx`)
- **Bố cục:** Header tiêu đề + nút hành động chính (tối đa 1 Primary CTA cam) → Hàng 3–4 KPI Cards (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4`) → Lưới 2 cột nội dung vận hành (`grid-cols-1 lg:grid-cols-2 gap-5`).
- **Tải dữ liệu:** Không gộp tất cả vào 1 `isLoading` toàn trang. Từng KPI và từng panel hiển thị ngay khi query tương ứng xong; lỗi section nào hiện `<ErrorState onRetry={...} />` ở đúng section đó.
- **Tránh lỗi:** Không gán `0` khi API đang loading hoặc lỗi (hiển thị skeleton nhỏ khi loading và `'—'` khi lỗi).

### 2.2. List / Table Management Pattern (`ProjectList.tsx` / `RepairProposals.tsx`)
- **Bố cục:** `Header` → Hàng Stats (phải có placeholder cùng chiều cao khi `loading` để tránh CLS `> 0.1`) → Thanh Search + Filter Tabs + View Switcher → Grid/Table → Pagination.
- **Cache-First:** Đọc danh mục cơ bản từ shared query ngay lập tức; enrichment chi tiết chạy nền với `<BackgroundRefreshPill />`.
- **Trạng thái rỗng:** Phân biệt rõ **CSDL chưa có bản ghi** (`EmptyState`) và **Bộ lọc/tìm kiếm không khớp** (`NoSearchResultsState` kèm nút đặt lại bộ lọc).

### 2.3. Form & Modal Pattern (`CreateProjectModal.tsx`, `EditProjectModal.tsx`)
- **Validation:** Lỗi từng trường hiển thị ngay bên dưới input tương ứng; lỗi tổng quát từ server hiển thị bằng 1 `<ArcAlert tone="danger">` trong form — **không bắn thêm Toast trùng nội dung**.
- **An toàn gửi lệnh:** Khóa nút submit bằng `loading={isSubmitting}` / `useSubmitGuard`, giữ nguyên draft nếu gặp `400/422/network`, chỉ đóng modal sau khi server readback xác nhận thành công.

### 2.4. GIS & Video Split Workspace (`AlignmentSegments.tsx`, `DroneMissionAIReview.tsx`)
- **Bố cục:** Sử dụng chế độ full-bleed trong `OfficeLayout` (`isFullBleedWorkspace(pathname)` tại `src/config/navigationCore.ts`), chia 2 khung (Canvas Bản đồ/Video bên trái + Danh sách/Chi tiết bên phải).
- **Quy tắc mượt:** Thao tác seek video, pan/zoom bản đồ phải độc lập với việc nạp danh sách phụ; không unmount/remount bản đồ khi đổi tab chi tiết.

### 2.5. Accessibility chung cho mọi Pattern
- Mọi nút icon phải có `aria-label`.
- Alert dùng `role="alert"`; vùng trạng thái nền dùng `role="status"` + `aria-live="polite"`.
- Tablist hỗ trợ điều hướng mũi tên `ArrowLeft`/`ArrowRight`/`Home`/`End`.
- Đảm bảo không tràn ngang (`scrollWidth <= innerWidth`) trên mobile `390px` và desktop `1280px`/`1440px`.
