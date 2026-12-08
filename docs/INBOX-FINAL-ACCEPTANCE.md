# RoadGuard — Hộp thư tiếp nhận lỗi (Inbox / Cases / Field Observations) Final Acceptance Matrix

- **Ngày nghiệm thu:** 08/12/2026
- **Repository đích:** `khoa025ne/FE_Drone_Web`. Baseline local `836c61a86fa4d136a2a32bf2e50023b14bb3655a`.
- **Branch:** `integration/hoang-khoa-release`
- **Worktree:** `C:\Users\Admin\.codex\worktrees\roadguard-hoang-khoa-release\FE_Drone_Web`
- **Phạm vi:** Toàn bộ menu **Hộp thư tiếp nhận lỗi** cho **PM (`PROJECT_MANAGER`)** và **Supervisor (`SUPERVISOR`)**.
- **Tài liệu phối hợp BE đi kèm:** `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (giữ 9 mục bàn giao và bổ sung chênh lệch tài liệu cho API đối chiếu phản ánh lân cận).

---

## 1. Tổng hợp phạm vi thực tế

| Hạng mục | Số lượng | Chi tiết đối chiếu từ source |
|---|---:|---|
| **Routes** | **3** | `/pm/ai-inbox`, `/sup/cases`, `/sup/ai-inbox` (alias) |
| **Màn hình / sub-view** | **4** | `AIReviewInbox` (danh sách & bộ lọc), `ReviewDetailPage` (chi tiết hồ sơ), `FieldObservationsTab` (danh sách lỗi phát sinh), `FieldObservationDetail` (chi tiết & quyết định lỗi phát sinh) |
| **Tab chính** | **2** | PM: `Phản ánh người dân` + `Lỗi phát sinh hiện trường`; Supervisor: chỉ `Phản ánh người dân` |
| **Form / Modal** | **8** | `TriageProjectModal`, `LinkReportsModal`, `NoDefectModal`, `PublishModal`, `RequestSurveyModal`, `FieldObservationDetail` (PM decision), `SpatialMergeModal` (read-only advisory), `PhotoZoomModal` (read-only) |
| **Nhóm trường kiểm tra** | **27** | Validation Inventory ở mục 4 |
| **API Inbox trực tiếp** | **24** | Danh mục theo call site ở mục 5, ngoài API phiên và tiện ích App Shell |
| **Automated tests Hộp thư** | **25 / 25 PASS** | `inboxValidationHardening`, `caseInboxCache`, `caseVersionEtag`, `manualQa26FieldDiscovery` |
| **Automated tests toàn repository** | **445 / 445 PASS** | Regression tập trung Drone, Survey và AI Review đạt 93 / 93 trên 18 file |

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
| Điều phối hồ sơ chưa phân dự án | — | Cho phép | `triageService.triageCase` kiểm tra `UNASSIGNED` trước khi gọi `POST /api/v1/cases/{caseId}/triage` |
| Cập nhật phương thức và phạm vi hồ sơ đã phân dự án | Cho phép với hồ sơ trong dự án, trạng thái `OPEN` hoặc `AWAITING_EVIDENCE` | — | `caseScopeService.request` dùng cùng endpoint `/triage` với tuyến hiện hành, bộ phân đoạn đã công bố và hash gói geometry |
| Đọc bản đồ tuyến công ty, đọc và ghi quyết định tiếp nhận | — | Cho phép | `GET /company/road-map` và `GET/POST /cases/{caseId}/routing-decisions`. Chỉ hồ sơ chưa phân dự án nhận quyết định mới |
| Đối chiếu vị trí ảnh với tuyến | Trong phạm vi hồ sơ đọc được | Cho phép | `GET /routing-candidates` theo phản ánh và ảnh đang chọn |
| Đối chiếu phản ánh lân cận | Hồ sơ đã có dự án | — | `SpatialMergeModal` chỉ đọc, gọi API khi mở |
| Liên kết phản ánh trùng (`report-links`) | **Chỉ PM** | **Không được phép** | `useAIReviewLinkActions.ts:59` (`canLink()`) |
| Tách phản ánh khỏi hồ sơ (`report-splits`) | **Chỉ PM** | **Không được phép** | `ReviewDetailDrawer.tsx:97` (`isSupervisor ? undefined`) + `useAIReviewLinkActions.ts:94` command guard |
| Kết luận `CONFIRMED` (Có khiếm khuyết) | **Chỉ PM** (qua Defect đã xác minh) | **Không được phép** | `triageService.ts:634` (`outcome === 'CONFIRMED' && !defectIds.length` bị chặn); luồng tạo/xác minh Defect nằm ở module Khiếm khuyết / Thẩm định AI |
| Kết luận `NO_DEFECT` (Không có khiếm khuyết) | **Chỉ PM** | **Không được phép** | `useAIReviewActions.ts:77` + `caseNoDefectService.ts` |
| Kết luận `NEEDS_EVIDENCE` (Yêu cầu bổ sung bằng chứng) | **Chỉ PM** | **Không được phép** | `caseEvidenceRequestService.ts:35` (`RoleCode.PROJECT_MANAGER`) |
| Công bố kết quả cho người dân (`publications`) | **Chỉ PM** | **Không được phép** | `useAIReviewActions.ts:147,158` |
| Xem tab & chi tiết Lỗi phát sinh hiện trường | **Chỉ PM** | **Không được phép** (ẩn tab + direct URL bị ép về `cases`) | `AIReviewInbox.tsx:38` (`!isSupervisor && ...`) |
| Quyết định Lỗi phát sinh (`KEEP_NEW`, `LINK_EXISTING`, `REQUEST_SUPPLEMENT`, `REJECT`) | **Chỉ PM** | **Không được phép** | `FieldObservationDetail.tsx:115` + `fieldObservationService.ts` |

---

## 4. Validation Inventory

| # | Form / Màn hình | Tên trường | Endpoint | Kiểu | Bắt buộc | Validation BE / Contract | Validation FE & Server Mapping | Test | Trạng thái |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `TriageProjectModal` | `projectId` | `POST /cases/{id}/triage` | `uuid` | Bắt buộc | `CaseTriageDto.projectId` (uuid) | Chọn dự án đủ điều kiện, lỗi inline nếu trống | `inboxValidationHardening`, `sup-triage.png` | `CONTRACT_VERIFIED` + `BROWSER_VERIFIED` |
| 2 | `TriageProjectModal` | `verificationMethod` | `POST /cases/{id}/triage` | enum | Bắt buộc | `FIELD \| DRONE \| EXISTING_EVIDENCE` | Lỗi inline `triage-err-method` | `inboxValidationHardening`, `sup-triage.png` | `CONTRACT_VERIFIED` + `BROWSER_VERIFIED` |
| 3 | `TriageProjectModal` | `routeVersionId` | `POST /cases/{id}/triage` | `uuid?` | Có điều kiện | Bắt buộc khi `requiresDefectScope` | `TriageGeometryScope`, lỗi inline `triage-err-geometry` | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 4 | `TriageProjectModal` | `segmentSetId` | `POST /cases/{id}/triage` | `uuid?` | Có điều kiện | Bắt buộc khi `requiresDefectScope` | `TriageGeometryScope`, reset khi đổi dự án | `inboxValidationHardening` | `CONTRACT_VERIFIED` |
| 5 | `TriageProjectModal` | `geometryVersion` | `POST /cases/{id}/triage` | `string?` | Có điều kiện | ETag gói hình học | Đọc từ `GET /geometry-package` | `caseVersionEtag` | `CONTRACT_VERIFIED` |
| 6 | `TriageProjectModal` | `reason` | `POST /cases/{id}/triage` | `string` | Bắt buộc | `CaseTriageDto.reason` (trần chưa khai báo OpenAPI → `INBOX-VAL-001`) | Trim bắt buộc, trần UI phòng vệ `1.000`, lỗi inline | `inboxValidationHardening`, `sup-triage.png` | `BROWSER_VERIFIED` |
| 7 | `TriageProjectModal` | `grounds` (`reportId`, `evidenceId`, `routingEvaluationVersion`) | `POST /cases/{id}/triage` | object | Tùy chọn cho Supervisor | Có thể bỏ chọn | Mặc định gắn ảnh hiện tại khi nguồn hợp lệ. Đối chiếu tự động là lựa chọn riêng | `source` | `SOURCE_VERIFIED` |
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
| 21 | `FieldObservationsTab` | `projectId` & `stateFilter` | `GET /projects/{p}/field-observations` | `uuid`, enum | Bắt buộc `projectId` | Lọc theo dự án PM & trạng thái | Reset `afterId` & `accumulated` khi đổi dự án/trạng thái | `inbox-browser-complete.mjs` | `BROWSER_VERIFIED` |
| 22 | `FieldObservationDetail` | `decision` | `POST .../decisions` | enum | Bắt buộc | `REQUEST_SUPPLEMENT \| KEEP_NEW \| LINK_EXISTING \| REJECT` | Lỗi inline khi trống; nếu `KEEP_NEW` và `Array.isArray(evidence) && evidence.length === 0` thì chặn trước + luôn map `409 field_observation_before_photo_required` | `inboxValidationHardening`, `KEEP_NEW_409.png` | `BROWSER_VERIFIED` + `FIXTURE_VERIFIED` |
| 23 | `FieldObservationDetail` | `defectId` | `POST .../decisions` | `uuid?` | Bắt buộc khi `LINK_EXISTING` | Thuộc danh sách defect của dự án | Lỗi inline + `buildFieldObservationDecisionBody` command guard | `inboxValidationHardening` | `AUTOMATED_TEST_PASSED` |
| 24 | `FieldObservationDetail` | `reason` | `POST .../decisions` | `string` | Bắt buộc | Trim bắt buộc, tối đa `2.000` ký tự (`INBOX-VAL-001`) | Lỗi inline + `buildFieldObservationDecisionBody` command guard | `inboxValidationHardening`, `manualQa26FieldDiscovery` | `BROWSER_VERIFIED` |
| 25 | `ReviewFilterBar` | Bộ lọc (`activeTab`, `lineType`, `priority`, `project`, `search`) | Client filter trên `GET /cases` | string/enum | Tùy chọn | Reset toàn bộ về `ALL`/`''` | Ghi rõ bộ đếm theo danh sách đang tải | `inbox-browser-complete.mjs` | `BROWSER_VERIFIED` |

| 26 | `ReportRoutingPanel` | `outcome`, `reason`, `reportId`, `evidenceId`, `routingEvaluationVersion` | `POST /cases/{id}/routing-decisions` | enum, string, reference | Theo nguồn đang chọn | Hai quyết định nội bộ của Supervisor, gắn đúng ảnh đang đối chiếu | Trim lý do, kiểm tra lựa chọn trước POST | Hai ca quyết định Supervisor | `FIXTURE_VERIFIED` |
| 27 | `ReportRoutingPanel` | `attestation` | `POST /cases/{id}/routing-decisions` | object | Khi ngoài phạm vi | Hai lý do tổng, mốc tiếp nhận và căn cứ cho từng phản ánh | Kiểm tra vị trí, trách nhiệm và nguồn tham chiếu của từng phản ánh | Ca Supervisor ngoài phạm vi, 0 POST khi thiếu một nguồn | `FIXTURE_VERIFIED` |

---

## 5. API Inventory theo call site

| # | Method | Endpoint thực tế | Service gọi | Vai trò | Headers đặc thù | Readback / Recovery / Error |
|---|---|---|---|---|---|---|
| 1 | `GET` | `/api/v1/cases` | `triageService` | PM, SUP | Cookie | Pagination, abort/authEpoch |
| 2 | `GET` | `/api/v1/cases/{caseId}` | `triageService` | PM, SUP | Cookie | `verifiedVersionEtag` (weak/strong) |
| 3 | `GET` | `/api/v1/cases/{caseId}/reports` | `caseReportService` | PM, SUP | Cookie | Pagination `nextCursor`, membership cache |
| 4 | `GET` | `/api/v1/cases/{caseId}/reports/{reportId}/evidence/{evidenceId}/content` | `caseReportService` | PM, SUP | Cookie | Blob riêng tư, ObjectURL cleanup |
| 5 | `POST` | `/api/v1/cases/{caseId}/triage` | `triageService`, `caseScopeService` | SUP điều phối, PM cập nhật phạm vi | CSRF, `If-Match`, `Idempotency-Key` | Journal riêng theo lệnh, GET đối chiếu kết quả |
| 6 | `POST` | `/api/v1/cases/{caseId}/report-links` | `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | `pendingD2('report-links')`, `sourceCaseVersions`, readback |
| 7 | `POST` | `/api/v1/cases/{caseId}/report-splits` | `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | `pendingD2('report-splits')`, readback master + created |
| 8 | `POST` | `/api/v1/cases/{caseId}/conclusions` | `caseNoDefectService`, `caseEvidenceRequestService`, `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | Journal riêng (`NO_DEFECT` / `NEEDS_EVIDENCE`), readback, 409/412 |
| 9 | `POST` | `/api/v1/cases/{caseId}/publications` | `triageService` | PM | CSRF, `If-Match`, `Idempotency-Key` | `pendingD2('publications')`, readback |
| 10 | `GET` | `/api/v1/company/road-map` | `routingMapService` | SUP | Cookie, `If-None-Match` trên trang đã có ETag | Đọc đủ các trang, hỗ trợ 304 |
| 11 | `GET` | `/api/v1/cases/{caseId}/routing-candidates` | `routingMapService` | SUP, PM | Cookie | Đối chiếu tuyến ứng viên theo GPS ảnh |
| 12 | `GET` | `/api/v1/cases/{caseId}/routing-decisions` | `routingMapService` | SUP | Cookie | Lịch sử quyết định định tuyến |
| 13 | `POST` | `/api/v1/cases/{caseId}/routing-decisions` | `routingMapService` | SUP | CSRF, `Idempotency-Key`, `If-Match` | Journal và GET Case + lịch sử |
| 14 | `GET` | `/api/v1/projects` | `triageService` / `projectCatalogQuery` | PM, SUP | Cookie | Danh sách dự án trong phạm vi quyền |
| 15 | `GET` | `/api/v1/projects/{projectId}/work-package` | `triageGeometryService` | SUP, PM | Cookie | Kiểm tra điều kiện điều phối dự án |
| 16 | `GET` | `/api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{versionId}/segment-sets` | `triageGeometryService` | SUP, PM | Cookie | Đọc đủ trang. Chỉ đưa bộ `PUBLISHED` vào lựa chọn |
| 17 | `GET` | `/api/v1/projects/{projectId}/geometry-package` | `triageGeometryService` | SUP, PM | Cookie | Đọc `routeVersionId`, `segmentSetId`, `geometryVersion` |
| 18 | `GET` | `/api/v1/projects/{projectId}/defects` | `FieldObservationDetail` (`workflowCollection`) | PM | Cookie | Danh sách khiếm khuyết dự án cho `LINK_EXISTING` |
| 19 | `GET` | `/api/v1/projects/{projectId}/defects/{defectId}` | `triageService`, `PublishModal` | PM, SUP | Cookie | Đọc chi tiết defect liên kết với Case |
| 20 | `GET` | `/api/v1/projects/{projectId}/field-observations` | `fieldObservationService` | PM | Cookie | Pagination `afterId`, lọc `state` |
| 21 | `GET` | `/api/v1/projects/{projectId}/field-observations/{observationId}` | `fieldObservationService` | PM | Cookie | Strong ETag, evidence, measurements, stopConditions, history |
| 22 | `POST` | `/api/v1/projects/{projectId}/field-observations/{observationId}/decisions` | `fieldObservationService` | PM | CSRF, `If-Match`, `Idempotency-Key` | Journal (`originId`), map `409 field_observation_before_photo_required`, `428`, readback |
| 23 | `GET` | `/api/v1/files/{fileId}/content` | `fieldObservationService` | PM | Cookie | Đọc blob ảnh hiện trạng riêng tư |
| 24 | `GET` | `/api/v1/projects/{projectId}/reports/{reportId}/possible-matches` | `reportMatchingService` | PM trong modal | Cookie | Kiểm tra scope Case, phản ánh và ảnh. Xem `INBOX-CONTRACT-002` |

