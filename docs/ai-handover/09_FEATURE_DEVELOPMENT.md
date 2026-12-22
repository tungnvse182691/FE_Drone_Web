# 09 — FEATURE DEVELOPMENT: Quy Trình Phát Triển Tính Năng Mới

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Quy trình 7 bước Bắt buộc cho Developer & AI Agent

1. **Step 1 — Understand (Hiểu đúng phạm vi):** Đọc `AGENTS.md`, `00_START_HERE.md`, tra chính xác endpoint & schema trong `docs/contracts/openapi.json` và nghiệp vụ trong `docs/specs/17_10/`. Xác định rõ vai trò (`PROJECT_MANAGER` / `SUPERVISOR`) và phạm vi dự án.
2. **Step 2 — Inspect Existing Implementation (Kiểm tra mã nguồn có sẵn):** Tìm trong `03_COMPONENT_CATALOG.md`, `src/components/ui/`, `src/api/services/`, `src/api/services/*Queries.ts` xem component, service, query key hoặc guard nào đã có sẵn.
3. **Step 3 — Plan (Lập kế hoạch ngắn):** Liệt kê file cần sửa/tạo, component tái sử dụng, query keys, chiến lược cache/invalidation, rủi ro hiệu năng và kịch bản test.
4. **Step 4 — Implement (Triển khai kỷ luật):** Giữ Design System V2 (semantic tokens), tái sử dụng component sẵn có, truyền `AbortSignal`, dùng `mapConcurrent` cho fan-out, không thêm dependency tùy tiện.
5. **Step 5 — Verify (Kiểm chứng đầy đủ):** Chạy `tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build` (`LAB_CHUNKS=0`), kiểm tra Light/Dark, Responsive, Network tab (0 duplicate requests), Loading/Empty/Error states.
6. **Step 6 — Review (Tự rà soát diff):** Đảm bảo không làm lộ dữ liệu cross-account, không sửa global CSS tùy tiện, không để lại `console.log` debug hay dead code.
7. **Step 7 — Document (Cập nhật tài liệu sống):** Nếu thay đổi component dùng chung, token, query convention, auth hoặc performance baseline → cập nhật file tương ứng trong `docs/ai-handover/` trong cùng PR.

---

## 2. Ba Ví dụ Thực hành Chuẩn (Worked Examples trên Source Thật)

### Ví dụ 1 — Thêm Trang Quản lý mới có Table, Filters & CRUD (Mẫu: `DroneRegistry` / `RepairProposals`)
- **File cần đọc trước:** `src/pages/(sup)/DroneRegistry.tsx`, `src/pages/(pm)/RepairProposals.tsx`, `src/api/services/projectQueries.ts`, `src/config/navigationCore.ts`, `src/App.tsx`.
- **Component tái sử dụng:** `PageHeader`, `RgInput` / `RgSelect` (`FormControls.tsx`), `RgDialog` / `RgConfirmDialog` (`OverlayKit.tsx`), `EmptyState` / `NoSearchResultsState` / `ErrorState` / `BackgroundRefreshPill` (`StateBlocks.tsx`), `StatusBadge`.
- **Chiến lược Data & Cache:**
  - Dùng `useQuery` với key cô lập `['<domain-list>', authEpoch, user?.id, user?.role, filters]`, truyền `{ signal }` xuống `apiClient.get(..., { signal })`.
  - Giữ sẵn khung chiều cao cho hàng Stats lúc `isLoading` để đảm bảo `CLS <= 0.1`.
  - Sau khi POST/PUT/DELETE có server readback xác nhận, chỉ gọi `queryClient.invalidateQueries({ queryKey: ['<domain-list>', authEpoch, user?.id, user?.role] })`.
- **Đăng ký Route & Prefetch:** Thêm lazy route trong `src/App.tsx` bên trong đúng `<ProtectedRoute allowedRole={...} />`, cập nhật `src/config/navigationCore.ts` và (nếu là route chính) thêm vào `src/utils/routePrefetch.ts`.
- **Test cần chạy:** `tsc -b`, `node --test tests/*.test.mjs` + thêm unit test kiểm chứng query scope/invalidation & clean `npm run build`.

