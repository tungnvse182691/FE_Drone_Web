# 00 — START HERE: Onboarding Nhanh cho Developer & AI Coding Agent

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Dự án làm gì?

**Hoàng Hải RoadGuard (`FE_Drone_Web`)** là nền tảng Web Dashboard quản lý **bảo hành và sửa chữa hạ tầng đường bộ** của nhà thầu Hoàng Hải, tích hợp khảo sát UAV/Drone, thẩm định hư hỏng bằng AI, điều phối đội thi công hiện trường và nghiệm thu đóng đợt theo chuẩn **TCVN 8819:2011** & **TCVN 10380:2014**.

### Hai vai trò người dùng chính trên Web
| Vai trò | `RoleCode` | Đường dẫn gốc | Phạm vi nghiệp vụ |
|---|---|---|---|
| **Chỉ huy trưởng (Project Manager)** | `PROJECT_MANAGER` | `/pm/*` | Quản lý tuyến dự án được phân công, tạo & theo dõi đợt bay Drone, thẩm định ứng viên AI & phản ánh công dân, lập gói sửa chữa, giao việc đội thi công, điều phối ngoại tuyến. |
| **Kỹ sư Giám sát (Supervisor)** | `SUPERVISOR` | `/sup/*` | Khởi tạo/chỉnh sửa/đóng dự án, thẩm duyệt tim tuyến, phê duyệt/từ chối gói sửa chữa, nghiệm thu đóng đợt, quản trị nhân sự/drone/legal-hold, theo dõi rủi ro & báo cáo kiểm toán. |

---

## 2. Tech Stack thực tế (đối chiếu `package.json`)

- **Core:** React `^19.0.0`, TypeScript `~5.7.2`, Vite `^6.2.0` (`v6.4.3` lockfile)
- **Routing:** `react-router-dom` `^7.3.0` (`createBrowserRouter`)
- **Server State:** `@tanstack/react-query` `^5.67.1`
- **Client State:** `zustand` `^5.0.3` (`authStore`, `themeStore`, `toastStore`)
- **HTTP Transport:** `axios` `^1.8.1` (WebSession Cookie + `X-CSRF-TOKEN`)
- **UI & Styling:** Tailwind CSS `^3.4.17`, Radix UI primitives (`@radix-ui/react-*`), Arc UI components (`src/components/arc/*`), `lucide-react` `^0.477.0`, `motion` `^14.14.0`
- **GIS / Map:** `maplibre-gl` `^6.11.2`
- **Unit Test Runner:** Node native test runner (`node --test tests/*.test.mjs`, hiện có **52 file test**)

---

## 3. Yêu cầu môi trường & Quick Start Local

- **Node.js:** v20+ / v24+ (đã kiểm chứng trên Node v24.13.0)
- **Cài đặt dependencies:**
  ```bash
  npm install
  ```
- **Chạy dev server:**
  ```bash
  npm run dev
  ```
  Mặc định mở tại `http://localhost:5173`. Proxy `/api` trong `vite.config.ts` tự động chuyển tiếp tới `VITE_PROXY_TARGET` (mặc định `https://roadguardsystem.tail79aea8.ts.net`, hoặc đặt `VITE_PROXY_TARGET=http://localhost:18081` khi chạy Backend Docker cục bộ).

### Các lệnh kiểm chứng thực sự tồn tại trong repository
| Mục đích | Lệnh chính xác | Ghi chú |
|---|---|---|
| Dev server | `npm run dev` | Port `5173` |
| Typecheck + Build | `npm run build` | **Bắt buộc unset `VITE_ENABLE_SYSTEM_LAB`** để build production sạch có `0` lab chunks (`FormsControlsLab` / `SystemExperienceLab`) |
| Preview production build | `npm run preview` | Port `4173` |
| Typecheck độc lập | `node ./node_modules/typescript/bin/tsc -b` | Không phát sinh artifact |
| Full Unit Tests | `node --test tests/*.test.mjs` | 52 suite kiểm chứng nghiệp vụ, auth, cache, ETag, media |
| Benchmark P0 / V4 / V5 | `python scripts/bench_p0_cache_nav.py` | Yêu cầu Python 3.12+ & `playwright` |

