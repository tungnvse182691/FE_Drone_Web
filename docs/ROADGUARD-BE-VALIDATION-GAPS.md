# RoadGuard — Danh sách validation cần Backend rà soát

- **Ngày tổng hợp:** 09/12/2026
- **Module hiện có:** Đợt bay Drone (PM / Supervisor); Hộp thư tiếp nhận lỗi (PM / Supervisor), Đo đạc hiện trường (PM / Supervisor), Xử lý nhanh và Gói sửa chữa (PM / Supervisor)
- **Nguồn đối chiếu:** Báo cáo nghiệm thu FE Drone (`4c1f3ef5`), Hộp thư tiếp nhận lỗi và Đo đạc hiện trường (`integration/hoang-khoa-release`), [Xử lý nhanh](FAST-TRACK-ACCEPTANCE.md) và [Gói sửa chữa](REPAIR-PACKAGES-ACCEPTANCE.md).

---

## 1. Nguyên tắc sử dụng & Trạng thái xác minh

- Ưu tiên tích hợp đầy đủ validation, điều kiện và lỗi hiện có của Backend vào Frontend trước.
- Mỗi đề xuất ngoài contract được ghi riêng để BE xác nhận và bổ sung. Không tự coi đề xuất là quy định BE.
- FE kiểm tra tính toàn vẹn dữ liệu đầu vào (`INPUT_VALIDATION`) và tính hợp lý cơ bản (`LOGICAL_VALIDATION`). Các hard rule nghiệp vụ bổ sung cần thống nhất; không áp dụng giới hạn tùy ý.
- **Không kết luận BE thiếu validation chỉ vì OpenAPI chưa khai báo.** Chỉ đánh dấu `BE_MISSING_CONFIRMED` khi đã đối chiếu validator/service BE hiện hành hoặc thử nghiệm API được phép.
- File này là **danh sách tích lũy duy nhất cho toàn dự án** theo từng module, không thay thế `docs/contracts/openapi.json`. Khi audit module mới, chỉ bổ sung tiếp — không xóa, không ghi đè và không tạo trùng các mục của module trước.

### Quy ước trạng thái xác minh
- `BE_MISSING_CONFIRMED`: Đã xác minh trực tiếp trên BE (source validator/service hoặc API test được phép) là BE thực sự thiếu validation.
- `NEEDS_BE_VERIFICATION`: Chưa đủ bằng chứng xác nhận từ BE; ứng viên cần BE kiểm tra.
- `CONTRACT_UNVERIFIED`: Quy định nghiệp vụ hoặc contract giữa BE/FE/Mobile chưa rõ.
- `BE_FIXED`: BE đã bổ sung validation và công bố mã lỗi / hành vi chính thức.
- `FE_ALIGNED`: FE đã đồng bộ hoàn toàn theo bản BE mới.

---

## 2. Module Đợt bay Drone — Ứng viên `BE_VALIDATION_GAP`

### `DRONE-VAL-001`
- **Module:** Đợt bay Drone (PM / Supervisor)
- **Màn hình và trường dữ liệu:** Tạo đợt bay (`CreateSurvey` — `plannedAt`), Dời lượt kế hoạch (`SurveyRecordActions` — `plannedAt`), Dời lượt định kỳ (`SurveyOccurrenceSchedule` — `plannedAt`)
- **Endpoint:** `POST /api/v1/projects/{projectId}/survey-plans`; `POST /api/v1/survey-plans/{planId}/postpone`; `POST /api/v1/survey-plans/{planId}/occurrences/{occurrenceId}/postpone`
- **Validation hiện tại của BE:** OpenAPI khai báo `plannedAt` kiểu `date-time`; các mã lỗi đã thấy gồm `survey_time_range_invalid`, `survey_outside_warranty`. Chưa xác minh trực tiếp trong source BE có chặn `plannedAt <= now` hay không.
- **Validation còn thiếu hoặc cần xác minh:** Quy tắc tạo lịch mới và dời lịch sang thời điểm quá khứ hoặc bằng thời điểm hiện tại (`<= now`).
- **Trường hợp dữ liệu không hợp lý:** PM nhập thời gian dự kiến bay `2025-01-01T08:00` hoặc dời lịch sang thời điểm đã trôi qua theo giờ Việt Nam (`UTC+07:00`).
- **FE đang xử lý như thế nào:** Đã chặn cứng ở UI, submit handler và command guard (`surveyCreateCommands.ts`, `surveyActions.ts`) đối với lệnh mới; **không** chặn replay nguyên bản của journal/command đã gửi với cùng `Idempotency-Key`.
- **Đề xuất BE bổ sung:** Xác nhận quy tắc tạo/dời lịch tương lai (và ngoại lệ hồi tố nếu có), bổ sung kiểm tra server-side nếu thiếu, công bố mã lỗi/field chính thức và đảm bảo không chặn replay idempotency.
- **Test case:**
  1. Gửi `plannedAt = now - 1 phút` → kỳ vọng reject 422 kèm `field: "plannedAt"`.
  2. Gửi `plannedAt = now` → kỳ vọng reject 422.
  3. Replay nguyên bản request đã gửi trước đó với cùng `Idempotency-Key` sau khi thời gian đã trôi qua → kỳ vọng giữ nguyên hành vi idempotency.
