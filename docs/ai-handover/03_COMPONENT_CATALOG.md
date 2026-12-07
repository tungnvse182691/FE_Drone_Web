# 03 — COMPONENT CATALOG: Danh Mục Component Dùng Chung

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Quy tắc Tái sử dụng Bắt buộc

1. **Luôn tra bảng bên dưới trước khi viết component mới.**
2. **Ranh giới Auth Bundle (`AGENTS.md` Phần H):** Các trang trong `src/pages/(auth)/` **CHỈ** được import form controls từ `src/components/ui/BasicFormControls.tsx` — **TUYỆT ĐỐI KHÔNG** import `FormControls.tsx` để không kéo Radix Select/DatePicker/Popover vào bundle khởi đầu của `/login`.
3. **Không import toàn bộ thư viện UI**; luôn import đúng file primitive trong `src/components/ui/` hoặc `@/components/arc/*`.
4. **Radix Singleton:** Các overlay lồng nhau (Select/DatePicker trong Dialog) phụ thuộc vào alias singleton trong `vite.config.ts` — không xóa các alias này.

---

## 2. Component Selection Matrix (Chọn đúng Component cho từng nhu cầu)

| Nhu cầu UI | Component Ưu tiên (Preferred) | Thay thế hợp lệ | KHÔNG tự viết lại |
|---|---|---|---|
| Nút hành động chính / phụ | `Button` (`@/components/arc/button/button`) | `PanelButton` (`src/components/ui/PanelKit.tsx`) | Nút `<button>` custom không có loading/focus ring |
| Input văn bản / Mật khẩu / Checkbox (Auth & PM/SUP) | `RgInput`, `RgTextarea`, `RgPasswordField`, `RgCheckbox` (`src/components/ui/BasicFormControls.tsx`) | Re-export qua `FormControls.tsx` (chỉ ngoài Auth) | `<input>` trần thiếu label/error a11y |
| Select / DatePicker / DateRange / Switch (PM/SUP) | `RgSelect`, `RgDatePicker`, `RgDateRangePicker`, `RgSwitch` (`src/components/ui/FormControls.tsx`) | Arc primitives tương ứng | Native `<select>` / `<input type="date">` lệch theme |
| Dialog / Drawer / Xác nhận hành động nguy hiểm | `RgDialog`, `RgDrawer`, `RgConfirmDialog` (`src/components/ui/OverlayKit.tsx`) | `Sheet` (`src/components/ui/sheet.tsx`) | `window.confirm()` hoặc modal tự quản lý z-index |
| Upload file / kéo thả chứng cứ | `RgFileDropzone` (`src/components/ui/RgFileDropzone.tsx`) | — | `<input type="file">` trần |
| Trạng thái Trống / Lỗi / Đang cập nhật / Skeleton | `EmptyState`, `ErrorState`, `PartialFailureBanner`, `BackgroundRefreshPill`, `SkeletonLayout` (`src/components/ui/StateBlocks.tsx`) | `ArcAlert` (`@/components/arc/alert/alert`) | Full-page spinner tự chế |
| Nhãn trạng thái nghiệp vụ | `StatusBadge` (`src/components/ui/StatusBadge.tsx`) | `Pill` (`src/components/ui/PanelKit.tsx`) | `<span>` hardcode màu tùy tiện |
| Tiêu đề màn hình | `PageHeader` (`src/components/ui/PageHeader.tsx`) | `PanelShell` (`src/components/ui/PanelKit.tsx`) | Header tự canh lề không thống nhất |
| Thông báo Toast hệ thống | `useToastStore.getState()` (`src/store/toastStore.ts`) | Inline `ArcAlert` cho lỗi form | Tạo provider Toast thứ 2 |
| Chặn lỗi runtime React | `RouteErrorBoundary`, `AppErrorBoundary` (`src/components/ui/ErrorBoundaries.tsx`) | — | Để crash trắng trang |
| Thanh công cụ không gian bản đồ | `MapWorkspaceBar` (`src/components/ui/MapWorkspaceBar.tsx`) | — | Toolbar bản đồ tự chế |

---

## 3. Chi tiết Các Shared Components Cốt lõi (`src/components/ui/`)

### 3.1. `BasicFormControls.tsx` (`src/components/ui/BasicFormControls.tsx`)
- **Mục đích:** Bộ control nhẹ, không phụ thuộc Radix Popover/Select — an toàn cho `/login` và các trang Auth.
- **Exports:** `RgInput`, `RgTextarea`, `RgPasswordField`, `RgCheckbox`, `FormSection`, `FormField`, `StickyFormFooter`.
- **Ví dụ dùng (đã kiểm chứng trên `LoginForm.tsx`):**
  ```tsx
  import { RgInput, RgPasswordField, RgCheckbox } from '../../../components/ui/BasicFormControls'

  <RgInput
    label="Email công vụ"
    type="email"
    value={email}
    onValueChange={setEmail}
    placeholder="Nhập email tài khoản"
    required
  />
  ```

