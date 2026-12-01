# ROADGUARD BLOCKERS

## ENV-UI0-001

- Group: UI-0 runtime baseline
- Role: PM and Supervisor
- Route: protected PM/Sup routes
- Severity: medium
- Classification: BLOCKED_ENV
- Evidence: available browser page is https://localhost:3000/login and reports an expired Web session. Source inventory and static checks are available.
- Impact: authenticated screenshots, role-specific action matrix and live Functional Ready samples cannot be marked complete.
- Required next input: a valid Web PM and Supervisor session in the browser, or permission to use the supplied demo accounts for login checks.
- FE work completed: source inventory, baseline build/typecheck/tests and presentation audit.
- Status: open

## ENV-UI0-001 update

- UI-0 static inventory and UI-1 source checks are complete.
- The blocker remains only for authenticated runtime screenshots, role-specific action checks and live performance measurements.
- UI-1 commits 545c59c and 04f68a3 were pushed on feature/roadguard-ui-performance.

## Blocker status update

- ENV-UI0-001: RESOLVED_VERIFIED for PM and Supervisor login/session runtime on server revision 610d9f5.
- BE-RETEST-02 telemetry auth blocker: RESOLVED_VERIFIED.
- BE-RETEST-04 notification metadata: RESOLVED_VERIFIED.
- BE-RETEST-03 occurrence version: MISSING_TEST_FIXTURE. The selected plan response had no occurrences array. No mutation was sent.
- TypeScript standalone runner: RESOLVED_VERIFIED with diagnostics mode. No dependency or tsconfig change made.

## R06 blocker

- ID: BE-R06-AI-LIST-PROJECTION
- Classification: BE_MISSING_FIELD / BLOCKED_BE
- Endpoint: GET /api/v1/projects/{projectId}/ai-jobs/{jobId}/detections
- Current response fields observed in source contract: detectionId, typeCode, confidence, jobId, attemptId, pagination.
- FE currently needs bbox, frameFileId, timestampMs, sourceVideoFileId, positionStatus and source identity to render existing review UI safely.
- FE action: preserved candidate fact reads and redesigned presentation without fabricating fields.
- BE action: provide an approved list projection or contract that carries the required display fields, preserving dataset/work/job/attempt identity.
- Runtime recheck on 2026-12-01 with the existing PM WebSession through Vite Ubuntu. GET detections with offset 0 and limit 50 returned HTTP 200 and 50 items, with `hasMore=true`. Each inspected first item exposed only `detectionId`, `typeCode` and `confidence`. Correlation `1de74587-2950-4a35-9836-aec318d7b613`. This confirms the list projection gap on the tested job. First-selection and media paths remain open for separate FE verification.

## R17–R18 retest

- ENV-R17-SCREENSHOT — Page.captureScreenshot của Chrome hết thời gian trên Báo cáo PM. GET vẫn trả 200. Thử lại ảnh ở R19 để phân biệt lỗi công cụ với lỗi render.
- FIXTURE-R17-R18-EXPORT — Chưa có xác nhận job xuất hồ sơ và TRAINING ZIP được phép tạo trong lần kiểm này. Cần fixture để đo preflight, biên nhận, trạng thái job, manifest, tải xuống và checksum theo từng giai đoạn. Các GET mở màn hoạt động độc lập.

## R20 continuation — 2026-12-01

