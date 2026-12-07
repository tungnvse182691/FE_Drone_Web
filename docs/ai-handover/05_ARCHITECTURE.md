# 05 — ARCHITECTURE: Kiến Trúc Frontend Thực Tế

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Kiến trúc Tổng thể Hiện tại (Current Architecture — VERIFIED)

```mermaid
flowchart TD
    Main["src/main.tsx (AppErrorBoundary + QueryClientProvider)"] --> App["src/App.tsx (ToastSystemProvider + NetworkStatusBanner + RouterProvider)"]
    App --> Guards["ProtectedRoute / PublicAuthRoute / ForcePasswordRoute"]
    Guards --> AuthPages["src/pages/(auth)/* (Login, ForceChangePassword, AcceptInvitation)"]
    Guards --> Shell["OfficeLayout (Persistent Header + Sidebar + CommandPalette)"]
    Shell --> PMPages["src/pages/(pm)/* (Lazy Route Chunks)"]
    Shell --> SUPPages["src/pages/(sup)/* (Lazy Route Chunks)"]
    PMPages --> Hooks["Feature Hooks (useAIReviewState, useRepairProposalsState, ...)"]
    SUPPages --> Hooks
    Hooks --> TQ["TanStack Query v5 (src/api/queryClient.ts + queryPersistence.ts)"]
    TQ --> Services["Domain Services (src/api/services/*)"]
    Services --> Client["Shared Transport (src/api/client.ts: Axios + CSRF + authEpoch + AbortSignal)"]
    Client --> BE["Backend Candidate3 (/api/v1/*)"]
```

---

## 2. Sơ đồ Luồng Cốt lõi (Mermaid)

### 2.1. Luồng Đăng nhập & Khôi phục Phiên (Login & Session Lifecycle)
```mermaid
sequenceDiagram
    participant U as User / Browser
    participant R as PublicAuthRoute / App
    participant S as useAuthStore (serializeAuth)
    participant BE as Backend (/api/v1/auth/web/*)

    U->>R: Mở /login
    R-->>U: Render Login form ngay (không chặn splash khi checking)
    R->>S: checkSession() [single-flight]
    S->>BE: GET /auth/web/session
    alt 401 (chưa đăng nhập)
        S->>BE: GET /auth/web/csrf → POST /auth/web/renew
        BE-->>S: 401 (anonymous)
        S->>S: expireSession(null) [không hiện banner giả]
    end
    U->>S: Submit email + password (loginWithCredentials)
    S->>BE: GET /auth/web/csrf
    S->>BE: POST /auth/web/login (X-CSRF-TOKEN)
    S->>BE: GET /auth/web/session
    BE-->>S: SessionResponse (user, role, mustChangePassword)
    S->>R: status='authenticated' → Điều hướng /pm/dashboard hoặc /sup/dashboard
```

### 2.2. Luồng Data Fetching & Cache-First (`ProjectList` / `Dashboard`)
```mermaid
flowchart LR
    Nav["Click Sidebar / Hover Prefetch"] --> Intent["routePrefetch.ts / appPreloader.ts"]
    Intent --> Cache["TanStack Query Cache (scoped: resource, authEpoch, userId, role)"]
    Cache -->|Fresh Hit| UI["Render ngay lập tức (0 GET)"]
    Cache -->|Stale Hit| UI2["Render cache + Background Revalidate"]
    Cache -->|Miss| Svc["Domain Service (mapConcurrent 3–6 + AbortSignal)"]
    Svc --> Client["apiClient (Axios)"]
    Client --> BE["Backend /api/v1/*"]
```

### 2.3. Luồng Mutation An toàn (ETag + Idempotency + Readback)
```mermaid
sequenceDiagram
    participant UI as Component (useSubmitGuard)
    participant Svc as Domain Service
    participant Client as apiClient
    participant BE as Backend Candidate3
    participant QC as QueryClient

    UI->>Svc: Gửi lệnh ghi (kèm version/ETag từ GET trước)
    Svc->>Client: POST/PUT/PATCH (X-CSRF-TOKEN, Idempotency-Key, If-Match)
    Client->>BE: HTTP Request
    BE-->>Svc: 200/201/202 hoặc 409/412/Timeout
    Svc->>BE: GET Readback xác nhận trạng thái thực trên server
    BE-->>Svc: Confirmed State
    Svc-->>UI: Trả kết quả đã xác nhận
    UI->>QC: Targeted invalidateQueries (đúng resource & projectId)
```

### 2.4. Vòng đời GIS & Media
```mermaid
flowchart TD
    Route["Mở AlignmentSegments / DroneMissionAIReview"] --> Lazy["Dynamic import MapLibre / SourceVideoService"]
    Lazy --> Map["MapLibre Instance (1 instance/mount, không gọi setStyle thừa)"]
    Lazy --> Video["Native <video> + HTTP Range bytes=0-0 / 206 (401 → recoverSession)"]
    Lazy --> Img["Evidence Blobs (useBlobUrl + QueryCache trim <= 24 ảnh / 48MB)"]
    Route -->|Unmount / Đổi dự án| Cleanup["AbortSignal + ResizeObserver.disconnect() + map.remove() + URL.revokeObjectURL()"]
```