> **Lưu ý bảo mật:** Tuyệt đối không đưa credentials, mật khẩu, session cookie, CSRF token hay private API dump vào tài liệu hoặc source code.

---

## 4. Bản đồ đọc bộ tài liệu bàn giao (Task-Based Reading Matrix)

| Công việc bạn sắp làm | Tài liệu BẮT BUỘC đọc trước |
|---|---|
| **Cần gửi 1 file duy nhất cho AI mới** | [`01_MASTER_HANDOVER.md`](./01_MASTER_HANDOVER.md) |
| **Sửa giao diện / thêm màn hình / styling** | [`02_DESIGN_SYSTEM.md`](./02_DESIGN_SYSTEM.md) → [`03_COMPONENT_CATALOG.md`](./03_COMPONENT_CATALOG.md) → [`04_UI_PATTERNS.md`](./04_UI_PATTERNS.md) |
| **Thêm API / Query / Cache / tối ưu tốc độ** | [`05_ARCHITECTURE.md`](./05_ARCHITECTURE.md) → [`06_DATA_AND_PERFORMANCE.md`](./06_DATA_AND_PERFORMANCE.md) → [`08_BUSINESS_CONTRACTS.md`](./08_BUSINESS_CONTRACTS.md) |
| **Sửa Login / Session / RBAC / Bảo mật** | [`07_AUTH_AND_SECURITY.md`](./07_AUTH_AND_SECURITY.md) → [`08_BUSINESS_CONTRACTS.md`](./08_BUSINESS_CONTRACTS.md) |
| **Thêm chức năng GIS (MapLibre) / AI / Video** | [`06_DATA_AND_PERFORMANCE.md`](./06_DATA_AND_PERFORMANCE.md) (mục GIS/Media) → [`05_ARCHITECTURE.md`](./05_ARCHITECTURE.md) |
| **Phát triển tính năng mới end-to-end** | [`09_FEATURE_DEVELOPMENT.md`](./09_FEATURE_DEVELOPMENT.md) → [`12_AI_PROMPT_LIBRARY.md`](./12_AI_PROMPT_LIBRARY.md) |
| **Sửa bug / kiểm tra nợ kỹ thuật** | [`11_KNOWN_ISSUES.md`](./11_KNOWN_ISSUES.md) |
| **Trước khi mở PR / Merge** | [`10_QUALITY_GATE.md`](./10_QUALITY_GATE.md) → [`13_VISUAL_BASELINE.md`](./13_VISUAL_BASELINE.md) → [`14_PERFORMANCE_BASELINE.md`](./14_PERFORMANCE_BASELINE.md) |

---

## 5. Cách sử dụng bộ tài liệu với AI Coding Agent

1. Luôn đính kèm hoặc yêu cầu AI đọc **`AGENTS.md`** tại thư mục gốc repository và **`docs/ai-handover/00_START_HERE.md`** ở đầu mỗi phiên làm việc.
2. Khi làm việc với AI mới trong ngữ cảnh hẹp, gửi thẳng **`docs/ai-handover/01_MASTER_HANDOVER.md`** (tài liệu độc lập, tự chứa đầy đủ quy tắc cốt lõi).
3. Sao chép các mẫu prompt sẵn dùng trong **[`12_AI_PROMPT_LIBRARY.md`](./12_AI_PROMPT_LIBRARY.md)** (12 tình huống thực tế từ thêm màn hình, nối API, sửa bug đến đồng bộ upstream).
4. **Quy tắc tối thượng:** Nếu bất kỳ ví dụ nào trong tài liệu khác với hợp đồng API `docs/contracts/openapi.json` hoặc source code thực tế tại `HEAD`, **hợp đồng nghiệp vụ (`docs/specs/17_10/` + `docs/contracts/openapi.json`) và source code thực tế có thẩm quyền cao hơn** — hãy ghi nhận mâu thuẫn và cập nhật lại tài liệu trong cùng PR.
