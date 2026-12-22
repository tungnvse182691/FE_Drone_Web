# RoadGuard — Drone Module Final Acceptance Matrix (FE Web)

- **Ngày nghiệm thu:** 08/12/2026
- **Repository:** `khoa025ne/FE_Drone_Web`
- **Branch:** `integration/hoang-khoa-release`
- **Worktree:** `C:\Users\Admin\.codex\worktrees\roadguard-hoang-khoa-release\FE_Drone_Web`
- **Phạm vi:** Toàn bộ module **Đợt bay Drone** cho cả **PM (`PROJECT_MANAGER`)** và **Supervisor (`SUPERVISOR`)**.
- **Tài liệu phối hợp BE đi kèm:** `docs/ROADGUARD-BE-VALIDATION-GAPS.md`

---

## 1. Tổng hợp định lượng phạm vi kiểm toán

| Hạng mục | Số lượng | Ghi chú |
|---|---:|---|
| **Tổng số route** | **3** | `/pm/surveys`, `/pm/surveys/create`, `/sup/surveys` (cùng liên kết điều hướng sang `/pm/surveys/:taskId` thẩm định AI) |
| **Tổng số màn hình / sub-view** | **4** | Danh sách & Lịch khảo sát PM (`SurveyRequests`), Tạo đợt bay PM (`CreateSurvey`), Chi tiết Plan/Task (`SurveyRecordDetailModal`), Danh sách & Chi tiết read-only Supervisor (`/sup/surveys`) |
| **Tổng số form / luồng ghi & tra cứu** | **12** | CreateSurvey, ReviseRejectedAssignment, PostponePlan, ReschedulePlan, ReassignTask, CancelTask, SupplementTask, OccurrenceAssign, OccurrencePostpone, DatasetAssessment, BaselineLock & Lookup, ProcessingJobLookup & Retry, CompleteTask, CompletePlan (gom 12 nhóm form thao tác) |
| **Tổng số trường nhập liệu đã audit** | **35** | Gồm 34 trường đã inventory + trường `jobId` tra cứu xử lý thủ công vừa bổ sung UUID validation |
| **Tổng số thao tác nghiệp vụ** | **18** | Xem danh sách/lịch tuần/tháng/chưa lên lịch, lọc/tìm kiếm, tạo Plan+Task, chọn AccessPoint, sửa giao việc bị từ chối, hoãn, dời lịch, giao lại, hủy, bay bổ sung, giao/dời lượt định kỳ, xem Work Package, xem/phát video nguồn, kiểm GPS & polling, tạo đánh giá, khóa/tra cứu baseline, theo dõi AI & job, hoàn tất Task/Plan, recovery journal |
| **Tổng số API tích hợp** | **25** | Đối chiếu chuẩn hóa trực tiếp từ source tại Bảng 3 (`baseline-selections`, `members`, `files/{id}/content`, `files/{id}/preview`, `work-package`, `geometry-package`, …) |
| **Tổng số automated test case** | **433 toàn repo / 90 module Drone** | Toàn repository: `433 PASS / 0 FAIL / 0 SKIP`; Riêng module Drone/Survey (18 file test): `90 PASS / 0 FAIL / 0 SKIP` |
| **Số mục Acceptance Matrix PASS (phạm vi FE)** | **18 / 18** | 100% phạm vi trách nhiệm FE Web (Automated + Browser + Fixture) |
| **Số mục FAIL** | **0** | Không còn lỗi FE đã biết |
| **Số mục BLOCKED (ngoài phạm vi FE)** | **1** | Backend/Mobile E2E ghi dữ liệu thật chưa có quyền ghi trên môi trường staging/UAT (không tính vào PASS) |
| **Số mục NOT_APPLICABLE** | **1** | Chức năng tạo/sửa/xóa/đánh giá/baseline phía Supervisor — bị cấm theo RBAC (`SUPERVISOR` chỉ read-only) |

---

## 2. Acceptance Matrix chi tiết từng chức năng

