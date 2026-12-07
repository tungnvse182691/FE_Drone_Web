# 06 — System Architecture, Session, Data Cache & Radial Theme Engine

## 1. Kiến trúc tổng thể (Verified from Current Source)

```mermaid
flowchart TB
  Browser[Browser + Service/IndexedDB Allowlist] --> Shell[OfficeLayout / Sidebar / Header / PageSubView]
  Shell --> Theme[themeStore + Radial Ripple View Transition]
  Shell --> Router[React Router v7 Lazy Routes]
  Router --> Auth[authStore + WebSession Cookie + CSRF + authEpoch]
  Router --> Features[PM & Supervisor Feature Modules]
  Features --> Query[Single webQueryClient — TanStack Query v5]
  Features --> Media[Native Video Streaming + Bounded ObjectURL Cache]
  Features --> GIS[Lazy MapLibre GL + Canonical GeoJSON]
  Query --> Http[Axios apiClient + X-CSRF-TOKEN + Idempotency-Key + If-Match]
  Http --> API[RoadGuard Backend API /api/v1]
```

## 2. Luồng Auth & Session Isolation

```mermaid
sequenceDiagram
  participant U as Browser
  participant A as authStore
  participant Q as webQueryClient
  participant B as Backend /api/v1
  U->>B: GET /auth/web/csrf
  U->>B: POST /auth/web/login (WebSession HttpOnly Cookie)
  B-->>A: SessionResponse (user, role, mustChangePassword)
  A->>Q: Hydrate allowlisted static catalog (ai-defect-type-catalog)
  Note over A,Q: Logout / 401 / Account switch -> authEpoch++ -> queryClient.clear() + purge IndexedDB
```

- **Lưu trữ:** Cookie HttpOnly `WebSession` (do BE quản lý), `authEpoch` & user profile trong RAM (Zustand), `roadguard.theme` trong `localStorage`, duy nhất `ai-defect-type-catalog` trong IndexedDB (allowlist có TTL & tự xóa khi 401/403/logout).

## 3. Luồng Radial Ripple Theme Reveal (`src/store/themeStore.ts`)

```mermaid
flowchart LR
  Click[Click Sáng/Tối] --> Origin[Lấy tọa độ x,y nút bấm]
  Origin --> Check{Hỗ trợ startViewTransition & không reduced-motion?}
  Check -->|Có| VT[document.startViewTransition -> applyDocumentTheme]
  VT --> Anim[clipPath circle 0px -> maxRadius trong 520ms]
  Anim --> Save[Lưu localStorage roadguard.theme]
  Check -->|Không| Direct[Chuyển trực tiếp không nhấp nháy] --> Save
```

- Không remount React tree, không gọi lại API, không reset Query cache / video / bản đồ MapLibre / form đang nhập.
