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
