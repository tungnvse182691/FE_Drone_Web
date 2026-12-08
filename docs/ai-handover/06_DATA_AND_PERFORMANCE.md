# 06 — DATA & PERFORMANCE: Kiến Trúc Dữ Liệu, Cache & Hiệu Năng GIS/Media

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`
> **Bắt buộc đọc** trước khi thêm bất kỳ tính năng nào có gọi API, đọc ảnh/video hoặc tích hợp bản đồ MapLibre.

---

## 1. Cấu hình QueryClient & Chính sách Freshness (`src/api/queryClient.ts`)

| Thiết lập | Giá trị thực tế | Ý nghĩa |
|---|---|---|
| `defaultOptions.queries.gcTime` | `600_000 ms` (10 phút) | Giữ cache chưa dùng trong RAM tối đa 10 phút |
| `defaultOptions.queries.staleTime` | `30_000 ms` (30 giây) | Dữ liệu vận hành thay đổi nhanh |
| `refetchOnWindowFocus` / `retry` | `false` / `false` | Tránh storm khi chuyển tab; retry chủ động qua nút `Thử lại` |
| Nhóm `60_000 ms` (1 phút) | `project-list`, `project-detail`, `project-catalog`, `project-overviews`, `case-inbox-projects`, `pm-dashboard`, `sup-dashboard`, `activity-history`, `report-menu`, `survey-warranty` | Dữ liệu danh mục & tổng quan tái sử dụng cao |
| Nhóm `120_000 ms` (2 phút) | `drone-registry`, `drone-registry-detail`, `survey-occurrence-operators`, `field-action-crews`, `field-create-crews`, `project-members`, `project-primary-pm`, `staff-directory` | Dữ liệu danh bạ nhân sự & thiết bị |
| Nhóm `600_000 ms` (10 phút) | `ai-defect-type-catalog`, `route-geometry-version` | Danh mục tham chiếu tĩnh |
| **Security auto-drop (`onError`)** | Status `401`, `403`, `404` | Xóa ngay `data` trong cache; riêng `case-reports` gọi `discardCaseReports` |
| **Image Blob Cache Limit** | Tối đa `24` ảnh / `48 MB` | Tự động cắt tỉa ảnh không có observer theo LRU (`dataUpdatedAt`) |

### Quy ước Query Key bắt buộc
Mọi query dữ liệu nghiệp vụ PHẢI cô lập theo danh tính phiên:
```ts
['<domain-resource>', authEpoch, user?.id, user?.role, ...extraParams]
```
Khi `authEpoch`, `user?.id`, `user?.role` thay đổi hoặc đăng xuất, `src/App.tsx` tự động gọi `queryClient.clear()`, `useToastStore.getState().clearAll()` và xóa storage tạm.

---

## 2. Lịch sử Các Vấn đề Hiệu năng Đã Sửa (KHÔNG ĐƯỢC TÁI TẠO)

| Vấn đề lịch sử | Trạng thái tại `66d8260` | Bằng chứng sửa |
|---|---|---|
| `PMDashboard` chạy 1 query nguyên khối & lặp tuần tự 3 tầng AI detections | **ĐÃ SỬA (`VERIFIED`)** | `956298f`, `8356525`: Tách 5 section queries độc lập + `AbortSignal` + `countPendingAiDetections` (bỏ tải toàn bộ `/defects`) |
| `ProjectList` chặn 10+ giây chờ 34+ requests `fetchProjectsUncached` | **ĐÃ SỬA (`VERIFIED`)** | `f2503ee`: Đọc tức thì từ `projectCatalogQuery` + `projectOverviewsQuery` (batch 100), enrichment chạy nền không chặn |
| `SupDashboard` dùng `useEffect` + local state, mất cache khi quay lại | **ĐÃ SỬA (`VERIFIED`)** | `a9db592`, `f2503ee`: Di trú sang TanStack Query dùng chung `projectCatalogQuery` & `projectOverviewsQuery` (`0` API calls khi warm revisit) |
| `PublicAuthRoute` chặn `/login` sau `SessionBootstrapSplash` (`3.1–3.6s`) | **ĐÃ SỬA (`VERIFIED`)** | `a9db592`: Render form Login công khai ngay khi `status === 'checking'` (`~350ms`) |
| `filter: blur(95px)` + `backdrop-filter: blur(18px)` + `pointermove` forced layout | **ĐÃ SỬA (`VERIFIED`)** | `a9db592`: Chuyển sang `radial-gradient` tĩnh, bỏ blur trên card thường, gỡ `pointermove` layout loop |
| `RepairProposals` CLS `0.126` do thiếu khung Stats lúc loading | **ĐÃ SỬA (`VERIFIED`)** | `acecf0f`: Giữ sẵn khung `h-[136px]` (`CLS = 0.039 <= 0.1`) |
| Unbounded `Promise.all` trên `retention`, `repair`, `personnel`, `acceptance`, `fastTrack`, `proposalReadModel` | **ĐÃ SỬA (`VERIFIED`)** | `956298f`, `8356525`: Thay bằng `mapConcurrent(..., 3..6, signal)` |

---

## 3. Resource Loading Matrix (Ma trận Tải Tài nguyên)

| Tài nguyên | Route tiêu biểu | Mức ưu tiên | Trigger | Query Key | Freshness | Cancellation | Phạm vi bảo mật |
|---|---|---|---|---|---|---|---|
| Auth Session & CSRF | Toàn app | `Critical` | App boot / mutation | `useAuthStore` | Session | `authEpoch` fencing | WebSession Cookie |
| Project Catalog | `/pm/*`, `/sup/*` | `Critical` | Route mount / Prefetch / Preloader | `['project-catalog', epoch, id, role]` | `60s` | `AbortSignal` | Role + Assigned Projects |
| Project Overviews (Batch 100) | `/sup/dashboard`, `/pm/projects`, `/sup/projects` | `Critical` | Sau catalog / Preloader | `['project-overviews', epoch, id, role, sortedIds]` | `60s` | `AbortSignal` | Role + Assigned Projects |
| PM Dashboard Sections (5) | `/pm/dashboard` | `Important` | Sau catalog (độc lập) | `['pm-dashboard', epoch, id, role, section]` | `60s` | `AbortSignal` | PM only |
| Proposal List / Planning / Coverage | `/pm/proposals`, `/sup/proposals` | `Important` | Sau catalog (phân tầng) | `['repair-packages', ...]`, `['repair-package-planning', ...]` | `30s` | `AbortSignal` | PM / SUP |
| AI Defect Type Catalog | AI Review / Forms | `Background` | On-demand + IndexedDB allowlist | `['ai-defect-type-catalog', epoch, id, role]` | `600s` | `AbortSignal` | Authenticated (phi nhạy cảm) |
| Prefetch Sidebar & Idle Preloader | `Sidebar.tsx`, `appPreloader.ts` | `Predictive` | Hover/Focus (`MAX_INFLIGHT=2`, cooldown `2s`) hoặc Idle batch `2` | Dùng chung factory ở trên | Tôn trọng `isInvalidated` | Dừng khi tab ẩn / `saveData` | Chỉ route đúng vai trò |
| MapLibre Geometry & Layers | `/pm/alignment`, `/sup/alignment` | `On demand` | Khi user mở màn hình bản đồ | Per-project geometry query | `600s` versioned | `AbortSignal` + `map.remove()` | Project scope |
| Source Video Range `0-0` / `206` & Evidence Blobs | `DroneMissionAIReview`, `AcceptanceList` | `On demand` | Khi user chọn mission / mở disclosure ảnh | `case-report-photo` (`meta.image: true`) | LRU 24 ảnh / 48MB | `AbortSignal` + `URL.revokeObjectURL` | WebSession Cookie + 401 recovery |

---

## 4. Quy tắc Bắt buộc khi Viết Code Dữ Liệu

1. **KHÔNG** gọi `useEffect` fetch trực tiếp cho server state tái sử dụng khi có thể dùng `useQuery`.
2. **KHÔNG** dùng `Promise.all(items.map(...))` cho danh sách biến thiên theo số dự án/hạng mục — bắt buộc dùng `mapConcurrent(items, 3..6, fn, signal)`.
3. **KHÔNG** dùng `for (const item of items) { await ... }` cho request độc lập.
4. **KHÔNG** tạo QueryClient mới; không lưu dữ liệu dự án/nhân sự/ảnh vào `localStorage` hay mở rộng `STATIC_PERSIST_ALLOWLIST` trong `queryPersistence.ts` cho dữ liệu nhạy cảm.
5. **KHÔNG** preload tuyến GIS nặng (`AlignmentSegments`, `DroneMissionAIReview`, `ResearchWorkspace`, `maplibre-gl`) hay media stream trong `appPreloader.ts` / `routePrefetch.ts`.
6. **KHÔNG** biến lỗi API hoặc dữ liệu đang tải thành số `0` trên KPI.

---

## 5. Bảo vệ Hiệu năng GIS (MapLibre), AI & Media

### 5.1. MapLibre GL (`maplibre-gl`)
- Chỉ lazy-load khi user thực sự vào route bản đồ (chunk `maplibre-*.js` ~1.05 MB tách riêng, không nằm trong bundle `/login` hay Dashboard).
- **1 instance / mount:** Không khởi tạo lại `new maplibregl.Map(...)` khi state UI phụ (tab, bộ lọc text, drawer) thay đổi.
- **Không gọi `map.setStyle(...)` thừa** (audit xác nhận hiện tại có `0` lời gọi `setStyle` lặp trong `src/`). Cập nhật dữ liệu qua `source.setData(geojson)`.
- **Cleanup bắt buộc khi unmount:** `resizeObserver.disconnect()`, gỡ toàn bộ event listener và gọi `map.remove()` để giải phóng WebGL context.

### 5.2. AI Review & Detection Pagination (`DroneMissionAIReview.tsx`, `surveyService.ts`)
- Tải danh sách nhẹ (page 1 = 10 items) trước, **không** hydrate toàn bộ ứng viên hay ảnh khung hình cùng lúc.
- Chọn ứng viên nào chỉ đọc chi tiết của ứng viên đó (`readCandidateState`).
- Video chạy song song độc lập, không chờ hydration danh sách AI.

### 5.3. Video Streaming & Evidence Images (`sourceVideoService.ts`, `useBlobUrl.ts`)
- Giữ nguyên native `<video>` + HTTP Range `bytes=0-0` / `206` (không dùng Axios tải full blob video về RAM).
- Range probe `bytes=0-0` đi qua `probeRangeZeroWithAuthRecovery(...)` để tự động đồng bộ single-flight `recoverSession()` tối đa 1 lần khi gặp `401`.
- Mọi ảnh chứng cứ tạo từ `Blob` bắt buộc dùng `useBlobUrl` (hoặc revoke thủ công khi đổi item/unmount) để tránh rò rỉ bộ nhớ trình duyệt.
