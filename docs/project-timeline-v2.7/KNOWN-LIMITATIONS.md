# KNOWN LIMITATIONS & BACKEND DATA GAPS — PROJECT TIMELINE V2.7

1. **Timestamp granularity on list DTOs:**
   - `SurveyRecord` (`GET /projects/{id}/survey-plans`, `survey-tasks`) trả về `plannedAt`, `firstPlannedAt`, `lastPlannedAt`, `dueAt`, nhưng không trả trực tiếp `createdAt`, `assignedAt`, `acceptedAt`, `startedAt`, `submittedAt` trên từng bản ghi danh sách. Các thời điểm sự kiện này chỉ xuất hiện khi `GET /projects/{id}/reports/timeline` ghi nhận sự kiện tương ứng. Khi thiếu, UI hiển thị `—` và không giả lập thời gian.
2. **Reporting timeline coverage (`projectReportingService.timeline`):**
   - Backend hiện trả mã `CASE_CANDIDATE_HISTORY_NOT_INCLUDED` và `REAL_AI_NONTERMINAL_HISTORY_NOT_RECORDED` trong `availability.reasonCodes`. Popup hiển thị trực tiếp cảnh báo `availability` này thay vì che giấu.
3. **AI Processing Job → Task deep link:**
   - Endpoint `GET /projects/{id}/processing-jobs` (`ProcessingJob`) chỉ trả `id`, `status`, `resultId`, `jobType`, `version` và không luôn kèm `surveyTaskId`/`datasetId` trên bản ghi danh sách. Do đó tại mục Lượt xử lý AI trong Popup 04, khi thiếu `surveyTaskId`/`datasetId`, UI không bịa URL chi tiết mà cung cấp liên kết rõ ràng tới danh sách khảo sát & AI của dự án.
4. **Legacy files preserved on disk (unreferenced by router):**
   - `src/pages/(sup)/AuditTrail.tsx` và `src/pages/(sup)/audit-trail/ProjectAuditTrail.tsx` không còn được import trong `src/App.tsx` hay `src/utils/routePrefetch.ts` (đã thay thế hoàn toàn khỏi UI và navigation), nhưng được giữ lại file gốc để không làm gãy test cũ `tests/activityHistoryUi.test.mjs` nếu cần đối chiếu lịch sử dịch nhãn sự kiện.
