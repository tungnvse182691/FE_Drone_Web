# RoadGuard — Hộp thư tiếp nhận lỗi (Inbox / Cases / Field Observations) Final Acceptance Matrix

- **Ngày nghiệm thu:** 08/12/2026
- **Repository:** `khoa025ne/FE_Drone_Web`
- **Branch:** `integration/hoang-khoa-release`
- **Worktree:** `C:\Users\Admin\.codex\worktrees\roadguard-hoang-khoa-release\FE_Drone_Web`
- **Phạm vi:** Toàn bộ menu **Hộp thư tiếp nhận lỗi** cho cả **PM (`PROJECT_MANAGER`)** và **Supervisor (`SUPERVISOR`)**.
- **Tài liệu phối hợp BE đi kèm:** `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (bảo toàn 6 mục Drone + bổ sung `INBOX-VAL-001..002`, `INBOX-CONTRACT-001`).

---

## 1. Tổng hợp định lượng phạm vi kiểm toán

| Hạng mục | Số lượng | Ghi chú |
|---|---:|---|
| **Tổng số route** | **3** | `/pm/ai-inbox`, `/sup/cases`, `/sup/ai-inbox` (alias) |
| **Tổng số màn hình / sub-view** | **4** | Danh sách & bộ lọc phản ánh (`AIReviewInbox`), Chi tiết hồ sơ (`ReviewDetailPage`), Danh sách lỗi phát sinh (`FieldObservationsTab`), Chi tiết lỗi phát sinh (`FieldObservationDetail`) |
| **Tổng số tab chính** | **2** | PM: `Phản ánh người dân` + `Lỗi phát sinh hiện trường`; Supervisor: chỉ `Phản ánh người dân` (RBAC) |
| **Tổng số modal / form** | **7** | `TriageProjectModal`, `LinkReportsModal`, `NoDefectModal`, `PublishModal`, `RequestSurveyModal`, `FieldObservationDetail` (PM decision), `PhotoZoomModal` |
| **Tổng số trường nhập liệu đã audit** | **22** | Gồm dự án, tuyến/phân đoạn, phương thức xác minh, căn cứ ảnh/đối chiếu tuyến, chọn báo cáo liên kết, lý do liên kết, lý do không có lỗi, bằng chứng kết luận, người nhận công bố, defect công bố, ảnh công bố, nội dung công bố, lý do yêu cầu bổ sung bằng chứng, lọc dự án/trạng thái lỗi phát sinh, hướng xử lý lỗi phát sinh, khiếm khuyết liên kết, lý do quyết định PM, bộ lọc danh sách & tìm kiếm |
| **Tổng số thao tác nghiệp vụ** | **14** | Xem danh sách/lọc/tìm kiếm, xem chi tiết & ảnh riêng tư, điều phối vào dự án (`triage`), liên kết báo trùng (`report-links`), tách báo cáo (`report-splits`), kết luận không có lỗi (`NO_DEFECT`), yêu cầu bổ sung bằng chứng (`NEEDS_EVIDENCE`), công bố kết quả (`publications`), xem lỗi phát sinh hiện trường, quyết định PM (`KEEP_NEW`, `LINK_EXISTING`, `REQUEST_SUPPLEMENT`, `REJECT`), xem ảnh BEFORE, recovery journal |
| **Tổng số API tích hợp** | **16** | Đối chiếu chi tiết tại Bảng 3 |
| **Tổng số automated test case** | **439 toàn repo / 15 module Hộp thư** | Toàn repository: `439 PASS / 0 FAIL / 0 SKIP`; Riêng module Hộp thư tiếp nhận lỗi (3 file test: `inboxValidationHardening`, `caseInboxCache`, `caseVersionEtag`): `15 PASS / 0 FAIL / 0 SKIP`; Riêng module Drone (bảo toàn 100%): `90 PASS / 0 FAIL / 0 SKIP` |
| **Số mục Acceptance Matrix PASS (phạm vi FE)** | **12 / 12** | 100% phạm vi trách nhiệm FE Web (Automated + Browser + Fixture) |
| **Số mục FAIL** | **0** | Không còn lỗi FE đã biết |
| **Số mục BLOCKED (ngoài phạm vi FE)** | **1** | Backend/Mobile E2E ghi dữ liệu thật chưa có quyền ghi trên staging/UAT (không tính vào PASS) |
| **Số mục NOT_APPLICABLE** | **1** | Tab `Lỗi phát sinh hiện trường`, kết luận `NO_DEFECT` và công bố kết quả phía Supervisor (chỉ thuộc PM theo RBAC) |

---

## 2. Danh sách lỗi BEFORE / AFTER đã phát hiện và sửa trong đợt audit

| Khu vực / File | BEFORE (Lỗi phát hiện) | AFTER (Đã sửa) |
|---|---|---|
| `RequestSurveyModal.tsx` & `useAIReviewSurveyActions.ts` | Chứa UI legacy/giả không gửi lên API: radio `Đo đạc hiện trường`/`DRONE_RESURVEY` bị disable, dropdown tổ đội rỗng bị disable, **3 nút cam kết SLA giả (24h/48h/7 ngày)**; nút submit disable im lặng không báo lỗi inline; toast chứa từ nội bộ `(P2-07)` | Loại bỏ hoàn toàn UI giả/SLA không thuộc contract; giữ đúng `reason` (bắt buộc, trim, ≤ 1.000 ký tự) khớp `POST /cases/{id}/conclusions` (`NEEDS_EVIDENCE`); bổ sung lỗi inline tiếng Việt và làm sạch thông báo toast |
| `FieldObservationsTab.tsx` | Hiển thị enum thô `(PENDING_PM)` ở dropdown và **`item.reasonCodes.join(', ')`** thô trên card | Đổi sang nhãn tiếng Việt sạch và ánh xạ toàn bộ mã qua `formatObservationReasonCode()` |
| `FieldObservationDetail.tsx` & `fieldObservationService.ts` | Lộ `Ảnh BEFORE · <full-uuid>` & `SHA-256` trên thẻ chính; lộ enum thô `(KEEP_NEW)`, `(LINK_EXISTING)`, `(REJECT)`, `(defectId)`, `KNOWN:`, `UNKNOWN`, `(true)/(false)/(null)`, `(FAST_TRACK_READY)`, `(repair: null)`, `Idempotency-Key & originId gốc`; thiếu map `409 field_observation_before_photo_required` trong `fieldObservationErrorText`; chưa chặn `KEEP_NEW` khi `evidence = []`; disable nút submit im lặng | Chuẩn hóa 100% tiếng Việt, đưa `fileId`/`SHA-256` vào `<details>` đối soát; chặn `KEEP_NEW` ở client khi chưa có ảnh hiện trạng + map `409 field_observation_before_photo_required` hướng dẫn chọn yêu cầu đội hiện trường bổ sung; bổ sung lỗi inline từng trường + focus trường lỗi đầu tiên |
| `TriageProjectModal.tsx` | Disable nút xác nhận im lặng khi thiếu dự án, phạm vi hình học, phương thức hoặc lý do | Cho phép bấm xác nhận để hiện đủ lỗi inline (`project`, `triage-err-geometry`, `triage-err-method`, `reason`) mà không gửi POST |
| `LinkReportsModal.tsx` | Dùng class Light-only hardcode (`text-rose-700`, `text-amber-800`, `border-slate-100`); dùng từ `"gộp vào hồ sơ chính"` gây hiểu nhầm với `report-links`; disable nút im lặng | Đổi sang semantic tokens; chuẩn hóa thuật ngữ `"liên kết phản ánh vào hồ sơ chính"`; bổ sung lỗi inline `link-err-reports` & `link-err-notes` |
| `NoDefectModal.tsx` & `PublishModal.tsx` | `text-rose-700` hardcode; câu `"BE không cho công bố"`; enum `NO_DEFECT` thô; full UUID `Report <uuid>` trên checkbox | Đổi sang `text-[var(--danger)]`; chuẩn hóa tiếng Việt không chứa từ `BE`/enum thô; rút gọn mã phản ánh `#<8 ký tự>` |
| `ReviewHeader.tsx` & `ReviewFilterBar.tsx` | `text-rose-400`/`text-emerald-400` tương phản kém ở Light Mode; `{pendingCount} ca chờ xác minh` dễ hiểu nhầm là tổng toàn hệ thống; tab `"Đã gộp trùng"` | Dùng semantic tokens; làm rõ `{pendingCount} ca chưa kết luận (danh sách đang tải)`; guard nút `Theo dõi ca cấp bách` khi chưa có hồ sơ; đổi tab thành `"Đã liên kết trùng"` |

