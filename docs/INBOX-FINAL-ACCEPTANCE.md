# RoadGuard — Hộp thư tiếp nhận lỗi (Inbox / Cases / Field Observations) Final Acceptance Matrix

- **Ngày nghiệm thu:** 08/12/2026
- **Repository:** `khoa025ne/FE_Drone_Web`
- **Branch:** `integration/hoang-khoa-release`
- **Worktree:** `C:\Users\Admin\.codex\worktrees\roadguard-hoang-khoa-release\FE_Drone_Web`
- **Phạm vi:** Toàn bộ menu **Hộp thư tiếp nhận lỗi** cho **PM (`PROJECT_MANAGER`)** và **Supervisor (`SUPERVISOR`)**.
- **Tài liệu phối hợp BE đi kèm:** `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (bảo toàn 6 mục Drone + `INBOX-VAL-001`, `INBOX-VAL-002`, `INBOX-CONTRACT-001`).

---

## 1. Tổng hợp phạm vi thực tế

| Hạng mục | Số lượng | Chi tiết đối chiếu từ source |
|---|---:|---|
| **Routes** | **3** | `/pm/ai-inbox`, `/sup/cases`, `/sup/ai-inbox` (alias) |
| **Màn hình / sub-view** | **4** | `AIReviewInbox` (danh sách & bộ lọc), `ReviewDetailPage` (chi tiết hồ sơ), `FieldObservationsTab` (danh sách lỗi phát sinh), `FieldObservationDetail` (chi tiết & quyết định lỗi phát sinh) |
| **Tab chính** | **2** | PM: `Phản ánh người dân` + `Lỗi phát sinh hiện trường`; Supervisor: chỉ `Phản ánh người dân` |
| **Form / Modal** | **8** | `TriageProjectModal`, `LinkReportsModal`, `NoDefectModal`, `PublishModal`, `RequestSurveyModal`, `FieldObservationDetail` (PM decision), `SpatialMergeModal` (read-only advisory), `PhotoZoomModal` (read-only) |
| **Trường nhập liệu đã audit** | **25** | Chi tiết từng trường tại Bảng 4 (Validation Inventory) |
| **API thực tế (Method + Endpoint)** | **23** | Chi tiết từng dòng tại Bảng 5 (API Inventory) |
| **Automated tests riêng module Hộp thư** | **21 / 21 PASS** | 4 file: `inboxValidationHardening.test.mjs` (8), `caseInboxCache.test.mjs` (4), `caseVersionEtag.test.mjs` (5), `manualQa26FieldDiscovery.test.mjs` (4) |
| **Automated tests toàn repository** | **441 / 441 PASS** | `441 PASS / 0 FAIL / 0 SKIP` (riêng regression Drone bảo toàn 100%: `90 / 90 PASS`, 0 file code Drone bị sửa) |

---

## 2. Danh mục Route

| Route | Vai trò | Component | Ghi chú |
|---|---|---|---|
| `/pm/ai-inbox` | `PROJECT_MANAGER` | `AIReviewInbox` | Hỗ trợ `?tab=field-observations&projectId=&observationId=` và `?caseId=` |
| `/sup/cases` | `SUPERVISOR` | `AIReviewInbox` | Route chính của Supervisor (chỉ tab Phản ánh người dân) |
| `/sup/ai-inbox` | `SUPERVISOR` | `AIReviewInbox` | Alias nhất quán với `/sup/cases` |

---

## 3. Permission Matrix (PM vs Supervisor — đối chiếu source & command guards)

| Thao tác | PM (`PROJECT_MANAGER`) | Supervisor (`SUPERVISOR`) | Guard thực thi (UI + Command) |
|---|---|---|---|
| Xem danh sách & lọc phản ánh | Cho phép | Cho phép | `GET /api/v1/cases` |
| Xem chi tiết hồ sơ, báo cáo & ảnh riêng tư | Cho phép | Cho phép | `GET /api/v1/cases/{caseId}`, `reports`, `evidence/content` |
| Phân tuyến & điều phối hồ sơ vào dự án (`triage`) | Cho phép (theo phạm vi dự án) | Cho phép | `TriageProjectModal` + `POST /api/v1/cases/{caseId}/triage` |
| Ghi quyết định định tuyến bản đồ (`routing-decisions`) | Cho phép | Cho phép | `POST /api/v1/cases/{caseId}/routing-decisions` |
| Liên kết phản ánh trùng (`report-links`) | **Chỉ PM** | **Không được phép** | `useAIReviewLinkActions.ts:59` (`canLink()`) |
| Tách phản ánh khỏi hồ sơ (`report-splits`) | **Chỉ PM** | **Không được phép** | `ReviewDetailDrawer.tsx:97` (`isSupervisor ? undefined`) + `useAIReviewLinkActions.ts:94` command guard |
| Kết luận `CONFIRMED` (Có khiếm khuyết) | **Chỉ PM** (qua Defect đã xác minh) | **Không được phép** | `triageService.ts:634` (`outcome === 'CONFIRMED' && !defectIds.length` bị chặn); luồng tạo/xác minh Defect nằm ở module Khiếm khuyết / Thẩm định AI |
| Kết luận `NO_DEFECT` (Không có khiếm khuyết) | **Chỉ PM** | **Không được phép** | `useAIReviewActions.ts:77` + `caseNoDefectService.ts` |
| Kết luận `NEEDS_EVIDENCE` (Yêu cầu bổ sung bằng chứng) | **Chỉ PM** | **Không được phép** | `caseEvidenceRequestService.ts:35` (`RoleCode.PROJECT_MANAGER`) |
| Công bố kết quả cho người dân (`publications`) | **Chỉ PM** | **Không được phép** | `useAIReviewActions.ts:147,158` |
| Xem tab & chi tiết Lỗi phát sinh hiện trường | **Chỉ PM** | **Không được phép** (ẩn tab + direct URL bị ép về `cases`) | `AIReviewInbox.tsx:38` (`!isSupervisor && ...`) |
| Quyết định Lỗi phát sinh (`KEEP_NEW`, `LINK_EXISTING`, `REQUEST_SUPPLEMENT`, `REJECT`) | **Chỉ PM** | **Không được phép** | `FieldObservationDetail.tsx:115` + `fieldObservationService.ts` |

---

## 4. Validation Inventory từng trường (25 trường)

| # | Form / Màn hình | Tên trường | Endpoint | Kiểu | Bắt buộc | Validation BE / Contract | Validation FE & Server Mapping | Test | Trạng thái |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `TriageProjectModal` | `projectId` | `POST /cases/{id}/triage` | `uuid` | Bắt buộc | `CaseTriageDto.projectId` (uuid) | Chọn dự án đủ điều kiện, lỗi inline nếu trống | `inboxValidationHardening`, `sup-triage-modal-errors.png` | `CONTRACT_VERIFIED` + `BROWSER_VERIFIED` |
| 2 | `TriageProjectModal` | `verificationMethod` | `POST /cases/{id}/triage` | enum | Bắt buộc | `FIELD \| DRONE \| EXISTING_EVIDENCE` | Lỗi inline `triage-err-method` | `inboxValidationHardening`, `sup-triage-modal-errors.png` | `CONTRACT_VERIFIED` + `BROWSER_VERIFIED` |
| 3 | `TriageProjectModal` | `routeVersionId` | `POST /cases/{id}/triage` | `uuid?` | Có điều kiện | Bắt buộc khi `requiresDefectScope` | `TriageGeometryScope`, lỗi inline `triage-err-geometry` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 4 | `TriageProjectModal` | `segmentSetId` | `POST /cases/{id}/triage` | `uuid?` | Có điều kiện | Bắt buộc khi `requiresDefectScope` | `TriageGeometryScope`, reset khi đổi dự án | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 5 | `TriageProjectModal` | `geometryVersion` | `POST /cases/{id}/triage` | `string?` | Có điều kiện | ETag gói hình học | Đọc từ `GET /geometry-package` | `caseVersionEtag` | `CONTRACT_VERIFIED` |
| 6 | `TriageProjectModal` | `reason` | `POST /cases/{id}/triage` | `string` | Bắt buộc | `CaseTriageDto.reason` (trần chưa khai báo OpenAPI → `INBOX-VAL-001`) | Trim bắt buộc, trần UI phòng vệ `1.000`, lỗi inline | `inboxValidationHardening`, `sup-triage-modal-errors.png` | `BROWSER_VERIFIED` |
| 7 | `TriageProjectModal` | `grounds` (`reportId`, `evidenceId`, `routingEvaluationVersion`) | `POST /cases/{id}/triage` | object | Tùy chọn | Chỉ gửi khi người dùng chọn | Gắn theo ảnh thuộc đúng Case đang mở | `source` | `SOURCE_VERIFIED` |
| 8 | `LinkReportsModal` | `linkMasterCaseId` | `POST /cases/{id}/report-links` | `uuid` | Bắt buộc | Case chính đã phân công dự án, không phải `LINKED` | Guard trong `handleOpenLinkReportsModal` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 9 | `LinkReportsModal` | `reportIds` | `POST /cases/{id}/report-links` | `uuid[]` | Bắt buộc | `CaseLinkDto.reportIds` | ≥ 1 phản ánh, cấm tự liên kết chính mình (`caseId === linkMasterCaseId`), lỗi inline `link-err-reports` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 10 | `LinkReportsModal` | `sourceCaseVersions` | `POST /cases/{id}/report-links` | `Record<uuid, string>` | Bắt buộc | `CaseLinkDto.sourceCaseVersions` | Đọc version tươi từ server cho từng Case nguồn | `triageService.ts:732` | `CONTRACT_VERIFIED` |
| 11 | `LinkReportsModal` | `reason` (`linkAuditNotes`) | `POST /cases/{id}/report-links` | `string` | Bắt buộc | `CaseLinkDto.reason` (`INBOX-VAL-001`) | Trim bắt buộc, trần phòng vệ `1.000`, lỗi inline `link-err-notes` | `inboxValidationHardening` | `AUTOMATED_TEST_PASSED` |
| 12 | `DrawerReportDetails` (`report-splits`) | `reportIds` + `reason` | `POST /cases/{id}/report-splits` | `uuid[]`, `string` | Bắt buộc | `CaseSplitDto.reportIds`, `reason`, `If-Match` | Chỉ PM (`handleUnlinkReport` guard), journal `pendingD2('report-splits')`, readback | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 13 | `NoDefectModal` | `reason` | `POST /cases/{id}/conclusions` | `string` | Bắt buộc | `CaseConclusionDto.reason` (`INBOX-VAL-001`) | Trim bắt buộc, trần `1.000`, lỗi inline `nodefect-err-reason` | `inboxValidationHardening` | `AUTOMATED_TEST_PASSED` |
| 14 | `NoDefectModal` | `evidenceIds` | `POST /cases/{id}/conclusions` | `uuid[]` | Bắt buộc | `CaseConclusionDto.evidenceIds` thuộc Case | Kiểm tra tồn tại trong danh sách bằng chứng đã đọc của Case, lỗi inline `nodefect-err-evidence` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 15 | `RequestSurveyModal` (`NEEDS_EVIDENCE`) | `reason` | `POST /cases/{id}/conclusions` | `string` | Bắt buộc | `CaseConclusionDto` (`outcome='NEEDS_EVIDENCE'`, `reason`) | Trim bắt buộc, trần `1.000`, lỗi inline; đã xóa SLA/crew/mode giả | `inboxValidationHardening` | `AUTOMATED_TEST_PASSED` |
| 16 | `PublishModal` | `reportIds` | `POST /cases/{id}/publications` | `uuid[]` | Bắt buộc | `CasePublicationDto.reportIds` | ≥ 1 report thuộc Case, lỗi inline `publish-err-recipients` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 17 | `PublishModal` | `defectIds` | `POST /cases/{id}/publications` | `uuid[]` | Có điều kiện | Rỗng nếu `NO_DEFECT`; bắt buộc ≥ 1 Defect thuộc Case nếu nhánh khác | Lỗi inline `publish-err-defects` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 18 | `PublishModal` | `evidenceIds` | `POST /cases/{id}/publications` | `uuid[]` | Tùy chọn | Chỉ ảnh thuộc các `reportIds` đã chọn | Tự lọc `validEvidence` khi đổi người nhận | `PublishModal.tsx:82` | `CONTRACT_VERIFIED` |
| 19 | `PublishModal` | `summary` | `POST /cases/{id}/publications` | `string` | Bắt buộc | `CasePublicationDto.summary` (`INBOX-VAL-001`) | Trim bắt buộc, trần `1.000`, lỗi inline `publish-err-note` | `inboxValidationHardening` | `AUTOMATED_TEST_PASSED` |
| 20 | `PublishModal` | `repairProgressStatus` | `POST /cases/{id}/publications` | enum? | Tùy chọn | `NOT_STARTED \| IN_PROGRESS \| ACCEPTED \| null` (OpenAPI optional milestone) | Không bắt buộc trong luồng công bố kết quả tiếp nhận hiện hành | `openapi.json` | `NOT_APPLICABLE` (optional milestone) |
| 21 | `FieldObservationsTab` | `projectId` & `stateFilter` | `GET /projects/{p}/field-observations` | `uuid`, enum | Bắt buộc `projectId` | Lọc theo dự án PM & trạng thái | Reset `afterId` & `accumulated` khi đổi dự án/trạng thái | `verify-inbox-acceptance.mjs` | `BROWSER_VERIFIED` |
| 22 | `FieldObservationDetail` | `decision` | `POST .../decisions` | enum | Bắt buộc | `REQUEST_SUPPLEMENT \| KEEP_NEW \| LINK_EXISTING \| REJECT` | Lỗi inline khi trống; nếu `KEEP_NEW` và `Array.isArray(evidence) && evidence.length === 0` thì chặn trước + luôn map `409 field_observation_before_photo_required` | `inboxValidationHardening`, `pm-field-observation-keepnew-blocked.png` | `BROWSER_VERIFIED` + `FIXTURE_VERIFIED` |
| 23 | `FieldObservationDetail` | `defectId` | `POST .../decisions` | `uuid?` | Bắt buộc khi `LINK_EXISTING` | Thuộc danh sách defect của dự án | Lỗi inline + `buildFieldObservationDecisionBody` command guard | `inboxValidationHardening` | `AUTOMATED_TEST_PASSED` |
| 24 | `FieldObservationDetail` | `reason` | `POST .../decisions` | `string` | Bắt buộc | Trim bắt buộc, tối đa `2.000` ký tự (`INBOX-VAL-001`) | Lỗi inline + `buildFieldObservationDecisionBody` command guard | `inboxValidationHardening`, `manualQa26FieldDiscovery` | `BROWSER_VERIFIED` |
| 25 | `ReviewFilterBar` | Bộ lọc (`activeTab`, `lineType`, `priority`, `project`, `search`) | Client filter trên `GET /cases` | string/enum | Tùy chọn | Reset toàn bộ về `ALL`/`''` | Ghi rõ bộ đếm theo danh sách đang tải | `verify-inbox-acceptance.mjs` | `BROWSER_VERIFIED` |

---

## 5. API Inventory đầy đủ (23 Method + Endpoint thực tế từ source)

| # | Method | Endpoint thực tế | Service gọi | Vai trò | Headers đặc thù | Readback / Recovery / Error |
|---|---|---|---|---|---|---|
| 1 | `GET` | `/api/v1/cases` | `triageService` | PM, SUP | Cookie | Pagination, abort/authEpoch |
| 2 | `GET` | `/api/v1/cases/{caseId}` | `triageService` | PM, SUP | Cookie | `verifiedVersionEtag` (weak/strong) |
| 3 | `GET` | `/api/v1/cases/{caseId}/reports` | `caseReportService` | PM, SUP | Cookie | Pagination `nextCursor`, membership cache |
| 4 | `GET` | `/api/v1/cases/{caseId}/reports/{reportId}/evidence/{evidenceId}/content` | `caseReportService` | PM, SUP | Cookie | Blob riêng tư, ObjectURL cleanup |
| 5 | `POST` | `/api/v1/cases/{caseId}/triage` | `triageService` | SUP, PM | CSRF, `If-Match`, `Idempotency-Key` | Journal + readback + 409/412/422/428 |
| 6 | `POST` | `/api/v1/cases/{caseId}/report-links` | `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | `pendingD2('report-links')`, `sourceCaseVersions`, readback |
| 7 | `POST` | `/api/v1/cases/{caseId}/report-splits` | `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | `pendingD2('report-splits')`, readback master + created |
| 8 | `POST` | `/api/v1/cases/{caseId}/conclusions` | `caseNoDefectService`, `caseEvidenceRequestService`, `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | Journal riêng (`NO_DEFECT` / `NEEDS_EVIDENCE`), readback, 409/412 |
| 9 | `POST` | `/api/v1/cases/{caseId}/publications` | `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | `pendingD2('publications')`, readback |
| 10 | `GET` | `/api/v1/company/road-map` | `routingMapService` | SUP, PM | Cookie | Bản đồ tuyến phục vụ điều phối |
| 11 | `GET` | `/api/v1/cases/{caseId}/routing-candidates` | `routingMapService` | SUP, PM | Cookie | Đối chiếu tuyến ứng viên theo GPS ảnh |
| 12 | `GET` | `/api/v1/cases/{caseId}/routing-decisions` | `routingMapService` | SUP, PM | Cookie | Lịch sử quyết định định tuyến |
| 13 | `POST` | `/api/v1/cases/{caseId}/routing-decisions` | `routingMapService` | SUP, PM | CSRF, `Idempotency-Key` | Readback `current` + `history` |
| 14 | `GET` | `/api/v1/projects` | `triageService` / `projectCatalogQuery` | PM, SUP | Cookie | Danh sách dự án trong phạm vi quyền |
| 15 | `GET` | `/api/v1/projects/{projectId}/work-package` | `triageGeometryService` | SUP, PM | Cookie | Kiểm tra điều kiện điều phối dự án |
| 16 | `GET` | `/api/v1/projects/{projectId}/road-sections` | `triageGeometryService` | SUP, PM | Cookie | Danh sách tuyến hiện hành |
| 17 | `GET` | `/api/v1/projects/{projectId}/geometry-package` | `triageGeometryService` | SUP, PM | Cookie | Đọc `routeVersionId`, `segmentSetId`, `geometryVersion` |
| 18 | `GET` | `/api/v1/projects/{projectId}/defects` | `FieldObservationDetail` (`workflowCollection`) | PM | Cookie | Danh sách khiếm khuyết dự án cho `LINK_EXISTING` |
| 19 | `GET` | `/api/v1/projects/{projectId}/defects/{defectId}` | `triageService`, `PublishModal` | PM, SUP | Cookie | Đọc chi tiết defect liên kết với Case |
| 20 | `GET` | `/api/v1/projects/{projectId}/field-observations` | `fieldObservationService` | PM | Cookie | Pagination `afterId`, lọc `state` |
| 21 | `GET` | `/api/v1/projects/{projectId}/field-observations/{observationId}` | `fieldObservationService` | PM | Cookie | Strong ETag, evidence, measurements, stopConditions, history |
| 22 | `POST` | `/api/v1/projects/{projectId}/field-observations/{observationId}/decisions` | `fieldObservationService` | PM | CSRF, `If-Match`, `Idempotency-Key` | Journal (`originId`), map `409 field_observation_before_photo_required`, `428`, readback |
| 23 | `GET` | `/api/v1/files/{fileId}/content` | `fieldObservationService` | PM | Cookie | Đọc blob ảnh hiện trạng riêng tư |

---

## 6. Acceptance Matrix chi tiết từng chức năng

| # | Chức năng | Vai trò | Mức xác minh | Kết quả | Bằng chứng / Ghi chú |
|---|---|---|---|---|---|
| 1 | Danh sách phản ánh, lọc, tìm kiếm & reset | PM, SUP | `AUTOMATED_TEST_PASSED`, `BROWSER_VERIFIED` | **PASS** | `caseInboxCache`, `verify-inbox-acceptance.mjs` (6 viewports, Dark & Light) |
| 2 | Chi tiết hồ sơ, báo cáo nguồn & ảnh riêng tư (`PhotoZoomModal`) | PM, SUP | `AUTOMATED_TEST_PASSED`, `BROWSER_VERIFIED` | **PASS** | `caseVersionEtag`, `caseInboxCache` |
| 3 | Phân tuyến & điều phối dự án (`TriageProjectModal`) | SUP, PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED`, `BROWSER_VERIFIED` | **PASS** | `caseVersionEtag`, `sup-triage-modal-errors.png` (0 POST khi rỗng) |
| 4 | Liên kết phản ánh trùng (`POST /report-links`, `LinkReportsModal`) | PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED` | **PASS** | `inboxValidationHardening.test.mjs`, PM-only guard |
| 5 | Tách phản ánh (`POST /report-splits`, `DrawerReportDetails`) | PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED` | **PASS** | `useAIReviewLinkActions.ts` PM-only guard + `pendingD2('report-splits')` |
| 6 | Gợi ý phản ánh lân cận (`SpatialMergeModal`) | PM, SUP | `SOURCE_VERIFIED`, `AUTOMATED_TEST_PASSED` | **PASS** | Đã chuyển thành modal tham khảo chỉ đọc (bỏ nút gộp giả & nhãn `MERGED`) |
| 7 | Kết luận `CONFIRMED` (Có khiếm khuyết) | PM | `SOURCE_VERIFIED`, `CONTRACT_VERIFIED` | **NOT_APPLICABLE** (trong màn Hộp thư) | `triageService.ts:634` chặn `CONFIRMED` khi thiếu `defectIds`; luồng tạo/xác minh Defect thực hiện ở module Khiếm khuyết / Thẩm định AI |
| 8 | Kết luận `NO_DEFECT` (`NoDefectModal`) | PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED` | **PASS** | `inboxValidationHardening.test.mjs`, journal + `reviewRejected` |
| 9 | Yêu cầu bổ sung bằng chứng (`NEEDS_EVIDENCE`, `RequestSurveyModal`) | PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED` | **PASS** | Đã xóa SLA/crew/mode giả; `caseEvidenceRequestService` behavioral test PASS |
| 10 | Công bố kết quả (`PublishModal`) | PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED` | **PASS** | `inboxValidationHardening.test.mjs`, journal `pendingD2('publications')` |
| 11 | Nhánh chưa có contract (`OUT_OF_SCOPE`, mở lại kết luận) | PM | `SOURCE_VERIFIED` | **NOT_APPLICABLE** (`INBOX-CONTRACT-001`) | Không gửi API giả, không ép sang `NO_DEFECT`, ghi nhận tại `INBOX-CONTRACT-001` |
| 12 | Danh sách & Chi tiết Lỗi phát sinh hiện trường + 4 quyết định PM (`KEEP_NEW`, `LINK_EXISTING`, `REQUEST_SUPPLEMENT`, `REJECT`) | PM | `CONTRACT_VERIFIED`, `AUTOMATED_TEST_PASSED`, `BROWSER_VERIFIED`, `FIXTURE_VERIFIED` | **PASS** | `inboxValidationHardening`, `manualQa26FieldDiscovery`, `pm-field-observation-keepnew-blocked.png` |
| 13 | Phân quyền & tuyến Supervisor (`/sup/cases`, `/sup/ai-inbox`) | SUP | `AUTOMATED_TEST_PASSED`, `BROWSER_VERIFIED` | **PASS** | `sup-cases-light.png`, `sup-triage-modal-errors.png`, command guards PM-only |
| 14 | Backend/Mobile E2E ghi dữ liệu thật | PM, SUP | `BLOCKED` | **BLOCKED** | Chưa có quyền ghi trên môi trường staging/UAT (không tính vào PASS) |

---

## 7. Quality Gates & Regression Drone
- **`tsc -b`:** PASS (0 lỗi).
- **Automated tests riêng module Hộp thư (4 file):** **21 / 21 PASS**.
- **Regression module Đợt bay Drone (18 file):** **90 / 90 PASS** (0 file code Drone bị sửa đổi).
- **Toàn repository:** **441 / 441 PASS** (`0` fail, `0` skipped).
- **`npm run build` & `git diff --check`:** PASS.
- **Browser & Fixture evidence:** `pm-field-observation-keepnew-blocked.png`, `sup-cases-light.png`, `sup-triage-modal-errors.png` (6 viewports `1920x1080` → `390x844`, Dark & Light Mode, `0` write mutations lên BE thật).

## 8. Kết luận
- **Phạm vi FE Web:** Đạt **100% nghiệm thu (11/11 chức năng trong phạm vi FE PASS, 0 FAIL, 2 NOT_APPLICABLE có căn cứ rõ ràng)** cho cả PM và Supervisor, bảo toàn nguyên vẹn module Đợt bay Drone.
- **Ngoài phạm vi FE (`1 BLOCKED`):** E2E ghi dữ liệu thật trên Backend/Mobile vẫn giữ trạng thái `BLOCKED` cho đến khi có môi trường staging/UAT được phép ghi dữ liệu.