### 3.2. `FormControls.tsx` (`src/components/ui/FormControls.tsx`)
- **Mục đích:** Bộ control đầy đủ cho PM/SUP (re-export toàn bộ `BasicFormControls.tsx` + thêm `RgSelect`, `RgMultiSelect`, `RgDatePicker`, `RgDateRangePicker`, `RgSwitch`, `RgRadioGroup`).
- **Lưu ý hiệu năng:** Không import vào `src/pages/(auth)/`.

### 3.3. `OverlayKit.tsx` (`src/components/ui/OverlayKit.tsx`)
- **Mục đích:** Chuẩn hóa Dialog, Drawer và Confirm Dialog dựa trên Radix UI, hỗ trợ phím `Escape`, focus trap và `z-index` đồng bộ.
- **Lỗi thường gặp:** Không bỏ `Dialog.Title` (dùng `sr-only` nếu ẩn trực quan) để giữ chuẩn accessibility.

### 3.4. `StateBlocks.tsx` (`src/components/ui/StateBlocks.tsx`)
- **Exports chính:**
  - `SkeletonLayout` (`variant`: `'dashboard' | 'table' | 'grid' | 'detail' | 'split'`)
  - `EmptyState`, `NoSearchResultsState`
  - `ErrorState` (kèm `onRetry`)
  - `PartialFailureBanner` (lỗi một phần mà không xóa dữ liệu đã tải)
  - `BackgroundRefreshPill` (chỉ báo nền khi refetch/enrichment)
  - `SessionBootstrapSplash`, `SessionRecoveryPanel`, `PermissionDeniedState`, `NotFoundPage`
  - `CountUpNumber`, `StaggerReveal`
- **Ví dụ:**
  ```tsx
  import { ErrorState, BackgroundRefreshPill } from '../../components/ui/StateBlocks'

  {query.isFetching && data && <BackgroundRefreshPill label="Đang cập nhật dữ liệu..." />}
  {query.isError && !data && (
    <ErrorState title="Không tải được dữ liệu" message="Vui lòng thử lại." onRetry={() => void query.refetch()} />
  )}
  ```

### 3.5. `ToastContainer.tsx` & `toastStore.ts` (`src/store/toastStore.ts`)
- **Hành vi:** Tự động deduplicate theo `id` / `dedupeKey` / `correlationId`; hiển thị tối đa **1 transient toast** cùng lúc; tự xóa `clearRouteScoped()` khi chuyển trang và `clearAll()` khi đăng xuất.
- **Ví dụ:**
  ```tsx
  import { useToastStore } from '../../store/toastStore'
  useToastStore.getState().success('Đã lưu kế hoạch khảo sát.', { id: 'survey:save' })
  ```

### 3.6. `NetworkStatusBanner.tsx` (`src/components/ui/NetworkStatusBanner.tsx`)
- **Chủ sở hữu duy nhất** cho trạng thái mất kết nối mạng (`offline`/`online`), được mount 1 lần duy nhất tại `src/App.tsx`. Không tạo thêm banner offline trong các trang con hay `OfficeLayout`.

### 3.7. Arc UI Primitives (`src/components/arc/*`)
Repository tích hợp sẵn 54 module Arc UI chuẩn hóa theo `foundation.css` (thuộc sở hữu nội bộ trong source `src/components/arc/`):
`accordion`, `action-button`, `action-swap`, `alert`, `bottom-sheet`, `breadcrumb`, `button`, `button-group`, `calendar`, `checkbox`, `chip-group`, `combobox`, `command-palette`, `confirm-morph`, `copy-button`, `date-picker`, `date-range-picker`, `dialog`, `drawer`, `dropdown-menu`, `empty-state`, `expanding-button-group`, `expanding-search`, `file-dropzone`, `filter-toolbar`, `floating-button-group`, `hold-to-confirm`, `icon-morph`, `inline-edit`, `input`, `morph-select`, `multi-select`, `number-field`, `password-field`, `password-strength`, `popover`, `progress`, `radio-cards`, `radio-group`, `scroll-area`, `search-field`, `segmented-control`, `select`, `skeleton`, `split-button`, `stepper`, `switch`, `tabs`, `text-shimmer`, `textarea`, `time-picker`, `toast-stack`, `tooltip`, `user-menu`.

---

## 4. Layout & Navigation Components (`src/components/layout/`)

- `OfficeLayout.tsx`: Persistent App Shell cho cả `/pm/*` và `/sup/*`; tự preload `CommandPaletteDialog` khi idle (`requestIdleCallback`) để `Ctrl+K` mở nhanh (`P50 = 64ms`, `P95 = 120ms`).
- `Sidebar.tsx`: Obsidian rail hỗ trợ thu gọn (`Ctrl+B`), flyout menu khi thu gọn, và intent prefetch (`onMouseEnter`/`onFocus`) qua `routePrefetch.ts`.
- `Header.tsx`: Topbar sticky `h-16` (`Breadcrumb`, nút `Ctrl+K`, chuyển theme Light/Dark, `NotificationBell`, `UserMenu`).
- `ProtectedRoute.tsx`: 3 guard (`ProtectedRoute`, `PublicAuthRoute`, `ForcePasswordRoute`).
- `CommandPaletteDialog.tsx`: Bảng lệnh điều hướng nhanh theo đúng quyền vai trò (`getAuthorizedCommands`).
