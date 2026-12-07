# 01 — MASTER HANDOVER: Tài Liệu Bàn Giao Tổng Hợp (Self-Contained)

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Generated:** `2026-12-07` | **Status:** `VERIFIED`
> **Mục đích:** Tài liệu độc lập (self-contained) có thể gửi riêng cho bất kỳ Developer hoặc AI Coding Agent nào (Antigravity, Cursor, Claude Code, Codex, Copilot) để tiếp nhận và phát triển RoadGuard V2 mà không làm vỡ thiết kế, kiến trúc, hiệu năng hay bảo mật.

---

## 1. Tổng quan Dự án & Vai trò

- **Sản phẩm:** **Hoàng Hải RoadGuard (`FE_Drone_Web`)** — Web Dashboard quản lý bảo hành & sửa chữa hạ tầng đường bộ (khảo sát Drone, thẩm định AI, gom gói sửa chữa, điều phối hiện trường, nghiệm thu đóng đợt).
- **2 vai trò Web:** `RoleCode.PROJECT_MANAGER` (`/pm/*`) và `RoleCode.SUPERVISOR` (`/sup/*`).
- **Nguồn sự thật nghiệp vụ:** `docs/specs/17_10/` và `docs/contracts/openapi.json` (263 canonical endpoints). Tuyệt đối không suy đoán endpoint hay trường DTO không có trong OpenAPI.
- **Deploy:** `vercel.json` đã cấu hình sẵn Vite SPA fallback `/(.*) → /index.html` và proxy `/api/v1/:path* → https://roadguardsystem.tail79aea8.ts.net/api/v1/:path*`.

---

## 2. Kiến trúc Thực tế (VERIFIED tại `66d8260`)

```
Presentation (Pages / Persistent OfficeLayout Shell)
  → Interaction & Navigation (navigationIntent, routePrefetch, appPreloader)
    → Feature Hooks (useSupDashboardState, useAIReviewState, useRepairProposalsState, ...)
      → Domain Queries (TanStack Query v5, scoped by [resource, authEpoch, userId, role, ...])
        → Server State Cache (RAM QueryClient + allowlisted IndexedDB static cache)
          → Domain Services (dashboardService, projectService, surveyService, triageService, ...)
            → Shared Transport (src/api/client.ts Axios + CSRF + authEpoch fencing + AbortSignal + mapConcurrent)
              → Backend Candidate3 (/api/v1/*)
```

- **State Ownership (Không tạo nguồn sự thật trùng lặp):**
  - **Server state:** TanStack Query (`src/api/queryClient.ts`).
  - **Client global state:** Zustand (`src/store/authStore.ts`, `src/store/themeStore.ts`, `src/store/toastStore.ts`). Luôn dùng atomic selector (`useAuthStore((s) => s.user)`).
  - **Local UI state:** `useState` / `useReducer` tại component.
  - **URL state:** `useSearchParams` / `useParams` cho filter, tab, deep-link `caseId` / `repairPackageId`.

---

## 3. Triết lý Thiết kế & Quy tắc UI Bắt buộc (RoadGuard V2)

- **Bản sắc:** **Solar Orange Light** (`--background: #efece6`, bề mặt trắng ấm `#ffffff`, Sidebar tối Obsidian `#181411` làm mỏ neo) & **Obsidian Dark** (`--background: #0e0c0d`, `--surface-raised: #1c1819`).
- **Màu thương hiệu Cam (`#F97316` / Hover `#EA580C` / Soft `#FFF7ED`):**
  - **Dùng có kỷ luật:** Chỉ dành cho 1 Primary CTA chính mỗi màn hình, mục điều hướng đang chọn, focus ring, đường nhấn thương hiệu.
  - **Không lạm dụng:** Không biến thành "rainbow dashboard", không tô cam cho lỗi (lỗi dùng `--danger`: `#b41538` light / `#fb7185` dark; cảnh báo dùng `--warning`; thành công dùng `--success`).