- **Trạng thái xác minh:** `NEEDS_BE_VERIFICATION`

---

### `DRONE-VAL-002`
- **Module:** Đợt bay Drone (PM / Supervisor)
- **Màn hình và trường dữ liệu:** Tạo đợt bay (`CreateSurvey` — `dueAt`, `plannedAt`), Giao lại nhiệm vụ & Bay bổ sung (`SurveyRecordActions` — `dueAt`), Giao lượt định kỳ (`SurveyOccurrenceSchedule` — `dueAt`, `plannedStartAt`)
- **Endpoint:** `POST /api/v1/projects/{projectId}/survey-tasks`; `POST /api/v1/survey-tasks/{taskId}/reassign`; `POST /api/v1/survey-tasks/{taskId}/supplements`
- **Validation hiện tại của BE:** Đã ghi nhận `due_at_must_be_future` và `survey_time_range_invalid` / `survey_supplement_due_at_required` trong hệ thống; chưa xác minh trực tiếp toàn bộ endpoint Drone có kiểm tra quan hệ `dueAt <= plannedAt` (bao gồm bằng nhau) hay chưa.
- **Validation còn thiếu hoặc cần xác minh:** Quan hệ thời gian giữa `dueAt` và `plannedAt` / `plannedStartAt`, đặc biệt trường hợp `dueAt < plannedAt`, `dueAt === plannedAt`, và mốc so sánh của nhiệm vụ bay bổ sung.
- **Trường hợp dữ liệu không hợp lý:** `plannedAt = 2026-12-20T10:00+07:00` nhưng `dueAt = 2026-12-19T08:00+07:00` (trước giờ bay) hoặc `dueAt = 2026-12-20T10:00+07:00` (trùng chính xác phút bắt đầu bay).
- **FE đang xử lý như thế nào:** Đã chặn cứng `dueAt <= now` và `dueAt <= plannedAt` ở UI + command guard, tự re-validate ngay khi `plannedAt` hoặc `dueAt` thay đổi, không tự bịa thời lượng bay tối thiểu (`plannedAt + 1 phút` vẫn hợp lệ).
- **Đề xuất BE bổ sung:** Xác nhận quan hệ thời gian cho từng endpoint (`createTask`, `reassign`, `supplements`, `occurrence assign`), bổ sung kiểm tra server-side nếu thiếu và công bố `code`/`field` lỗi chính thức.
- **Test case:**
  1. `dueAt < plannedAt` (cùng ngày khác giờ và khác ngày) → reject 422 tại `field: "dueAt"`.
  2. `dueAt === plannedAt` → xác nhận BE reject hay allow.
  3. `dueAt > plannedAt` và trong cửa sổ bảo hành (`+07:00`) → accept.
- **Trạng thái xác minh:** `NEEDS_BE_VERIFICATION`

---