| # | Tên chức năng | Màn hình | Vai trò | API | Validation | Trạng thái nghiệp vụ | UI/UX | Automated Test | Browser Test | Fixture Test | BE/Mobile E2E | Kết quả FE | Bằng chứng | Blocker |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Danh sách đợt bay, lọc & tìm kiếm | `SurveyRequests` | PM, SUP | `GET /projects/{id}/survey-plans`, `survey-tasks` | Filter/search an toàn, không lỗi empty/error | Loading, có dữ liệu, rỗng, lỗi API | Light/Dark, Be Vietnam Pro, 0 overflow 6 viewports | `droneSurveyAuditContract` | PASS (PM + SUP) | PASS | N/A (read-only) | **PASS** | `verify-drone-validation.mjs` | Không |
| 2 | Lịch tuần, lịch tháng & lượt chưa lên lịch | `SurveyCalendar` | PM, SUP | Dữ liệu từ `survey-plans`, `survey-tasks` | Phân loại `TIMED` / `UNSCHEDULED`, timezone `+07:00` | Có lịch, không có lịch, nhiều sự kiện | Nhãn dự án/tuyến/giờ rõ ràng, không trùng lặp | `surveyCalendarDates` | PASS (PM + SUP) | PASS | N/A | **PASS** | `verify-drone-validation.mjs` | Không |
| 3 | Chọn dự án, tuyến, dải, lý trình & bản đồ phạm vi | `CreateSurvey`, `FlightCorridorMap` | PM | `GET /projects`, `routes`, `segment-sets`, `GET /projects/{id}/members`, `GET /projects/{id}/geometry-package` | Scope thuộc bộ `PUBLISHED`, `endKm > startKm` theo giá trị gốc; hiển thị Km 2 chữ số thập phân | Có tim tuyến, chưa có tim tuyến, lỗi tải map (`mapLoadError`) | MapLibre satellite, legend không đè attribution, 0 overflow 6 viewports | `surveyAccessPoint`, `droneSurveyAuditContract` | PASS (Kênh Đông, Dark & Light) | PASS | BLOCKED (no write) | **PASS** | `after-map-dark.png`, `after-map-light.png` | Ghi BE E2E |
| 4 | Chọn & hiển thị Điểm tiếp cận (`AccessPoint`) | `FlightCorridorMap`, `CreateSurvey`, `SurveyDatasetPanel` | PM | `POST /projects/{id}/survey-tasks` (optional), `GET /survey-tasks/{id}/work-package` | Optional; finite WGS84 `lon ∈ [-180,180]`, `lat ∈ [-90,90]` (tọa độ hợp lệ `(0,0)` KHÔNG bị chặn; chỉ không fallback `(0,0)` khi thiếu), `source='MANUAL'`; hủy `Esc`; reset khi đổi phạm vi; khóa khi pending; map lỗi lồng nhau `accessPoint.point.*` | Chưa chọn, đang chọn, đã chọn, xóa, lỗi map, Work Package có/thiếu điểm | Marker tím riêng, tọa độ `font-mono tabular-nums`, nhãn tiếng Việt rõ | `surveyAccessPoint` (12 tests), `droneValidationHardening` | PASS (pick/clear/reset/WP) | PASS | BLOCKED (no write) | **PASS** | `after-map-dark.png`, `verify-access-point.mjs`, `verify-drone-acceptance-all-modals.mjs` | `DRONE-CONTRACT-001/003`, E2E Mobile |
| 5 | Tạo mới kế hoạch & giao nhiệm vụ (`plannedAt`, `dueAt`, bảo hành, định kỳ) | `CreateSurvey`, `CreateSurveyForm`, `surveyCreateCommands` | PM | `POST /projects/{id}/survey-plans`, `POST /projects/{id}/survey-tasks` | 4 lớp: lịch Gregorian thực (chặn `29/02` không nhuận, `31/04`, rollover), `+07:00` bất biến mọi TZ, `plannedAt > now`, `dueAt > now`, `dueAt > plannedAt`, cửa sổ bảo hành 1h, kiểm lại lúc submit & command guard | Hợp lệ, lỗi inline nhiều trường, 409 conflict, 422 schedule issue | Focus trường lỗi đầu tiên, giữ nguyên dữ liệu nhập, không chỉ disable nút | `droneValidationHardening`, `surveyWarrantyWindow`, `surveyOccurrenceReadback` | PASS (Dark & Light) | PASS | BLOCKED (no write) | **PASS** | `pm-empty-submit-errors-dark.png`, `pm-crossfield-due-error-light.png`, `pm-past-planned-blocked-dark.png` | `DRONE-VAL-001/002`, `DRONE-CONTRACT-002` |
| 6 | Journal, Idempotency-Key, Recovery & `reviseRejectedAssignment` | `CreateSurvey`, `surveyCreateCommands` | PM | `POST /survey-plans`, `POST /survey-tasks`, `GET` readback | Không chặn replay nguyên bản khi thời gian trôi qua; không đổi body cùng `Idempotency-Key`; tương thích journal cũ không có `accessPoint`; validate `pilotId`/`dueAt` khi sửa giao việc bị từ chối | Timeout, reload, partial Plan→Task, readback lỗi, task bị từ chối | Khóa form/picker khi pending, nút đối chiếu rõ ràng | `surveyAccessPoint`, `surveyOccurrenceReadback`, `droneValidationHardening` | PASS | PASS | BLOCKED (no write) | **PASS** | `surveyAccessPoint.test.mjs`, `droneValidationHardening.test.mjs` | Ghi BE E2E |
| 7 | Chi tiết Plan & Task, bản ghi liên quan | `SurveyRecordDetailModal` | PM, SUP | `GET /survey-plans/{id}`, `GET /survey-tasks/{id}` | Hiển thị đúng loại, mã nhiệm vụ ngắn + copy, liên kết chuỗi Plan ↔ Task gốc ↔ Task bổ sung | Loading, lỗi tải + thử lại, có dữ liệu | Không lộ UUID thô ở tiêu đề/nút, modal cuộn mượt | `droneSurveyAuditContract` | PASS | PASS | N/A | **PASS** | `verify-drone-acceptance-all-modals.mjs` | Không |
| 8 | Hoãn & Dời lịch kế hoạch | `SurveyRecordActions`, `surveyActions` | PM | `POST /survey-plans/{id}/postpone` | `plannedAt > now` (lệnh mới), Gregorian `+07:00`, `reason` trim ≤ 2.000, `If-Match`, giữ replay | `PLANNED`, `POSTPONED`, 409/412/422 | Inline error `aria-invalid`/`aria-describedby` | `droneValidationHardening` | PASS | PASS | BLOCKED (no write) | **PASS** | `droneValidationHardening.test.mjs` | `DRONE-VAL-001/003` |
| 9 | Giao lại & Hủy nhiệm vụ | `SurveyRecordActions`, `surveyActions` | PM | `POST /survey-tasks/{id}/reassign`, `cancel` | `operatorId` khác operator hiện tại, `dueAt > now` & `dueAt > task.plannedAt`, `reason` trim ≤ 2.000, không gửi `accessPoint`, `If-Match` | `ASSIGNED`, không còn operator khác | Báo cảnh báo rõ khi không có operator khác, focus lỗi | `droneValidationHardening`, `surveyAccessPoint` | PASS | PASS | BLOCKED (no write) | **PASS** | `droneValidationHardening.test.mjs` | `DRONE-VAL-002/003`, `DRONE-CONTRACT-001` |
| 10 | Kiểm tra GPS từng video & Yêu cầu bay bổ sung (chuỗi A→B→C) | `SurveyDatasetPanel`, `SurveyRecordActions`, `surveyActions` | PM | `GET /datasets/{id}`, `POST /survey-tasks/{id}/supplements` | Đủ 5 trạng thái GPS (`PENDING`, `PASSED`, `SUPPLEMENT_REQUIRED`, `SYSTEM_RETRY`, `SYSTEM_ERROR`) + chưa có bản ghi; nút bay bổ sung CHỈ hiện cho `SUPPLEMENT_REQUIRED` bản mới nhất; `scope` thuộc bản mới nhất, `dueAt > now`, map `422 survey_supplement_due_at_required` & `412` | Multi-video khác trạng thái, polling + dừng khi chạm giới hạn | Không nhầm `SYSTEM_ERROR` với `SUPPLEMENT_REQUIRED` | `surveyGpsSupplement`, `droneValidationHardening` | PASS (multi-video) | PASS | BLOCKED (no write) | **PASS** | `modal-record-actions-supplement-errors.png`, `verify-drone-acceptance-all-modals.mjs` | Ghi BE/Mobile E2E |
| 11 | Lịch định kỳ: Giao lượt & Dời lượt (`occurrences`) | `SurveyOccurrenceSchedule`, `surveyActions` | PM | `POST /projects/{id}/survey-tasks`, `POST /survey-plans/{id}/occurrences/{occId}/postpone` | `plannedAt > now` + cửa sổ bảo hành (`durationMs`), `dueAt > now` & `dueAt > plannedStartAt`, `reason` trim ≤ 2.000, kiểm version base64, giữ `heldSelection` replay | `SCHEDULED`, `PLANNED`, thiếu version | Lỗi inline từng trường, không disable im lặng | `droneValidationHardening`, `surveyOccurrenceReadback` | PASS | PASS | BLOCKED (no write) | **PASS** | `modal-occurrence-postpone-errors.png` | `DRONE-VAL-001/002` |
| 12 | Work Package nhiệm vụ | `SurveyDatasetPanel`, `surveyDatasetService` | PM | `GET /survey-tasks/{id}/work-package` | Kiểm `data.task.id === taskId`; kiểm tính hợp lệ `accessPoint`, hiển thị `Chưa được cung cấp` khi thiếu (không `0,0`) | Có điểm, thiếu điểm, tọa độ lỗi | Hiển thị gọn trong `rg-alert`, tọa độ `font-mono` | `surveyAccessPoint` | PASS | PASS | BLOCKED (no write) | **PASS** | `verify-drone-acceptance-all-modals.mjs` | Ghi BE E2E |
| 13 | Danh sách bản nộp & Video nguồn (xem/phát) | `SurveyDatasetPanel`, `SourceVideoPanel`, `SupSourceVideo` | PM, SUP | `GET /survey-tasks/{id}/datasets`, `GET /datasets/{id}`, `GET /files/{id}`, `GET /files/{id}/content`, `GET /files/{id}/preview`, `POST /files/{id}/preview/retry` | Kiểm `surveyTaskId`, `projectId`, base64 `ETag` (`verifiedVersionEtag`), pagination `nextCursor` | Nhiều phiên bản, rỗng, preview `READY/PENDING/PROCESSING/FAILED/ABSENT`, lỗi tải | Nhãn định dạng sạch (MP4/WebM/SRT), dọn ObjectURL | `sourceVideoPreview`, `droneSurveyAuditContract` | PASS | PASS | N/A | **PASS** | `verify-drone-acceptance-all-modals.mjs` | Không |
| 14 | Tạo đánh giá bộ dữ liệu (`Assessment`) | `SurveyDatasetPanel`, `surveyDatasetService` | PM | `POST /datasets/{id}/assessments`, `GET /datasets/{id}/assessments/{assessmentId}` | `fileId` bắt buộc, `fromMs >= 0` nguyên, `toMs > fromMs`, `reason` trim ≤ 2.000, `If-Match` + `Idempotency-Key` | Chưa có đánh giá, đã có đánh giá | Lỗi inline rõ dưới ô mili-giây và lý do | `droneSurveyAuditContract` | PASS | PASS | BLOCKED (no write) | **PASS** | `modal-dataset-gps-workpackage.png` | `DRONE-VAL-003` |
| 15 | Khóa & Tra cứu mốc tham chiếu (`Baseline`) | `SurveyDatasetPanel`, `surveyDatasetService` | PM | `GET /projects/{id}/baseline-selections`, `POST /projects/{id}/baseline-selections`, `GET /projects/{id}/baseline-selections/{selectionId}` | Chỉ cho chọn đoạn đủ 3 PASS + `pm-evidence-review.v1`, `baselineReason` trim ≤ 2.000, `baselineId` đúng định dạng UUID | Bản mới nhất vs bản cũ (cảnh báo rõ) | Pill điều kiện rõ ràng, không gửi GET khi UUID sai | `droneValidationHardening` | PASS | PASS | BLOCKED (no write) | **PASS** | `droneValidationHardening.test.mjs` | `DRONE-VAL-003` |
| 16 | Theo dõi chạy AI & Xử lý job (tra cứu + retry) | `AiRunTracker`, `SurveyDatasetPanel` | PM | `GET /projects/{id}/ai-videos`, `GET /processing-jobs/{id}`, `POST /processing-jobs/{id}/retry` | `jobId` kiểm đúng UUID trước khi GET; `jobReason` trim ≤ 1.000 (`RetryProcessingJobRequestDto.maxLength = 1000`) | `QUEUED`, `RUNNING`, `SUCCEEDED`, `FAILED`, stalled polling | Đã sửa token Dark Mode (`--text-muted`, `--danger`, `--accent`) và bỏ từ nội bộ `BE` | `droneSurveyAuditContract` | PASS | PASS | BLOCKED (no write) | **PASS** | `modal-dataset-gps-workpackage.png` | Ghi BE E2E |
| 17 | Hoàn tất Nhiệm vụ & Hoàn tất Kế hoạch | `SurveyCompleteCard`, `SurveyPlanCompleteCard`, `surveyActions` | PM | `POST /survey-tasks/{id}/complete`, `POST /survey-plans/{id}/complete` | Chọn rõ dataset có assessment hiện hành, không trùng `datasetId`, `reason` ≤ 2.000 (Task) / ≤ 1.000 (Plan DTO), `If-Match`, xử lý đủ 9 `reasonCode` khi 409 | `SUBMITTED` (Task), `IN_PROGRESS` / `COMPLETED` (Plan) | Lỗi inline, hiển thị audit `completion` bất biến sau đóng | `droneValidationHardening`, `droneSurveyAuditContract` | PASS | PASS | BLOCKED (no write) | **PASS** | `verify-drone-acceptance-all-modals.mjs` | Ghi BE E2E |
| 18 | Phân quyền Read-only phía Supervisor | `/sup/surveys`, `SurveyRecordDetailModal`, `SupSourceVideo` | SUP | Chỉ `GET` (`survey-plans`, `survey-tasks`, `datasets`, `files`) | Ẩn hoàn toàn nút tạo kế hoạch, hành động PM, đánh giá, baseline, hoàn tất | Danh sách, lịch, xem chi tiết & video nguồn | 0 overflow desktop & mobile, 0 mutation control | `droneSurveyAuditContract` | PASS (`supervisor-a`) | PASS | N/A | **PASS** | `verify-drone-validation.mjs` | Không |