Các API hỗ trợ ngoài danh mục nghiệp vụ trực tiếp gồm WebSession/CSRF, `GET /projects/{projectId}/primary-project-manager` cho điều kiện chọn dự án và `GET /projects/{projectId}/road-sections/{roadSectionId}/versions/{versionId}/geometry` khi bản đồ cần đọc phiên bản tuyến được chọn.

---

## 6. Nghiệm thu theo luồng

Chromium chạy bản production build tại localhost. Fixture chặn toàn bộ API và trả dữ liệu tách khỏi hệ thống thật. Các ca ghi đã kiểm tra quyền của giao diện, dữ liệu gửi đi và kết quả đọc lại trong fixture. Phiên Backend thật, quyền do Backend thực thi và kết quả trên Mobile vẫn cần UAT.

| Luồng | Vai trò | Kết quả và bằng chứng |
|---|---|---|
| Danh sách, bộ lọc, tìm theo mã, reset, chi tiết hồ sơ và phản ánh | PM, SUP | `FIXTURE_VERIFIED`. Sáu độ rộng 360, 390, 768, 1024, 1280, 1440 px. Chi tiết ở cả Light và Dark |
| Ảnh riêng tư, GPS, sao chép mã và phóng ảnh | PM, SUP | `FIXTURE_VERIFIED`. Kiểm tra đọc ảnh, decode, phóng tới 125%, đóng ảnh và clipboard. Ảnh fixture 1 px giới hạn đánh giá chất lượng ảnh thật |
| Điều phối hồ sơ chưa phân dự án | SUP | `FIXTURE_VERIFIED`. Hiển thị lỗi trường bắt buộc, 0 POST khi thiếu dữ liệu, gửi FIELD hợp lệ và đọc lại Case |
| Cập nhật phạm vi hồ sơ đã phân dự án | PM | `FIXTURE_VERIFIED`. Thiếu tuyến/phân đoạn bị chặn. Gửi hash geometry đã đọc cho đúng dự án, có If-Match và GET sau lệnh |
| Liên kết và tách phản ánh | PM | `FIXTURE_VERIFIED`. Kiểm tra lựa chọn, payload, ETag và đọc lại phản ánh đã liên kết hoặc đọc cả Case nguồn lẫn Case mới sau tách |
| Đối chiếu phản ánh lân cận | PM, SUP (kiểm quyền) | `FIXTURE_VERIFIED`. PM mở từ ảnh hiện tại và cuộn modal ở 390 px. GET ràng buộc ảnh hiện tại. Supervisor không gọi API đối chiếu PM |
| Kết luận không có khiếm khuyết | PM | `FIXTURE_VERIFIED`. Kiểm tra lý do, ảnh thuộc hồ sơ, payload và readback. Từ “ngoài phạm vi” trong lý do không đổi outcome `NO_DEFECT` |
| Yêu cầu bổ sung bằng chứng | PM | `FIXTURE_VERIFIED`. Kiểm tra bỏ trống, gửi thành công, `400/422` tại FE (browser fixture dùng `422 errors.reason`), `412` với đọc lại và xác nhận ý định mới, timeout với nguyên body/version/key |
| Công bố kết quả | PM | `FIXTURE_VERIFIED`. Kiểm tra cả `NO_DEFECT` và hồ sơ `CONFIRMED`, người nhận, Defect, ảnh, nội dung, payload, readback và retry cùng key sau timeout |
| Bản đồ và quyết định tiếp nhận nội bộ | SUP, PM (đọc) | `FIXTURE_VERIFIED`. Nút định vị đưa bản đồ tới GPS ảnh đang chọn ở cả hai vai trò. Supervisor đọc đủ hai trang tuyến, kể cả trang đầu rỗng, ghi hai outcome và xem lịch sử. Ca ngoài phạm vi chặn POST nếu thiếu nguồn cho một phản ánh. Tile thật và đối chiếu tọa độ trên bản đồ thật chưa được nghiệm thu |
| Lỗi phát sinh hiện trường | PM | `FIXTURE_VERIFIED` cho bốn quyết định `REQUEST_SUPPLEMENT`, `KEEP_NEW`, `LINK_EXISTING`, `REJECT`. Ca thiếu ảnh và `409 field_observation_before_photo_required` hiển thị lỗi đúng vị trí |
| Chuyển giao CONFIRMED | PM, SUP | `READ_VERIFIED` trên fixture cho chi tiết Case đã có Defect và ảnh GPS. Producer FIELD/DRONE trước khi có Defect còn phụ thuộc nguồn, xem [P2-07](specs/17_10/02_Business-Workflows/PHASE2A_REVIEW_REPORT.md). Chưa nghiệm thu producer → Inbox trên Backend thật |
| `OUT_OF_SCOPE` của kết luận Case, mở lại và chuyển cơ quan | PM | `CONTRACT_UNVERIFIED`. Đây là các nhánh khác với quyết định tiếp nhận nội bộ `OUTSIDE_COMPANY_SCOPE` của Supervisor. Xem `INBOX-CONTRACT-001` |
| Ghi dữ liệu thật và kiểm tra kết quả trên Mobile | PM, SUP | `BLOCKED_UAT`. Cần quyền ghi và bộ hồ sơ UAT đã chỉ định, gồm Case trước/sau xác minh, phản ánh có ảnh và FieldObservation chưa quyết định |