- ENV-R17-SCREENSHOT: RESOLVED for the retained PM Reports / Supervisor Risk 1920×1080 captures, inspected in this continuation. Alias captures at 1920/1366/390 are now available in `artifacts/roadguard-v2-r20/coverage/`. This closes the tool timeout only, not full visual/export acceptance.
- R20-SUP-PROJECTS-PARTIAL — UNKNOWN / response-code evidence missing. GET `/api/v1/projects/{projectId}/road-geometry-submission` returned 404 in all four legacy baseline/current Supervisor list samples. Example correlation `c1a2e4b6-584d-459d-8b64-af511867707e`; current `e9b7de0f-86d0-48f3-9eff-a01bc1e85f43`. Caller `geometrySubmissionService.read` deliberately returns null only for `road_geometry_submission_not_found`; the legacy logs did not retain the response code, so these are not labeled Backend failures or accepted as fully successful reads. Keep correct FE behavior; capture the code before deciding whether this is expected missing submission or an error.
- R20-SUP-PROPOSALS-TIMEOUT — UNKNOWN / environment, Backend or client scheduling. Current retry pass 1 captured `timeout of 15000ms exceeded`, failed GET repair-package items and item planning (`net::ERR_ABORTED`). Baseline retries still had 2–3 pending GETs at 45 s. Current pass 2 finished at 42,654 ms with 134 resource entries, but lacks a valid same-pass baseline. Do not extend timeout, lower data scope or use mock fallback to manufacture a pair. Raw retry log has measuredAt timestamps; failed requests have no response/correlation. Requires request/Backend timing investigation.
- R20-DASHBOARD-AI-TIMEOUT — UNKNOWN / failed request path identified, root cause not established. Targeted diagnostics captured PM GET `/projects/{id}/clocks` at 15,011 ms and `/cases/{id}/reports` at 15,016 ms, zero bytes, `net::ERR_ABORTED`; existing Axios timeout is 15,000 ms. The legacy heading/HTTP-error-only probe missed these failed requests. No speculative FE optimization was made. Exact timing and actual GET counts retained in `r20-regression-diagnostics.jsonl`.
- R20-MAIN-DATA-TIMING — MEASUREMENT_GAP. Neither supplied log records main-data-visible, First Business Data, Functional Ready or Full Ready. `lastApiMs` and heading time cannot recover those values. Source-specific success/error observation is required; do not rebrand API-end as visible data or upgrade groups to PASS. Recorded heap is not peak heap, cache modes are not separated, and Backend runtime revision remains independently unverified.
- R19-NARROW-OVERFLOW — FE / confirmed runtime. On current 4214 at 390 px, PM risk-analytics and Sup reports document width 523 px; PM/Sup rpt-09 widths 458/469 px. Shared Sidebar remains 224 px wide and sticky, leaving insufficient content space. At 1366 and 1920 px these four cases had no document overflow. Screenshots and `coverage/samples.json` retained. Pending responsive shell/content work must preserve menu access and all existing controls; clipping overflow or removing the Sidebar is not acceptance.
- FIXTURE-R17-R18-EXPORT and occurrence/mutation/upload/storage fixture gaps remain OPEN. No approved fixture was identified in this continuation; no business write, upload, export job or storage operation was sent.

R20 is IMPLEMENTED_UNVERIFIED. Retry runner retains successful pairs and diagnosed retry failures; set `RG_R20_RETRY_BLOCKED=1` only after the blocking condition changes. `RG_R20_ONLY=role:route` limits a targeted retry. NEXT and the per-group checklist are in `ROADGUARD-IMPLEMENTATION-PROGRESS.md`.

## 2026-12-02

- R06-MEDIA-DELIVERY — The 837,890,547-byte AVC source buffers repeatedly over the Ubuntu preview path. HTTP Range is supported. The `moov` atom is at byte 837846449. Current playback shows 27–32 dropped frames per run and 30–35 `waiting` events. Backend/Storage needs throughput, response timing and video packaging investigation. [Range audit](../artifacts/roadguard-ai-perf/media-audit.json), [AI measurements](ROADGUARD-AI-PERFORMANCE.md).
- BE-R06-AI-LIST-PROJECTION remains open for exhaustive timestamp/frame/decision statistics. The FE loads all lightweight pages and hydrates individual confirmed candidates. Overlay and auto-pause coverage remains limited to confirmed frame timestamps.
- R20-SUP-PROJECTS-PARTIAL — The observed 404 was `road_geometry_submission_not_found`, the existing reader's explicit empty submission case. Nine real project cards rendered at 11.57 s without interface alerts. [Observation](../artifacts/roadguard-r20-business-ready/samples.jsonl).
- R20-SUP-PROPOSALS-TIMEOUT — The optimized list eliminates item-planning GETs. One required `/items` request still hit the 15 s limit during the repeat. The page surfaced the timeout. Retain the sample while investigating the remaining required read.
- R19-NARROW-OVERFLOW — Fixed in the four measured routes at 390 px by `f47468b`. Wider UI and accessibility acceptance remains in the spec matrix.

- FIXTURE-R04-HANDOVER-PDF — MISSING_TEST_FIXTURE for the empty, multiple-document and missing-file states. The Supervisor WebSession inventory returned HTTP 200 for nine projects, with one attached document each. DKD and DS2 passed the positive PDF path after a full reload. [Inventory and browser evidence](../artifacts/roadguard-handover-pdf/supervisor.jsonl)
- R20-PM-RISK-REQUEST-TIMEOUT — The direct cold comparison caught periodic aborted GETs in both builds. Pair 2 includes baseline `notifications` and `geometry`, and current `repair-packages`. Both clean pairs displayed the same four choices with 24 GET. The two clean timings moved in opposite directions. Root cause remains unverified. [Request traces](../artifacts/roadguard-r20-business-ready/samples.jsonl)
- R20-LEGACY-HARNESS — The older cross-menu check reaches both warranty cases with its import adapter, then fails loading the proposal reader's `../client`. The same proposal failure reproduces against the warranty card before the PDF commit. Four other older scripts reported gaps independently of the 54-test Node runner: project creation harness missing the upload service, project timeline warranty assertion, project-reporting harness missing Axios, and read-only workflows expecting a rejection. These scripts did not establish a live business failure.