---

## 3. Danh mục API module Drone đã kiểm toán (25 Endpoints — đối chiếu trực tiếp từ source)

| # | Method | Endpoint thực tế | Vai trò | Headers đặc thù | Xử lý lỗi / Readback / Recovery |
|---|---|---|---|---|---|
| 1 | `GET` | `/api/v1/projects/{projectId}/survey-plans` | PM, SUP | Cookie | Pagination, abort/authEpoch guard |
| 2 | `GET` | `/api/v1/projects/{projectId}/survey-tasks` | PM, SUP | Cookie | Pagination, abort/authEpoch guard |
| 3 | `GET` | `/api/v1/survey-plans/{planId}` | PM, SUP | Cookie | Đọc version/ETag, occurrences, completion |
| 4 | `GET` | `/api/v1/survey-tasks/{taskId}` | PM, SUP | Cookie | Đọc version/ETag, scope, supplementTaskId |
| 5 | `GET` | `/api/v1/projects/{projectId}/members` | PM | Cookie | Lọc `DRONE_OPERATOR` hiệu lực theo `asOf` server (UTC) và `validFrom..validTo` |
| 6 | `GET` | `/api/v1/projects/{projectId}/warranties` | PM | Cookie | Cửa sổ bảo hành `ACTIVE`/`PLANNED` |
| 7 | `GET` | `/api/v1/projects/{projectId}/geometry-package` | PM, SUP | Cookie | Đọc geometry/metadata tuyến & phân đoạn (`routeVersionId`, `segmentSetId`, ETag) |
| 8 | `POST` | `/api/v1/projects/{projectId}/survey-plans` | PM | CSRF, `Idempotency-Key` | Journal + readback + xử lý 409 active plan; tuyệt đối không gửi `accessPoint` |
| 9 | `POST` | `/api/v1/projects/{projectId}/survey-tasks` | PM | CSRF, `Idempotency-Key` | Gửi `accessPoint` (optional), journal + readback + recovery |
| 10 | `POST` | `/api/v1/survey-plans/{planId}/postpone` | PM | CSRF, `Idempotency-Key`, `If-Match` | Guard `plannedAt > now` (lệnh mới), giữ replay |
| 11 | `POST` | `/api/v1/survey-plans/{planId}/occurrences/{occurrenceId}/postpone` | PM | CSRF, `Idempotency-Key`, `If-Match` | Kiểm version base64, readback occurrence |
| 12 | `POST` | `/api/v1/survey-tasks/{taskId}/reassign` | PM | CSRF, `Idempotency-Key`, `If-Match` | Guard `dueAt > now` & `dueAt > plannedAt`, không gửi `accessPoint` |
| 13 | `POST` | `/api/v1/survey-tasks/{taskId}/cancel` | PM | CSRF, `Idempotency-Key`, `If-Match` | Guard `reason` trim |
| 14 | `POST` | `/api/v1/survey-tasks/{taskId}/supplements` | PM | CSRF, `Idempotency-Key`, `If-Match` | Journal recovery, kiểm `201 + Location`, map `422 survey_supplement_due_at_required` & `412`, không gửi `accessPoint` |
| 15 | `GET` | `/api/v1/survey-tasks/{taskId}/work-package` | PM | Cookie | Kiểm `task.id === taskId`, hiển thị `accessPoint` hoặc `Chưa được cung cấp` |
| 16 | `GET` | `/api/v1/survey-tasks/{taskId}/datasets` | PM, SUP | Cookie | Kiểm `surveyTaskId`, pagination `nextCursor` |
| 17 | `GET` | `/api/v1/datasets/{datasetId}` | PM, SUP | Cookie | Kiểm `verifiedVersionEtag`, GPS 5 trạng thái |
| 18 | `GET` | `/api/v1/datasets/{datasetId}/coverage` | PM | Cookie | Đọc độ phủ & `assessmentId` hiện hành |
| 19 | `GET` / `POST` | `/api/v1/datasets/{datasetId}/assessments` & `/{assessmentId}` | PM | CSRF, `Idempotency-Key`, `If-Match` | Kiểm `fromMs`/`toMs`, `fileId`, `reason` |
| 20 | `GET` / `POST` | `/api/v1/projects/{projectId}/baseline-selections` & `/{selectionId}` | PM | CSRF, `Idempotency-Key` | Kiểm 3 PASS + UUID lookup |
| 21 | `GET` | `/api/v1/files/{fileId}` & `/api/v1/files/{fileId}/content` | PM, SUP | Cookie | Metadata + tải nội dung video nguồn (blob) |
| 22 | `GET` / `POST` | `/api/v1/files/{fileId}/preview` & `/api/v1/files/{fileId}/preview/retry` | PM, SUP | Cookie, CSRF | Xem trước video (Range stream) & retry chuyển mã |
| 23 | `GET` | `/api/v1/projects/{projectId}/ai-videos` | PM | Cookie | Theo dõi các lượt AI gắn với dataset |
| 24 | `GET` / `POST` | `/api/v1/projects/{projectId}/processing-jobs`, `/processing-jobs/{id}`, `/processing-jobs/{id}/retry` | PM | CSRF, `Idempotency-Key` | UUID lookup, `reason ≤ 1000`, GPS recheck trigger |
| 25 | `POST` | `/api/v1/survey-tasks/{taskId}/complete` & `/survey-plans/{planId}/complete` | PM | CSRF, `Idempotency-Key`, `If-Match` | Readback xác nhận `COMPLETED`, map 9 `reasonCode` 409 |