## 7. UI/UX Information Simplification & Data Quality

- Kế thừa phần tinh gọn danh sách và chi tiết, bỏ SLA/KPI và thao tác gộp giả, chuẩn hóa nhãn trạng thái, xử lý lỗi phát sinh và validation từ trạng thái bàn giao Antigravity. Quy tắc trong [AGENTS.md](../AGENTS.md) đã bao phủ dữ liệu thật, mã đối soát và cắt lý trình hai chữ số ở lớp hiển thị.
- Codex nối form yêu cầu bổ sung vào lệnh `NEEDS_EVIDENCE` có journal/readback, sửa vòng đời hook của hai form, giữ đúng outcome `NO_DEFECT` và ưu tiên mã khiếm khuyết do Backend trả. Codex nối phần so sánh phản ánh lân cận vào service sẵn có, giữ thao tác liên kết ở form ghi chuyên biệt.
- Vùng ảnh bỏ nút phóng trùng. Người dùng bấm vào ảnh đã tải để xem bản gốc. GPS, nguồn và sai số vẫn nằm cạnh ảnh. Người gửi và thời gian được giữ ở chi tiết phản ánh. Đầu hồ sơ có nút sao chép mã đang hiển thị.
- Đã đọc [00_START_HERE](ai-handover/00_START_HERE.md), [01_MASTER_HANDOVER](ai-handover/01_MASTER_HANDOVER.md), [02_DESIGN_SYSTEM](ai-handover/02_DESIGN_SYSTEM.md), [03_COMPONENT_CATALOG](ai-handover/03_COMPONENT_CATALOG.md), [04_UI_PATTERNS](ai-handover/04_UI_PATTERNS.md), [10_QUALITY_GATE](ai-handover/10_QUALITY_GATE.md), [13_VISUAL_BASELINE](ai-handover/13_VISUAL_BASELINE.md), [SKILL.md](../skills/roadguard-web/SKILL.md), [DESIGN.md](../skills/roadguard-web/DESIGN.md) và các quy tắc repo trong `.agents/rules/`. Tài liệu RoadGuard V2 và theme runtime là nguồn cho Solar Orange Light và Obsidian Dark. Chưa tìm thấy skill thiết kế riêng của Antigravity trong các thư mục có thể đọc.
- Đối chiếu source `ProjectListFilters.tsx` và `SurveyRequests.tsx`. Tái sử dụng App Shell, `PageModalSlot`, `ArcButton`, `RgSelect`, `RgCheckbox`, `RgTextarea`, `StickyFormFooter`, `CopyButton` và token theme trong `src/index.css`, `src/components/arc/foundation.css`.
- Cảnh báo lỗi bản đồ nền dùng token lỗi của theme để dễ đọc. Đã xem đối chiếu ảnh trước/sau trên desktop ở hai theme và phần đã cuộn của modal ở 390 px. Xác nhận mã và điểm mở ảnh dễ tìm, chi tiết phản ánh xuống dòng và thao tác tải lại nằm trong vùng cuộn. Fixture chặn CDN nên bản chụp chưa xác minh font/icon CDN và tile thật.

