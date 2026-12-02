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

- R17-SUP-EXPORT-SCOPE — Quyền runtime, dự án DS2. Trong `/sup/reports`, `useRiskAnalyticsState.loadData` gọi GET `/api/v1/projects/{projectId}/exports?limit=100` khi chọn dự án. Cả 4220 và 4223 nhận `403 access_forbidden`. Correlation lần lượt là `ccc9a765-f094-4048-aa51-4064a8932b71` và `501c4658-5871-47de-85b5-4f517e7009e2`. Spec 17_10 yêu cầu tư cách thành viên dự án còn hiệu lực cho export, kể cả Giám sát. Quyền đọc báo cáo toàn cục vẫn cho phép KPI và GIS. Cần ca đọc export có tư cách thành viên được xác nhận để kiểm trường hợp được phép. Giữ thông báo từ chối của máy chủ. [JSONL](../artifacts/roadguard-r20-business-ready/samples.jsonl) · [Spec 17_10](../docs/specs/17_10/02_Business-Workflows/10_Notifications-Publication-Reporting-and-Retention.md#L133)

- R06-MEDIA-DELIVERY — Cặp PM cùng cửa sổ 30 giây cho thấy 26,60 s chờ ở 4220 và 24,81 s ở 4223. Mỗi lượt đã có khung thật trước khi bắt đầu đo. GPS nguồn hiện trên 4223. 4220 hiện lỗi tải GPS, còn thiếu mã phản hồi để xác định nguyên nhân. [Số đo và căn cứ](ROADGUARD-AI-PERFORMANCE.md)

- R17-DS2-SEGMENT-CRS — GET hình học tuyến DS2 trả `engineeringSrid: 0`. Chi tiết bộ phân đoạn HTTP 200, correlation `6255a720-72de-4e2f-bcc9-0f33ea33f227`, có sáu đoạn dạng metric, 0 đoạn có WGS84. Sáu hàng hiện nhưng nút định vị không bật. Tim tuyến có lớp riêng. Cần Backend cung cấp WGS84 hoặc xác nhận hệ quy chiếu để định vị các đoạn DS2. Dự án mã 12 có sáu đoạn metric và SRID 32648 đã được adapter FE hỗ trợ, dùng làm ca runtime độc lập. [Kiểm kê](../artifacts/roadguard-r20-business-ready/gis-fixture-inventory.jsonl)

- R20-PROJECTS-WARM-5 — Baseline PM có GET hồ sơ hình học bị hủy, lần thử lại không thấy form login. Current Giám sát có GET work-package bị hủy, lần thử lại có GET repair-packages bị hủy. Hai lượt Giám sát hiện cảnh báo thiếu một phần thống kê. Hai cặp warm này nằm ngoài trung vị hợp lệ. [Mẫu](../artifacts/roadguard-r20-business-ready/samples.jsonl) · [Lỗi bộ đo](../artifacts/roadguard-r20-business-ready/runner-errors.jsonl)

## R20-SUP-PROPOSALS-TIMEOUT — cập nhật sau `4ab63b0`

`readProposalPackages` đã bỏ GET kế hoạch hạng mục độc lập trong các lượt mới và giới hạn catalog gói đồng thời ở ba dự án. Cặp runtime sạch duy nhất là 27,98 → 21,92 s, 102 → 103 GET, 0 → 0 GET kế hoạch. Hai cặp còn lại không đủ vì baseline bị hủy/timeout hoặc current bị từ chối kết nối. Đây vẫn là blocker môi trường/Backend chưa có cặp benchmark đầy đủ, không phải lý do để nới timeout hay dùng mock.

Cập nhật `r20-sup-proposals-clean-1`: cặp 4225/4226 đã hoàn tất với 10 dòng thật ở cả hai bản, 102 → 102 GET, 0 → 0 GET kế hoạch hạng mục và không có timeout, HTTP error hoặc request failure. Cặp sạch này xác nhận đường Proposals sau tối ưu. Các lượt lỗi trước đó vẫn được giữ để theo dõi độ ổn định lặp lại.

- R06-MEDIA-DELIVERY — Cặp fixed seek PM số 5 tiếp tục tái hiện HTTP 206 cùng Range nhưng chênh lệch sau byte đầu. Baseline/current nhận 4 MiB ở 2,65/11,71 s và hiện khung ở 3,14/14,12 s. Cần timing proxy/Storage và decoder để phân loại. [Log](../artifacts/roadguard-ai-perf/ui-acceptance.jsonl)

- R20-SUP-PROJECTS-PARTIAL — Cặp mới 4225/4226 xác nhận 9 thẻ thật ở 10,22 → 9,85 s và 50 → 50 GET. Cả hai nhận 404 `road_geometry_submission_not_found` cùng trạng thái không alert, nên phân loại là hồ sơ hình học rỗng theo reader hiện có. Không còn thiếu mã phản hồi ở cặp này; các mẫu lịch sử vẫn giữ riêng.


- R20 Dashboard KPI: hai cặp `r20-pm-dashboard-clean-1` và `r20-sup-dashboard-clean-1` đã có mốc dữ liệu thật, không lỗi hoặc timeout. Các cặp này không làm thay đổi blocker về các route chưa đo, mốc Functional Ready, full cold/F5/warm matrix và fixture-dependent mutation/export/storage.

## R06 fixed-seek và R20 routes bổ sung — 2026-12-02

- R06 fixed-seek pair `r06-fixed-seek-pm-6` trên 4225/4226 giữ cùng vị trí 100 → 105 s, Range `bytes=454230016-`, HTTP 206 và `Content-Range`. Current nhanh hơn baseline ở mốc 4 MiB, khung và đệm trong cặp này, nhưng cặp 5 có hướng ngược lại. Chênh lệch sau byte đầu vẫn dao động, cần timing proxy/Storage và decoder. Không quy kết hồi quy FE.
- R20 audit trail sạch ở cả hai vai trò, 6 → 6 GET cho Giám sát và 6 → 7 GET cho PM, đều không lỗi và hiển thị trạng thái `partial` với 272/271 dòng.
- R20 PM Risk Analytics sạch, chọn DS2 với 14 KPI và 6 phân đoạn ở cả hai bản, 35 → 35 GET, không lỗi.
- R20 Supervisor Reports tiếp tục ghi 404 `road_geometry_submission_not_found` cho hình học rỗng và 403 `access_forbidden` cho `/projects/{projectId}/exports` ở cả hai bản. 404 được reader xử lý thành rỗng. 403 là blocker quyền Backend cho ca export Giám sát, giữ thông báo từ chối và không dùng fallback.

- R20 F5 PM Risk Analytics sạch: DS2, 14 KPI, 6 phân đoạn, 35 GET ở cả hai bản, không lỗi hoặc timeout.
- R20 F5 Supervisor Reports giữ 403 export và 404 hình học rỗng ở cả hai bản. Current còn hủy GET `primary-project-manager` (`net::ERR_ABORTED`, correlation trong raw log), nên không dùng cặp này làm benchmark sạch. Đây là bằng chứng môi trường/Backend cần điều tra, không sửa bằng cách nới timeout hoặc fallback.

- R06-MEDIA-DELIVERY — Năm Range có giới hạn `bytes=454230016-458424319` đều nhận 206 và đủ 4 MiB qua WebSession PM. Từ chunk đầu tới hết đoạn mất 17,37–31,83 s tại đầu nhận của proxy Vite, với chênh lệch 2–6 ms tại trình duyệt. Backend/Storage cần đối chiếu thời điểm gửi chunk và thời gian đọc đối tượng theo năm `x-correlation-id`. Trace hiện đo chung mạng, Backend và Storage. [Số liệu và correlation](../artifacts/roadguard-ai-perf/range-delivery.jsonl)