---

## 4. Dẫn chiếu Test Case cụ thể theo từng hành vi trọng yếu (90 test Drone / 433 toàn repo)

- **Submit hợp lệ & đúng payload (`Plan` không có `accessPoint`, `Task` có/bỏ qua `accessPoint`):**
  - `tests/surveyAccessPoint.test.mjs`: `surveyCreateCommands sends accessPoint ONLY in POST /survey-tasks and NEVER in POST /survey-plans`, `surveyCreateCommands omits accessPoint cleanly when PM does not select one (optional)`.
- **Ánh xạ lỗi server (`ProblemDetails.errors` lồng nhau, 422 schedule/deadline):**
  - `tests/droneValidationHardening.test.mjs`: `extractServerFieldErrors maps nested ProblemDetails.errors including accessPoint.point.latitude`.
  - `tests/surveyWarrantyWindow.test.mjs`: `the warranty last day is inclusive in Vietnam and outside-warranty API errors map to the schedule input`, `assignment deadlines send Vietnam offset without changing the instant and report backend reference`.
- **`AccessPoint` readback mismatch / missing & không fallback `(0, 0)`:**
  - `tests/surveyAccessPoint.test.mjs`: `formatAccessPointDisplay never fabricates (0, 0) when missing and formats valid points`, `accessPointsMatch detects exact match, missing readback, and coordinate mismatch`.