### Ví dụ 2 — Thêm Form hoặc Dialog Nghiệp vụ mới (Mẫu: `EditProjectModal.tsx` / `CreateProjectModal.tsx`)
- **File cần đọc trước:** `src/pages/(pm)/projects/EditProjectModal.tsx`, `src/hooks/useSubmitGuard.ts`, `src/api/versionEtag.ts`, `src/utils/errorNormalizer.ts`.
- **Component tái sử dụng:** `RgDialog` (`OverlayKit.tsx`), `RgInput`, `RgSelect`, `RgDatePicker` (`FormControls.tsx` — hoặc chỉ `BasicFormControls.tsx` nếu nằm trong `src/pages/(auth)/`), `Button` (`@/components/arc/button/button`), `ArcAlert` (`@/components/arc/alert/alert`).
- **Quy tắc an toàn:**
  - Bọc hàm submit bằng `useSubmitGuard` để chống double-click.
  - Gửi kèm `Idempotency-Key` (với lệnh tạo) và `If-Match` (với lệnh cập nhật từ `verifiedVersionEtag`).
  - Lỗi server hiển thị qua **1 `<ArcAlert tone="danger">` trong dialog** (chuẩn hóa qua `normalizeAppError`), giữ nguyên draft — không bắn thêm Toast trùng lặp.
  - Chỉ đóng dialog sau khi readback xác nhận thành công, sau đó gọi `useToastStore.getState().success(..., { id: '<op>:success' })`.

### Ví dụ 3 — Thêm Widget Dashboard hoặc Màn hình GIS/AI có API (Mẫu: `PMDashboard.tsx` / `AlignmentSegments.tsx`)
- **File cần đọc trước:** `src/pages/(pm)/PMDashboard.tsx`, `src/api/services/dashboardService.ts`, `src/api/services/projectQueries.ts`, `src/pages/(pm)/AlignmentSegments.tsx`.
- **Quy tắc triển khai:**
  - **Widget Dashboard:** Tạo 1 `useQuery` độc lập dưới prefix `['pm-dashboard', authEpoch, user?.id, user?.role, '<widget>']` dùng lại `sourceProjects` từ `projectCatalogQuery` (không gọi lại `GET /api/v1/projects`). Có skeleton riêng, error state riêng và nút `Thử lại` cục bộ; không chặn các widget khác.
  - **Màn hình GIS/AI:** Lazy-load chunk riêng, đặt trong `isFullBleedWorkspace` nếu cần không gian rộng, không thêm vào `appPreloader.ts` (tránh kéo `maplibre-gl` vào idle preload), dọn `ResizeObserver` + `map.remove()` + `AbortController.abort()` khi unmount.
- **Test cần chạy:** Kiểm chứng Network tab có `0` duplicate requests (theo full URL + query params), `0` memory growth sau 5–10 lần chuyển ra/vào màn hình, `tsc -b`, unit tests và clean `npm run build`.


### Bản đồ vị trí nhiệm vụ (chỉ đọc)
- `FieldTaskMapButton` mở lazy popup dùng chung cho chi tiết FIELD và ảnh nghiệm thu PM/Supervisor; dùng `TaskRouteMap` cùng renderer với picker lý trình.
- `fieldTaskMapService` đọc geometry-package bằng `routeVersionId` và `segmentSetId` đã ghim, không thay bằng phiên bản hiện hành. GPS ảnh giữ nguyên; ảnh giới hạn theo nhiệm vụ, bản nộp có hiệu lực, hạng mục và lượt thi công.
- Chỉ vị trí từ `defectSourcesService` có provenance hình học Defect mới là marker đỏ. Không thay bằng Drone/Reporter GPS. PM đề xuất có màu riêng; không ghi dữ liệu từ popup.

- Nghiệm thu 11/12/2026: live read-only Kênh Đông, riêng PM/Supervisor, đủ MEASURE_ONLY / NORMAL / CONDITIONAL_FT. Màn nghiệm thu kiểm tra Light/Dark ở 1440×900 và 390×844; ảnh trùng GPS chọn riêng được, camera bao tuyến + GPS ngoài tuyến, không mutation nghiệp vụ / lỗi JavaScript.
- Giới hạn dữ liệu/quyền: PM đọc nguồn Defect trả vị trí `UNKNOWN`; Supervisor `GET /projects/{projectId}/defects/{defectId}/sources` trả 403 `access_forbidden`. Không tạo marker đỏ hoặc lấy GPS ảnh thay thế; tuyến và ảnh vẫn đọc độc lập. Không thay đổi quyền API.
- Fast Track dùng Arc Select với nhãn nguồn ngắn, giữ ID/binding/payload; footer cố định và nội dung cuộn riêng. Fixture browser Light/Dark tại 1440×900, 1280×720, 390×844: 6/6. Normal không có rò chỉ dẫn trong dropdown hiện hành.
- Kiểm chứng: full regression 626/626 (baseline 613 + 13 ca mới), TypeScript + production build PASS, LAB_CHUNKS=0, git diff --check PASS. Script/ảnh/bằng chứng runtime lưu ngoài source production trong thư mục artifacts của chat.
