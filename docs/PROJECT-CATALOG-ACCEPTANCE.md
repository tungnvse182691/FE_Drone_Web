# RoadGuard Web — Project Catalog, Project Setup & Handover Document Acceptance Report

- **Scope:** RoadGuard Web (**PM — Chỉ huy trưởng** & **SUP — Kỹ sư giám sát**) — Project Catalog (`/pm/projects`, `/sup/projects`), Project Setup (`CreateProjectModal`), Handover PDF Upload (**UI-02**), and Project Workspace (`/pm/projects/:id`, `/sup/projects/:id`).
- **Repository / Branch:** `khoa025ne/FE_Drone_Web` · `integration/hoang-khoa-release`
- **Worktree:** `C:\Users\Admin\.codex\worktrees\roadguard-hoang-khoa-release\FE_Drone_Web`
- **Baseline Commit:** `4376c8fd683b8db78764a00b424a2b133cd6fd75`
- **Ahead/Behind Reconciliation:**
  - Against verified fork Khoa remote commit `dc4a2335f2a41312befc46b16eb483f9512b377f`: `git rev-list --left-right --count dc4a2335f2a41312befc46b16eb483f9512b377f...4376c8fd` = **`0 31`** (30 commits by Codex through `538b805e` + 1 Offline/Acceptance commit `4376c8fd`; this Task 02 commit will be ahead **32**).
  - Earlier `ahead 43` figure was measured against `origin/integration/hoang-khoa-release`, which points to `https://github.com/tungnvse182691/FE_Drone_Web.git` (12 commits behind fork Khoa's `dc4a2335`).
- **Official Report 4 Reference:** `FA26SE219-RP4-Software-Design-Document-v1.1.docx`, Section 3.5 (**UI-01 — Project workspace and setup**, **UI-02 — Handover document upload**).
- **Live Web URL:** `http://localhost:5175` (0 real Backend mutations performed).

---

## 1. Function Inventory & Permission Matrix (PM vs SUP)

| # | Function / Screen | Route / Component | PM (`PROJECT_MANAGER`) | SUP (`SUPERVISOR`) | Verification Status |
|---|---|---|---|---|---|
| 1 | Project Catalog List (Grid & Table) | `/pm/projects`, `/sup/projects` (`ProjectList.tsx`) | Read scoped projects (cursor paginated) | Read scoped projects (cursor paginated) | `LIVE_READ_VERIFIED` |
| 2 | Catalog Search, Status Tabs & KPIs | `ProjectListFilters.tsx`, `ProjectListKpis.tsx` | Full filter/search/KPIs (honest `—` when partial) | Full filter/search/KPIs (honest `—` when partial) | `LIVE_READ_VERIFIED` |
| 3 | Create Project Setup (UI-01) | `CreateProjectModal.tsx` | `NOT_APPLICABLE` (button hidden + `projectService.createProject` role guard) | Allowed — 2-column setup form + PM/CRS + warranty dates | `FIXTURE_VERIFIED` / `LIVE_READ_VERIFIED` (form) / `BLOCKED_UAT` (real BE POST) |
| 4 | Handover PDF Upload & Verification (UI-02) | `CreateProjectModal.tsx`, `handoverUploadService.ts` | `NOT_APPLICABLE` | Select PDF → transfer progress → `VERIFYING` → `VERIFIED` → attached to setup | `FIXTURE_VERIFIED` / `BLOCKED_UAT` (real storage PUT) |
| 5 | Project Workspace Overview (UI-01) | `/pm/projects/:id`, `/sup/projects/:id` (`ProjectOverview.tsx`) | Read identity, warranty, road scope, team, handover docs, links to surveys/repairs | Read + SUP governance cards (locality, warranty, closure, handover attach) | `LIVE_READ_VERIFIED` |
| 6 | Edit Project Metadata | `EditProjectModal.tsx` | `NOT_APPLICABLE` | Allowed (`PATCH /projects/{id}` with `If-Match`) | `SOURCE_VERIFIED` |
| 7 | Operational Closure | `CloseProjectModal.tsx` | `NOT_APPLICABLE` | Allowed (`POST /projects/{id}/closure` with `If-Match` + `Idempotency-Key`) | `SOURCE_VERIFIED` |
| 8 | Handover Document Inventory & Attach | `handoverUploadService.ts` (`listHandoverDocuments`, `attachHandoverDocument`) | `NOT_APPLICABLE` (read-only metadata where permitted) | Allowed (`GET/POST /projects/{id}/handover-documents`) | `SOURCE_VERIFIED` |
| 9 | Pending Project Create Recovery | `projectService.pendingProjectCreate`, `CreateProjectModal.tsx` | `NOT_APPLICABLE` | Replays exact payload + `Idempotency-Key` or reads back after `201` receipt | `SOURCE_VERIFIED` |

---

## 2. API Inventory

| Method | Endpoint | Purpose | Headers / Pagination | Role | Status |
|---|---|---|---|---|---|
| `GET` | `/api/v1/projects` | Authorized project catalog | Cursor loop (`limit`, `cursor`) with duplicate-cursor guard | PM, SUP | `LIVE_READ_VERIFIED` |
| `GET` | `/api/v1/projects/overviews` | Batch overview metrics (up to 100 IDs/call) | `ids=...` repeated query params | PM, SUP | `LIVE_READ_VERIFIED` |
| `GET` | `/api/v1/users` | Eligible `ACTIVE` PM directory for setup | Scoped to SUP only (never called by PM) | SUP | `LIVE_READ_VERIFIED` |
| `POST` | `/api/v1/projects/handover-upload-intents` | Initialize handover PDF staging session | `Idempotency-Key` | SUP | `FIXTURE_VERIFIED` |
| `POST` | `/api/v1/uploads/{id}/part-urls` | Lease signed upload URL per part | `Idempotency-Key`, handles `409 upload_part_urls_expired` | SUP | `FIXTURE_VERIFIED` |
| `PUT` | `<signed-storage-url>` | Upload binary part to storage | `credentials: 'omit'` (never sends cookies/auth) | SUP | `FIXTURE_VERIFIED` |
| `POST` | `/api/v1/uploads/{id}/complete` | Finalize multipart upload for server verification | `Idempotency-Key`, `If-Match` | SUP | `FIXTURE_VERIFIED` |
| `GET` | `/api/v1/uploads/{id}` | Poll until `VERIFIED` (rejects `FAILED`/`REJECTED`/`EXPIRED`/`CANCELLED`) | `cache: 'no-store'`, canonical ETag check | SUP | `FIXTURE_VERIFIED` |
| `POST` | `/api/v1/projects` | Create project with verified `handoverFileIds` | `Idempotency-Key`, `If-Match: <verified-upload-etag>` | SUP | `FIXTURE_VERIFIED` |
| `GET` | `/api/v1/projects/{id}/work-package` | Read back CRS (`engineeringUtmSrid`) & `description` | Verified `projectId` match | PM, SUP | `FIXTURE_VERIFIED` / `LIVE_READ_VERIFIED` |
| `GET` | `/api/v1/projects/{id}/lifecycle` | Operational closure state | Only loaded on `ACTIVE`/`CLOSED` tabs or workspace | PM, SUP | `LIVE_READ_VERIFIED` |
| `GET` | `/api/v1/projects/{id}/road-geometry-submission` | Route approval status | Only loaded on `PENDING_ALIGNMENT` tab or workspace | PM, SUP | `LIVE_READ_VERIFIED` |
| `GET` | `/api/v1/projects/{id}/members`, `/member-contacts` | Project members & active contacts | Cursor loop + `includeHistory` SUP-only | PM, SUP | `LIVE_READ_VERIFIED` |

---

## 3. Validation Inventory (Create Project & Handover Upload)

| Field | Required | Client & Command Validation | Server Error Mapping | Basis |
|---|---|---|---|---|
| `code` (Mã dự án) | Yes | Auto-uppercase, strip whitespace, `1..50` chars, inline error + focus-first-invalid | `code`, `projectCode`, `409 project_code_conflict` | `CONTRACT_VERIFIED` |
| `name` (Tên công trình) | Yes | Trimmed `1..255` chars, inline error | `name` | `CONTRACT_VERIFIED` |
| `description` / `region` (Địa bàn) | Optional | Explicitly labeled `(tùy chọn)`, trimmed | `description` | `CONTRACT_VERIFIED` |
| `primaryPmId` (PM chính) | Yes | Must be UUID of `ACTIVE` PM in loaded directory | `primaryPmId`, `primaryProjectManagerUserId` | `CONTRACT_VERIFIED` |
| `engineeringUtmSrid` (CRS kỹ thuật) | Yes | Must be `32648` (`EPSG:32648`) or `32649` (`EPSG:32649`) | `engineeringUtmSrid` | `CONTRACT_VERIFIED` |
| `handoverDate` (Ngày bàn giao) | Yes | Valid `YYYY-MM-DD` calendar date | `handoverDate` | `CONTRACT_VERIFIED` |
| `warrantyEndDate` (Hết hạn bảo hành) | Yes | Valid `YYYY-MM-DD` and `>= handoverDate` (cross-field) | `warrantyEndDate` | `CONTRACT_VERIFIED` |
| `handoverFile` (Biên bản PDF) | Yes | `application/pdf` or `.pdf`, `> 0 B`, `<= 20 MiB`, must reach `VERIFIED` before enabling create | `handoverFileIds`, `fileId` | `CONTRACT_VERIFIED` |

---

## 4. Key Improvements Implemented in Task 02

1. **UI-02 Pre-Upload & Verification Workflow (`handoverUploadService.ts`, `projectService.ts`, `CreateProjectModal.tsx`, `ProjectList.tsx`):**
   - Added structured progress reporting (`hashing` → `creating` → `uploading` with `uploadedParts/totalParts` → `completing` → `verifying` → `verified`) while keeping `stage(file, onStep, scope)` 100% backward compatible.
   - Added inline verification status card inside `CreateProjectModal`: displays file name, size, real transfer progress, explicit `"Đã tải lên — đang xác minh tài liệu..."` distinction (completed transfer ≠ `VERIFIED`), and `"Đã xác minh (VERIFIED)"` badge + SHA-256 prefix once verified.
   - `projectService.createProject` reuses matching `stagedHandover` (`fileName`, `sizeBytes`, `fileId`, `etag`) without double-uploading.
   - Replacing/removing the PDF or switching account (`authEpoch` / `user.id`) immediately clears `stagedHandover` and verification status.
2. **Balanced 2-Column Desktop Setup Layout & Focus-First-Invalid (`CreateProjectModal.tsx`):**
   - Upgraded desktop form from narrow `max-w-4xl` single column (which left large empty right-side whitespace on 1440px/1920px) to balanced `max-w-6xl` 2-column layout (`lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]`) with sticky Handover PDF verification panel on the right.
   - Failed submit now moves keyboard focus and scrolls smoothly to the first invalid field (`#project-code` verified in browser E2E).
3. **Catalog Error Handling & Clean Copy (`ProjectList.tsx`):**
   - Distinguished HTTP `403` forbidden state on `catalogQuery.error`.
   - Removed internal jargon (`"từ CSDL"`) from empty state copy.
4. **Km Truncation Rule (`projectDistanceDisplay.ts`, `projectQueries.ts`):**
   - Preserved raw numeric `ov.totalLengthMeters / 1000` in `applyProjectOverviewToHub` without rounding.
   - Added `truncateKmDisplay` (cuts to exactly 2 decimal places without rounding, e.g. `1.27999` → `1.27`, `1.2712123655391705` → `1.27`) for `displayKm` across Project Catalog and Project Workspace.

---

## 5. Browser Verification & Report 4 Screenshots

- **Shared Screens (24/24 PASS):** `/pm/projects`, `/sup/projects` across `2 roles × 6 viewports (1920×1080, 1440×900, 1366×768, 1280×720, 768×1024, 390×844) × 2 themes (Light/Dark)` — `0` horizontal overflow, `0` console/page errors, `0` real BE mutations.
- **SUP Create Project Modal (12/12 PASS):** `6 viewports × 2 themes` — `0` overflow, PM guard confirmed (`pmCreateGuardPassed: true`).
- **Isolated Fixture E2E (PASS):**
  - Empty submit → inline errors + focus `#project-code` + `0` POSTs.
  - PDF select → `"Tải lên & xác minh PDF"` → `handover-upload-intents` (1) → `part-urls` (1) → signed `PUT` (`credentials: 'omit'`, 1) → `complete` (1) → `VERIFYING` → `VERIFIED` → `POST /projects` (1, `Idempotency-Key` + `If-Match: "v2"`, `handoverFileIds: ['file-rp4-1']`) → `201` → `GET /projects` + `GET /work-package` readback → navigated to `/sup/projects/00000000-0000-4000-8000-000000000404`.
- **Artifact Directory:** `C:\Users\Admin\.gemini\antigravity\brain\583a5525-2062-4999-8e38-4aba72b1af5d\scratch\uat-audit\project-catalog-screenshots\`
  - **BEFORE/AFTER:** `before-sup-projects-1920-light.png` / `after-sup-projects-1920-light.png`, `before-sup-create-project-1920-light.png` / `after-sup-create-project-1920-light.png`, `before-pm-projects-1920-light.png` / `after-pm-projects-1920-light.png`.
  - **Report 4 Light Mode Application Screenshots (ready for manual insertion by user — Report 4 NOT edited directly):**
    1. `rp4-ui01-project-setup.png` — Role: **SUP** · Route: `/sup/projects` (`CreateProjectModal`) · Source: Application Screenshot (Fixture-verified PDF state, Light Mode `1440×900`).
    2. `rp4-ui01-pm-workspace.png` — Role: **PM** · Route: `/pm/projects/12753989-6f39-4bb7-9c8e-47b651360c2f` · Source: Live Read-Only Application Screenshot (Light Mode `1440×900`).
    3. `rp4-ui02-handover-upload.png` — Role: **SUP** · Route: `/sup/projects` (`CreateProjectModal` Handover Upload Panel) · Source: Application Screenshot (Fixture-verified PDF state, Light Mode `1440×900`).

---

## 6. Blockers & Backend Validation Gaps

- **Live Mutation UAT (`BLOCKED_UAT`):** End-to-end live `POST /api/v1/projects` and real object-storage `PUT` were intentionally NOT executed against the shared live environment per strict read-only policy; all mutation paths were verified via isolated Playwright fixtures + unit tests.
- **BE Validation Gaps Preserved:** All 12 existing entries in `docs/ROADGUARD-BE-VALIDATION-GAPS.md` are preserved intact without overwrite or deletion.