- **Font chữ:** `Be Vietnam Pro` (display & body) + `JetBrains Mono` (mã hồ sơ, lý trình, tọa độ, số liệu kỹ thuật).
- **Chống nghẽn GPU:** Không dùng `filter: blur(95px)` động hoặc `backdrop-filter: blur(18px)` xếp chồng lên hàng chục thẻ `.rg-holo-card`. Nền ambient dùng `radial-gradient` tĩnh; hiệu ứng glass nhẹ (`blur(8px)`) chỉ dùng ở topbar/overlay.
- **Branding Assets:** Toàn bộ logo sử dụng ES module import `brandLogoUrl` từ `src/assets/brand-logo.webp` (`22.7 KB`, không hardcode `src="/logo.png"`). Nền Login dùng ảnh gốc `src/assets/login-drone-bg.webp` (`61.5 KB`, không nhúng Base64 trong TSX).

---

## 4. Chiến lược Tái sử dụng Component

**Quy tắc bắt buộc:** Tìm component có sẵn trước khi tạo mới.
- **Luồng Auth (`src/pages/(auth)/`):** CHỈ import từ `src/components/ui/BasicFormControls.tsx` (không import `FormControls.tsx` để không kéo Radix Select/DatePicker vào bundle Login).
- **Màn hình PM/SUP:** Dùng `src/components/ui/FormControls.tsx` (`RgInput`, `RgSelect`, `RgDatePicker`, `RgDateRangePicker`, `RgSwitch`, `RgCheckbox`), `OverlayKit.tsx` (`RgDialog`, `RgDrawer`, `RgConfirmDialog`), `RgFileDropzone.tsx`, `StateBlocks.tsx` (`EmptyState`, `ErrorState`, `PartialFailureBanner`, `BackgroundRefreshPill`, `SkeletonLayout`), `StatusBadge.tsx`, `PageHeader.tsx`, và Arc primitives tại `src/components/arc/*`.
- **Radix Singleton Alias:** Giữ nguyên alias trong `vite.config.ts` cho `@radix-ui/react-dismissable-layer`, `@radix-ui/react-focus-scope`, `@radix-ui/react-focus-guards` để nested overlay không lỗi phím `Escape`.

---

## 5. Quy tắc Data Fetching, Cache & Hiệu năng (Bắt buộc bảo toàn)

1. **Cache-First & Progressive Rendering:**
   - Dùng chung `projectCatalogQuery` & `projectOverviewsQuery` (`src/api/services/projectQueries.ts`) trên `PMDashboard`, `SupDashboard`, `ProjectList`, `RepairProposals`, `AIReviewInbox`, `routePrefetch`, `appPreloader`.
   - **`ProjectList`** hiển thị ngay hàng dự án từ `projectCatalogQuery` + `projectOverviewsQuery` (batch 100 IDs); enrichment nặng (`fetchProjectsUncached`) chạy nền không chặn danh sách.
   - **`PMDashboard`** tách 5 section queries độc lập (`surveys`, `defects`, `citizen-cases`, `repair-batches`, `clocks`) dưới prefix `['pm-dashboard', authEpoch, user?.id, user?.role, ...]` với `AbortSignal` end-to-end; đếm AI pending qua `surveyService.countPendingAiDetections` (không tải toàn bộ `/defects`).
2. **Bounded Concurrency & Cancellation:**
   - Mọi fan-out theo dự án/hạng mục phải dùng `mapConcurrent(items, 3..6, fn, signal)`. Cấm unbounded `Promise.all(items.map(...))` và cấm nested sequential `for ... await`.
   - Truyền `{ signal }` từ TanStack Query xuống tận `apiClient.get(..., { signal })`.
3. **Cache Governance & Persistence (`src/api/queryPersistence.ts`):**
   - Mọi query key nghiệp vụ cô lập theo `(authEpoch, user.id, user.role)`.
   - `staleTime`: mặc định `30_000 ms`; catalog/dashboard/overviews `60_000 ms`; directory/crews `120_000 ms`; static catalog `600_000 ms`.
   - IndexedDB persistence (`queryPersistence.ts`) **CHỈ allowlist** danh mục tĩnh phi nhạy cảm (`ai-defect-type-catalog`, TTL 10 phút, max 256 KB), chỉ hydrate sau khi server xác nhận session, xóa sạch khi logout/401/403.