### `DRONE-VAL-003`
- **Module:** Đợt bay Drone (PM / Supervisor)
- **Màn hình và trường dữ liệu:** Lý do thao tác (`reason`) tại `SurveyRecordActions`, `SurveyOccurrenceSchedule`, `SurveyCompleteCard`, `SurveyDatasetPanel` (assessment & baseline)
- **Endpoint:** `POST /api/v1/survey-plans/{planId}/postpone`, `POST /api/v1/survey-tasks/{taskId}/cancel`, `POST /api/v1/survey-tasks/{taskId}/reassign`, `POST /api/v1/survey-tasks/{taskId}/supplements`, `POST /api/v1/survey-tasks/{taskId}/complete`, `POST /api/v1/datasets/{datasetId}/assessments`, `POST /api/v1/projects/{projectId}/baseline-selections`
- **Validation hiện tại của BE:** OpenAPI khai báo `minLength: 1` nhưng không khai báo `maxLength` cho các DTO này (trong khi `CompleteSurveyPlanRequestDto.reason` và `RetryProcessingJobRequestDto.reason` khai báo `maxLength: 1000`).
- **Validation còn thiếu hoặc cần xác minh:** Giới hạn độ dài tối đa thực tế của từng DTO `reason` phía BE và việc đồng bộ lên OpenAPI.
- **Trường hợp dữ liệu không hợp lý:** Người dùng dán chuỗi cực dài (> 2.000 hoặc > 10.000 ký tự) hoặc chỉ gồm khoảng trắng.
- **FE đang xử lý như thế nào:** Trim khoảng trắng bắt buộc trên toàn bộ form; giữ `maxLength: 1000` đúng contract cho `CompletePlan` và `RetryJob`; giữ trần UI phòng vệ `2.000` ký tự cho các form còn lại (không coi `2.000` là contract BE).
- **Đề xuất BE bổ sung:** Xác nhận giới hạn độ dài thực tế của từng DTO `reason`, cập nhật `docs/contracts/openapi.json` để FE đồng bộ chính xác.
- **Test case:**
  1. `reason = "   "` (chỉ khoảng trắng) → reject 400/422.
  2. `reason` vượt `maxLength` của DTO → reject 400/422 với `errors.reason`.
- **Trạng thái xác minh:** `NEEDS_BE_VERIFICATION`