## 8. Kiểm thử và bằng chứng

| Kiểm tra | Kết quả |
|---|---|
| Typecheck và production build | PASS. `npm run build` chạy `tsc -b` rồi Vite. Vite cảnh báo kích thước chunk MapLibre |
| Node test toàn repository | 445/445 PASS. 0 fail, 0 skip |
| Node test Hộp thư | 25/25 PASS trên 4 file |
| Drone, Survey, AI Review | 93/93 PASS trên 18 file. Diff nằm ngoài mã nguồn Drone |
| Browser Chromium | 29 ca fixture PASS. Gồm 2 ca định vị GPS và phân trang bản đồ |
| `git diff --check` | PASS |

Ảnh và log nằm ngoài repository trong thư mục visualization của chat. Ảnh chính gồm `inbox-before-after.png`, `pm-nearby-mobile-scrolled.png`, `pm-triage-scope.png`, `publication-confirmed.png` và `sup-routing-outside-scope.png`. Log Chromium gồm `inbox-browser-final-verified.log`.

## 9. Nghiệm thu giao diện và đọc Backend thật ngày 09/12/2026

Đợt kiểm tra bắt đầu từ `334f9150` trên nhánh `integration/hoang-khoa-release`. Kết quả 29 ca fixture ở mục 8 là bằng chứng nghiệp vụ của baseline. Đợt này tập trung vào giao diện, tài nguyên trình duyệt và luồng đọc với phiên PM và Supervisor thật.

