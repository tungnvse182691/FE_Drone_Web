# 14 — PERFORMANCE BASELINE: Chuẩn Đo Lường & Ngân Sách Hiệu Năng

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Điều kiện Đo chuẩn (Lab Reference Profile)

- **Build Mode:** Clean Production Build (`VITE_ENABLE_SYSTEM_LAB` unset, `npm run build`, `LAB_CHUNKS=0`) phục vụ qua `vite preview`.
- **Browser & Viewport:** Chromium Headless (Playwright `async_api`, non-blocking fixture delay), `1440×900` Dark Mode.
- **Harness version-controlled:** `scripts/bench_p0_cache_nav.py`, `scripts/bench_interaction_v4.py`, `scripts/bench_v5_master.py`.
- **Lưu ý trung thực:** Toàn bộ số liệu dưới đây là **Lab Benchmark trên fixture chuẩn Candidate3**. Hiệu năng trên **Live Backend có xác thực** hiện ở trạng thái **`NOT VERIFIED`** cho tới khi đo bằng tài khoản staging/production thật.

---

## 2. Bundle Baseline (`dist/assets/` tại `66d8260`)

| Chunk | Kích thước (Raw) | Gzip | Ghi chú |
|---|---:|---:|---|
| Entry JS (`index-*.js`) | `288.95 kB` | `91.03 kB` | Bao gồm shell core & persistence allowlist |
| `vendor-react-*.js` | `320.59 kB` | `102.06 kB` | React 19 + React Router 7 |
| `vendor-motion-*.js` | `177.05 kB` | `60.39 kB` | Motion library |
| `vendor-query-*.js` | `46.02 kB` | `13.60 kB` | TanStack Query v5 |
| Entry CSS (`index-*.css`) | `191.48 kB` | `34.48 kB` | Tailwind + RoadGuard V2 styles |
| `brand-logo-*.webp` | `22.71 kB` | — | Tối ưu từ `946.7 kB` (`-97.6%`) |
| `login-drone-bg-*.webp` | `61.57 kB` | — | Tối ưu từ ảnh gốc JPEG `78.4 kB` (`-21.5%`) |
| `maplibre-*.js` (Lazy) | `1,073.74 kB` | `291.70 kB` | Chỉ tải khi mở màn hình bản đồ |
| Dev Lab Chunks (`*Lab*`) | **`0` files** | `0 kB` | **Hard Gate: `LAB_CHUNKS=0`** |

---

## 3. Baseline Tương tác, CLS & Cache-First (`p0-cache-nav-after-v5.json` tại `010230d` / `66d8260`)

| Chỉ số | Kết quả đo thực tế | Ngân sách (Budget) | Loại ngưỡng | Trạng thái |
|---|---:|---:|---|---|
| **Login form visible (`25ms–1000ms` API delay)** | `351.9 – 465.7 ms` *(trước: `3145–3675 ms`)* | `<= 600 ms` | Target | **PASS** |
| **Event Timing INP — Sidebar toggle (`N=20`)** | `P50 = 32.0 ms`, **`P95 = 40.0 ms`** | `P95 <= 100 ms` | Hard Budget | **PASS** |
| **Event Timing INP — Dropdown (`N=10`)** | `P50 = 48.0 ms`, **`P95 = 88.0 ms`** | `P95 <= 100 ms` | Hard Budget | **PASS** |
| **Event Timing INP — Command Palette (`N=10`)** | `P50 = 64.0 ms`, **`P95 = 120.0 ms`** *(trước: `404–534 ms`)* | `P95 <= 150 ms` | Hard Budget | **PASS** |
| **Pure Load CLS — `/pm/dashboard`** | **`0.0029`** | `<= 0.1` | Hard Budget | **PASS** |
| **Pure Load CLS — `/pm/proposals`** | **`0.0394`** *(trước: `0.1258`)* | `<= 0.1` | Hard Budget | **PASS** |
| **Pure Load CLS — `/sup/dashboard`** | **`0.0242`** | `<= 0.1` | Hard Budget | **PASS** |
| **Pure Load CLS — `/sup/proposals`** | **`0.0393`** *(trước: `0.1263`)* | `<= 0.1` | Hard Budget | **PASS** |
| **PM `Dashboard → Projects` (1st row, enrich `1500ms`)** | **`219.1 ms`** (không chặn) | `<= 350 ms` | Target | **PASS** |
| **SUP `Dashboard → Projects` (1st row, enrich `1500ms`)** | **`220.0 ms`** (không chặn) | `<= 350 ms` | Target | **PASS** |
| **PM Warm Revisit `Dashboard` / `Projects`** | **`84.0 ms`** / **`98.2 ms`** (`0` API calls trên Projects) | `<= 300 ms` | Hard Budget | **PASS** |
| **SUP Warm Revisit `Dashboard` / `Projects`** | **`105.0 ms`** (`0` API) / **`132.3 ms`** (`0` API) | `<= 300 ms` | Hard Budget | **PASS** |
| **Cold `/pm/projects` scaling (enrich `2000ms`)** | 6p: `1206.9 ms` / 20p: `1239.0 ms` / 50p: `1353.4 ms` | Unblocked (`< 2000 ms`) | Hard Budget | **PASS** |
| **True Duplicate API Requests (full URL+params)** | **`0`** trên 8 routes & 6/20/50 dự án | `0` | Hard Budget | **PASS** |
| **JS Heap Memory (10 vòng chuyển route)** | `23.4 MB → 23.4 MB` (`+0.0 MB`) | Không tăng tuyến tính | Warning | **PASS** |
| **Map startup / Video first frame / Seek (Live)** | `NOT MEASURED` trên backend thật | Cần đo trên staging | Not Measured | `NOT VERIFIED` |