### Ghi chú kiểm tra độ phủ BE cho module Drone
- Kiểm tra `dueAt` phải ở tương lai cho từng endpoint khảo sát; không suy rộng mã lỗi của module khác sang Drone.
- Đối chiếu cả dữ liệu ngày giờ không tồn tại (`2025-02-29`, `2026-04-31`), giá trị thiếu/sai kiểu, tọa độ không hữu hạn hoặc ngoài miền, `scope` và `operatorId` sai quan hệ. Chỉ thêm mục `BE_MISSING_CONFIRMED` khi có bằng chứng trực tiếp từ BE.
- Kiểm tra các biên thời gian theo timezone Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+07:00`), thời điểm nhận request và replay idempotency. Không dùng giới hạn thời gian của lệnh mới để chặn replay nguyên bản.
- **Ghi nhận FE follow-up riêng cho module Drone (KHÔNG sửa trong task Inbox):** Quy tắc hiển thị lý trình Km mới yêu cầu **cắt lấy đúng 2 chữ số sau dấu thập phân, không làm tròn** (ví dụ `1.27999` → `1.27`). Hàm `formatKm2` trong `src/utils/accessPoint.ts` (đang dùng ở `FlightCorridorMap.tsx`) hiện dùng `toFixed(2)` (có làm tròn) — ghi nhận để cập nhật sang cắt không làm tròn ở lượt bảo trì module Drone tiếp theo khi được yêu cầu.

---

## 3. Module Đợt bay Drone — `CONTRACT_UNVERIFIED` (Cần xác nhận nghiệp vụ / contract)

### `DRONE-CONTRACT-001` — AccessPoint trong các luồng phụ & `GET Task`
- **Module:** Đợt bay Drone
- **Màn hình và trường dữ liệu:** Chi tiết nhiệm vụ, Giao lại (`reassign`), Bay bổ sung (`supplements`), Lượt định kỳ (`occurrences`) — `accessPoint`
- **Endpoint:** `GET /api/v1/survey-tasks/{taskId}`, `POST /api/v1/survey-tasks/{taskId}/reassign`, `POST /api/v1/survey-tasks/{taskId}/supplements`, `POST /api/v1/survey-plans/{planId}/occurrences/{occurrenceId}/postpone`
- **Validation hiện tại của BE:** `CreateSurveyTaskV2RequestDto` và `SurveyTaskWorkPackage` có khai báo `accessPoint?: PositionDto`; các DTO/endpoint còn lại không khai báo.
- **Validation còn thiếu hoặc cần xác minh:** Cơ chế kế thừa `accessPoint` khi giao lại / tạo nhiệm vụ bổ sung / sinh occurrence tiếp theo; có cho phép sửa hay không; API nào trả điểm về cho Web.
- **Trường hợp dữ liệu không hợp lý:** Operator Mobile mở nhiệm vụ bổ sung hoặc nhiệm vụ sau khi reassign nhưng không rõ điểm tiếp cận có được kế thừa hay không.
- **FE đang xử lý như thế nào:** Chỉ gửi `accessPoint` trong `POST /survey-tasks` (tùy chọn) và đọc hiển thị từ `GET /survey-tasks/{taskId}/work-package`; tuyệt đối không gửi field ngoài contract vào `reassign` hoặc `supplements`.
- **Đề xuất BE bổ sung:** Xác nhận cơ chế kế thừa/chỉnh sửa `accessPoint` và cập nhật OpenAPI nếu bổ sung field.
- **Test case:** Tạo Task có `accessPoint` → thực hiện `reassign` / `supplements` → kiểm tra `GET /work-package` của task sau thao tác.
- **Trạng thái xác minh:** `CONTRACT_UNVERIFIED`

---

### `DRONE-CONTRACT-002` — Cửa sổ khảo sát 1 giờ trong validation bảo hành
- **Module:** Đợt bay Drone
- **Màn hình và trường dữ liệu:** Tạo đợt bay (`CreateSurvey` — `plannedAt`), Dời lượt định kỳ (`SurveyOccurrenceSchedule` — `plannedAt`)
- **Endpoint:** `POST /api/v1/projects/{projectId}/survey-plans`; `POST /survey-plans/{planId}/postpone`
- **Validation hiện tại của BE:** Đang được tham chiếu qua test FE `surveyWarrantyWindow.test.mjs` (`23:00+07:00` hợp lệ, `23:01+07:00` ngoài bảo hành), chưa có xác nhận độc lập từ source BE hiện hành.
- **Validation còn thiếu hoặc cần xác minh:** Thời lượng chuẩn (1 giờ hay giá trị khác) và cách tính tại ranh giới đầu/cuối ngày bảo hành theo `+07:00`, phân biệt rõ với quy tắc `dueAt`.
- **Trường hợp dữ liệu không hợp lý:** Đặt `plannedAt = 23:01` ngày cuối bảo hành khiến lượt bay vượt qua `24:00+07:00`.
- **FE đang xử lý như thế nào:** Giữ nguyên quy tắc `3_600_000 ms` theo test hiện có trong repo cho `plannedAt` và `0 ms` cho `dueAt`.
- **Đề xuất BE bổ sung:** Xác nhận thời lượng chính thức và quy tắc biên bảo hành từ BE.
- **Test case:** `plannedAt = <warrantyEnd>T23:00+07:00` vs `<warrantyEnd>T23:01+07:00`; `dueAt = <warrantyEnd>T23:59+07:00` vs `<warrantyEnd+1d>T00:00+07:00`.
- **Trạng thái xác minh:** `CONTRACT_UNVERIFIED`

---

### `DRONE-CONTRACT-003` — Tính bắt buộc của `AccessPoint` theo loại nhiệm vụ
- **Module:** Đợt bay Drone
- **Màn hình và trường dữ liệu:** Tạo đợt bay (`CreateSurvey` / `FlightCorridorMap` — `accessPoint`)
- **Endpoint:** `POST /api/v1/projects/{projectId}/survey-tasks`
- **Validation hiện tại của BE:** OpenAPI khai báo `accessPoint` là optional.
- **Validation còn thiếu hoặc cần xác minh:** Có loại nhiệm vụ nào (`BASELINE`, `PERIODIC`, `AD_HOC`) hoặc điều kiện nào bắt buộc phải có `accessPoint` hay không.
- **Trường hợp dữ liệu không hợp lý:** Tạo nhiệm vụ bỏ trống `accessPoint` nếu một luồng nghiệp vụ đặc thù yêu cầu bắt buộc.
- **FE đang xử lý như thế nào:** Giữ `accessPoint` là tùy chọn theo đúng OpenAPI; khi không chọn thì bỏ hẳn trường khỏi payload.
- **Đề xuất BE bổ sung:** Xác nhận nếu có điều kiện bắt buộc thì công bố quy tắc và mã lỗi để FE đồng bộ.
- **Test case:** Tạo Task `BASELINE`, `PERIODIC`, `AD_HOC` không có `accessPoint` → xác nhận BE trả `201` hay `422`.
- **Trạng thái xác minh:** `CONTRACT_UNVERIFIED`

---

## 4. Kết quả kiểm chứng hiện tại & giới hạn bằng chứng
- **Automated tests FE:** Toàn repository `433 / 433 PASS` (`0` fail, `0` skipped); riêng module Drone/Survey (18 file test) `90 / 90 PASS`, `tsc -b` PASS, `npm run build` PASS, `git diff --check` PASS.
- **Browser verification:** Đã kiểm chứng trực tiếp trên Chromium cho `CreateSurvey`, `/sup/surveys` (Supervisor read-only) và toàn bộ modal bằng fixture (`SurveyDatasetPanel`, `SurveyRecordActions`, `SurveyOccurrenceSchedule`, `SurveyCompleteCard`, `SurveyPlanCompleteCard`) với `0` write mutation.
- **Giới hạn:** Chưa chạy Backend/Mobile E2E ghi dữ liệu thật và chưa đối chiếu trực tiếp source code Backend. Các mục trên là ứng viên/đề xuất phối hợp, không phải kết luận BE đã thiếu validation.
- Khi BE phản hồi, cập nhật trạng thái từng mục sang `BE_MISSING_CONFIRMED`, `BE_FIXED`, hoặc `FE_ALIGNED` (kèm commit BE, nguồn căn cứ và ngày xác nhận).

---

---

## 5. Module Hộp thư tiếp nhận lỗi — Ứng viên `BE_VALIDATION_GAP` & `CONTRACT_UNVERIFIED`

### `INBOX-VAL-001`
- **Module:** Hộp thư tiếp nhận lỗi (PM / Supervisor)
- **Màn hình và trường dữ liệu:** `TriageProjectModal`, `LinkReportsModal`, `DrawerReportDetails` (`report-splits`), `NoDefectModal`, `PublishModal`, `RequestSurveyModal`, `ReportRoutingPanel` (`routing-decisions`), `FieldObservationDetail` (`field-observation decisions`) — trường `reason` / `summary` / `scopeReason` / `conflictResolution` / `locationReason` / `responsibilityReason`
- **Endpoint:** `POST /api/v1/cases/{caseId}/triage`, `POST /api/v1/cases/{caseId}/report-links`, `POST /api/v1/cases/{caseId}/report-splits`, `POST /api/v1/cases/{caseId}/conclusions`, `POST /api/v1/cases/{caseId}/publications`, `POST /api/v1/cases/{caseId}/routing-decisions`, `POST /api/v1/projects/{projectId}/field-observations/{observationId}/decisions`
- **Validation hiện tại của BE:** OpenAPI khai báo `reason`/`summary` kiểu `string` nhưng không khai báo `maxLength` nhất quán trên tất cả DTO (kể cả `report-splits` và `field-observations`).
- **Validation còn thiếu hoặc cần xác minh:** Giới hạn độ dài tối đa thực tế của từng trường `reason`/`summary` phía BE và việc từ chối chuỗi chỉ gồm khoảng trắng.
- **Trường hợp dữ liệu không hợp lý:** Người dùng gửi chuỗi toàn khoảng trắng hoặc dán văn bản vượt ngưỡng lưu trữ.
- **FE đang xử lý như thế nào:** Trim khoảng trắng bắt buộc, áp dụng trần phòng vệ UI (`1.000` ký tự cho Case modals; `2.000` ký tự cho `ReportRoutingPanel` và `FieldObservationDetail`) — **lưu ý đây là trần phòng vệ phía FE, KHÔNG coi là contract BE chính thức**, hiển thị lỗi inline tiếng Việt và chặn POST.
- **Đề xuất BE bổ sung:** Xác nhận giới hạn độ dài từng DTO (kể cả `report-splits` và `field-observation decisions`) và đồng bộ vào `docs/contracts/openapi.json`.
- **Test case:** Gửi `reason = "   "` và `reason` dài vượt ngưỡng → kỳ vọng 400/422 kèm `errors.reason`.
- **Trạng thái xác minh:** `NEEDS_BE_VERIFICATION`

### `INBOX-VAL-002`
- **Module:** Hộp thư tiếp nhận lỗi — Lỗi phát sinh hiện trường (PM)
- **Màn hình và trường dữ liệu:** `FieldObservationDetail` — `decision = KEEP_NEW` khi chưa có ảnh hiện trạng trước sửa chữa đã xác minh
- **Endpoint:** `POST /api/v1/projects/{projectId}/field-observations/{observationId}/decisions`
- **Validation hiện tại của BE:** Tài liệu handoff **đã xác nhận BE triển khai validation** kiểm tra ảnh BEFORE đã VERIFIED và trả `409 field_observation_before_photo_required` khi `KEEP_NEW` chưa đạt điều kiện. Tuy nhiên, `docs/contracts/openapi.json` hiện chưa khai báo schema cho `field-observations` và `FieldObservationEvidenceDto` hiện chỉ có `fileId`, `checksumSha256`, `longitude`, `latitude`, `capturedAt` (chưa có trường trạng thái xác minh ảnh hay loại ảnh).
- **Validation còn thiếu hoặc cần xác minh:** BE **không thiếu** validation này; phần cần phối hợp là bổ sung schema `field-observations` vào OpenAPI và công bố rõ liệu DTO chi tiết có trả trạng thái xác minh/loại ảnh để FE kiểm tra trước hay không.
- **Trường hợp dữ liệu không hợp lý:** PM chọn `KEEP_NEW` khi hồ sơ không có ảnh (`evidence = []`) hoặc có ảnh nhưng chưa ở trạng thái VERIFIED / sai loại.
- **FE đang xử lý như thế nào:** Chỉ chặn trước ở client khi server trả mảng rỗng tường minh (`Array.isArray(detail.evidence) && detail.evidence.length === 0`); không tự suy diễn khi trường `evidence` bị bỏ qua (`undefined`) và không tự tạo cờ `isVerified`. Khi BE trả `409 field_observation_before_photo_required`, FE hiển thị lỗi inline ngay khu vực quyết định, giữ nguyên lý do đã nhập và hướng dẫn chọn `"Yêu cầu đội hiện trường bổ sung hồ sơ"`.
- **Đề xuất BE bổ sung:** Đồng bộ schema `field-observations` và `FieldObservationEvidenceDto` vào `docs/contracts/openapi.json` (xác nhận có trả trạng thái xác minh ảnh ở `GET detail` hay để BE kiểm cuối khi `POST /decisions`).
- **Test case:** `decision = KEEP_NEW` với `evidence = []` → FE chặn trước; `decision = KEEP_NEW` với ảnh chưa VERIFIED → BE trả `409 field_observation_before_photo_required` và FE map lỗi inline; sau khi Crew nộp ảnh mới → đọc lại detail và cho phép quyết định.
- **Trạng thái xác minh:** `CONTRACT_UNVERIFIED` (Validation BE đã xác nhận có trong tài liệu handoff; chờ đồng bộ schema OpenAPI & trường trạng thái ảnh)

### `INBOX-CONTRACT-001` — Kết luận `OUT_OF_SCOPE`, Mở lại kết luận, và Chuyển cơ quan khác
- **Module:** Hộp thư tiếp nhận lỗi (PM / Supervisor)
- **Màn hình và trường dữ liệu:** `ReviewDetailPage` / `useAIReviewActions` — các nhánh `OUT_OF_SCOPE`, mở lại kết luận Case đã đóng, chuyển cơ quan khác
- **Endpoint:** `POST /api/v1/cases/{caseId}/conclusions` (chưa có endpoint mở lại hoặc chuyển cơ quan trong OpenAPI)
- **Validation hiện tại của BE:** OpenAPI chưa khai báo outcome `OUT_OF_SCOPE` hay command mở lại kết luận Case.
- **Validation còn thiếu hoặc cần xác minh:** Xác nhận BE có hỗ trợ outcome `OUT_OF_SCOPE` / mở lại kết luận hay chỉ mở lại tự động khi người dân nộp bổ sung.
- **Trường hợp dữ liệu không hợp lý:** Nếu FE tự ép `OUT_OF_SCOPE` thành `NO_DEFECT` sẽ sai lệch bản chất nghiệp vụ.
- **FE đang xử lý như thế nào:** Không gửi request giả, không thay thế bằng `NO_DEFECT`, thông báo trung thực chưa có contract hỗ trợ.
- **Đề xuất BE bổ sung:** Xác nhận phạm vi nghiệp vụ chính thức cho `OUT_OF_SCOPE` và mở lại kết luận.
- **Test case:** Đối chiếu enum outcome hợp lệ của `POST /api/v1/cases/{caseId}/conclusions`.
- **Trạng thái xác minh:** `CONTRACT_UNVERIFIED`

### `INBOX-CONTRACT-002` — Contract đối chiếu phản ánh lân cận

- **Module** Hộp thư tiếp nhận lỗi, đối chiếu ảnh hồ sơ đã phân dự án (PM).
- **Endpoint** `GET /api/v1/projects/{projectId}/reports/{reportId}/possible-matches`.
- **Bằng chứng phía FE** `reportMatchingService.possibleMatches` đã tồn tại. `SpatialMergeModal` dùng service này. Fixture Chromium đã kiểm tra scope theo ảnh, việc mở modal chỉ đọc và việc Supervisor không gọi GET này.
- **Đọc Backend thật ngày 09/12/2026** PM Kênh Đông chọn ảnh thuộc phản ánh rồi mở đối chiếu. API trả HTTP 200, hai kết quả, correlation ID `70287f54-c8d9-4edd-8792-7a09bad5d219`. Trạng thái lượt đọc là `LIVE_READ_VERIFIED`. Fixture xác minh riêng trường hợp trả rỗng, 404, 503 và thử lại.
- **Contract cần xác minh** Hai snapshot `docs/contracts/openapi.json` và `docs/contracts/FE-API-CATALOG.json` chưa có endpoint. Swagger tại môi trường kiểm thử trả HTTP 404. Cần xác nhận quyền PM theo dự án, tham số ảnh, `nextCursor`, trường `source` và mã lỗi khi ảnh nằm ngoài phản ánh.
- **Ca phối hợp** Đọc với ảnh thuộc đúng phản ánh rồi thử ảnh thuộc phản ánh khác. Đối chiếu mã lỗi, scope và phân trang theo contract Backend công bố.
- **Trạng thái** `CONTRACT_UNVERIFIED`.

---

## 6. Mẫu bổ sung cho các module tiếp theo (Giữ nguyên các mục cũ)

```markdown
### `<MODULE>-VAL-<NNN>`
- **Module:**
- **Màn hình và trường dữ liệu:**
- **Endpoint:**
- **Validation hiện tại của BE:**
- **Validation còn thiếu hoặc cần xác minh:**
- **Trường hợp dữ liệu không hợp lý:**
- **FE đang xử lý như thế nào:**
- **Đề xuất BE bổ sung:**
- **Test case:**
- **Trạng thái xác minh:** `NEEDS_BE_VERIFICATION` | `BE_MISSING_CONFIRMED` | `CONTRACT_UNVERIFIED` | `BE_FIXED` | `FE_ALIGNED`
```

## 7. Module Đo đạc hiện trường

### FIELD-CONTRACT-001 — Phạm vi hồ sơ khai báo muộn

- Trạng thái **CONTRACT_UNVERIFIED**.
- Web đọc GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/tasks/{taskId}/late-claims khi nhiệm vụ sửa chữa có liên kết hạng mục đã đối chiếu.
- Browser ghi nhận HTTP 200 ở một hồ sơ Normal. Fixture riêng kiểm tra list, detail, evidence và quyết định của Normal/Fast Track. OpenAPI trong worktree thiếu endpoint này.
- Handoff Backend FAST-TRACK-LATE-CLAIMS tại SHA 1591721595c13988aa1960ad16176ece20aa70eb xác nhận quyền GET Fast Track cho Crew gốc và PM đúng project/duty. Quyền Supervisor, phạm vi Normal và runtime cần đối chiếu riêng. [Handoff Backend](https://github.com/HoangAnhVu2207/RoadGuardSystem/blob/1591721595c13988aa1960ad16176ece20aa70eb/deploy/fe-handoff/FAST-TRACK-LATE-CLAIMS.md)
- Cần xác nhận phạm vi Normal và Fast Track, phân quyền theo vai trò, schema phản hồi và quy ước phản hồi khi không áp dụng. Giữ điều kiện hiển thị hiện tại trong khi chờ xác nhận.

### Ghi chú xác minh riêng về Field Discovery trên Mobile

Bàn giao Mobile nêu các trường type, dimension, unit, precision, cận trên value và capturedAt tương lai. Fixture Web xác minh backlink và phạm vi hồ sơ. Cần nguồn Backend chính thức hoặc kết quả kiểm thử Mobile được phép để xác nhận quy tắc. Ghi chú này theo dõi nguồn Field Discovery riêng với FIELD-CONTRACT-001 về khai báo muộn.

### Kiểm tra lại CSRF qua môi trường live

| Đường gọi GET /api/v1/auth/web/csrf | Thời điểm ICT ngày 09/12/2026 | HTTP | Correlation ID |
|---|---|---|---|
| localhost:5175 | 03:43:55.963 | 200 | 6ec757f6-1542-42f2-ae5d-06210de27d70 |
| roadguardsystem.tail79aea8.ts.net | 03:43:56.313 | 200 | b6b839cc-f04d-4881-8048-6fd42c911665 |

Lần thử lại xác nhận endpoint truy cập được sau lần ghi nhận 502. Nghiệm thu mutation nghiệp vụ trên Backend thật vẫn BLOCKED_UAT. FIELD-CONTRACT-001 vẫn CONTRACT_UNVERIFIED.

## 8. Module Xử lý nhanh

### FASTTRACK-CONTRACT-001 — Quyền và phạm vi dữ liệu nguồn khiếm khuyết của Supervisor

- Trạng thái **CONTRACT_UNVERIFIED** cho quyền đọc Defect trực tiếp của Supervisor và nguồn có quyền đọc cho trường phiên bản tuyến/phân đoạn.
- `GET /api/v1/projects/{projectId}/defects/{defectId}` trả HTTP 403 `access_forbidden` khi dùng phiên Supervisor trong ca Fast Track đã kiểm. Correlation ID lần kiểm lại `f17cf2e7-a1c0-42f0-ae05-d25cfa2640ef`. Mẫu trước có ID `3689bce3-51fe-4d07-bc33-9d13c07f3c70`. API-071 vẫn ghi quyền `NOT_VERIFIED`.
- `GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/source-defect` trả HTTP 200 bằng cùng phiên Supervisor. Correlation ID `ad219224-3e3c-479f-9735-8c69b0c2be5f`. Handoff quy định guard ReadItem theo item, package, nghĩa vụ, dự án và trách nhiệm chuyển giao. Response quan sát có đúng Defect ID, `CURRENT_SOURCE`, nguồn và bằng chứng. Hai trường phiên bản tuyến và phân đoạn vắng mặt trong mẫu.
- Cần xác nhận 403 có phải kết quả phân quyền dự kiến cho hồ sơ này và endpoint được phép dùng để đọc các trường tuyến/phân đoạn nếu nghiệp vụ Supervisor cần chúng. Dữ kiện nguồn có quyền đọc tiếp tục dùng DTO theo hạng mục. [Handoff Backend](<C:/Users/Admin/Downloads/RoadGuard_FE_Handoff_Full_4934103.md:189>) · [Bằng chứng Network](<C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/fast-track-final-defect-live/network-and-views.json>)


### FASTTRACK-COVERAGE-002 — Nguồn bảo trì và các mapping đồng hiệu lực

LIVE_READ_VERIFIED (10/12/2026): Kênh Đông Report PRJ-KENHDONG, project 6c7a841c-c57d-4270-90f2-42ab7b25d74e. GET coverage Sup 200, sources chỉ HANDOVER/WARRANTY, không MAINTENANCE_BASIS. Metadata PDF RG-DEMO-KENH-DONG-handover-DEMO.pdf không chứng minh đó là căn cứ bảo trì. Không đủ response để phân biệt chưa upload/chưa VERIFIED/sai purpose. Bổ sung nguồn qua workflow hiện hữu, không yêu cầu API mới.

Hai mapping 17a4d80c/a60b343d chưa bị thay thế cùng nghĩa vụ 93b364b1 có giao thời hạn: resolver có nguy cơ COVERAGE_AMBIGUOUS khi đồng hiệu lực và bao toàn scope. FE thêm cảnh báo advisory; không tự xóa/supersede mapping nghĩa vụ khác. Cần BE/nghiệp vụ xác minh đường xử lý khi dữ liệu đã mâu thuẫn; chưa kết luận thiếu API trên toàn hệ thống.

### FIELD-CHAINAGE-002 — So vị trí khai báo với phạm vi nghĩa vụ

NEEDS_BE_VERIFICATION. Đọc tập trung Backend SHA 5180ab9: FieldInspectionWorkflowRepository.Intake.cs ReadinessAsync kiểm POSITION_CHECKLIST trong route/segment; RepairWorkflowRepository.Execution.cs resolve coverage theo obligation.Scope. Chưa thấy so trực tiếp observedChainageMeters với 10–20 m ở hai đoạn này. Chưa theo hết mọi guard, chưa mutation live với 8/22 m, nên không kết luận BE thiếu validation toàn luồng hoặc chấp nhận sai. Cần xác minh riêng MEASURE_ONLY, Normal, FastTrack bằng fixture được phép. Không chuyển GPS thành lý trình hoặc thêm guard FE thiếu căn cứ.