| Phạm vi | Trạng thái | Bằng chứng |
|---|---|---|
| Đăng nhập tại `http://localhost:5175/login` | `LIVE_READ_VERIFIED` | Log Vite xác nhận phiên fixture cũ chuyển tiếp CSRF đến `127.0.0.1:1`, lỗi `ECONNREFUSED` thành HTTP 500. Sau khi thay tiến trình Vite bằng đúng worktree và proxy mặc định đến Backend Tailscale, CSRF, POST đăng nhập và GET phiên sau đăng nhập đều trả 200 cho cả PM và Supervisor |
| Danh sách và chi tiết hồ sơ | `LIVE_READ_VERIFIED` | PM Kênh Đông đọc 12 hồ sơ, Supervisor đọc 15 hồ sơ. Có ảnh desktop và mobile ở Light/Dark, mở ảnh gốc 1864×4032 từ API chứng cứ riêng tư |
| Lỗi phát sinh hiện trường | `LIVE_READ_VERIFIED` cho danh sách, `FIXTURE_VERIFIED` cho drawer có dữ liệu | GET FieldObservation trả 200 ở phiên PM. Fixture có hồ sơ để tìm theo mã đầy đủ, mở chi tiết và sao chép mã |
| Danh sách, chi tiết và bộ lọc ở kích thước chuẩn | `FIXTURE_VERIFIED` | PM và Supervisor ở 1920×1080, 1440×900, 1366×768, 1280×720, 768×1024 và 390×844 trong cả Light và Dark. Ảnh được chụp sau khi mã hồ sơ xuất hiện hoặc ảnh đã giải mã. Đã xem lại cách xuống dòng, khoảng cách, mật độ và vị trí các thao tác |
| Form và modal chính | `FIXTURE_VERIFIED` | Cuộn đến thao tác cuối ở cả sáu kích thước và hai theme cho điều phối, liên kết, tách, kết luận không có khiếm khuyết, bổ sung, công bố, phản ánh lân cận và xử lý ghi nhận hiện trường. Đạt 96 tổ hợp. Có ảnh modal điều phối sau khi cuộn ở 390×844 Dark |
| Icon và font | `FIXTURE_VERIFIED` và `LIVE_READ_VERIFIED` trên các màn đã chụp | Chromium tái hiện icon thành chữ khi CDN không tải. Dùng subset Material Symbols Outlined cục bộ 4.912 byte, giấy phép Apache 2.0, giới hạn trong Inbox và portal của Inbox. Ca mất CDN và ma trận màn có CDN đều qua kiểm tra tên icon hiển thị. Phiên live ghi nhận Be Vietnam Pro và JetBrains Mono được tải |
| Ảnh, GPS và bản đồ | `FIXTURE_VERIFIED` và `LIVE_READ_VERIFIED` cho đọc ảnh | Fixture dùng ảnh 1920×1080, 1440×2560 và 4096×3072. Kiểm tra tải, lỗi giải mã, thử lại, phóng ảnh, chuyển ảnh, GPS và marker theo ảnh. Tile Google trả 200 tại vị trí công khai. Với hồ sơ thật, ca tự động giữ GPS trong môi trường kiểm thử, nên chỉ xác minh marker, cảnh báo nền và thao tác thử lại |
| Đối chiếu phản ánh lân cận | `LIVE_READ_VERIFIED` cho một lượt đọc, `CONTRACT_UNVERIFIED` cho contract | GET bằng phiên PM trả 200 với hai kết quả và correlation ID `70287f54-c8d9-4edd-8792-7a09bad5d219`. Fixture kiểm tra danh sách rỗng, HTTP 404, HTTP 503 và tải lại. Xem INBOX-CONTRACT-002 trong [hồ sơ phối hợp Backend](ROADGUARD-BE-VALIDATION-GAPS.md) |
| Ghi dữ liệu thật và xác nhận trên Mobile | `BLOCKED_UAT` | Cần fixture ghi được chỉ định và quyền thực hiện trên Backend thật |