---

## 3. Cây Thư mục có Chú thích (Annotated Source Tree)

```text
src/
├── main.tsx                  # Bootstrap React 19, AppErrorBoundary, QueryClientProvider
├── App.tsx                   # createBrowserRouter, Auth/Query/Toast cleanup on epoch/route change
├── index.css                 # RoadGuard V2 global styles, ambient radial-gradient, holo cards
├── assets/                   # Bundled WebP assets (brand-logo.webp, login-drone-bg.webp)
├── api/
│   ├── client.ts             # Axios instance, CSRF header, authEpoch fencing, single-flight 401 retry
│   ├── auth.ts               # Web Auth API (csrf, login, logout, renew, session) + Vietnamese error mappers
│   ├── queryClient.ts        # Shared QueryClient, resource staleTime defaults, image cache trimmer
│   ├── queryPersistence.ts   # Allowlisted IndexedDB static cache (ai-defect-type-catalog only)
│   ├── versionEtag.ts        # Strong/weak ETag parser & If-Match formatter
│   └── services/             # Domain services (dashboard, project, survey, triage, repair, acceptance, ...)
├── components/
│   ├── arc/                  # 54 Arc UI primitives + foundation.css (design tokens)
│   ├── layout/               # OfficeLayout, Header, Sidebar, ProtectedRoute, CommandPaletteDialog
│   └── ui/                   # BasicFormControls, FormControls, OverlayKit, StateBlocks, ToastContainer, ...
├── config/
│   ├── navigation.ts         # Nav groups & Command Palette specs with icons
│   └── navigationCore.ts     # Pure route metadata, active matching, full-bleed workspace list
├── hooks/                    # useBlobUrl, useSubmitGuard, useNotificationInbox, useRoleAccess, ...
├── pages/
│   ├── (auth)/               # Login, ForceChangePassword, AcceptInvitation
│   ├── (pm)/                 # PM routes + shared PM/SUP management pages (ProjectList, RepairProposals, ...)
│   ├── (sup)/                # Supervisor routes (SupDashboard, AcceptanceList, RiskAnalytics, SystemControl, ...)
│   └── (dev)/                # SystemExperienceLab, FormsControlsLab (excluded in clean prod build)
├── store/                    # authStore.ts, themeStore.ts, toastStore.ts (Zustand)
├── types/                    # domain.ts, enums.ts
└── utils/                    # mapConcurrent.ts, routePrefetch.ts, appPreloader.ts, errorNormalizer.ts, ...
```

---

## 4. Phân quyền Sở hữu Trạng thái (State Ownership Matrix)

| Loại trạng thái | Chủ sở hữu (Owner) | Vị trí mẫu | Phụ thuộc được phép | Tránh |
|---|---|---|---|---|
| **Server State** | TanStack Query v5 | `src/api/services/projectQueries.ts`, `useSupDashboardState.ts` | Domain services, `authEpoch`, `user.id`, `user.role` | Không lưu bản sao dữ liệu API vào Zustand hoặc `useState` dài hạn |
| **Auth & Session** | `useAuthStore` (Zustand) | `src/store/authStore.ts` | `src/api/auth.ts` | Không tạo biến module lưu user thứ 2; không lưu token vào `localStorage` |
| **Theme & Toast** | `useThemeStore`, `useToastStore` | `src/store/themeStore.ts`, `toastStore.ts` | Atomic selector / `.getState()` | Không dùng destructure toàn store gây re-render dây chuyền |
| **URL & Deep-link** | React Router (`useSearchParams`, `useParams`) | `AIReviewInbox.tsx`, `RepairProposals.tsx` | `?caseId=`, `?repairPackageId=`, `?projectId=` | Không tách URL và state đang chọn làm mất Back/Forward |
| **Form Draft / Local UI** | `useState` / `useReducer` tại component | `CreateProjectModal.tsx`, `Login.tsx` | Local state + `useSubmitGuard` | Không đẩy input form vào Zustand global |
| **GIS / Video Runtime** | `useRef` + cleanup effect | `AlignmentSegments.tsx`, `DroneMissionAIReview.tsx` | `maplibre-gl`, `sourceVideoService.ts` | Không lưu instance MapLibre vào React state gây remount |

---

## 5. Hướng dẫn Đặt Logic Mới ở Đâu?

- **Hàm thuần tính toán/định dạng** (lý trình, thời gian, phân loại): đặt tại `src/utils/`.
- **Gọi HTTP & ánh xạ DTO → Domain**: mở rộng hoặc thêm file tại `src/api/services/` (dùng `apiClient` + `AbortSignal` + `mapConcurrent`).
- **Query dùng chung nhiều màn hình**: tạo `queryOptions(...)` factory trong `src/api/services/*Queries.ts`.
- **State phức hợp của 1 màn hình nghiệp vụ**: tạo custom hook cạnh màn hình đó (ví dụ `src/pages/(pm)/<feature>/use<Feature>State.ts`).
- **Zustand**: CHỈ dùng cho client-only state thực sự chia sẻ xuyên suốt App Shell (auth, theme, toast).