---

## 3. Acceptance Matrix chi tiết từng chức năng

| # | Tên chức năng | Màn hình | Vai trò | API | Validation | UI/UX & Theme | Automated Test | Browser / Fixture | BE E2E | Kết quả FE |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Danh sách phản ánh, bộ lọc, tìm kiếm & reset | `AIReviewInbox`, `ReviewFilterBar`, `ReviewCasesTable` | PM, SUP | `GET /api/v1/cases` | Không đánh đồng API lỗi với rỗng; bộ đếm ghi rõ theo danh sách đang tải | Light/Dark, 0 overflow 6 viewports (`1920x1080` → `390x844`) | `caseInboxCache`, `inboxValidationHardening` | PASS (PM + SUP) | N/A | **PASS** |
| 2 | Chi tiết hồ sơ, ảnh riêng tư & back navigation | `ReviewDetailPage`, `PhotoZoomModal`, `useCaseReportMedia` | PM, SUP | `GET /api/v1/cases/{caseId}`, `GET /api/v1/cases/{caseId}/reports`, `GET /api/v1/cases/{caseId}/reports/{reportId}/evidence/{evidenceId}/content` | Kiểm tra `verifiedVersionEtag`, authEpoch, thu hồi ObjectURL | Không giữ state cũ khi đổi Case, cuộn mượt | `caseVersionEtag`, `caseInboxCache` | PASS | N/A | **PASS** |
| 3 | Phân tuyến & điều phối hồ sơ vào dự án | `TriageProjectModal`, `useCaseIntake` | SUP, PM | `POST /api/v1/cases/{caseId}/triage` | Bắt buộc dự án, phương thức, phạm vi hình học (khi cần), lý do trim ≤ 1.000; `If-Match` + `Idempotency-Key` + journal recovery | Lỗi inline `triage-err-method`, `triage-err-geometry` | `caseVersionEtag`, `inboxValidationHardening` | PASS | BLOCKED (no write) | **PASS** |
| 4 | Liên kết & tách phản ánh trùng lặp | `LinkReportsModal`, `useAIReviewLinkActions` | PM, SUP | `POST /api/v1/cases/{caseId}/report-links`, `POST /api/v1/cases/{caseId}/report-splits` | Không tự liên kết với chính nó, ≥ 1 report, lý do trim ≤ 1.000, journal `pendingD2` | Thuật ngữ chính xác `liên kết`, semantic tokens | `inboxValidationHardening` | PASS | BLOCKED (no write) | **PASS** |
| 5 | Kết luận Không có khiếm khuyết (`NO_DEFECT`) | `NoDefectModal`, `caseNoDefectService` | PM | `POST /api/v1/cases/{caseId}/conclusions` | Chỉ PM + Case `OPEN` đã phân công; bắt buộc lý do ≤ 1.000 + bằng chứng thuộc Case; journal & `reviewRejected` | Lỗi inline `nodefect-err-*`, semantic tokens | `inboxValidationHardening` | PASS | BLOCKED (no write) | **PASS** |
| 6 | Yêu cầu bổ sung bằng chứng (`NEEDS_EVIDENCE`) | `RequestSurveyModal`, `useAIReviewSurveyActions` | PM | `POST /api/v1/cases/{caseId}/conclusions` | Bắt buộc lý do trim ≤ 1.000; đã bỏ SLA/crew/mode giả | Tiếng Việt sạch, không còn `(P2-07)` hay SLA giả | `inboxValidationHardening` | PASS | BLOCKED (no write) | **PASS** |
| 7 | Công bố kết quả cho người dân | `PublishModal`, `triageService` | PM | `POST /api/v1/cases/{caseId}/publications` | Chỉ PM; chọn rõ report, defect (nếu không phải `NO_DEFECT`), nội dung ≤ 1.000; journal `pendingD2` | Phân biệt rõ kết luận nội bộ vs công bố | `inboxValidationHardening` | PASS | BLOCKED (no write) | **PASS** |
| 8 | Nhánh chưa có contract (`OUT_OF_SCOPE`, mở lại) | `useAIReviewActions` | PM | Chưa có contract | Không gửi request giả, không đổi sang `NO_DEFECT` | Thông báo rõ ràng | `inboxValidationHardening` | PASS | N/A | **PASS** |
| 9 | Danh sách Lỗi phát sinh hiện trường | `FieldObservationsTab`, `fieldObservationService` | PM | `GET /api/v1/projects/{projectId}/field-observations` | Chọn dự án, lọc trạng thái, phân trang `afterId` | Đã thay `reasonCodes.join` bằng nhãn tiếng Việt | `inboxValidationHardening` | PASS (fixture) | N/A | **PASS** |
| 10 | Chi tiết & Quyết định PM cho Lỗi phát sinh (`KEEP_NEW` / `LINK_EXISTING` / `REQUEST_SUPPLEMENT` / `REJECT`) | `FieldObservationDetail`, `fieldObservationService` | PM | `GET /api/v1/projects/{projectId}/field-observations/{observationId}`, `POST .../decisions`, `GET /api/v1/files/{fileId}/content` | Chặn `KEEP_NEW` khi thiếu ảnh BEFORE + map `409 field_observation_before_photo_required`; `LINK_EXISTING` bắt buộc `defectId`; `reason` trim ≤ 2.000; `If-Match` + `Idempotency-Key` + journal | Ẩn UUID/SHA-256 vào `<details>`, bỏ enum thô, lỗi inline & focus | `inboxValidationHardening` | PASS (fixture screenshot) | BLOCKED (no write) | **PASS** |
| 11 | Phân quyền & điều hướng Supervisor (`/sup/cases`, `/sup/ai-inbox`) | `AIReviewInbox`, `ReviewHeader` | SUP | `GET /api/v1/cases`, `POST /api/v1/cases/{caseId}/triage` (theo quyền) | Ẩn tab Lỗi phát sinh hiện trường; command guard chặn PM-only (`NO_DEFECT`, `publications`, `field-observations`) | Badge Light/Dark contrast chuẩn, 0 overflow | `inboxValidationHardening` | PASS (`supervisor-a`) | N/A | **PASS** |
| 12 | Bảo toàn module Drone (Regression check) | Toàn repo | PM, SUP | Không sửa source Drone | 0 file code Drone bị sửa đổi | Giữ nguyên 100% | `90/90` Drone tests PASS; `439/439` repo PASS | PASS | N/A | **PASS** |

---

## 4. Kết luận & Blocker
- **Phạm vi FE Web:** Đạt **100% nghiệm thu (12/12 chức năng PASS, 0 FAIL)** cho cả PM và Supervisor, bảo toàn nguyên vẹn module Đợt bay Drone (`90/90` Drone tests PASS).
- **Blocker ngoài phạm vi FE (`1 BLOCKED`):** Chưa chạy E2E ghi dữ liệu thật lên môi trường staging/UAT (triage → link → conclude → publish → field observation `KEEP_NEW`/`REQUEST_SUPPLEMENT`) do chưa được cấp quyền ghi trên Backend thật.
- **Mục cần phối hợp BE:** Đã cập nhật vào `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (`INBOX-VAL-001`, `INBOX-VAL-002`, `INBOX-CONTRACT-001`).