- **Journal, Recovery, Replay & `reviseRejectedAssignment`:**
  - `tests/surveyAccessPoint.test.mjs`: `surveyCreateCommands preserves accessPoint and Idempotency-Key across task timeout and reload retry`, `surveyCreateCommands stays backward compatible with old journals without accessPoint`, `reviseRejectedAssignment preserves accessPoint when changing operator/dueAt`.
  - `tests/droneValidationHardening.test.mjs`: `command-layer guards block past plannedAt, dueAt <= plannedAt, and >1000-char completePlan reason while preserving replay`.
  - `tests/surveyOccurrenceReadback.test.mjs`: 2 test xác nhận occurrence readback & đối chiếu summary.
- **Chuỗi bay bổ sung `A → B → C`, GPS 5 trạng thái & polling:**
  - `tests/surveyGpsSupplement.test.mjs`, `tests/surveyGpsPolling.test.mjs`, `tests/surveyActionAvailability.test.mjs`.

---

## 5. Kết luận nghiệm thu & Blocker ngoài phạm vi FE

- **Phạm vi FE Web:** Đạt **100% nghiệm thu (18/18 chức năng PASS, 0 FAIL)** với đủ bằng chứng Automated (`433/433` toàn repo; `90/90` riêng module Drone), Production Build, `git diff --check`, và Playwright Browser + Fixture Verification trên cả PM và Supervisor, Dark & Light Mode, 6 viewport.
- **Blocker ngoài phạm vi FE (chưa tuyên bố toàn hệ thống E2E 100%):**
  1. **Backend/Mobile E2E ghi dữ liệu thật (`BLOCKED`):** Chưa có quyền ghi dữ liệu lên môi trường staging/UAT để chạy xuyên suốt PM tạo Task có `AccessPoint` → Mobile Operator nhận Work Package → nộp video có/thiếu GPS → PM bay bổ sung → hoàn tất.
  2. **Các điểm cần BE xác nhận:** Đã tổng hợp đầy đủ tại `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (`DRONE-VAL-001`..`003` ở trạng thái `NEEDS_BE_VERIFICATION`; `DRONE-CONTRACT-001`..`003` ở trạng thái `CONTRACT_UNVERIFIED`).