Giữ mã CAS đang hiển thị để nhận diện nhanh và bổ sung thao tác sao chép mã đầy đủ bằng `CopyButton`. Tìm kiếm danh sách Case chấp nhận cả mã hiển thị và ID đầy đủ. Chi tiết ghi nhận hiện trường có nút sao chép riêng trong mục đối soát. Rút gọn nhãn thông tin và cho ô dự án chiếm một dòng ở 390 px. Breadcrumb của ảnh gốc trỏ đúng tên Hộp thư.

Typecheck và production build với `LAB_CHUNKS=0` đạt. Vite ghi nhận cảnh báo kích thước chunk MapLibre. Node regression đạt 445/445 và nhóm Drone, Survey, AI Review đạt 93/93. Chromium đạt 14 ca nghiệm thu trực quan và hai ca tìm kiếm/sao chép theo vai trò. Ca tách đã chạy lại với điều kiện chờ nút xác nhận. Hai ca clipboard chạy lại với bộ chọn theo tên chính xác cho hai nút khác nhau.

Bằng chứng lưu trong thư mục visualization của chat. `inbox-visual-acceptance.png` là ảnh tổng hợp fixture trước/sau. `inbox-fixture-visual-final/` chứa ảnh từng viewport và modal. `inbox-live-5175/` chứa 47 ảnh từ phiên thật. `inbox-live-after/results.json` lưu lượt GET đối chiếu thật. Ma trận trình duyệt ghi ở `inbox-fixture-visual-verified.json` và `inbox-forms-*.json`. Các log kiểm thử gồm `inbox-visual-build.log`, `inbox-visual-tests-network.log` và `inbox-visual-drone.log`.