4. **GIS & Media:**
   - MapLibre (`maplibre-gl`) lazy-loaded, không gọi `setStyle` thừa, luôn dọn `ResizeObserver` & `map.remove()` khi unmount.
   - Video dùng native streaming + HTTP Range `bytes=0-0` / `206` (`sourceVideoService.ts`) có đồng bộ `recoverSession()` khi `401`.
   - Image cache tự cắt tỉa (tối đa 24 ảnh / 48 MB), thu hồi `URL.createObjectURL` qua `useBlobUrl`.

---

## 6. Authentication, Security & Unified Notification Rules

- **Web Auth:** Cookie `WebSession` (`withCredentials: true`) + `X-CSRF-TOKEN` cho mọi mutation + `authEpoch` fencing + single-flight `serializeAuth` (`navigator.locks`) + `BroadcastChannel('roadguard-web-session')`. Tuyệt đối không lưu JWT/password trong `localStorage`/`sessionStorage`.
- **Single Source of Truth:** `useAuthStore` là nguồn duy nhất cho `user`/`role`/`status`. Không tạo biến module lưu user trùng lặp và không fallback về `RoleCode.PROJECT_MANAGER`.
- **ONE ERROR — ONE OWNER — ONE NOTIFICATION:**
  - Lỗi đăng nhập hiển thị **duy nhất 1 inline alert trong thẻ Login** (không banner trên Header, không duplicate Toast).
  - `toastStore.ts` tự deduplicate theo `id`/`dedupeKey`/`correlationId`, giới hạn **1 transient toast** hiển thị cùng lúc, `clearRouteScoped()` khi chuyển trang, `clearAll()` khi logout.
  - Mất mạng dùng duy nhất `<NetworkStatusBanner />` trong `App.tsx`.

---

## 7. Business Invariants (Bất biến Nghiệp vụ — Không được phá)

1. **Zero Money:** Không hiển thị giá tiền, đơn giá, ngân sách hay bảng BOQ tài chính — chỉ quản lý khối lượng kỹ thuật ($m^2$, $m$, $cm$, TCVN 8819:2011).
2. **Dữ liệu thật 100%:** Đã gắn API thì lỗi phải báo lỗi rõ ràng, rỗng hiện `EmptyState`, **cấm fallback mock data**, **cấm biến dữ liệu lỗi/thiếu thành số `0`**.
3. **Mutation Safety:** Bắt buộc `X-CSRF-TOKEN`, `Idempotency-Key` (UUID v4), `If-Match` (strong ETag `"..."` cho update có version), `useSubmitGuard`, và **server readback confirmation** trước khi xác nhận hoàn tất.
4. **RBAC nghiêm ngặt:** Chỉ `SUPERVISOR` mới thấy và thực hiện Phê duyệt/Từ chối gói sửa chữa & Đóng dự án.
5. **Hệ tọa độ & Múi giờ:** GeoJSON EPSG:4326 / UTM Zone 32648; múi giờ nghiệp vụ `Asia/Ho_Chi_Minh`.

---

## 8. Quality Gates & Git Workflow

Trước mọi PR/Merge bắt buộc đạt:
1. `node ./node_modules/typescript/bin/tsc -b` → **PASS (0 errors)**
2. `node --test tests/*.test.mjs` → **PASS (52/52 suites)**
3. Clean build (`VITE_ENABLE_SYSTEM_LAB` unset) `npm run build` → **PASS & `LAB_CHUNKS=0`**
4. Kiểm chứng Light/Dark, Responsive, Network không duplicate request, và không có console/page errors.

---

## 9. Vấn đề tồn tại cần biết (Tóm tắt từ `11_KNOWN_ISSUES.md`)

1. **Backend thiếu `GET /api/v1/dashboard/pm/summary`:** Ở 50 dự án, `/pm/dashboard` vẫn phải fan-out nhiều request theo dự án (dù FE đã `0` duplicate và có `AbortSignal`).
2. **Live Backend Authenticated E2E (`IMPLEMENTED BUT NOT LIVE VERIFIED`):** Các benchmark gần nhất đo trên production build với fixture chuẩn Candidate3 do chưa có tài khoản staging/production thật trong môi trường kiểm thử tự động.
3. **Các file tài liệu mở rộng:** Xem chi tiết trong cùng thư mục `docs/ai-handover/` (`02_DESIGN_SYSTEM.md` → `14_PERFORMANCE_BASELINE.md`).
