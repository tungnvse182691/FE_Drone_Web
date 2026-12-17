# 02 · API Web PM và SUP · BE 54bf8afa

**Tra cứu theo mã trong màn 03.** Mã ngắn là khóa trong gói, trường operationId ghi riêng khi Swagger có khai báo. SUP = SUPERVISOR. ALL = trước đăng nhập. Quyền nêu ở đây giới hạn trong luồng Web đang thiết kế. Ngoài vai trò còn phải kiểm dự án, nguồn, trạng thái, phiên bản và actions. Mục Tra cứu chỉ đối chiếu, không tự bật nút.

[Swagger xuất từ host kiểm thử](contracts/swagger.runtime.json) · [Chỉ mục máy đọc](operations.json) · [PM29](contracts/pm29.json) · [Web nền](contracts/web06.json) · [PM11](contracts/pm11.json) · [PM12](contracts/pm12.json) · [PM13](contracts/pm13.json) · [B6.1](contracts/b61.json) · [W18](contracts/b09.json).

### Cách đọc
- Các kiểu viết hoa và $ref tra components.schemas của tệp nguồn ghi tại từng mục. Dấu * là required theo schema, ? là không đánh dấu bắt buộc trong tài liệu đó, có thể bắt buộc theo điều kiện. Không tự gửi null. Với FromQuery, giữ đúng tên tham số. Khi có cả schema runtime và phần bổ sung, đọc cả hai. PM29 là phần thay đổi, không thay toàn DTO. Mẫu JSON là dữ liệu minh họa có trong hợp đồng, không phải bản ghi QA. Không sao chép UUID, thời hạn hay ETag mẫu. Thiếu schema, enum hoặc ví dụ thì ghi UNKNOWN và kiểm thử trước khi mở thao tác. Không tạo dữ liệu thật để lấp ví dụ.
- Dùng cookie Web với credentials, lấy requestToken từ AuthCsrf rồi X-CSRF-TOKEN cho lệnh ghi, lấy mới sau đổi phiên. AuthLogout gửi Idempotency-Key. Không log cookie, token, URL ký hay mật khẩu. 204 không đọc JSON. 206 là phần nội dung. Gửi If-Match nguyên văn từ GET đúng đối tượng khi yêu cầu. Mất phản hồi chỉ phát lại nguyên payload và khóa khi API hỗ trợ. Lệnh mới dùng khóa mới.
- 400 sai tham số, cursor hoặc kiểm tra đầu vào. 401 kiểm phiên, 403 dừng và báo phạm vi, 404 đọc lại danh sách, 409 đọc lại nguồn, 412 bỏ phiên bản cũ và giữ nháp, 422 hiển thị lỗi từng trường, 428 lấy lại điều kiện bắt buộc, 429 chờ theo Retry-After nếu có, 5xx lưu mã đối chiếu và cho thử lại GET. Không tự retry POST. Không giả định mọi route trả cùng kiểu lỗi. Đọc application/problem+json theo schema thật và giữ code, title, detail, errors, correlationId nếu có. Ví dụ rút gọn khi nguồn AI chưa sẵn sàng `{"code":"source_not_ready"}`. Không hiển thị stack trace.
- Đối chiếu qua method + path. W19 và W32 tạo mới dùng 201 theo hợp đồng chuyên biệt khi Swagger mặc định 200. W18 đọc verificationTargets, W32 phải có dueAt và vị trí bay hiện hành. Không dùng ví dụ W32 cũ. W45 không dùng để công bố lại sau W31. Các tệp trong contracts là bằng chứng theo phiên bản, không phải nguồn tạo menu.


## Candidates

### W12 · PM

`GET /api/v1/projects/{projectId}/ai-candidates`  
Swagger operationId · không khai báo

path · projectId* uuid

query · missionId? uuid, cursor? string, limit? int32

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503,409 / pm12 200,default

swagger.runtime 200 · items? AiCandidateItemDto[], nextCursor? string nullable

web06 200 · items* object[], nextCursor* string nullable

pm12 200 · items? AiCandidateItemDto[], nextCursor? string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, source_not_ready

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "candidateId": "70000000-0000-4000-8000-000000000012",
      "code": "POTHOLE",
      "frameFileId": "70000000-0000-4000-8000-000000000017",
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8
      },
      "version": "AAAAAAAAAAE=",
      "sourceId": "70000000-0000-4000-8000-000000000088"
    }
  ],
  "nextCursor": null
}
```


### W13 · PM

`POST /api/v1/projects/{projectId}/ai-candidates/{candidateId}/decision`  
Swagger operationId · không khai báo

Body swagger.runtime? · decision? string nullable, targetDefectId? uuid nullable, reason? string nullable, classification? AiDecisionClassificationDto

Body web06* · decision* string=["CONFIRM","LINK","DISMISS"], targetDefectId* uuid nullable, reason* string, classification? object

path · projectId* uuid, candidateId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "decision": "CONFIRM",
  "targetDefectId": null,
  "reason": "Hư hỏng thật",
  "classification": {
    "defectTypeCode": "POTHOLE",
    "severity": "MEDIUM"
  }
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,400,401,403,404,429,500,503,428,422,412

swagger.runtime 200 · candidateId? uuid, defectId? uuid nullable, sourceId? uuid, version? string nullable, severity? string nullable

web06 200 · candidateId* uuid, defectId* uuid nullable, sourceId* uuid, version* string, severity* string nullable

Mã lỗi · source_conflict, idempotency_conflict, source_not_ready, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "candidateId": "70000000-0000-4000-8000-000000000012",
  "defectId": "70000000-0000-4000-8000-000000000015",
  "sourceId": "70000000-0000-4000-8000-000000000088",
  "version": "AAAAAAAAAAI=",
  "severity": "MEDIUM"
}
```


### searchProjectAiCandidates · PM

`GET /api/v1/projects/{projectId}/operations/ai-candidates`  
Swagger operationId · searchProjectAiCandidates

path · projectId* uuid

query · missionId? uuid, search? string, sourceStatus? string, decision? string, cursor? string, limit? int32

HTTP theo nguồn · swagger.runtime 200,400,403,409 / pm12 200,default

swagger.runtime 200 · items? AiCandidateOperationsItemDto[], nextCursor? string nullable

pm12 200 · items? AiCandidateOperationsItemDto[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## CaseReportDetails

### Photo · SUP

`GET /api/v1/cases/{caseId}/reports/{reportId}/files/{fileId}/content`  
Swagger operationId · CaseReportPreviewContent

PM29 · W41 · Giữ proof và thêm thumbnail=true

path · caseId* uuid, reportId* uuid, fileId* uuid

query · proof* string, thumbnail? boolean

HTTP theo nguồn · swagger.runtime 200,401,403,404,503 / pm29 200,400,401,403,404,503

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

### ReportEvidence · PM

`GET /api/v1/cases/{caseId}/reports/{reportId}/evidence/{evidenceId}/content`  
Swagger operationId · không khai báo

path · caseId* uuid, reportId* uuid, evidenceId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,412,503

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

### Reports · PM/SUP

`GET /api/v1/cases/{caseId}/reports`  
Swagger operationId · không khai báo

PM29 · Sắp xếp Report

path · caseId* uuid

query · limit? integer, cursor? string, search? string, sort? string=["receivedAtAsc","receivedAtDesc","reportCodeAsc","reportCodeDesc"]

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412 / pm29 200,400,401,403,404,503 / pm13 200,401,403

swagger.runtime 200 · items? CaseReportDetailDto[], nextCursor? string nullable

pm29 200 · items? object[], nextCursor? string nullable

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W41 · SUP

`GET /api/v1/cases/{caseId}/reports/{reportId}/files/{fileId}`  
Swagger operationId · không khai báo

PM29 · W41 · SUP xin URL ảnh khi Case chưa giao

path · caseId* uuid, reportId* uuid, fileId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / web06 200,403,400,401,404,429,500,503 / pm29 200,400,401,403,404,503

swagger.runtime 200 · contentUrl? string nullable, expiresAt? date-time, mediaType? string nullable

web06 200 · contentUrl* string, expiresAt* date-time, mediaType* string

pm29 200 · contentUrl? string, expiresAt? date-time, mediaType? string

Mã lỗi · evidence_forbidden, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "contentUrl": "https://example.invalid/report",
  "expiresAt": "2026-12-16T00:00:00Z",
  "mediaType": "image/jpeg"
}
```


## CaseRouting

### CompanyMap · PM/SUP

`GET /api/v1/company/road-map`  
Swagger operationId · không khai báo

query · bbox? string, limit? int32, cursor? string, includeHistorical? boolean

header · If-None-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,409,503,304

swagger.runtime 200 · features? RoutingFeature[], unavailableRoutes? RoutingUnavailableRoute[], nextCursor? string nullable, snapshotVersion? string nullable, scannedRoutes? int32, scope? string nullable, type? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W07 · SUP

`GET /api/v1/cases/{caseId}/routing`  
Swagger operationId · không khai báo

PM29 · W07 · Phiên bản đoạn theo Report

path · caseId* uuid

query · reportId* uuid

HTTP theo nguồn · swagger.runtime 200,403,404,401,503 / web06 200,400,401,403,404,429,500,503,409,412 / pm29 200,400,401,403,404,503

swagger.runtime 200 · reportId? uuid, caseId? uuid, point? ReporterRoutingPoint, version? string nullable, photoFileIds? uuid[], candidates? ReporterRouteCandidate[], sourceId? uuid nullable, evaluationVersion? string nullable, caseCode? string nullable, reportCode? string nullable

web06 200 · reportId* uuid, caseId* uuid, point* object, version* string, photoFileIds* uuid[], candidates* object[], sourceId* uuid nullable, evaluationVersion* string

pm29 200 · reportId? uuid, caseId? uuid, evaluationVersion? string, candidates? object[]

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, source_not_ready, routing_source_stale

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "reportId": "70000000-0000-4000-8000-000000000007",
  "caseId": "70000000-0000-4000-8000-000000000008",
  "point": {
    "latitude": 10.77,
    "longitude": 106.7,
    "accuracyMeters": 8
  },
  "version": "AAAAAAAAAAE=",
  "photoFileIds": [
    "70000000-0000-4000-8000-000000000017"
  ],
  "candidates": [
    {
      "projectId": "70000000-0000-4000-8000-000000000001",
      "routeId": "70000000-0000-4000-8000-000000000200",
      "centerlineDistanceM": 0,
      "insideEnds": true,
      "eligible": true
    }
  ],
  "sourceId": "70000000-0000-4000-8000-000000000085",
  "evaluationVersion": "eval-demo-1"
}
```


### W08 · SUP

`POST /api/v1/cases/{caseId}/route`  
Swagger operationId · không khai báo

Body swagger.runtime? · reportId? uuid, projectId? uuid, routeId? uuid, evaluationVersion? string nullable

Body web06* · reportId* uuid, projectId* uuid, routeId* uuid, evaluationVersion* string

path · caseId* uuid

header · If-Match* string, Idempotency-Key* uuid

Mẫu gửi

```json
{
  "reportId": "70000000-0000-4000-8000-000000000007",
  "projectId": "70000000-0000-4000-8000-000000000001",
  "routeId": "70000000-0000-4000-8000-000000000200",
  "evaluationVersion": "eval-demo-1"
}
```


HTTP theo nguồn · swagger.runtime 200,400,403,404,409,412,422,428,401,503 / web06 200,422,400,401,403,404,429,500,503,428,409,412

swagger.runtime 200 · caseId? uuid, state? string nullable, version? string nullable

web06 200 · caseId* uuid, state* string, version* string

Mã lỗi · route_outside, gps_invalid, validation_error, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, supplement_pending, reference_scope_conflict, case_already_assigned, source_not_ready, concurrency_conflict, routing_evaluation_stale, routing_source_stale

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "caseId": "70000000-0000-4000-8000-000000000008",
  "state": "ROUTED",
  "version": "AAAAAAAAAAI="
}
```


### W10 · PM

`GET /api/v1/cases/{caseId}/verification`  
Swagger operationId · không khai báo

path · caseId* uuid

HTTP theo nguồn · swagger.runtime 200,401,503 / web06 200,400,401,403,404,429,500,503,409

swagger.runtime 200 · caseId? uuid, projectId? uuid, routeId? uuid nullable, version? string nullable, ready? boolean, readyPoints? int32, totalPoints? int32, suggestedOutcome? string nullable, defectIds? uuid[], evidenceIds? uuid[], reports? ReporterVerificationGroup[], caseCode? string nullable

web06 200 · caseId* uuid nullable, projectId* uuid nullable, routeId* uuid nullable, version* string, ready* boolean, readyPoints* integer, totalPoints* integer, reports* object[], suggestedOutcome* string=["CONFIRMED","NO_DEFECT","NEEDS_EVIDENCE"], defectIds* uuid[], evidenceIds* uuid[]

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, source_not_ready

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "caseId": "70000000-0000-4000-8000-000000000008",
  "projectId": "70000000-0000-4000-8000-000000000001",
  "routeId": "70000000-0000-4000-8000-000000000002",
  "version": "AAAAAAAAAAE=",
  "ready": true,
  "readyPoints": 1,
  "totalPoints": 1,
  "reports": [
    {
      "reportId": "70000000-0000-4000-8000-000000000007",
      "ready": true,
      "points": [
        {
          "pointId": "70000000-0000-4000-8000-000000000084",
          "point": {
            "latitude": 10.77,
            "longitude": 106.7,
            "accuracyMeters": 8
          },
          "taskId": "70000000-0000-4000-8000-000000000003",
          "resultId": "70000000-0000-4000-8000-000000000014",
          "outcome": "CONFIRMED",
          "sourceIds": [
            "70000000-0000-4000-8000-000000000084"
          ],
          "evidenceIds": [
            "70000000-0000-4000-8000-000000000410",
            "70000000-0000-4000-8000-000000000411",
            "70000000-0000-4000-8000-000000000412"
          ],
          "evidenceRefs": [
            {
              "sourceId": "70000000-0000-4000-8000-000000000084",
              "fileId": "70000000-0000-4000-8000-000000000310",
              "evidenceId": "70000000-0000-4000-8000-000000000410"
            },
            {
              "sourceId": "70000000-0000-4000-8000-000000000084",
              "fileId": "70000000-0000-4000-8000-000000000311",
              "evidenceId": "70000000-0000-4000-8000-000000000411"
            },
            {
              "sourceId": "70000000-0000-4000-8000-000000000084",
              "fileId": "70000000-0000-4000-8000-000000000312",
              "evidenceId": "70000000-0000-4000-8000-000000000412"
            }
          ],
          "ready": true,
          "missingReason": null,
          "reason": null,
          "defectIds": [
            "70000000-0000-4000-8000-000000000015"
          ],
          "roadSectionVersionId": "70000000-0000-4000-8000-000000000200"
        }
      ]
    }
  ],
  "defectIds": [
    "70000000-0000-4000-8000-000000000015"
  ],
  "evidenceIds": [
    "70000000-0000-4000-8000-000000000410",
    "70000000-0000-4000-8000-000000000411",
    "70000000-0000-4000-8000-000000000412"
  ],
  "suggestedOutcome": "CONFIRMED"
}
```


### W36 · SUP

`GET /api/v1/routing-inbox`  
Swagger operationId · không khai báo

query · limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200,400,403,401,503 / web06 200,400,401,403,404,429,500,503

swagger.runtime 200 · items? ReporterRoutingInboxItem[], nextCursor? string nullable

web06 200 · items* object[], nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "reportId": "70000000-0000-4000-8000-000000000007",
      "caseId": "70000000-0000-4000-8000-000000000008",
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8
      },
      "version": "AAAAAAAAAAE=",
      "state": "AWAITING_ROUTING"
    }
  ],
  "nextCursor": null
}
```


### W37 · PM

`GET /api/v1/projects/{projectId}/verification-inbox`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200,401,503 / web06 200,400,401,403,404,429,500,503

swagger.runtime 200 · items? ReporterVerificationInboxItem[], nextCursor? string nullable

web06 200 · items* object[], nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "reportId": "70000000-0000-4000-8000-000000000007",
      "caseId": "70000000-0000-4000-8000-000000000008",
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8
      },
      "version": "AAAAAAAAAAE=",
      "pointId": "70000000-0000-4000-8000-000000000084",
      "ready": false,
      "projectId": "70000000-0000-4000-8000-000000000001",
      "routeId": "70000000-0000-4000-8000-000000000002",
      "missingReason": "missing_result",
      "roadSectionVersionId": "70000000-0000-4000-8000-000000000200",
      "candidateRouteIds": [
        "70000000-0000-4000-8000-000000000002"
      ]
    }
  ],
  "nextCursor": null
}
```


### searchProjectVerificationInbox · PM

`GET /api/v1/projects/{projectId}/operations/verification-inbox`  
Swagger operationId · searchProjectVerificationInbox

PM29 · PM · Lọc điểm trước khi đếm Case và lấy trang

path · projectId* uuid

query · search? string, routeId? uuid, from? date-time, to? date-time, status? string=["OPEN","AWAITING_EVIDENCE","CONCLUDED","LINKED"], history? string=["ACTIVE","HISTORICAL","ALL"], limit? integer, cursor? string, ready? boolean, sort? string=["queuedAtAsc","queuedAtDesc","caseCodeAsc","caseCodeDesc","reportCodeAsc","reportCodeDesc","reportCountAsc","reportCountDesc"]

HTTP theo nguồn · swagger.runtime 200,400,403,401,503 / pm12 200,default / pm29 200,400,401,403,404,503 / pm13 200,401,403

swagger.runtime 200 · items? VerificationOperationsItem[], nextCursor? string nullable, distinctCaseCount? int32

pm12 200 · items? VerificationOperationsItem[], nextCursor? string nullable

pm29 200 · items? object[], nextCursor? string nullable, distinctCaseCount? integer

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### searchRoutingInbox · SUP

`GET /api/v1/operations/routing-inbox`  
Swagger operationId · searchRoutingInbox

PM29 · SUP · Ảnh từng Report đang chờ

query · search? string, limit? integer, cursor? string, sort? string=["queuedAtAsc","queuedAtDesc","caseCodeAsc","caseCodeDesc","reportCodeAsc","reportCodeDesc","reportCountAsc","reportCountDesc"]

HTTP theo nguồn · swagger.runtime 200,400,403,401,503 / pm12 200,default / pm29 200,400,401,403,404,503 / pm13 200,401,403

swagger.runtime 200 · items? RoutingOperationsItem[], nextCursor? string nullable

pm12 200 · items? RoutingOperationsItem[], nextCursor? string nullable

pm29 200 · items? object[], nextCursor? string nullable

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Cases

### Cases · PM/SUP

`GET /api/v1/cases`  
Swagger operationId · không khai báo

PM29 · Sắp xếp Case

query · projectId? uuid, status? string, pageSize? integer, cursor? string, search? string, sort? string=["createdAtAsc","createdAtDesc","caseCodeAsc","caseCodeDesc","reportCountAsc","reportCountDesc"]

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,503,500 / pm29 200,400,401,403,404,503 / pm13 200,401,403

swagger.runtime 200 · items? InternalCaseDto[], nextCursor? string nullable

pm29 200 · items? object[], nextCursor? string nullable

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W11 · PM

`POST /api/v1/cases/{caseId}/conclusions`  
Swagger operationId · không khai báo

Body swagger.runtime* · outcome? string=["CONFIRMED","NO_DEFECT","NEEDS_EVIDENCE"] nullable, defectIds? uuid[], evidenceIds? uuid[], reason? string nullable

Body web06* · outcome? string=["CONFIRMED","NO_DEFECT","NEEDS_EVIDENCE"] nullable, defectIds? uuid[], evidenceIds? uuid[], reason? string nullable

path · caseId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "outcome": "CONFIRMED",
  "defectIds": [
    "70000000-0000-4000-8000-000000000015"
  ],
  "evidenceIds": [
    "70000000-0000-4000-8000-000000000410",
    "70000000-0000-4000-8000-000000000411",
    "70000000-0000-4000-8000-000000000412"
  ],
  "reason": "Đã kiểm tra đúng điểm"
}
```


HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412,428,503,500,415 / web06 200,409,400,401,403,404,429,500,503,428,422,412

swagger.runtime 200 · id? uuid, projectId? uuid nullable, status? string nullable, version? string nullable, reportIds? uuid[], defectIds? uuid[], verificationMethod? string nullable, warrantyRouting? string nullable, conclusion? CaseConclusionViewDto, createdAt? date-time, caseCode? string nullable, routingDisposition? RoutingDispositionView, routingSource? RoutingTriageSourceView

web06 200 · id? uuid, projectId? uuid nullable, status? string nullable, version? string nullable, reportIds? uuid[], defectIds? uuid[], verificationMethod? string nullable, warrantyRouting? string nullable, conclusion? CaseConclusionViewDto, createdAt? date-time, routingDisposition? RoutingDispositionView, routingSource? RoutingTriageSourceView

Mã lỗi · source_not_ready, idempotency_conflict, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "id": "70000000-0000-4000-8000-000000000008",
  "projectId": "70000000-0000-4000-8000-000000000001",
  "status": "CONCLUDED",
  "version": "AAAAAAAAAAI=",
  "reportIds": [
    "70000000-0000-4000-8000-000000000007"
  ],
  "defectIds": [
    "70000000-0000-4000-8000-000000000015"
  ],
  "verificationMethod": "FIELD",
  "warrantyRouting": "UNKNOWN",
  "conclusion": {
    "id": "70000000-0000-4000-8000-000000000176",
    "outcome": "CONFIRMED",
    "reason": "Đã kiểm tra đúng điểm",
    "concludedAt": "2026-12-13T04:00:00Z",
    "defectIds": [
      "70000000-0000-4000-8000-000000000015"
    ],
    "evidenceIds": [
      "70000000-0000-4000-8000-000000000175"
    ]
  },
  "createdAt": "2026-12-13T01:03:00Z"
}
```


### W45 · PM

`POST /api/v1/cases/{caseId}/publications`  
Swagger operationId · không khai báo

Body swagger.runtime* · reportIds? uuid[], defectIds? uuid[], evidenceIds? uuid[], summary? string nullable, repairProgressStatus? string=["NOT_STARTED","IN_PROGRESS","ACCEPTED",null] nullable

Body web06* · reportIds* uuid[], defectIds* uuid[], evidenceIds* uuid[], summary* string, repairProgressStatus* string=["NOT_STARTED","IN_PROGRESS","ACCEPTED"]

path · caseId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu gửi

```json
{
  "reportIds": [
    "70000000-0000-4000-8000-000000004101"
  ],
  "defectIds": [
    "70000000-0000-4000-8000-000000000015"
  ],
  "evidenceIds": [],
  "summary": "Đã nghiệm thu sửa chữa.",
  "repairProgressStatus": "ACCEPTED"
}
```


HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,428,503,500,415 / web06 201,401,403,404,503,400,409,412,428

swagger.runtime 201 · id? uuid, caseId? uuid, status? string nullable, version? string nullable

web06 201 · id* uuid, caseId* uuid, status* string, version* string

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "id": "70000000-0000-4000-8000-000000004100",
  "caseId": "70000000-0000-4000-8000-000000004000",
  "status": "PUBLISHED",
  "version": "AAAAAAAAAAM="
}
```


### W46 · PM

`GET /api/v1/cases/{caseId}`  
Swagger operationId · không khai báo

path · caseId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,412,503,500 / web06 200,401,403,404,503

swagger.runtime 200 · id? uuid, projectId? uuid nullable, status? string nullable, version? string nullable, reportIds? uuid[], defectIds? uuid[], verificationMethod? string nullable, warrantyRouting? string nullable, conclusion? CaseConclusionViewDto, createdAt? date-time, caseCode? string nullable, routingDisposition? RoutingDispositionView, routingSource? RoutingTriageSourceView

web06 200 · id* uuid, projectId* uuid nullable, status* string, version* string, reportIds* uuid[], defectIds* uuid[], verificationMethod* string nullable, warrantyRouting* string, createdAt* date-time, conclusion? object, routingDisposition? object, routingSource? object

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## CrewTaskRoutes

### RouteCreate · PM

`POST /api/v1/projects/{projectId}/routes`  
Swagger operationId · CreateProjectRoute

Body swagger.runtime? · sections? ProjectRouteSelectionDto[]

path · projectId* string

header · Idempotency-Key? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201

swagger.runtime 201 · routeId? uuid, geometryVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### RouteList · PM/SUP

`GET /api/v1/projects/{projectId}/routes`  
Swagger operationId · ListProjectRoutes

path · projectId* string

query · cursor? string, limit? string

HTTP theo nguồn · swagger.runtime 200

swagger.runtime 200 · items? ProjectRouteItemDto[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### RouteReplace · PM

`PUT /api/v1/projects/{projectId}/routes/{routeId}`  
Swagger operationId · ReplaceProjectRoute

Body swagger.runtime? · sections? ProjectRouteSelectionDto[]

path · projectId* string, routeId* string

header · Idempotency-Key? string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200

swagger.runtime 200 · routeId? uuid, geometryVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### RouteSources · PM

`GET /api/v1/projects/{projectId}/route-candidates`  
Swagger operationId · ListRouteCandidates

path · projectId* string

query · cursor? string, limit? string

HTTP theo nguồn · swagger.runtime 200

swagger.runtime 200 · items? ProjectRouteCandidateDto[], nextCursor? uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W39 · PM/SUP

`GET /api/v1/projects/{projectId}/routes/{routeId}`  
Swagger operationId · W39

path · projectId* uuid, routeId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

swagger.runtime 200 · routeId? uuid, geometryVersion? string nullable, centerline? double[][], sections? CrewTaskRouteSectionDto[], warrantyEndsAt? date-time, requiredStrips? CrewTaskRouteStripDto[], sourceCurrent? boolean nullable

web06 200 · routeId* uuid, geometryVersion* string, centerline* number[][], sections* object[], warrantyEndsAt* date-time, requiredStrips? object[]

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W40 · PM

`GET /api/v1/projects/{projectId}/assignees`  
Swagger operationId · W40

path · projectId* string

query · routeId? string, role? string, cursor? string, limit? string, search? string, sort? string

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503 / pm12 200,default

swagger.runtime 200 · items? ProjectEligibleAssigneeDto[], nextCursor? string nullable

web06 200 · items* object[], nextCursor* string nullable

pm12 200 · items? ProjectEligibleAssigneeDto[], nextCursor? string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "userId": "70000000-0000-4000-8000-000000000004",
      "displayName": "Crew A"
    },
    {
      "userId": "70000000-0000-4000-8000-000000000005",
      "displayName": "Crew B"
    }
  ],
  "nextCursor": null
}
```


## CrewTasks

### CrewTaskEvidenceContent · PM

`GET /api/v1/projects/{projectId}/crew-tasks/{taskId}/evidence/{fileId}/content`  
Swagger operationId · CrewTaskEvidenceContent

path · projectId* uuid, taskId* uuid, fileId* uuid

query · proof* string

HTTP theo nguồn · swagger.runtime 200 / pm11 200,401,403,404

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

### M06 · PM

`GET /api/v1/projects/{projectId}/crew-tasks/{taskId}/evidence/{fileId}`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid, fileId* uuid

HTTP theo nguồn · swagger.runtime 200 / pm11 200,401,403,404

pm11 200 · contentUrl* string, expiresAt* date-time, mediaType* string, checksumSha256* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W17 · PM/SUP

`GET /api/v1/projects/{projectId}/crew-tasks`  
Swagger operationId · không khai báo

path · projectId* uuid

query · routeId* uuid, cursor? string, limit? integer, crewId? uuid, search? string

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

web06 200 · items* object[], heldByTaskId* uuid, nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "taskId": "70000000-0000-4000-8000-000000000003",
      "projectId": "70000000-0000-4000-8000-000000000001",
      "routeId": "70000000-0000-4000-8000-000000000002",
      "kind": "MEASURE",
      "state": "OFFERED",
      "assignmentId": "70000000-0000-4000-8000-000000000006",
      "crewId": "70000000-0000-4000-8000-000000000004",
      "revisionId": "70000000-0000-4000-8000-000000000010",
      "assignedAt": "2026-12-13T00:00:00Z",
      "endsAt": "2026-12-16T00:00:00Z",
      "transferCount": 0,
      "version": "AAAAAAAAAAE=",
      "actions": [
        "REASSIGN"
      ],
      "overdue": false,
      "routeReleased": false,
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": null,
        "receivedAt": null,
        "workLate": null,
        "syncLate": null,
        "lateReason": null
      },
      "packageId": null
    }
  ],
  "heldByTaskId": "70000000-0000-4000-8000-000000000003",
  "nextCursor": null
}
```


### W18 · PM/SUP

`GET /api/v1/projects/{projectId}/crew-tasks/{taskId}`  
Swagger operationId · không khai báo

Đọc thêm contracts/b09.json cho verificationTargets.

path · projectId* uuid, taskId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503 / pm11 200,400,401,403,404,429,500,503 / pm29 200 / pm13 200,401,403

web06 200 · taskId* uuid, projectId* uuid, routeId* uuid, kind* string, state* string, assignmentId* uuid, crewId* uuid, revisionId* uuid, assignedAt* date-time, endsAt* date-time, transferCount* integer, version* string, actions* string[], defects* object[], pendingCount* integer, overdue* boolean, routeReleased* boolean, timing* object, heldByTaskId* uuid, history* object[], packageId* uuid nullable

pm11 200 · taskId* uuid, projectId* uuid, routeId* uuid, kind* string, state* string, assignmentId* uuid nullable, crewId* uuid nullable, revisionId* uuid nullable, assignedAt* date-time nullable, endsAt* date-time, transferCount* integer, version* string, actions* string[], defects* object[], pendingCount* integer, overdue* boolean, routeReleased* boolean, timing* object, heldByTaskId* uuid nullable, history* object[], packageId* uuid nullable, incidents? CrewIncidentW18[]

pm29 200 · title? string nullable, crewName? string nullable, crewId? uuid nullable, revisionId? uuid nullable, policyRevisionNo? integer nullable

pm13 200 · taskCode? string nullable, heldByTaskCode? string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W18IncidentConclude · PM

`POST /api/v1/projects/{projectId}/crew-tasks/{taskId}/incidents/{incidentId}/conclude`  
Swagger operationId · không khai báo

Body swagger.runtime? · decision? string nullable, reason? string nullable, severity? string nullable

Body pm11* · decision* string=["CONDITION_REPAIRED","NEEDS_NORMAL"], reason* string, severity? string nullable

path · projectId* uuid, taskId* uuid, incidentId* uuid

header · If-Match* string, Idempotency-Key* uuid

Mẫu gửi

```json
{
  "decision": "CONDITION_REPAIRED",
  "reason": "Bộ ảnh hiện trạng xác nhận vị trí đã sửa."
}
```


HTTP theo nguồn · swagger.runtime 200 / pm11 200,400,401,403,404,409,412,422,428,503

pm11 200 · incidentId* uuid, clientResultId* uuid, defectId? uuid nullable, localDefectId? uuid nullable, verificationTargetId? uuid nullable, code? string, state* string=["OPEN","VERIFY_REQUIRED","REVIEW_REQUIRED","CONCLUDED","RECOVERED"], reason* string, rejectionCode? string, decision? string nullable, beforeLockProven* boolean, verificationAttemptId? uuid nullable, requestedAt? date-time nullable, point? object nullable, conditionEvidence* object[], actions* string=["REQUEST_VERIFICATION","CONCLUDE"][], version* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W18IncidentRequestVerification · PM

`POST /api/v1/projects/{projectId}/crew-tasks/{taskId}/incidents/{incidentId}/request-verification`  
Swagger operationId · không khai báo

Body swagger.runtime? · reason? string nullable

Body pm11* · reason* string

path · projectId* uuid, taskId* uuid, incidentId* uuid

header · If-Match* string, Idempotency-Key* uuid

Mẫu gửi

```json
{
  "reason": "Xác minh lại hiện trạng tại vị trí có sự cố bộ ảnh trước."
}
```


HTTP theo nguồn · swagger.runtime 200 / pm11 200,400,401,403,404,409,412,422,428,503

pm11 200 · incidentId* uuid, clientResultId* uuid, defectId? uuid nullable, localDefectId? uuid nullable, verificationTargetId? uuid nullable, code? string, state* string=["OPEN","VERIFY_REQUIRED","REVIEW_REQUIRED","CONCLUDED","RECOVERED"], reason* string, rejectionCode? string, decision? string nullable, beforeLockProven* boolean, verificationAttemptId? uuid nullable, requestedAt? date-time nullable, point? object nullable, conditionEvidence* object[], actions* string=["REQUEST_VERIFICATION","CONCLUDE"][], version* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W19 · PM

`POST /api/v1/projects/{projectId}/crew-tasks`  
Swagger operationId · không khai báo

Body swagger.runtime? · kind? string nullable, routeId? uuid, defectIds? uuid[], verificationTargets? CrewTaskTargetInput[], endsAt? date-time

Body web06* · kind* string=["SURVEY","MEASURE","FIELD"], routeId* uuid, defectIds* uuid[], verificationTargets* ?[], endsAt* date-time

Body pm11* · kind* string=["SURVEY","MEASURE","FIELD"], routeId* uuid, defectIds* uuid[], verificationTargets* ?[], endsAt* date-time

path · projectId* uuid

header · Idempotency-Key* uuid

Mẫu gửi

```json
{
  "kind": "MEASURE",
  "routeId": "10000000-0000-4000-8000-000000000002",
  "defectIds": [
    "20000000-0000-4000-8000-000000000001",
    "20000000-0000-4000-8000-000000000002",
    "20000000-0000-4000-8000-000000000003",
    "20000000-0000-4000-8000-000000000004",
    "20000000-0000-4000-8000-000000000005"
  ],
  "verificationTargets": [],
  "endsAt": "2026-12-17T12:00:00Z"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 201,409,422,400,401,403,404,429,500,503,428 / pm11 201,409,422,400,401,403,404,429,500,503,428

web06 201 · taskId* uuid, state* string, version* string

pm11 201 · taskId* uuid, state* string, version* string

Mã lỗi · policy_incomplete, invalid_scope, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "taskId": "70000000-0000-4000-8000-000000000003",
  "state": "DRAFT",
  "version": "AAAAAAAAAAE="
}
```


### W20 · PM

`POST /api/v1/projects/{projectId}/crew-tasks/{taskId}/assign`  
Swagger operationId · không khai báo

Body swagger.runtime? · crewId? uuid, expectedRevisionId? uuid

Body web06* · crewId* uuid, expectedRevisionId* uuid

Body pm11* · crewId* uuid, expectedRevisionId* uuid

path · projectId* uuid, taskId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "crewId": "70000000-0000-4000-8000-000000000004",
  "expectedRevisionId": "70000000-0000-4000-8000-000000000010"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,400,401,403,404,429,500,503,428,422,412 / pm11 200,409,400,401,403,404,429,500,503,428,422,412

web06 200 · taskId* uuid, projectId* uuid, routeId* uuid, kind* string, state* string, assignmentId* uuid, crewId* uuid, revisionId* uuid, assignedAt* date-time, endsAt* date-time, transferCount* integer, version* string, actions* string[]

pm11 200 · taskId* uuid, projectId* uuid, routeId* uuid, kind* string, state* string, assignmentId* uuid, crewId* uuid, revisionId* uuid, assignedAt* date-time, endsAt* date-time, transferCount* integer, version* string, actions* string[]

Mã lỗi · policy_incomplete, stale_policy, route_busy, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "taskId": "70000000-0000-4000-8000-000000000003",
  "projectId": "70000000-0000-4000-8000-000000000001",
  "routeId": "70000000-0000-4000-8000-000000000002",
  "kind": "MEASURE",
  "state": "OFFERED",
  "assignmentId": "70000000-0000-4000-8000-000000000006",
  "crewId": "70000000-0000-4000-8000-000000000004",
  "revisionId": "70000000-0000-4000-8000-000000000010",
  "assignedAt": "2026-12-13T00:00:00Z",
  "endsAt": "2026-12-16T00:00:00Z",
  "transferCount": 0,
  "version": "AAAAAAAAAAI=",
  "actions": [
    "REASSIGN"
  ]
}
```


### W21 · PM

`POST /api/v1/projects/{projectId}/crew-tasks/{taskId}/reassign`  
Swagger operationId · không khai báo

Body swagger.runtime? · newCrewId? uuid, contactConfirmed? boolean

Body web06* · newCrewId* uuid, contactConfirmed* boolean=[true]

path · projectId* uuid, taskId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "newCrewId": "70000000-0000-4000-8000-000000000005",
  "contactConfirmed": true
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,422,400,401,403,404,429,500,503,428,412

web06 200 · taskId* uuid, projectId* uuid, routeId* uuid, kind* string, state* string, assignmentId* uuid, crewId* uuid, revisionId* uuid, assignedAt* date-time, endsAt* date-time, transferCount* integer, version* string, actions* string[]

Mã lỗi · already_accepted, transfer_exhausted, invalid_crew, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "taskId": "70000000-0000-4000-8000-000000000003",
  "projectId": "70000000-0000-4000-8000-000000000001",
  "routeId": "70000000-0000-4000-8000-000000000002",
  "kind": "MEASURE",
  "state": "OFFERED",
  "assignmentId": "70000000-0000-4000-8000-000000000072",
  "crewId": "70000000-0000-4000-8000-000000000005",
  "revisionId": "70000000-0000-4000-8000-000000000010",
  "assignedAt": "2026-12-13T00:00:00Z",
  "endsAt": "2026-12-16T00:00:00Z",
  "transferCount": 1,
  "version": "AAAAAAAAAAI=",
  "actions": []
}
```


### W22 · PM/SUP

`GET /api/v1/projects/{projectId}/results`  
Swagger operationId · không khai báo

path · projectId* uuid

query · taskId* uuid, cursor? string, limit? integer

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503 / pm11 200,400,401,403,404,429,500,503

web06 200 · items* object[], normalReviewReady* boolean, nextCursor* string nullable

pm11 200 · items* object[], normalReviewReady* boolean, nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "resultId": "70000000-0000-4000-8000-000000000014",
      "taskId": "70000000-0000-4000-8000-000000000003",
      "defectId": "70000000-0000-4000-8000-000000000015",
      "kind": "FAST_TRACK",
      "code": "POTHOLE",
      "revisionId": "70000000-0000-4000-8000-000000000010",
      "measurements": {
        "lengthMm": 500,
        "widthMm": 300,
        "depthMm": 40,
        "volumeM3": "0.006000000",
        "checklist": {
          "LOCALIZED": true,
          "BASE_SOUND": true,
          "NO_JOINT_DAMAGE": true,
          "SAFE": true,
          "METHOD_READY": true
        }
      },
      "before": [
        {
          "fileId": "70000000-0000-4000-8000-000000000400",
          "capture": {
            "latitude": 10.77,
            "longitude": 106.7,
            "accuracyMeters": 8,
            "capturedAt": "2026-12-13T01:00:00Z"
          },
          "captureOriginId": "70000000-0000-4000-8000-000000000070"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000401",
          "capture": {
            "latitude": 10.77,
            "longitude": 106.7,
            "accuracyMeters": 8,
            "capturedAt": "2026-12-13T01:00:08Z"
          },
          "captureOriginId": "70000000-0000-4000-8000-000000001401"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000402",
          "capture": {
            "latitude": 10.77,
            "longitude": 106.7,
            "accuracyMeters": 8,
            "capturedAt": "2026-12-13T01:00:16Z"
          },
          "captureOriginId": "70000000-0000-4000-8000-000000001402"
        }
      ],
      "after": [
        {
          "fileId": "70000000-0000-4000-8000-000000000403",
          "capturedAt": "2026-12-13T02:00:00Z",
          "captureOriginId": "70000000-0000-4000-8000-000000001403"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000404",
          "capturedAt": "2026-12-13T02:00:08Z",
          "captureOriginId": "70000000-0000-4000-8000-000000001404"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000405",
          "capturedAt": "2026-12-13T02:00:16Z",
          "captureOriginId": "70000000-0000-4000-8000-000000001405"
        }
      ],
      "state": "PENDING_PM",
      "version": "AAAAAAAAAAE=",
      "evidenceRefs": [
        {
          "fileId": "70000000-0000-4000-8000-000000000400",
          "sourceId": "70000000-0000-4000-8000-000000002400"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000401",
          "sourceId": "70000000-0000-4000-8000-000000002401"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000402",
          "sourceId": "70000000-0000-4000-8000-000000002402"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000403",
          "sourceId": "70000000-0000-4000-8000-000000002403"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000404",
          "sourceId": "70000000-0000-4000-8000-000000002404"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000405",
          "sourceId": "70000000-0000-4000-8000-000000002405"
        }
      ],
      "severity": "MEDIUM",
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": "2026-12-13T02:00:00Z",
        "receivedAt": "2026-12-13T02:12:00Z",
        "workLate": false,
        "syncLate": false,
        "lateReason": null
      },
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8,
        "capturedAt": "2026-12-13T01:00:00Z"
      },
      "canReview": true
    }
  ],
  "normalReviewReady": false,
  "nextCursor": null
}
```


### W23 · PM

`POST /api/v1/projects/{projectId}/results/{resultId}/review`  
Swagger operationId · không khai báo

Body swagger.runtime? · decision? string nullable, reason? string nullable, severity? string nullable

Body web06* · decision* string=["ACCEPT","VERIFY_AGAIN","TO_NORMAL"], reason* string, severity? string

Body pm11* · decision* string=["ACCEPT","VERIFY_AGAIN","TO_NORMAL"], reason* string, severity? string

path · projectId* uuid, resultId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "decision": "ACCEPT",
  "reason": "Đủ hồ sơ",
  "severity": "MEDIUM"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,422,400,401,403,404,429,500,503,428,412 / pm11 200,409,422,400,401,403,404,429,500,503,428,412

web06 200 · resultId* uuid, state* string, defectId* uuid, version* string, severity* string, sourceResultId? uuid, pointId? uuid

pm11 200 · resultId* uuid, state* string, defectId* uuid, version* string, severity* string, sourceResultId? uuid, pointId? uuid

Mã lỗi · result_not_ready, reason_required, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "resultId": "70000000-0000-4000-8000-000000000014",
  "state": "ACCEPTED",
  "defectId": "70000000-0000-4000-8000-000000000015",
  "version": "AAAAAAAAAAI=",
  "severity": "MEDIUM"
}
```


### W24 · PM/SUP

`GET /api/v1/projects/{projectId}/repair-packages/submissions`  
Swagger operationId · không khai báo

path · projectId* uuid

query · cursor? string, limit? integer

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

web06 200 · items* object[], nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "packageId": "70000000-0000-4000-8000-000000000009",
      "planRevisionId": "70000000-0000-4000-8000-000000000013",
      "state": "SUBMITTED",
      "version": "AAAAAAAAAAE="
    }
  ],
  "nextCursor": null
}
```


### W25 · PM

`POST /api/v1/projects/{projectId}/repair-packages/submissions`  
Swagger operationId · không khai báo

Body swagger.runtime? · routeId? uuid, items? NormalPlanItemInput[], fastTrackResultIds? uuid[], previousRevisionId? uuid nullable

Body web06* · routeId* uuid, items* object[], fastTrackResultIds* uuid[], previousRevisionId? uuid nullable

path · projectId* uuid

header · Idempotency-Key* uuid

Mẫu gửi

```json
{
  "routeId": "70000000-0000-4000-8000-000000000002",
  "items": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "method": "DEMO-NORMAL-01",
      "feasible": true,
      "checkIds": [
        "PROOF"
      ]
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "method": "DEMO-NORMAL-02",
      "feasible": true,
      "checkIds": [
        "PROOF"
      ]
    }
  ],
  "fastTrackResultIds": [
    "70000000-0000-4000-8000-000000000086"
  ],
  "previousRevisionId": null
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 201,422,409,400,401,403,404,429,500,503,428

web06 201 · routeId* uuid, items* object[], fastTrackResultIds* uuid[], packageId* uuid, planRevisionId* uuid, state* string, version* string

Mã lỗi · plan_invalid, result_not_ready, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "routeId": "70000000-0000-4000-8000-000000000002",
  "items": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "method": "DEMO-NORMAL-01",
      "feasible": true,
      "checkIds": [
        "PROOF"
      ]
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "method": "DEMO-NORMAL-02",
      "feasible": true,
      "checkIds": [
        "PROOF"
      ]
    }
  ],
  "fastTrackResultIds": [
    "70000000-0000-4000-8000-000000000086"
  ],
  "packageId": "70000000-0000-4000-8000-000000000009",
  "planRevisionId": "70000000-0000-4000-8000-000000000013",
  "state": "SUBMITTED",
  "version": "AAAAAAAAAAE="
}
```


### W26 · PM/SUP

`GET /api/v1/projects/{projectId}/repair-packages/{packageId}`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

web06 200 · routeId* uuid, items* object[], fastTrackResultIds* uuid[], packageId* uuid, planRevisionId* uuid, state* string, version* string, defects* object[], fastTrackSummary* object[], comments* object[], evidenceRefs* object[], withdrawal? object nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "routeId": "70000000-0000-4000-8000-000000000002",
  "items": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "method": "DEMO-NORMAL-01",
      "feasible": true,
      "checkIds": [
        "PROOF"
      ]
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "method": "DEMO-NORMAL-02",
      "feasible": true,
      "checkIds": [
        "PROOF"
      ]
    }
  ],
  "fastTrackResultIds": [
    "70000000-0000-4000-8000-000000000086"
  ],
  "packageId": "70000000-0000-4000-8000-000000000009",
  "planRevisionId": "70000000-0000-4000-8000-000000000013",
  "state": "SUBMITTED",
  "version": "AAAAAAAAAAE=",
  "defects": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "code": "POTHOLE",
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8
      },
      "photoFileIds": [
        "70000000-0000-4000-8000-000000000017"
      ],
      "severity": "MEDIUM"
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "code": "LONGITUDINAL_CRACK",
      "point": {
        "latitude": 10.77,
        "longitude": 106.701,
        "accuracyMeters": 8
      },
      "photoFileIds": [
        "70000000-0000-4000-8000-000000000018"
      ],
      "severity": "LOW"
    }
  ],
  "fastTrackSummary": [
    {
      "resultId": "70000000-0000-4000-8000-000000000086",
      "state": "ACCEPTED"
    }
  ],
  "comments": [],
  "evidenceRefs": [
    {
      "fileId": "70000000-0000-4000-8000-000000000017",
      "sourceId": "70000000-0000-4000-8000-000000000088"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000018",
      "sourceId": "70000000-0000-4000-8000-000000000087"
    }
  ]
}
```


### W27 · SUP

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/decision`  
Swagger operationId · không khai báo

Body swagger.runtime? · planRevisionId? uuid, items? NormalPlanReviewItemInput[]

Body web06* · planRevisionId* uuid, items* object[]

path · projectId* uuid, packageId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "planRevisionId": "70000000-0000-4000-8000-000000000013",
  "items": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "decision": "PASS",
      "reason": null
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "decision": "RETURN",
      "reason": "Bổ sung phương án"
    }
  ]
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,422,400,401,403,404,429,500,503,428,409,412

web06 200 · packageId* uuid, planRevisionId* uuid, state* string, version* string

Mã lỗi · plan_invalid, reason_required, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "packageId": "70000000-0000-4000-8000-000000000009",
  "planRevisionId": "70000000-0000-4000-8000-000000000013",
  "state": "RETURNED",
  "version": "AAAAAAAAAAI="
}
```


### W28 · PM

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/dispatch`  
Swagger operationId · không khai báo

Body swagger.runtime? · planRevisionId? uuid, crewId? uuid, expectedRevisionId? uuid, endsAt? date-time

Body web06* · planRevisionId* uuid, crewId* uuid, expectedRevisionId* uuid, endsAt* date-time

path · projectId* uuid, packageId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "planRevisionId": "70000000-0000-4000-8000-000000000013",
  "crewId": "70000000-0000-4000-8000-000000000004",
  "expectedRevisionId": "70000000-0000-4000-8000-000000000010",
  "endsAt": "2026-12-16T00:00:00Z"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 201,409,400,401,403,404,429,500,503,428,422,412

web06 201 · taskId* uuid, projectId* uuid, routeId* uuid, kind* string, state* string, assignmentId* uuid, crewId* uuid, revisionId* uuid, assignedAt* date-time, endsAt* date-time, transferCount* integer, version* string, actions* string[], packageId* uuid

Mã lỗi · plan_not_approved, policy_incomplete, stale_policy, route_busy, warranty_not_active, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "taskId": "70000000-0000-4000-8000-000000000003",
  "projectId": "70000000-0000-4000-8000-000000000001",
  "routeId": "70000000-0000-4000-8000-000000000002",
  "kind": "NORMAL",
  "state": "OFFERED",
  "assignmentId": "70000000-0000-4000-8000-000000000006",
  "crewId": "70000000-0000-4000-8000-000000000004",
  "revisionId": "70000000-0000-4000-8000-000000000010",
  "assignedAt": "2026-12-13T00:00:00Z",
  "endsAt": "2026-12-16T00:00:00Z",
  "transferCount": 0,
  "version": "AAAAAAAAAAE=",
  "actions": [
    "REASSIGN"
  ],
  "packageId": "70000000-0000-4000-8000-000000000009"
}
```


### W29 · PM/SUP

`GET /api/v1/projects/{projectId}/repair-packages/{packageId}/execution`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

web06 200 · taskId* uuid, packageId* uuid, round* integer, submittedCount* integer, total* integer, normalReviewReady* boolean, rows* object[], version* string, evidenceRefs* object[], nextEndsAt* date-time nullable, routeReleased* boolean, timing* object nullable, planRevisionId* uuid, state* string, acceptedCount* integer, currentRoundRequiredCount* integer, currentRoundReceivedCount* integer, canConfirm* boolean, history* object[], rounds* object[], submittedAt* date-time nullable, dueAt* date-time, closedAt* date-time nullable, closedBy* uuid nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "taskId": "70000000-0000-4000-8000-000000000003",
  "packageId": "70000000-0000-4000-8000-000000000009",
  "round": 1,
  "submittedCount": 2,
  "total": 2,
  "normalReviewReady": true,
  "rows": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "attemptId": "70000000-0000-4000-8000-000000000024",
      "afterFileIds": [
        "70000000-0000-4000-8000-000000000121",
        "70000000-0000-4000-8000-000000000414",
        "70000000-0000-4000-8000-000000000415"
      ],
      "distanceM": 78,
      "gpsStatus": "WARNING",
      "state": "SUBMITTED",
      "version": "AAAAAAAAAAE=",
      "beforeFileIds": [
        "70000000-0000-4000-8000-000000000111",
        "70000000-0000-4000-8000-000000000411",
        "70000000-0000-4000-8000-000000000412"
      ],
      "severity": "MEDIUM",
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": "2026-12-13T02:00:00Z",
        "receivedAt": "2026-12-13T02:12:00Z",
        "workLate": false,
        "syncLate": false,
        "lateReason": null
      },
      "resultId": "70000000-0000-4000-8000-000000002911",
      "round": 1,
      "kind": "NORMAL",
      "inherited": false,
      "canReview": true,
      "sourceResultId": null,
      "pointId": null,
      "previousAttemptId": null,
      "reason": null,
      "reviewedAt": null,
      "reviewedBy": null,
      "evidenceRefs": [
        {
          "fileId": "70000000-0000-4000-8000-000000000111",
          "sourceId": "70000000-0000-4000-8000-000000002111"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000411",
          "sourceId": "70000000-0000-4000-8000-000000002411"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000412",
          "sourceId": "70000000-0000-4000-8000-000000002412"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000121",
          "sourceId": "70000000-0000-4000-8000-000000002121"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000414",
          "sourceId": "70000000-0000-4000-8000-000000002414"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000415",
          "sourceId": "70000000-0000-4000-8000-000000002415"
        }
      ],
      "normalWarnings": [
        {
          "fileId": "70000000-0000-4000-8000-000000000121",
          "distanceMeters": 78
        }
      ]
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "attemptId": "70000000-0000-4000-8000-000000000065",
      "afterFileIds": [
        "70000000-0000-4000-8000-000000000122",
        "70000000-0000-4000-8000-000000000424",
        "70000000-0000-4000-8000-000000000425"
      ],
      "distanceM": null,
      "gpsStatus": "MATCH",
      "state": "SUBMITTED",
      "version": "AAAAAAAAAAE=",
      "beforeFileIds": [
        "70000000-0000-4000-8000-000000000112",
        "70000000-0000-4000-8000-000000000421",
        "70000000-0000-4000-8000-000000000422"
      ],
      "severity": "LOW",
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": "2026-12-13T02:00:00Z",
        "receivedAt": "2026-12-13T02:12:00Z",
        "workLate": false,
        "syncLate": false,
        "lateReason": null
      },
      "resultId": "70000000-0000-4000-8000-000000002912",
      "round": 1,
      "kind": "NORMAL",
      "inherited": false,
      "canReview": true,
      "sourceResultId": null,
      "pointId": null,
      "previousAttemptId": null,
      "reason": null,
      "reviewedAt": null,
      "reviewedBy": null,
      "evidenceRefs": [
        {
          "fileId": "70000000-0000-4000-8000-000000000112",
          "sourceId": "70000000-0000-4000-8000-000000002112"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000421",
          "sourceId": "70000000-0000-4000-8000-000000002421"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000422",
          "sourceId": "70000000-0000-4000-8000-000000002422"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000122",
          "sourceId": "70000000-0000-4000-8000-000000002122"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000424",
          "sourceId": "70000000-0000-4000-8000-000000002424"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000425",
          "sourceId": "70000000-0000-4000-8000-000000002425"
        }
      ],
      "normalWarnings": []
    }
  ],
  "version": "AAAAAAAAAAE=",
  "evidenceRefs": [
    {
      "fileId": "70000000-0000-4000-8000-000000000111",
      "sourceId": "70000000-0000-4000-8000-000000002111"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000411",
      "sourceId": "70000000-0000-4000-8000-000000002411"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000412",
      "sourceId": "70000000-0000-4000-8000-000000002412"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000121",
      "sourceId": "70000000-0000-4000-8000-000000002121"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000414",
      "sourceId": "70000000-0000-4000-8000-000000002414"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000415",
      "sourceId": "70000000-0000-4000-8000-000000002415"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000112",
      "sourceId": "70000000-0000-4000-8000-000000002112"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000421",
      "sourceId": "70000000-0000-4000-8000-000000002421"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000422",
      "sourceId": "70000000-0000-4000-8000-000000002422"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000122",
      "sourceId": "70000000-0000-4000-8000-000000002122"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000424",
      "sourceId": "70000000-0000-4000-8000-000000002424"
    },
    {
      "fileId": "70000000-0000-4000-8000-000000000425",
      "sourceId": "70000000-0000-4000-8000-000000002425"
    }
  ],
  "nextEndsAt": null,
  "routeReleased": false,
  "timing": {
    "dueAt": "2026-12-16T00:00:00Z",
    "finishedAt": "2026-12-13T02:05:00Z",
    "receivedAt": "2026-12-16T01:20:00Z",
    "workLate": false,
    "syncLate": true,
    "lateReason": null
  },
  "planRevisionId": "70000000-0000-4000-8000-000000000010",
  "state": "DISPATCHED",
  "acceptedCount": 0,
  "canConfirm": false,
  "submittedAt": "2026-12-16T01:20:00Z",
  "dueAt": "2026-12-16T00:00:00Z",
  "closedAt": null,
  "closedBy": null,
  "currentRoundRequiredCount": 2,
  "currentRoundReceivedCount": 2,
  "history": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "attemptId": "70000000-0000-4000-8000-000000000024",
      "afterFileIds": [
        "70000000-0000-4000-8000-000000000121",
        "70000000-0000-4000-8000-000000000414",
        "70000000-0000-4000-8000-000000000415"
      ],
      "distanceM": 78,
      "gpsStatus": "WARNING",
      "state": "SUBMITTED",
      "version": "AAAAAAAAAAE=",
      "beforeFileIds": [
        "70000000-0000-4000-8000-000000000111",
        "70000000-0000-4000-8000-000000000411",
        "70000000-0000-4000-8000-000000000412"
      ],
      "severity": "MEDIUM",
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": "2026-12-13T02:00:00Z",
        "receivedAt": "2026-12-13T02:12:00Z",
        "workLate": false,
        "syncLate": false,
        "lateReason": null
      },
      "resultId": "70000000-0000-4000-8000-000000002911",
      "round": 1,
      "kind": "NORMAL",
      "inherited": false,
      "canReview": true,
      "sourceResultId": null,
      "pointId": null,
      "previousAttemptId": null,
      "reason": null,
      "reviewedAt": null,
      "reviewedBy": null,
      "evidenceRefs": [
        {
          "fileId": "70000000-0000-4000-8000-000000000111",
          "sourceId": "70000000-0000-4000-8000-000000002111"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000411",
          "sourceId": "70000000-0000-4000-8000-000000002411"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000412",
          "sourceId": "70000000-0000-4000-8000-000000002412"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000121",
          "sourceId": "70000000-0000-4000-8000-000000002121"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000414",
          "sourceId": "70000000-0000-4000-8000-000000002414"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000415",
          "sourceId": "70000000-0000-4000-8000-000000002415"
        }
      ],
      "normalWarnings": [
        {
          "fileId": "70000000-0000-4000-8000-000000000121",
          "distanceMeters": 78
        }
      ]
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "attemptId": "70000000-0000-4000-8000-000000000065",
      "afterFileIds": [
        "70000000-0000-4000-8000-000000000122",
        "70000000-0000-4000-8000-000000000424",
        "70000000-0000-4000-8000-000000000425"
      ],
      "distanceM": null,
      "gpsStatus": "MATCH",
      "state": "SUBMITTED",
      "version": "AAAAAAAAAAE=",
      "beforeFileIds": [
        "70000000-0000-4000-8000-000000000112",
        "70000000-0000-4000-8000-000000000421",
        "70000000-0000-4000-8000-000000000422"
      ],
      "severity": "LOW",
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": "2026-12-13T02:00:00Z",
        "receivedAt": "2026-12-13T02:12:00Z",
        "workLate": false,
        "syncLate": false,
        "lateReason": null
      },
      "resultId": "70000000-0000-4000-8000-000000002912",
      "round": 1,
      "kind": "NORMAL",
      "inherited": false,
      "canReview": true,
      "sourceResultId": null,
      "pointId": null,
      "previousAttemptId": null,
      "reason": null,
      "reviewedAt": null,
      "reviewedBy": null,
      "evidenceRefs": [
        {
          "fileId": "70000000-0000-4000-8000-000000000112",
          "sourceId": "70000000-0000-4000-8000-000000002112"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000421",
          "sourceId": "70000000-0000-4000-8000-000000002421"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000422",
          "sourceId": "70000000-0000-4000-8000-000000002422"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000122",
          "sourceId": "70000000-0000-4000-8000-000000002122"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000424",
          "sourceId": "70000000-0000-4000-8000-000000002424"
        },
        {
          "fileId": "70000000-0000-4000-8000-000000000425",
          "sourceId": "70000000-0000-4000-8000-000000002425"
        }
      ],
      "normalWarnings": []
    }
  ],
  "rounds": [
    {
      "round": 1,
      "dueAt": "2026-12-16T00:00:00Z",
      "nextDueAt": null,
      "submittedAt": "2026-12-16T01:20:00Z",
      "timing": {
        "dueAt": "2026-12-16T00:00:00Z",
        "finishedAt": "2026-12-13T02:05:00Z",
        "receivedAt": "2026-12-16T01:20:00Z",
        "workLate": false,
        "syncLate": true,
        "lateReason": null
      }
    }
  ]
}
```


### W30 · PM

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/attempts/{attemptId}/review`  
Swagger operationId · không khai báo

Body swagger.runtime? · decision? string nullable, reason? string nullable, nextEndsAt? date-time nullable

Body web06* · decision* string=["ACCEPT","REWORK","VERIFY_AGAIN"], reason? string, nextEndsAt? date-time

path · projectId* uuid, packageId* uuid, attemptId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "decision": "REWORK",
  "reason": "Còn phần chưa đạt",
  "nextEndsAt": "2026-12-18T00:00:00Z"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,422,400,401,403,404,429,500,503,428,412

web06 200 · attemptId* uuid, state* string, round* integer, version* string, nextEndsAt* date-time nullable, routeReleased* boolean, sourceResultId? uuid nullable, pointId? uuid nullable, packageVersion* string, nextRound* integer nullable

Mã lỗi · package_incomplete, reason_required, round_deadline_conflict, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "attemptId": "70000000-0000-4000-8000-000000000065",
  "state": "REWORK",
  "round": 1,
  "version": "AAAAAAAAAAI=",
  "nextEndsAt": "2026-12-18T00:00:00Z",
  "routeReleased": false,
  "packageVersion": "AAAAAAAAAAM=",
  "nextRound": null,
  "sourceResultId": null,
  "pointId": null
}
```


### W31 · SUP

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/final-confirmation`  
Swagger operationId · không khai báo

Body swagger.runtime? · planRevisionId? uuid, round? int32 nullable

Body web06* · planRevisionId* uuid, round* integer

path · projectId* uuid, packageId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "planRevisionId": "70000000-0000-4000-8000-000000000013",
  "round": 1
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,400,401,403,404,429,500,503,428,422,412

web06 200 · packageId* uuid, state* string, routeReleased* boolean, version* string, taskId* uuid, round* integer, closedAt* date-time, closedBy* uuid

Mã lỗi · package_incomplete, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "packageId": "70000000-0000-4000-8000-000000000009",
  "state": "CLOSED",
  "routeReleased": true,
  "version": "AAAAAAAAAAI=",
  "taskId": "70000000-0000-4000-8000-000000000003",
  "round": 2,
  "closedAt": "2026-12-17T10:00:00Z",
  "closedBy": "70000000-0000-4000-8000-000000000008"
}
```


### W42 · PM

`POST /api/v1/projects/{projectId}/crew-tasks/{taskId}/deadline`  
Swagger operationId · không khai báo

Body swagger.runtime? · endsAt? date-time, reason? string nullable

Body web06* · endsAt* date-time, reason* string

path · projectId* uuid, taskId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "endsAt": "2026-12-18T00:00:00Z",
  "reason": "Điều chỉnh lịch trước khi nhận"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,422,412,400,401,403,404,429,500,503,428,409

web06 200 · taskId* uuid, endsAt* date-time, previousEndsAt* date-time, transferCount* integer, revisionId* uuid, routeReleased* boolean, version* string

Mã lỗi · invalid_scope, reason_required, concurrency_conflict, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "taskId": "70000000-0000-4000-8000-000000000003",
  "endsAt": "2026-12-18T00:00:00Z",
  "previousEndsAt": "2026-12-16T00:00:00Z",
  "transferCount": 0,
  "revisionId": "70000000-0000-4000-8000-000000000010",
  "routeReleased": false,
  "version": "AAAAAAAAAAI="
}
```


### W43 · PM

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/withdraw`  
Swagger operationId · không khai báo

Body swagger.runtime? · planRevisionId? uuid, reason? string nullable

Body web06* · planRevisionId* uuid, reason* string

path · projectId* uuid, packageId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "planRevisionId": "70000000-0000-4000-8000-000000000010",
  "reason": "Lập lại phạm vi trước giao"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,409,412,422,428,503

web06 200 · packageId* uuid, planRevisionId* uuid, state* string=["WITHDRAWN"], version* string

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "packageId": "70000000-0000-4000-8000-000000000009",
  "planRevisionId": "70000000-0000-4000-8000-000000000010",
  "state": "WITHDRAWN",
  "version": "AAAAAAAAAAI="
}
```


### W44 · PM

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/recurrences`  
Swagger operationId · không khai báo

Body swagger.runtime? · previousDefectId? uuid, newDefectId? uuid, reason? string nullable

Body web06* · previousDefectId* uuid, newDefectId* uuid, reason* string

path · projectId* uuid, packageId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "previousDefectId": "70000000-0000-4000-8000-000000000015",
  "newDefectId": "70000000-0000-4000-8000-000000000016",
  "reason": "PM đối chiếu hiện trường sau nghiệm thu"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,409,412,422,428,503

web06 200 · newDefectId* uuid, previousDefectId* uuid, packageId* uuid, priorAttemptId* uuid, linkedAt* date-time, actorId* uuid

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "newDefectId": "70000000-0000-4000-8000-000000000016",
  "previousDefectId": "70000000-0000-4000-8000-000000000015",
  "packageId": "70000000-0000-4000-8000-000000000009",
  "priorAttemptId": "70000000-0000-4000-8000-000000000017",
  "linkedAt": "2026-12-14T03:30:00Z",
  "actorId": "70000000-0000-4000-8000-000000000018"
}
```


## DefectTypes

### W01 · PM/SUP

`GET /api/v1/catalog/defect-types`  
Swagger operationId · không khai báo

HTTP theo nguồn · swagger.runtime 200,401,403 / web06 200,409,400,401,403,404,429,500,503

swagger.runtime 200 · DefectTypeOptionDto[]

web06 200 · DefectTypeOptionDto[]

Mã lỗi · catalog_mismatch, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
[
  {
    "code": "ALLIGATOR_CRACK",
    "name": "Nứt lưới"
  },
  {
    "code": "LONGITUDINAL_CRACK",
    "name": "Nứt dọc"
  },
  {
    "code": "OBLIQUE_CRACK",
    "name": "Nứt xiên"
  },
  {
    "code": "POTHOLE",
    "name": "Ổ gà"
  },
  {
    "code": "REPAIR_PATCH",
    "name": "Vùng vá"
  },
  {
    "code": "TRANSVERSE_CRACK",
    "name": "Nứt ngang"
  }
]
```


## Defects

### W14 · PM/SUP

`GET /api/v1/projects/{projectId}/defects/worklist`  
Swagger operationId · không khai báo

path · projectId* uuid

query · routeId* uuid, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503 / pm11 200,400,401,403,404,429,500,503

swagger.runtime 200 · items? RouteDefectDto[], version? string nullable, nextCursor? string nullable

web06 200 · items* object[], version* string, nextCursor* string nullable

pm11 200 · items* object[], version* string, nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "code": "POTHOLE",
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8
      },
      "photoFileIds": [
        "70000000-0000-4000-8000-000000000310",
        "70000000-0000-4000-8000-000000000311",
        "70000000-0000-4000-8000-000000000312",
        "70000000-0000-4000-8000-000000000316",
        "70000000-0000-4000-8000-000000000317",
        "70000000-0000-4000-8000-000000000318"
      ],
      "sourceIds": [
        "70000000-0000-4000-8000-000000000084",
        "70000000-0000-4000-8000-000000000086"
      ],
      "state": "TO_MEASURE",
      "version": "AAAAAAAAAAE=",
      "severity": "MEDIUM",
      "evidenceRefs": [
        {
          "sourceId": "70000000-0000-4000-8000-000000000084",
          "fileId": "70000000-0000-4000-8000-000000000310"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000084",
          "fileId": "70000000-0000-4000-8000-000000000311"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000084",
          "fileId": "70000000-0000-4000-8000-000000000312"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000086",
          "fileId": "70000000-0000-4000-8000-000000000316"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000086",
          "fileId": "70000000-0000-4000-8000-000000000317"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000086",
          "fileId": "70000000-0000-4000-8000-000000000318"
        }
      ]
    },
    {
      "defectId": "70000000-0000-4000-8000-000000000016",
      "code": "LONGITUDINAL_CRACK",
      "point": {
        "latitude": 10.77,
        "longitude": 106.701,
        "accuracyMeters": 8
      },
      "photoFileIds": [
        "70000000-0000-4000-8000-000000000313",
        "70000000-0000-4000-8000-000000000314",
        "70000000-0000-4000-8000-000000000315"
      ],
      "sourceIds": [
        "70000000-0000-4000-8000-000000000085"
      ],
      "state": "TO_MEASURE",
      "version": "AAAAAAAAAAE=",
      "severity": "LOW",
      "evidenceRefs": [
        {
          "sourceId": "70000000-0000-4000-8000-000000000085",
          "fileId": "70000000-0000-4000-8000-000000000313"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000085",
          "fileId": "70000000-0000-4000-8000-000000000314"
        },
        {
          "sourceId": "70000000-0000-4000-8000-000000000085",
          "fileId": "70000000-0000-4000-8000-000000000315"
        }
      ]
    }
  ],
  "version": "AAAAAAAAAAE=",
  "nextCursor": null
}
```


### W15 · PM

`POST /api/v1/projects/{projectId}/routes/{routeId}/source-decisions`  
Swagger operationId · không khai báo

Body swagger.runtime? · action? string nullable, sourceIds? uuid[], targetDefectId? uuid nullable, reason? string nullable, evidenceFileIds? uuid[], classification? PointClassificationDto

Body web06* · action* string=["LINK","SPLIT","CREATE"], sourceIds* uuid[], targetDefectId* uuid nullable, reason* string, evidenceFileIds* uuid[], classification? object

path · projectId* uuid, routeId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "action": "LINK",
  "sourceIds": [
    "70000000-0000-4000-8000-000000000084"
  ],
  "targetDefectId": "70000000-0000-4000-8000-000000000015",
  "reason": "PM xác nhận cùng vị trí",
  "evidenceFileIds": [
    "70000000-0000-4000-8000-000000000310",
    "70000000-0000-4000-8000-000000000311",
    "70000000-0000-4000-8000-000000000312"
  ]
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,409,400,401,403,404,429,500,503,428,422,412

swagger.runtime 200 · defectId? uuid, affectedReportIds? uuid[], version? string nullable

web06 200 · defectId* uuid, affectedReportIds* uuid[], version* string

Mã lỗi · source_conflict, idempotency_conflict, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "defectId": "70000000-0000-4000-8000-000000000015",
  "affectedReportIds": [
    "70000000-0000-4000-8000-000000000007"
  ],
  "version": "AAAAAAAAAAI="
}
```


### W16 · PM/SUP

`GET /api/v1/projects/{projectId}/routes/{routeId}/density`  
Swagger operationId · không khai báo

PM29 · W16 · Ngày Việt Nam [from,to)

path · projectId* uuid, routeId* uuid

query · from* date, to* date

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503 / pm29 200,400,401,403,404,503

swagger.runtime 200 · distinctCount? int32, points? DensityPointDto[], geometryVersion? string nullable

web06 200 · distinctCount* integer, points* object[]

pm29 200 · geometryVersion? string, distinctCount? integer, points? object[]

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "distinctCount": 1,
  "points": [
    {
      "defectId": "70000000-0000-4000-8000-000000000015",
      "point": {
        "latitude": 10.77,
        "longitude": 106.7,
        "accuracyMeters": 8
      },
      "weight": 1,
      "severity": "MEDIUM"
    }
  ]
}
```


### W35 · PM/SUP

`GET /api/v1/projects/{projectId}/evidence/{fileId}`  
Swagger operationId · không khai báo

path · projectId* uuid, fileId* uuid

query · sourceId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,403,400,401,404,429,500,503

swagger.runtime 200 · contentUrl? string nullable, expiresAt? date-time, mediaType? string nullable

web06 200 · contentUrl* string, expiresAt* date-time, mediaType* string

Mã lỗi · evidence_forbidden, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "contentUrl": "https://example.invalid/preview",
  "expiresAt": "2026-12-16T00:00:00Z",
  "mediaType": "image/jpeg"
}
```


## DiscoveryCollections

### Exports · PM/SUP

`GET /api/v1/projects/{projectId}/exports`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string, sort? string=["oldest","newest"]

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / pm29 200,400,403

swagger.runtime 200 · items? ExportSummary[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadProjectsAiMockRuns · PM/SUP

`GET /api/v1/projects/{projectId}/ai-mock-runs`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string, search? string, datasetId? uuid, surveyTaskId? uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / pm12 200,default

swagger.runtime 200 · items? MockRunSummary[], nextCursor? string nullable

pm12 200 · items? MockRunSummary[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadProjectsOfflinePackages · PM/SUP

`GET /api/v1/projects/{projectId}/offline/packages`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string, sort? string=["oldest","newest"], search? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / pm12 200,default / pm29 200,400,403

swagger.runtime 200 · items? OfflinePackageSummary[], nextCursor? string nullable

pm12 200 · items? OfflinePackageSummary[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadProjectsRetentionEvaluations · PM/SUP

`GET /api/v1/projects/{projectId}/retention/evaluations`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string, sort? string=["oldest","newest"], search? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / pm12 200,default / pm29 200,400,403

swagger.runtime 200 · items? RetentionEvaluationSummary[], nextCursor? string nullable

pm12 200 · items? RetentionEvaluationSummary[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadProjectsSurveyPlans · PM/SUP

`GET /api/v1/projects/{projectId}/survey-plans`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string, search? string, routeVersionId? uuid, stationM? double

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / pm12 200,default

swagger.runtime 200 · items? SurveyPlanSummary[], nextCursor? string nullable

pm12 200 · items? SurveyPlanSummary[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadProjectsSurveyTasks · PM/SUP

`GET /api/v1/projects/{projectId}/survey-tasks`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? integer, cursor? string, search? string, routeVersionId? uuid, stationM? double

HTTP theo nguồn · swagger.runtime 200,400,401,403,404 / pm12 200,default

swagger.runtime 200 · items? SurveyTaskSummary[], nextCursor? string nullable

pm12 200 · items? SurveyTaskSummary[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## DroneMissions

### W32 · PM

`POST /api/v1/projects/{projectId}/drone-missions`  
Swagger operationId · W32

Body swagger.runtime? · routeId* uuid, operatorId* uuid, geometryVersion* string nullable, legs* DroneLegInput[], verificationTargets* DroneVerificationTarget[], dueAt* date-time, planMode? string nullable

Body web06* · routeId* uuid, operatorId* uuid, geometryVersion* string, legs* object[], verificationTargets* ?[]

B6.1 bắt buộc · routeId* uuid, operatorId* uuid, geometryVersion* string nullable, legs* DroneLegInput[], verificationTargets* DroneVerificationTarget[], dueAt* date-time, planMode? string nullable

path · projectId* uuid

header · Idempotency-Key* uuid

Mẫu gửi

```json
{
  "routeId": "70000000-0000-4000-8000-000000004001",
  "operatorId": "70000000-0000-4000-8000-000000004002",
  "geometryVersion": "route-4km-example",
  "planMode": "MISSION_POSITIONS",
  "legs": [
    {
      "legId": "70000000-0000-4000-8000-000000004041",
      "fromM": 0,
      "toM": 3000,
      "stripId": "LEFT_LANE"
    },
    {
      "legId": "70000000-0000-4000-8000-000000004042",
      "fromM": 0,
      "toM": 3000,
      "stripId": "RIGHT_LANE"
    },
    {
      "legId": "70000000-0000-4000-8000-000000004043",
      "fromM": 3000,
      "toM": 4000,
      "stripId": "CENTER"
    }
  ],
  "verificationTargets": [],
  "dueAt": "2026-12-22T17:00:00+07:00"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 201,422,400,401,403,404,429,500,503,428,409

web06 201 · missionId* uuid, routeId* uuid, legs* object[], state* string, version* string

Mã lỗi · invalid_scope, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, geometry_changed, route_projection_unavailable, operator_not_eligible

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W33 · PM

`GET /api/v1/projects/{projectId}/drone-missions/{missionId}`  
Swagger operationId · W33

path · projectId* uuid, missionId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503 / pm13 200,401,403

web06 200 · missionId* uuid, routeId* uuid, legs* object[], state* string, version* string, coverage* object[], missingLegIds* uuid[], aiState* string, missingIntervals* object[], complete? boolean, roadCoveredM? number, roadWidthCoveredM? number, clips? object[], pendingStripReviews? object[]

pm13 200 · missionCode? string nullable, route? object, aiState? string=["NOT_CONNECTED","WAITING_FOR_CLIPS","PROCESSING","RETRYING","FAILED","COMPLETED"]

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### W34 · PM

`POST /api/v1/projects/{projectId}/drone-missions/{missionId}/supplements`  
Swagger operationId · W34

Body swagger.runtime? · legIds? uuid[], reason? string nullable

Body web06* · legIds* uuid[], reason* string

path · projectId* uuid, missionId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "legIds": [
    "70000000-0000-4000-8000-000000000092"
  ],
  "reason": "Thiếu GPS tại chặng 3"
}
```


HTTP theo nguồn · swagger.runtime 200 / web06 200,422,400,401,403,404,429,500,503,428,409,412

web06 200 · missionId* uuid, requestedLegIds* uuid[], version* string, supplementLegs? object[]

Mã lỗi · invalid_scope, reason_required, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "missionId": "70000000-0000-4000-8000-000000000021",
  "requestedLegIds": [
    "70000000-0000-4000-8000-000000000092"
  ],
  "version": "AAAAAAAAAAI="
}
```


### W38 · PM

`GET /api/v1/projects/{projectId}/drone-missions`  
Swagger operationId · W38

path · projectId* uuid

query · cursor? string, limit? integer

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

web06 200 · items* object[], nextCursor* string nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### confirmDroneStrips · PM

`POST /api/v1/projects/{projectId}/drone-missions/{missionId}/strip-confirmations`  
Swagger operationId · confirmDroneStrips

Body swagger.runtime? · reviewIds? uuid[]

Body web06* · reviewIds* uuid[]

path · projectId* uuid, missionId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200 / web06 200,422,400,401,403,404,429,500,503,428,409,412

web06 200 · missionId* uuid, confirmedReviewIds* uuid[], complete* boolean, version* string

Mã lỗi · invalid_scope, stale_clip, invalid_state, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_key_required, idempotency_conflict, concurrency_conflict

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### searchProjectDroneMissions · PM

`GET /api/v1/projects/{projectId}/operations/drone-missions`  
Swagger operationId · searchProjectDroneMissions

PM29 · PM only. Read W33 again before acting.

path · projectId* uuid

query · search? string, routeId? uuid, operatorId? uuid, state? string=["OFFERED","ACCEPTED","DECLINED"], cursor? string, limit? integer, sort? string=["codeAsc","codeDesc","dueAtAsc","dueAtDesc"], needsSupplement? boolean, aiState? string=["NOT_CONNECTED","WAITING_FOR_CLIPS","PROCESSING","RETRYING","FAILED","COMPLETED"]

HTTP theo nguồn · swagger.runtime 200,400,403 / pm12 200,default / pm29 200,default / pm13 200,401,403

swagger.runtime 200 · items? DroneMissionOperationsItem[], nextCursor? string nullable

pm12 200 · items? DroneMissionOperationsItem[], nextCursor? string nullable

pm29 200 · items? object[], nextCursor? string nullable

pm13 200 · items? object[], nextCursor? string nullable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "missionCode": "QW234",
      "needsSupplement": true,
      "aiState": "WAITING_FOR_CLIPS",
      "supplementLegs": [
        {
          "legId": "11111111-1111-4111-8111-111111111111",
          "state": "GPS_GAP"
        }
      ]
    }
  ],
  "nextCursor": null
}
```


## Drones

### DroneAdd · SUP

`POST /api/v1/drones`  
Swagger operationId · không khai báo

Body swagger.runtime? · serialNo* string nullable, model? string nullable, status* string=["ACTIVE","MAINTENANCE","RETIRED"] nullable, checklistVersion? string nullable, reason* string nullable

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,428

swagger.runtime 201 · id? uuid, serialNo? string nullable, model? string nullable, status? string=["ACTIVE","MAINTENANCE","RETIRED"] nullable, checklistVersion? string nullable, version? string nullable

swagger.runtime 200 · id? uuid, serialNo? string nullable, model? string nullable, status? string=["ACTIVE","MAINTENANCE","RETIRED"] nullable, checklistVersion? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### DroneEdit · SUP

`PATCH /api/v1/drones/{droneId}`  
Swagger operationId · không khai báo

Body swagger.runtime? · model? string nullable, status? string=["ACTIVE","MAINTENANCE","RETIRED"] nullable, checklistVersion? string nullable, reason* string

path · droneId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,428

swagger.runtime 200 · id? uuid, serialNo? string nullable, model? string nullable, status? string=["ACTIVE","MAINTENANCE","RETIRED"] nullable, checklistVersion? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### DroneInfo · SUP

`GET /api/v1/drones/{droneId}`  
Swagger operationId · không khai báo

path · droneId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404

swagger.runtime 200 · id? uuid, serialNo? string nullable, model? string nullable, status? string=["ACTIVE","MAINTENANCE","RETIRED"] nullable, checklistVersion? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### DroneList · SUP

`GET /api/v1/drones`  
Swagger operationId · không khai báo

PM29 · Supervisor only. Search serial number before paging. Null models last.

query · status? string=["ACTIVE","MAINTENANCE","RETIRED"], limit? integer, cursor? string, sort? string=["serialNoAsc","serialNoDesc","modelAsc","modelDesc"], search? string

HTTP theo nguồn · swagger.runtime 200,400,401,403 / pm29 200,default

swagger.runtime 200 · items? DroneRegistryDto[], nextCursor? string nullable

pm29 200 · items? object[], nextCursor? string nullable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "serialNo": "QA-042",
      "model": "QA"
    }
  ],
  "nextCursor": null
}
```


## GeometryWorkflow

### CheckDraft · PM/SUP

`GET /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/readiness`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,422,500

swagger.runtime 200 · ready? boolean, missingFields? string[], errors? string[], crsStatus? string nullable, sampleOnly? boolean, warnings? string[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### CrsList · PM/SUP

`GET /api/v1/projects/{projectId}/crs-profiles`  
Swagger operationId · không khai báo

path · projectId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · CrsProfileView[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### CrsNew · PM

`POST /api/v1/projects/{projectId}/crs-profiles`  
Swagger operationId · không khai báo

Body swagger.runtime* · code? string nullable, sourceSrid? int32, datum? string nullable, projection? string nullable, axisOrder? string=["EN","NE"] nullable, metresPerUnit? double, sourceReference? string nullable, sourceChecksum? string nullable, operation? CrsTransformOperation, independentControls? CrsControlPoint[], sourcedToleranceMeters? double nullable, toleranceSource? string nullable, sampleOnly? boolean, ellipsoid? CrsEllipsoidDefinition, projectionDefinition? CrsProjectionDefinition

path · projectId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,422,428,500,415

swagger.runtime 201 · id? uuid, projectId? uuid, code? string nullable, revision? int32, status? string nullable, definition? CrsProfileInput, createdBy? uuid, createdAt? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### Geo · PM/SUP

`GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry`  
Swagger operationId · không khai báo

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · projectId? uuid, roadSectionId? uuid, routeVersionId? uuid, versionNo? int32, isCurrent? boolean, effectiveFrom? date-time, sourceDraftId? uuid nullable, sourceCrs? int32 nullable, engineeringSrid? int32, stationOriginMeters? double nullable, widthProfile? WidthProfileItem[], surveyWidthMeters? double nullable, metricCenterline? GeometryShape, wgs84Centerline? GeometryShape, lengthMeters? double, metadataStatus? string nullable, approvedBy? uuid nullable, approvedAt? date-time nullable, geometryHash? string nullable, crsProfileRevisionId? uuid nullable, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, crsStatus? string nullable, sampleOnly? boolean

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoApprove · SUP

`POST /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/confirm`  
Swagger operationId · không khai báo

Body swagger.runtime* · expectedCurrentVersionId? uuid nullable, effectiveFrom? date-time, reason? string nullable

path · projectId* uuid, draftId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,422,428,500,415

swagger.runtime 201 · projectId? uuid, roadSectionId? uuid, routeVersionId? uuid, versionNo? int32, isCurrent? boolean, effectiveFrom? date-time, sourceDraftId? uuid nullable, sourceCrs? int32 nullable, engineeringSrid? int32, stationOriginMeters? double nullable, widthProfile? WidthProfileItem[], surveyWidthMeters? double nullable, metricCenterline? GeometryShape, wgs84Centerline? GeometryShape, lengthMeters? double, metadataStatus? string nullable, approvedBy? uuid nullable, approvedAt? date-time nullable, geometryHash? string nullable, crsProfileRevisionId? uuid nullable, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, crsStatus? string nullable, sampleOnly? boolean

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoDraft · PM/SUP

`GET /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,422,500

swagger.runtime 200 · id? uuid, projectId? uuid, roadSectionId? uuid nullable, roadCode? string nullable, roadName? string nullable, status? string nullable, sourceKind? string nullable, sourceCrs? int32, sourceFileId? uuid nullable, sourceChecksum? string nullable, trackIndex? int32 nullable, trackSegmentIndex? int32 nullable, originalCoordinates? GeometryPoint[], editedCoordinates? GeometryPoint[], stationOriginMeters? double, widthProfile? WidthProfileItem[], surveyWidthMeters? double, createdBy? uuid, updatedBy? uuid, version? string nullable, nativeAlignment? NativeAlignmentInput, readiness? GeometryDraftReadiness, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, tessellationToleranceMeters? double nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoNew · PM

`POST /api/v1/projects/{projectId}/road-geometry-drafts`  
Swagger operationId · không khai báo

Body swagger.runtime* · sourceKind? string=["COORDINATES","NATIVE_ALIGNMENT"] nullable, sourceCrs? int32, stationOriginMeters? double, changeReason? string nullable, coordinates? GeometryPoint[], sourceFileId? uuid nullable, trackIndex? int32 nullable, trackSegmentIndex? int32 nullable, widthProfile? WidthProfileItem[], surveyWidthMeters? double, branchCode? string nullable, roadCode? string nullable, roadName? string nullable, nativeAlignment? NativeAlignmentInput, routeSystemId? uuid nullable, routeKind? string=["MAIN","BRANCH"] nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, tessellationToleranceMeters? double nullable, resolvedCrsProfile? CrsProfileInput

path · projectId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,422,428,500,415

swagger.runtime 201 · id? uuid, projectId? uuid, roadSectionId? uuid nullable, roadCode? string nullable, roadName? string nullable, status? string nullable, sourceKind? string nullable, sourceCrs? int32, sourceFileId? uuid nullable, sourceChecksum? string nullable, trackIndex? int32 nullable, trackSegmentIndex? int32 nullable, originalCoordinates? GeometryPoint[], editedCoordinates? GeometryPoint[], stationOriginMeters? double, widthProfile? WidthProfileItem[], surveyWidthMeters? double, createdBy? uuid, updatedBy? uuid, version? string nullable, nativeAlignment? NativeAlignmentInput, readiness? GeometryDraftReadiness, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, tessellationToleranceMeters? double nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoPackage · PM/SUP

`GET /api/v1/projects/{projectId}/geometry-package`  
Swagger operationId · không khai báo

path · projectId* uuid

query · routeVersionId? uuid, segmentSetId? uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · schemaVersion? string nullable, projectId? uuid, route? RoadGeometryVersionView, segmentSet? SegmentSetView

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoPreview · PM/SUP

`POST /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/preview`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid

header · Idempotency-Key? string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,422,500

swagger.runtime 200 · sourceCrs? int32, engineeringSrid? int32, lengthMeters? double, metricCenterline? GeometryShape, wgs84Centerline? GeometryShape, roadSurface? GeometryShape, surveyArea? GeometryShape, warnings? string[], crsProfileRevisionId? uuid nullable, sampleOnly? boolean

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoQueue · SUP

`GET /api/v1/projects/{projectId}/road-geometry-submission`  
Swagger operationId · không khai báo

path · projectId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404

swagger.runtime 200 · projectId? uuid, draftId? uuid, roadSectionId? uuid nullable, status? string nullable, version? string nullable, submittedContentVersion? string nullable, submittedBy? uuid, submittedAt? date-time, confirmedRouteVersionId? uuid nullable, currentReview? GeometryReviewRoundView, previousRejection? GeometryReviewRoundView

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoReject · SUP

`POST /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/reject`  
Swagger operationId · không khai báo

Body swagger.runtime? · reason? string nullable

path · projectId* uuid, draftId* uuid

header · If-Match* string, Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,409,412,422,428,401,403,404

swagger.runtime 200 · projectId? uuid, draftId? uuid, roadSectionId? uuid nullable, status? string nullable, version? string nullable, submittedContentVersion? string nullable, submittedBy? uuid, submittedAt? date-time, confirmedRouteVersionId? uuid nullable, currentReview? GeometryReviewRoundView, previousRejection? GeometryReviewRoundView

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoSave · PM

`PUT /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}`  
Swagger operationId · không khai báo

Body swagger.runtime* · sourceKind? string=["COORDINATES","NATIVE_ALIGNMENT"] nullable, sourceCrs? int32, stationOriginMeters? double, changeReason? string nullable, coordinates? GeometryPoint[], sourceFileId? uuid nullable, trackIndex? int32 nullable, trackSegmentIndex? int32 nullable, widthProfile? WidthProfileItem[], surveyWidthMeters? double, branchCode? string nullable, roadCode? string nullable, roadName? string nullable, nativeAlignment? NativeAlignmentInput, routeSystemId? uuid nullable, routeKind? string=["MAIN","BRANCH"] nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, tessellationToleranceMeters? double nullable, resolvedCrsProfile? CrsProfileInput

path · projectId* uuid, draftId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412,422,428,500,415

swagger.runtime 200 · id? uuid, projectId? uuid, roadSectionId? uuid nullable, roadCode? string nullable, roadName? string nullable, status? string nullable, sourceKind? string nullable, sourceCrs? int32, sourceFileId? uuid nullable, sourceChecksum? string nullable, trackIndex? int32 nullable, trackSegmentIndex? int32 nullable, originalCoordinates? GeometryPoint[], editedCoordinates? GeometryPoint[], stationOriginMeters? double, widthProfile? WidthProfileItem[], surveyWidthMeters? double, createdBy? uuid, updatedBy? uuid, version? string nullable, nativeAlignment? NativeAlignmentInput, readiness? GeometryDraftReadiness, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, tessellationToleranceMeters? double nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GeoSubmit · PM

`POST /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/submit`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid

header · If-Match* string, Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,409,412,422,428,401,403,404

swagger.runtime 201 · projectId? uuid, draftId? uuid, roadSectionId? uuid nullable, status? string nullable, version? string nullable, submittedContentVersion? string nullable, submittedBy? uuid, submittedAt? date-time, confirmedRouteVersionId? uuid nullable, currentReview? GeometryReviewRoundView, previousRejection? GeometryReviewRoundView

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### PublishSet · PM

`POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/{setId}/publish`  
Swagger operationId · không khai báo

Body swagger.runtime* · expectedPublishedSetId? uuid nullable, reason? string nullable

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid, setId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412,422,428,500,415

swagger.runtime 200 · id? uuid, routeVersionId? uuid, status? string nullable, definition? SegmentDefinition, geometryHash? string nullable, segments? SegmentGeometryView[], publishedBy? uuid nullable, publishedAt? date-time nullable, version? string nullable, metadataStatus? string nullable, missingMetadata? string[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### Segments · PM/SUP

`GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets`  
Swagger operationId · không khai báo

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid

query · pageSize? int32, cursor? uuid, status? string

HTTP theo nguồn · swagger.runtime 200

swagger.runtime 200 · items? SegmentSetSummaryDto[], nextCursor? uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SetCreate · PM

`POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets`  
Swagger operationId · không khai báo

Body swagger.runtime* · targetLengthMeters? double, remainderMode? string=["KEEP","MERGE_PREVIOUS"] nullable, boundariesMeters? double[], nativeAlignment? NativeAlignmentInput, tessellationToleranceMeters? double nullable, chainageCalibration? ChainageCalibrationInput

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,422,428,500,415

swagger.runtime 201 · id? uuid, routeVersionId? uuid, status? string nullable, definition? SegmentDefinition, geometryHash? string nullable, segments? SegmentGeometryView[], publishedBy? uuid nullable, publishedAt? date-time nullable, version? string nullable, metadataStatus? string nullable, missingMetadata? string[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SetDetail · PM/SUP

`GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/{setId}`  
Swagger operationId · không khai báo

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid, setId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · id? uuid, routeVersionId? uuid, status? string nullable, definition? SegmentDefinition, geometryHash? string nullable, segments? SegmentGeometryView[], publishedBy? uuid nullable, publishedAt? date-time nullable, version? string nullable, metadataStatus? string nullable, missingMetadata? string[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SetPreview · PM

`POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/preview`  
Swagger operationId · không khai báo

Body swagger.runtime* · targetLengthMeters? double, remainderMode? string=["KEEP","MERGE_PREVIOUS"] nullable, boundariesMeters? double[], nativeAlignment? NativeAlignmentInput, tessellationToleranceMeters? double nullable, chainageCalibration? ChainageCalibrationInput

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid

header · Idempotency-Key? string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,422,500,415

swagger.runtime 200 · routeVersionId? uuid, totalLengthMeters? double, boundariesMeters? double[], segments? SegmentGeometry[], definitionHash? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SetSave · PM

`PUT /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/{setId}`  
Swagger operationId · không khai báo

Body swagger.runtime* · targetLengthMeters? double, remainderMode? string=["KEEP","MERGE_PREVIOUS"] nullable, boundariesMeters? double[], nativeAlignment? NativeAlignmentInput, tessellationToleranceMeters? double nullable, chainageCalibration? ChainageCalibrationInput

path · projectId* uuid, roadSectionId* uuid, routeVersionId* uuid, setId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412,422,428,500,415

swagger.runtime 200 · id? uuid, routeVersionId? uuid, status? string nullable, definition? SegmentDefinition, geometryHash? string nullable, segments? SegmentGeometryView[], publishedBy? uuid nullable, publishedAt? date-time nullable, version? string nullable, metadataStatus? string nullable, missingMetadata? string[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SystemNew · PM

`POST /api/v1/projects/{projectId}/route-systems`  
Swagger operationId · không khai báo

Body swagger.runtime* · code? string nullable, name? string nullable

path · projectId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,422,428,500,415

swagger.runtime 201 · id? uuid, projectId? uuid, code? string nullable, name? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### Systems · PM/SUP

`GET /api/v1/projects/{projectId}/route-systems`  
Swagger operationId · không khai báo

path · projectId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · RouteSystemView[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## H6NotificationOperations

### ListOperationsNotifications · PM/SUP

`GET /api/v1/notifications/operations`  
Swagger operationId · ListOperationsNotifications

PM29 · PM or Supervisor. Unread count before read filter and paging.

query · projectId? uuid, read? boolean, from? date-time, to? date-time, search? string, cursor? string, limit? integer, sort? string=["oldest","newest"]

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200,default

swagger.runtime 200 · items? NotificationDto[], nextCursor? string nullable, asOf? date-time, unreadCount? int32 nullable

pm12 200 · items? NotificationDto[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, unreadCount? integer, asOf? date-time

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [],
  "asOf": "2026-12-16T08:00:00Z",
  "unreadCount": 0,
  "nextCursor": null
}
```


### NoticeBatch · PM/SUP

`POST /api/v1/notifications/read-batch`  
Swagger operationId · không khai báo

Body swagger.runtime? · through? date-time, limit? int32, snapshotVersion? string nullable, projectId? uuid nullable

Body pm29* · projectId? uuid nullable, through* date-time, limit? integer, snapshotVersion? string nullable

PM29 · Omit projectId for the whole visible inbox. Cookie writes require X-CSRF-TOKEN.

header · Idempotency-Key* string

Mẫu gửi

```json
{
  "projectId": "11111111-1111-4111-8111-111111111111",
  "through": "2026-12-16T08:00:00Z",
  "limit": 100
}
```


HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,428 / pm29 200,default

swagger.runtime 200 · updated? int32, hasMore? boolean, through? date-time, snapshotVersion? string nullable

pm29 200 · updated? integer, hasMore? boolean, through? date-time, snapshotVersion? string

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "updated": 1,
  "hasMore": false,
  "through": "2026-12-16T08:00:00Z",
  "snapshotVersion": "AAAAAAAAAAM="
}
```


## Notifications

### ReadNotice · PM/SUP

`POST /api/v1/notifications/{notificationId}/read`  
Swagger operationId · không khai báo

path · notificationId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,404,409,412,428,500,403

swagger.runtime 200 · id? uuid, message? string nullable, resourceId? uuid nullable, read? boolean, occurredAt? date-time, version? string nullable, metadata? NotificationMetadataDto, priority? string nullable, priorityPolicy? string nullable, priorityReasonCode? string nullable, priorityEvaluatedAt? date-time nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Operations

### GetPortfolioOperationsSummary · PM/SUP

`GET /api/v1/projects/operations/summary`  
Swagger operationId · GetPortfolioOperationsSummary

query · projectIds? uuid[], from? date-time, to? date-time

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200,400,403 / pm13 200,401,403

swagger.runtime 200 · asOf? date-time, totals? OperationsTotals, projects? OperationsProjectTotals[], from? date-time nullable, to? date-time nullable

pm12 200 · asOf? date-time, totals? OperationsTotals, projects? OperationsProjectTotals[]

pm13 200 · totals? object, projects? object[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### Lines · PM/SUP

`GET /api/v1/projects/operations/route-geometries`  
Swagger operationId · ListPortfolioRouteGeometries

PM29 · M02 · Tim tuyến Crew R4 giao vùng nhìn

query · routeIds? uuid[], projectIds? uuid[], bbox* string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm29 200,400,401,403,404,503

swagger.runtime 200 · items? PortfolioRouteGeometry[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "projectId": "11111111-1111-4111-8111-111111111111",
      "routeId": "44444444-1111-4111-8111-111111111111",
      "geometryVersion": "g1",
      "centerline": [
        [
          106.7,
          10.77
        ],
        [
          106.701,
          10.77
        ]
      ],
      "sections": [
        {
          "sectionId": "55555555-1111-4111-8111-111111111111",
          "roadSectionVersionId": "22222222-1111-4111-8111-111111111111",
          "fromM": 0,
          "toM": 109,
          "widthM": 4,
          "warrantyEndsAt": "2027-01-01T00:00:00Z"
        }
      ],
      "sourceCurrent": true
    }
  ],
  "nextCursor": null,
  "asOf": "2026-12-17T02:00:00Z"
}
```


### ListPortfolioOperationsPriorities · PM/SUP

`GET /api/v1/projects/operations/priorities`  
Swagger operationId · ListPortfolioOperationsPriorities

query · projectIds? uuid[], limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200

swagger.runtime 200 · items? OperationsPriorityItem[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsPriorityItem[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ListPortfolioOperationsSchedule · PM/SUP

`GET /api/v1/projects/operations/schedule`  
Swagger operationId · ListPortfolioOperationsSchedule

query · projectIds? uuid[], from* string, to* string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsScheduleItem[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsScheduleItem[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time, dayCounts? object[]

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ListProjectOperationsPriorities · PM/SUP

`GET /api/v1/projects/{projectId}/operations/priorities`  
Swagger operationId · ListProjectOperationsPriorities

path · projectId* uuid

query · ProjectIds? uuid[], limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200

swagger.runtime 200 · items? OperationsPriorityItem[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsPriorityItem[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ListProjectOperationsSchedule · PM/SUP

`GET /api/v1/projects/{projectId}/operations/schedule`  
Swagger operationId · ListProjectOperationsSchedule

path · projectId* uuid

query · ProjectIds? uuid[], from* string, to* string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsScheduleItem[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsScheduleItem[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time, dayCounts? object[]

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### Pins · PM/SUP

`GET /api/v1/projects/operations/defect-pins`  
Swagger operationId · ListPortfolioDefectPins

PM29 · M01 · Ghim lỗi theo vùng nhìn

query · status? string=["VERIFIED","RESOLVED","CLOSED"], projectIds? uuid[], bbox* string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm29 200,400,401,403,404,503

swagger.runtime 200 · items? DefectPin[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "projectId": "11111111-1111-4111-8111-111111111111",
      "defectId": "33333333-1111-4111-8111-111111111111",
      "defectCode": "3A7KP",
      "coordinates": [
        106.7,
        10.77
      ]
    }
  ],
  "nextCursor": null,
  "asOf": "2026-12-17T02:00:00Z"
}
```


### SearchOperationsDefects · PM/SUP

`GET /api/v1/projects/{projectId}/operations/defects`  
Swagger operationId · SearchOperationsDefects

path · projectId* uuid

query · routeId? uuid, roadSectionId? uuid, segmentId? uuid, typeCode? string, severity? string, status? string, from? date-time, to? date-time, sort? string=["codeAsc","codeDesc","severityAsc","severityDesc","fromMAsc","fromMDesc"], search? string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsDefect[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsDefect[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SearchOperationsPackages · PM/SUP

`GET /api/v1/projects/{projectId}/operations/packages`  
Swagger operationId · SearchOperationsPackages

path · projectId* uuid

query · routeId? uuid, queue? string=["pendingApproval","newPlans","resubmittedPlans","pendingAcceptance"], caseId? uuid, defectId? uuid, kind? string, state? string, fromM? double, toM? double, sort? string=["codeAsc","codeDesc","submittedAtAsc","submittedAtDesc"], search? string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsPackage[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsPackage[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SearchOperationsResults · PM/SUP

`GET /api/v1/projects/{projectId}/operations/results`  
Swagger operationId · SearchOperationsResults

path · projectId* uuid

query · taskId? uuid, defectId? uuid, crewId? uuid, routeId? uuid, kind? string, canReview? boolean, from? date-time, to? date-time, sort? string=["codeAsc","codeDesc","receivedAtAsc","receivedAtDesc","acceptedAtAsc","acceptedAtDesc"], search? string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsResult[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsResult[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SearchOperationsRoutes · PM/SUP

`GET /api/v1/projects/{projectId}/operations/routes`  
Swagger operationId · SearchOperationsRoutes

path · projectId* uuid

query · holdingTaskId? uuid, locked? boolean, sort? string=["nameAsc","nameDesc"], search? string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsRoute[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsRoute[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SearchOperationsTasks · PM/SUP

`GET /api/v1/projects/{projectId}/operations/tasks`  
Swagger operationId · SearchOperationsTasks

path · projectId* uuid

query · routeId? uuid, crewId? uuid, kind? string, state? string, from? date-time, to? date-time, priority? string, sort? string=["codeAsc","codeDesc","dueAtAsc","dueAtDesc"], search? string, limit? integer, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200 / pm13 200,401,403

swagger.runtime 200 · items? OperationsTask[], nextCursor? string nullable, asOf? date-time, dayCounts? OperationsDayCount[]

pm12 200 · items? OperationsTask[], nextCursor? string nullable, asOf? date-time

pm29 200 · items? object[], nextCursor? string nullable, asOf? date-time

pm13 200 · items? object[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## ProcessingV

### Validation · PM/SUP

`GET /api/v1/projects/{projectId}/validation-runs`  
Swagger operationId · listProjectValidationRuns

path · projectId* uuid

query · limit? integer, runOffset? integer, pairOffset? integer, runSort? string=["datasetAsc","datasetDesc"], pairSort? string=["sampleAsc","sampleDesc"]

HTTP theo nguồn · swagger.runtime 200 / pm29 200,400,403 / pm13 200,401,403

swagger.runtime 200 · runs? ValidationCatalogRun[], pairs? ValidationCatalogPair[], nextRunOffset? int32 nullable, nextPairOffset? int32 nullable

pm13 200 · runs? object[], pairs? object[], nextRunOffset? integer nullable, nextPairOffset? integer nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## ProjectFastTrackPolicies

### W02 · PM

`GET /api/v1/projects/{projectId}/fast-track-policies/current`  
Swagger operationId · không khai báo

path · projectId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

swagger.runtime 200 · projectId? uuid, ready? boolean, missingCodes? string[], current? ProjectFastTrackPolicyRevision, version? string nullable, latestDraftId? uuid nullable, headRevisionId? uuid nullable, editLocked? boolean, lockReason? string nullable

web06 200 · projectId* uuid, ready* boolean, missingCodes* string[], current* object nullable, version* string, latestDraftId* uuid nullable, headRevisionId* uuid nullable, editLocked* boolean=[false], lockReason* string=[null] nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "projectId": "70000000-0000-4000-8000-000000000001",
  "ready": true,
  "missingCodes": [],
  "current": {
    "revisionId": "70000000-0000-4000-8000-000000000010",
    "revisionNo": 1,
    "effectiveAt": "2026-12-12T23:45:00Z",
    "rules": [
      {
        "code": "ALLIGATOR_CRACK",
        "mode": "NORMAL_ONLY"
      },
      {
        "code": "LONGITUDINAL_CRACK",
        "mode": "CONDITIONAL",
        "maxOpeningMmExclusive": "3.00",
        "checkIds": [
          "SINGLE",
          "NO_SPALL",
          "NO_STEP",
          "STABLE",
          "TREATMENT_NEEDED",
          "SAFE"
        ],
        "methodRef": "DEMO-CRACK-01"
      },
      {
        "code": "OBLIQUE_CRACK",
        "mode": "NORMAL_ONLY"
      },
      {
        "code": "POTHOLE",
        "mode": "CONDITIONAL",
        "maxLengthMm": 500,
        "maxWidthMm": 300,
        "maxDepthMm": 40,
        "maxVolumeM3": "0.006000000",
        "checkIds": [
          "LOCALIZED",
          "BASE_SOUND",
          "NO_JOINT_DAMAGE",
          "SAFE",
          "METHOD_READY"
        ],
        "methodRef": "DEMO-PATCH-01"
      },
      {
        "code": "REPAIR_PATCH",
        "mode": "OBSERVE"
      },
      {
        "code": "TRANSVERSE_CRACK",
        "mode": "CONDITIONAL",
        "maxOpeningMmExclusive": "3.00",
        "checkIds": [
          "SINGLE",
          "NO_SPALL",
          "NO_STEP",
          "STABLE",
          "TREATMENT_NEEDED",
          "SAFE"
        ],
        "methodRef": "DEMO-CRACK-01"
      }
    ],
    "methods": [
      {
        "ref": "DEMO-CRACK-01",
        "text": "Dữ liệu thử nứt, không dùng thi công"
      },
      {
        "ref": "DEMO-PATCH-01",
        "text": "Dữ liệu thử ổ gà, không dùng thi công"
      }
    ],
    "validUntil": null
  },
  "version": "AAAAAAAAAAE=",
  "latestDraftId": "70000000-0000-4000-8000-000000000011",
  "headRevisionId": "70000000-0000-4000-8000-000000000010",
  "editLocked": false,
  "lockReason": null
}
```


### W03 · PM

`POST /api/v1/projects/{projectId}/fast-track-policies/drafts`  
Swagger operationId · không khai báo

Body swagger.runtime? · baseRevisionId? uuid nullable, rules? ProjectFastTrackPolicyRule[], methods? ProjectFastTrackPolicyMethod[], validUntil? date-time nullable

Body web06* · baseRevisionId* uuid nullable, rules* object[], methods* object[], validUntil? date-time nullable

path · projectId* uuid

header · Idempotency-Key* uuid

Mẫu gửi

```json
{
  "baseRevisionId": "70000000-0000-4000-8000-000000000010",
  "rules": [
    {
      "code": "ALLIGATOR_CRACK",
      "mode": "NORMAL_ONLY"
    },
    {
      "code": "LONGITUDINAL_CRACK",
      "mode": "CONDITIONAL",
      "maxOpeningMmExclusive": "3.00",
      "checkIds": [
        "SINGLE",
        "NO_SPALL",
        "NO_STEP",
        "STABLE",
        "TREATMENT_NEEDED",
        "SAFE"
      ],
      "methodRef": "DEMO-CRACK-01"
    },
    {
      "code": "OBLIQUE_CRACK",
      "mode": "NORMAL_ONLY"
    },
    {
      "code": "POTHOLE",
      "mode": "CONDITIONAL",
      "maxLengthMm": 500,
      "maxWidthMm": 300,
      "maxDepthMm": 40,
      "maxVolumeM3": "0.006000000",
      "checkIds": [
        "LOCALIZED",
        "BASE_SOUND",
        "NO_JOINT_DAMAGE",
        "SAFE",
        "METHOD_READY"
      ],
      "methodRef": "DEMO-PATCH-01"
    },
    {
      "code": "REPAIR_PATCH",
      "mode": "OBSERVE"
    },
    {
      "code": "TRANSVERSE_CRACK",
      "mode": "CONDITIONAL",
      "maxOpeningMmExclusive": "3.00",
      "checkIds": [
        "SINGLE",
        "NO_SPALL",
        "NO_STEP",
        "STABLE",
        "TREATMENT_NEEDED",
        "SAFE"
      ],
      "methodRef": "DEMO-CRACK-01"
    }
  ],
  "methods": [
    {
      "ref": "DEMO-CRACK-01",
      "text": "Dữ liệu thử nứt, không dùng thi công"
    },
    {
      "ref": "DEMO-PATCH-01",
      "text": "Dữ liệu thử ổ gà, không dùng thi công"
    }
  ],
  "validUntil": null
}
```


HTTP theo nguồn · swagger.runtime 201 / web06 201,422,400,401,403,404,429,500,503,428,409

swagger.runtime 201 · draftId? uuid, version? string nullable, missingCodes? string[]

web06 201 · draftId* uuid, version* string, missingCodes* string[]

Mã lỗi · invalid_policy, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, stale_policy

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "draftId": "70000000-0000-4000-8000-000000000011",
  "version": "AAAAAAAAAAE=",
  "missingCodes": []
}
```


### W04 · PM

`GET /api/v1/projects/{projectId}/fast-track-policies/drafts/{draftId}`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

swagger.runtime 200 · draftId? uuid, baseRevisionId? uuid nullable, rules? ProjectFastTrackPolicyRule[], methods? ProjectFastTrackPolicyMethod[], version? string nullable, validUntil? date-time nullable

web06 200 · draftId* uuid, baseRevisionId* uuid nullable, rules* object[], methods* object[], version* string, validUntil* date-time nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "draftId": "70000000-0000-4000-8000-000000000011",
  "baseRevisionId": "70000000-0000-4000-8000-000000000010",
  "rules": [
    {
      "code": "ALLIGATOR_CRACK",
      "mode": "NORMAL_ONLY"
    },
    {
      "code": "LONGITUDINAL_CRACK",
      "mode": "CONDITIONAL",
      "maxOpeningMmExclusive": "3.00",
      "checkIds": [
        "SINGLE",
        "NO_SPALL",
        "NO_STEP",
        "STABLE",
        "TREATMENT_NEEDED",
        "SAFE"
      ],
      "methodRef": "DEMO-CRACK-01"
    },
    {
      "code": "OBLIQUE_CRACK",
      "mode": "NORMAL_ONLY"
    },
    {
      "code": "POTHOLE",
      "mode": "CONDITIONAL",
      "maxLengthMm": 500,
      "maxWidthMm": 300,
      "maxDepthMm": 40,
      "maxVolumeM3": "0.006000000",
      "checkIds": [
        "LOCALIZED",
        "BASE_SOUND",
        "NO_JOINT_DAMAGE",
        "SAFE",
        "METHOD_READY"
      ],
      "methodRef": "DEMO-PATCH-01"
    },
    {
      "code": "REPAIR_PATCH",
      "mode": "OBSERVE"
    },
    {
      "code": "TRANSVERSE_CRACK",
      "mode": "CONDITIONAL",
      "maxOpeningMmExclusive": "3.00",
      "checkIds": [
        "SINGLE",
        "NO_SPALL",
        "NO_STEP",
        "STABLE",
        "TREATMENT_NEEDED",
        "SAFE"
      ],
      "methodRef": "DEMO-CRACK-01"
    }
  ],
  "methods": [
    {
      "ref": "DEMO-CRACK-01",
      "text": "Dữ liệu thử nứt, không dùng thi công"
    },
    {
      "ref": "DEMO-PATCH-01",
      "text": "Dữ liệu thử ổ gà, không dùng thi công"
    }
  ],
  "version": "AAAAAAAAAAE=",
  "validUntil": null
}
```


### W05 · PM

`POST /api/v1/projects/{projectId}/fast-track-policies/drafts/{draftId}/publish`  
Swagger operationId · không khai báo

Body swagger.runtime? · baseRevisionId? uuid nullable, reason? string nullable

Body web06* · baseRevisionId* uuid nullable, reason* string

path · projectId* uuid, draftId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "baseRevisionId": "70000000-0000-4000-8000-000000000010",
  "reason": "Cập nhật giới hạn cho lần giao mới"
}
```


HTTP theo nguồn · swagger.runtime 201 / web06 201,409,422,400,401,403,404,429,500,503,428,412

swagger.runtime 201 · revisionId? uuid, revisionNo? int32, effectiveAt? date-time, version? string nullable

web06 201 · revisionId* uuid, revisionNo* integer, effectiveAt* date-time, version* string

Mã lỗi · policy_incomplete, invalid_policy, stale_policy, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict, catalog_mismatch

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "revisionId": "70000000-0000-4000-8000-000000000066",
  "revisionNo": 2,
  "effectiveAt": "2026-12-13T02:00:00Z",
  "version": "AAAAAAAAAAI="
}
```


### W06 · PM/SUP

`GET /api/v1/projects/{projectId}/fast-track-policies/revisions/{revisionId}`  
Swagger operationId · không khai báo

path · projectId* uuid, revisionId* uuid

HTTP theo nguồn · swagger.runtime 200 / web06 200,400,401,403,404,429,500,503

swagger.runtime 200 · revisionId? uuid, revisionNo? int32, effectiveAt? date-time, rules? ProjectFastTrackPolicyRule[], methods? ProjectFastTrackPolicyMethod[], validUntil? date-time nullable

web06 200 · revisionId* uuid, revisionNo* integer, effectiveAt* date-time, rules* object[], methods* object[], validUntil* date-time nullable

Mã lỗi · bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "revisionId": "70000000-0000-4000-8000-000000000010",
  "revisionNo": 1,
  "effectiveAt": "2026-12-12T23:45:00Z",
  "rules": [
    {
      "code": "ALLIGATOR_CRACK",
      "mode": "NORMAL_ONLY"
    },
    {
      "code": "LONGITUDINAL_CRACK",
      "mode": "CONDITIONAL",
      "maxOpeningMmExclusive": "3.00",
      "checkIds": [
        "SINGLE",
        "NO_SPALL",
        "NO_STEP",
        "STABLE",
        "TREATMENT_NEEDED",
        "SAFE"
      ],
      "methodRef": "DEMO-CRACK-01"
    },
    {
      "code": "OBLIQUE_CRACK",
      "mode": "NORMAL_ONLY"
    },
    {
      "code": "POTHOLE",
      "mode": "CONDITIONAL",
      "maxLengthMm": 500,
      "maxWidthMm": 300,
      "maxDepthMm": 40,
      "maxVolumeM3": "0.006000000",
      "checkIds": [
        "LOCALIZED",
        "BASE_SOUND",
        "NO_JOINT_DAMAGE",
        "SAFE",
        "METHOD_READY"
      ],
      "methodRef": "DEMO-PATCH-01"
    },
    {
      "code": "REPAIR_PATCH",
      "mode": "OBSERVE"
    },
    {
      "code": "TRANSVERSE_CRACK",
      "mode": "CONDITIONAL",
      "maxOpeningMmExclusive": "3.00",
      "checkIds": [
        "SINGLE",
        "NO_SPALL",
        "NO_STEP",
        "STABLE",
        "TREATMENT_NEEDED",
        "SAFE"
      ],
      "methodRef": "DEMO-CRACK-01"
    }
  ],
  "methods": [
    {
      "ref": "DEMO-CRACK-01",
      "text": "Dữ liệu thử nứt, không dùng thi công"
    },
    {
      "ref": "DEMO-PATCH-01",
      "text": "Dữ liệu thử ổ gà, không dùng thi công"
    }
  ],
  "validUntil": null
}
```


## ProjectWorkPackages

### Work · PM/SUP

`GET /api/v1/projects/{projectId}/work-package`  
Swagger operationId · không khai báo

path · projectId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · projectId? uuid, projectCode? string nullable, name? string nullable, description? string nullable, engineeringUtmSrid? int32 nullable, status? string nullable, startDate? date nullable, endDate? date nullable, accessRole? string nullable, rowVersion? string nullable, roadSections? RoadSectionWorkPackageDto[], warranties? WarrantyWorkPackageDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Projects

### EditProject · SUP

`PUT /api/v1/projects/{projectId}`  
Swagger operationId · không khai báo

Body swagger.runtime* · name* string, description? string nullable, engineeringUtmSrid? int32 nullable, startDate? date nullable, endDate? date nullable, expectedRowVersion* string, operationId? uuid

path · projectId* uuid

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,422,500,415

swagger.runtime 200 · projectId? uuid, projectCode? string nullable, name? string nullable, description? string nullable, engineeringUtmSrid? int32 nullable, startDate? date nullable, endDate? date nullable, status? string nullable, rowVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### GivePM · SUP

`PUT /api/v1/projects/{projectId}/primary-project-manager`  
Swagger operationId · không khai báo

Body swagger.runtime* · primaryProjectManagerUserId? uuid, effectiveFrom* date, reason* string, expectedCurrentMembershipRowVersion* string, operationId? uuid

path · projectId* uuid

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500,415

swagger.runtime 200 · previousMembershipId? uuid, currentMembershipId? uuid, currentMembershipRowVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### NewProject · SUP

`POST /api/v1/projects`  
Swagger operationId · không khai báo

Body swagger.runtime* · code? string nullable, name* string, primaryPmId? uuid, handoverDate? date nullable, warrantyEndDate? date nullable, handoverFileIds? uuid[], projectCode? string nullable, description? string nullable, engineeringUtmSrid? int32 nullable, startDate? date nullable, endDate? date nullable, primaryProjectManagerUserId? uuid, handover? CreateHandoverRequestDto, operationId? uuid

header · Idempotency-Key? string, If-Match? string

Mẫu gửi

```json
{
  "code": "RG-2026-001",
  "name": "Road maintenance project",
  "primaryPmId": "11111111-1111-1111-1111-111111111111",
  "handoverDate": "2026-11-01",
  "warrantyEndDate": "2027-11-01",
  "handoverFileIds": [
    "22222222-2222-2222-2222-222222222222"
  ]
}
```


HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,422,500,415,428

swagger.runtime 201 · id? uuid, code? string nullable, name? string nullable, primaryPmId? uuid, handoverDate? date, warrantyEndDate? date, status? string nullable, version? string nullable, projectId? uuid, projectCode? string nullable, primaryProjectManagerUserId? uuid, handoverDocumentId? uuid, rowVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadProjects · PM/SUP

`GET /api/v1/projects`  
Swagger operationId · không khai báo

query · search? string, status? string, cursor? string, limit? int32, sort? string

HTTP theo nguồn · swagger.runtime 200,400,401,403 / pm12 200,default

swagger.runtime 200 · items? ProjectListItemResponseDto[], nextCursor? string nullable, asOf? date-time

pm12 200 · items? ProjectListItemResponseDto[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Reporting

### ReadProjectsReportsItems · PM/SUP

`GET /api/v1/projects/{projectId}/reports/items`  
Swagger operationId · không khai báo

PM29 · Current PM or Supervisor. Missing metadata sorts last.

path · projectId* uuid

query · metric* string, from? date-time, to? date-time, routeVersionId? uuid, segmentSetId? uuid, segmentIds? uuid[], cursor? string, pageSize? integer, search? string, sort? string=["oldest","newest","codeAsc","codeDesc"]

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,422,500 / pm12 200,default / pm29 200,default

swagger.runtime 200 · schemaVersion? string nullable, metric? string nullable, readAt? date-time, items? ReportingItemDto[], nextCursor? string nullable, availability? ReportingAvailabilityDto

pm12 200 · schemaVersion? string nullable, metric? string nullable, readAt? date-time, items? ReportingItemDto[], nextCursor? string nullable, availability? ReportingAvailabilityDto

pm29 200 · items? object[], nextCursor? string nullable

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "metric": "verifiedSourceBytes",
      "sourceTime": "2026-12-16T08:00:00Z"
    }
  ],
  "nextCursor": null
}
```


### ReadProjectsReportsTimeline · PM/SUP

`GET /api/v1/projects/{projectId}/reports/timeline`  
Swagger operationId · không khai báo

PM29 · Project timeline only. Exact action, case-sensitive. Preserve PARTIAL.

path · projectId* uuid

query · aggregateType* string=["Project"], aggregateId* uuid, from? date-time, to? date-time, cursor? string, pageSize? integer, search? string, sourceType? string, sort? string=["oldest","newest"], action? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,422,500 / pm12 200,default / pm29 200,default

swagger.runtime 200 · schemaVersion? string nullable, readAt? date-time, items? ReportingTimelineItemDto[], nextCursor? string nullable, availability? ReportingAvailabilityDto

pm12 200 · schemaVersion? string nullable, readAt? date-time, items? ReportingTimelineItemDto[], nextCursor? string nullable, availability? ReportingAvailabilityDto

pm29 200 · items? object[], nextCursor? string nullable, availability? object

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "items": [
    {
      "action": "CREW.DecideNormalPackage",
      "previousState": "SUBMITTED",
      "nextState": "RETURNED"
    }
  ],
  "nextCursor": null
}
```


## Reports

### W09 · SUP

`POST /api/v1/cases/{caseId}/supplement-requests`  
Swagger operationId · không khai báo

Body swagger.runtime? · reportId? uuid, reasonCode? string nullable, message? string nullable

Body web06* · reportId* uuid, reasonCode* string, message* string

path · caseId* uuid

header · Idempotency-Key* uuid, If-Match* string

Mẫu gửi

```json
{
  "reportId": "70000000-0000-4000-8000-000000000007",
  "reasonCode": "OUTSIDE_ROUTE",
  "message": "Vui lòng chụp lại tại vị trí hư hỏng trên tuyến bảo hành."
}
```


HTTP theo nguồn · swagger.runtime 201,403,404,409,412,422,428 / web06 201,422,400,401,403,404,429,500,503,428,409,412

swagger.runtime 201 · requestId? uuid, reportId? uuid, state? string nullable, version? string nullable

web06 201 · requestId* uuid, reportId* uuid, state* string, version* string

Mã lỗi · reason_required, bad_request, unauthenticated, access_forbidden, not_found, rate_limited, unexpected_error, service_unavailable, precondition_required, idempotency_conflict, validation_error, concurrency_conflict

Mẫu phản hồi nền, có thể thiếu trường mới

```json
{
  "requestId": "70000000-0000-4000-8000-000000000071",
  "reportId": "70000000-0000-4000-8000-000000000007",
  "state": "WAITING_REPORTER",
  "version": "AAAAAAAAAAI="
}
```


## StaffDirectory

### AddMember · PM

`POST /api/v1/projects/{projectId}/members`  
Swagger operationId · không khai báo

Body swagger.runtime? · userId? uuid

path · projectId* uuid

header · Idempotency-Key? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201

swagger.runtime 201 · membershipId? uuid, userId? uuid, displayName? string nullable, role? string nullable, isPrimary? boolean, status? string nullable, validFrom? date, validTo? date nullable, membershipVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ListEligibleProjectMembers · PM

`GET /api/v1/projects/{projectId}/members/eligible`  
Swagger operationId · không khai báo

path · projectId* uuid

query · search? string, role? string, limit? int32, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default

swagger.runtime 200 · items? EligibleProjectMemberDto[], nextCursor? string nullable, asOf? date-time

pm12 200 · items? EligibleProjectMemberDto[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ListOperationsProjectMembers · PM/SUP

`GET /api/v1/projects/{projectId}/operations/members`  
Swagger operationId · ListOperationsProjectMembers

path · projectId* uuid

query · search? string, role? string, limit? int32, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200,400,403

swagger.runtime 200 · items? ProjectMemberResponseDto[], nextCursor? string nullable, asOf? date-time

pm12 200 · items? ProjectMemberResponseDto[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ListProjectMembers · PM/SUP

`GET /api/v1/projects/{projectId}/members`  
Swagger operationId · không khai báo

path · projectId* uuid

query · search? string, role? string, status? string, includeHistory? boolean, sort? string=["name"], limit? int32, cursor? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default / pm29 200,400,403

swagger.runtime 200 · items? ProjectMemberResponseDto[], nextCursor? string nullable, asOf? date-time

pm12 200 · items? ProjectMemberResponseDto[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ProjectPM · SUP

`GET /api/v1/projects/{projectId}/primary-project-manager`  
Swagger operationId · không khai báo

path · projectId* uuid

HTTP theo nguồn · swagger.runtime 200

swagger.runtime 200 · primaryProjectManager? PrimaryProjectManagerReadDto

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### ReadUsers · SUP

`GET /api/v1/users`  
Swagger operationId · không khai báo

query · search? string, role? string, status? string, limit? int32, cursor? string, projectId? uuid, sort? string

HTTP theo nguồn · swagger.runtime 200 / pm12 200,default

swagger.runtime 200 · items? StaffUserResponseDto[], nextCursor? string nullable, asOf? date-time

pm12 200 · items? StaffUserResponseDto[], nextCursor? string nullable, asOf? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Uploads

### Video · PM

`GET /api/v1/files/{fileId}/preview`  
Swagger operationId · không khai báo

path · fileId* uuid

HTTP theo nguồn · swagger.runtime 200

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

### VideoRange · PM

`GET /api/v1/files/{fileId}/preview/content`  
Swagger operationId · không khai báo

path · fileId* uuid

HTTP theo nguồn · swagger.runtime 200

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

## WebAuth

### AuthCsrf · ALL

`GET /api/v1/auth/web/csrf`  
Swagger operationId · không khai báo

HTTP theo nguồn · swagger.runtime 200,500

swagger.runtime 200 · requestToken* string nullable, headerName* string=["X-CSRF-TOKEN"]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### AuthLogin · ALL

`POST /api/v1/auth/web/login`  
Swagger operationId · không khai báo

Body swagger.runtime* · email* email, password* string

header · X-CSRF-TOKEN* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,403,400,401,500,415

swagger.runtime 200 · user* object, mustChangePassword* boolean, issuedAt* date-time, absoluteExpiresAt* date-time nullable, idleExpiresAt* date-time nullable, renewable* boolean=[true], ticketLifetimeSeconds* int32=[43200]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### AuthLogout · PM/SUP

`POST /api/v1/auth/web/logout`  
Swagger operationId · không khai báo

header · Idempotency-Key* string, X-CSRF-TOKEN* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 204,400,401,403,409,500

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

### AuthRenew · PM/SUP

`POST /api/v1/auth/web/renew`  
Swagger operationId · không khai báo

header · X-CSRF-TOKEN* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,403,400,401,500

swagger.runtime 200 · user* object, mustChangePassword* boolean, issuedAt* date-time, absoluteExpiresAt* date-time nullable, idleExpiresAt* date-time nullable, renewable* boolean=[true], ticketLifetimeSeconds* int32=[43200]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### AuthSession · PM/SUP

`GET /api/v1/auth/web/session`  
Swagger operationId · không khai báo

HTTP theo nguồn · swagger.runtime 200,401,500,403

swagger.runtime 200 · user* object, mustChangePassword* boolean, issuedAt* date-time, absoluteExpiresAt* date-time nullable, idleExpiresAt* date-time nullable, renewable* boolean, ticketLifetimeSeconds* int32=[43200]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## WebCoordination

### Contacts · PM/SUP

`GET /api/v1/projects/{projectId}/member-contacts`  
Swagger operationId · không khai báo

path · projectId* uuid

query · limit? int32, cursor? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,428

swagger.runtime 200 · items? ProjectContact[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · AdminUsers

### SWG-001 · SUP

`POST /api/v1/admin/users/{userId}/password-reset`  
Swagger operationId · không khai báo

Body swagger.runtime* · expectedTargetRowVersion* string, operationId? uuid

path · userId* uuid

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500,415

swagger.runtime 200 · userId? uuid, mustChangePassword? boolean, temporaryPassword? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · AiMockRuns

### SWG-004 · SUP

`GET /api/v1/projects/{projectId}/ai-mock-runs/{runId}/result`  
Swagger operationId · không khai báo

path · projectId* uuid, runId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,500

swagger.runtime 200 · schemaVersion? string nullable, runId? uuid, stage? string nullable, mode? string nullable, jobId? uuid, attemptId? uuid, manifestHash? string nullable, modelVersionId? uuid, fixtureVersion? string nullable, resultHash? string nullable, completedAt? date-time, detections? AiDetectionResultV1[], matches? AiMatchResultV1[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-005 · SUP

`GET /api/v1/projects/{projectId}/ai-candidates/{detectionId}`  
Swagger operationId · không khai báo

path · projectId* uuid, detectionId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,500

swagger.runtime 200 · schemaVersion? string nullable, detectionId? uuid, projectId? uuid, datasetVersionId? uuid, modelVersionId? uuid, runId? uuid, jobId? uuid, attemptId? uuid, resultId? uuid, manifestHash? string nullable, resultHash? string nullable, fixtureVersion? string nullable, mode? string nullable, sourceVideoFileId? uuid, sourceVideoFileVersion? string nullable, frameFileId? uuid, frameFileVersion? string nullable, frameSha256? string nullable, frameSizeBytes? int64, frameMediaType? string nullable, timestampMs? int64, typeCode? string nullable, confidence? double, boundingBox? NormalizedBoundingBoxV1, routeVersionId? uuid, segmentSetId? uuid, segmentId? uuid nullable, geometryVersion? string nullable, positionStatus? string nullable, sourceVersion? string nullable, disposition? ActiveCandidateDisposition, dispositionVersion? string nullable, telemetryReview? AiTelemetryReviewSnapshotV1

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · BusinessDuty

### SWG-014 · SUP

`GET /api/v1/projects/{projectId}/receiving-requests`  
Swagger operationId · không khai báo

path · projectId* uuid

query · scopeId? uuid, after? uuid, limit? int32

HTTP theo nguồn · swagger.runtime 200,400,401,403,500

swagger.runtime 200 · items* ?[], continuation* uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-015 · SUP

`GET /api/v1/projects/{projectId}/receiving-requests/{requestId}`  
Swagger operationId · không khai báo

path · projectId* uuid, requestId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, kind? string nullable, sourceKind? string nullable, sourceId? uuid, sourceVersion? string nullable, scopeId? uuid, responsibleActorId? uuid nullable, responsibleRole? string nullable, requestedAt? date-time, receivingState? string nullable, waitingSeconds? double, acknowledgmentId? uuid nullable, acknowledgedBy? uuid nullable, acknowledgedAt? date-time nullable, claimedDeviceAt? date-time nullable, clockId? uuid nullable, originalDueAt? date-time nullable, currentDueAt? date-time nullable, completedAt? date-time nullable, version? string nullable, appointments? object[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-017 · SUP

`POST /api/v1/projects/{projectId}/receiving-requests/{requestId}/appointment`  
Swagger operationId · không khai báo

Body swagger.runtime* · assigneeId? uuid, reason? string nullable

path · projectId* uuid, requestId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,500,415

swagger.runtime 201 · id? uuid, projectId? uuid, kind? string nullable, sourceKind? string nullable, sourceId? uuid, sourceVersion? string nullable, scopeId? uuid, responsibleActorId? uuid nullable, responsibleRole? string nullable, requestedAt? date-time, receivingState? string nullable, waitingSeconds? double, acknowledgmentId? uuid nullable, acknowledgedBy? uuid nullable, acknowledgedAt? date-time nullable, claimedDeviceAt? date-time nullable, clockId? uuid nullable, originalDueAt? date-time nullable, currentDueAt? date-time nullable, completedAt? date-time nullable, version? string nullable, appointments? object[]

swagger.runtime 200 · id? uuid, projectId? uuid, kind? string nullable, sourceKind? string nullable, sourceId? uuid, sourceVersion? string nullable, scopeId? uuid, responsibleActorId? uuid nullable, responsibleRole? string nullable, requestedAt? date-time, receivingState? string nullable, waitingSeconds? double, acknowledgmentId? uuid nullable, acknowledgedBy? uuid nullable, acknowledgedAt? date-time nullable, claimedDeviceAt? date-time nullable, clockId? uuid nullable, originalDueAt? date-time nullable, currentDueAt? date-time nullable, completedAt? date-time nullable, version? string nullable, appointments? object[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Cases

### SWG-023 · SUP

`POST /api/v1/cases/{caseId}/triage`  
Swagger operationId · không khai báo

Body swagger.runtime* · projectId? uuid, verificationMethod? string=["FIELD","DRONE","EXISTING_EVIDENCE"] nullable, reason? string nullable, routeVersionId? uuid nullable, segmentSetId? uuid nullable, geometryVersion? string nullable, reportId? uuid nullable, evidenceId? uuid nullable, roadSectionId? uuid nullable, routingEvaluationVersion? string nullable

path · caseId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412,428,503,500,415

swagger.runtime 200 · id? uuid, projectId? uuid nullable, status? string nullable, version? string nullable, reportIds? uuid[], defectIds? uuid[], verificationMethod? string nullable, warrantyRouting? string nullable, conclusion? CaseConclusionViewDto, createdAt? date-time, caseCode? string nullable, routingDisposition? RoutingDispositionView, routingSource? RoutingTriageSourceView

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · ClockDuty

### SWG-028 · SUP

`POST /api/v1/projects/{projectId}/clocks/{clockId}/extensions`  
Swagger operationId · không khai báo

Body swagger.runtime* · newDueAt? date-time, reason? string nullable

path · projectId* uuid, clockId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,500,415

swagger.runtime 201 · id* uuid, projectId* uuid, kind* integer=[1,2,3,4,5,6,7,8,9,10], originEventId* uuid, originAt* date-time, originalDueAt* date-time, currentDueAt* date-time, appointedActorId* uuid nullable, appointedRole* integer=[0,1,2,3,4,5] nullable, extensions* object[], breaches* object[], appointments* object[], numericalLimitPolicy* string=["PENDING_OWNER_DECISION"], additionalOfflineExecution* string=["NOT_AUTHORIZED"], version* string

swagger.runtime 200 · id* uuid, projectId* uuid, kind* integer=[1,2,3,4,5,6,7,8,9,10], originEventId* uuid, originAt* date-time, originalDueAt* date-time, currentDueAt* date-time, appointedActorId* uuid nullable, appointedRole* integer=[0,1,2,3,4,5] nullable, extensions* object[], breaches* object[], appointments* object[], numericalLimitPolicy* string=["PENDING_OWNER_DECISION"], additionalOfflineExecution* string=["NOT_AUTHORIZED"], version* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-029 · SUP

`POST /api/v1/projects/{projectId}/clocks/{clockId}/appointments`  
Swagger operationId · không khai báo

Body swagger.runtime* · assigneeId? uuid, reason? string nullable

path · projectId* uuid, clockId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,500,415

swagger.runtime 201 · id* uuid, projectId* uuid, kind* integer=[1,2,3,4,5,6,7,8,9,10], originEventId* uuid, originAt* date-time, originalDueAt* date-time, currentDueAt* date-time, appointedActorId* uuid nullable, appointedRole* integer=[0,1,2,3,4,5] nullable, extensions* object[], breaches* object[], appointments* object[], numericalLimitPolicy* string=["PENDING_OWNER_DECISION"], additionalOfflineExecution* string=["NOT_AUTHORIZED"], version* string

swagger.runtime 200 · id* uuid, projectId* uuid, kind* integer=[1,2,3,4,5,6,7,8,9,10], originEventId* uuid, originAt* date-time, originalDueAt* date-time, currentDueAt* date-time, appointedActorId* uuid nullable, appointedRole* integer=[0,1,2,3,4,5] nullable, extensions* object[], breaches* object[], appointments* object[], numericalLimitPolicy* string=["PENDING_OWNER_DECISION"], additionalOfflineExecution* string=["NOT_AUTHORIZED"], version* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · DefectStatistics

### SWG-030 · SUP

`GET /api/v1/projects/{projectId}/defect-statistics`  
Swagger operationId · không khai báo

path · projectId* uuid

query · routeVersionId? uuid, segmentSetId? uuid, segmentIds? uuid[]

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · scopes? StatisticsScope[], segments? StatisticsSegment[], measurements? StatisticsMeasurement[], history? DefectStatisticsSource[], statistics? DefectStatisticsSnapshot, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Exports

### SWG-036 · SUP

`POST /api/v1/projects/{projectId}/exports`  
Swagger operationId · không khai báo

Body swagger.runtime* · kind? string nullable, format? string nullable, segmentIds? uuid[], defectIds? uuid[], from? date-time nullable, to? date-time nullable, includeOriginalFiles? boolean, repairItemIds? uuid[], repairPackageIds? uuid[]

path · projectId* uuid

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 202,400,401,403,404,409,422,428,503,500,415

swagger.runtime 202 · id? uuid, projectId? uuid, kind? string nullable, format? string nullable, status? string nullable, snapshotId? uuid, snapshotHash? string nullable, artifactId? uuid nullable, createdAt? date-time, completedAt? date-time nullable, expiresAt? date-time nullable, errorCode? string nullable, completeness? string nullable, missingSections? string[], version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-037 · SUP

`GET /api/v1/projects/{projectId}/exports/{exportId}`  
Swagger operationId · không khai báo

path · projectId* uuid, exportId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, kind? string nullable, format? string nullable, status? string nullable, snapshotId? uuid, snapshotHash? string nullable, artifactId? uuid nullable, createdAt? date-time, completedAt? date-time nullable, expiresAt? date-time nullable, errorCode? string nullable, completeness? string nullable, missingSections? string[], version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-038 · SUP

`GET /api/v1/projects/{projectId}/exports/{exportId}/manifest`  
Swagger operationId · không khai báo

path · projectId* uuid, exportId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · schemaVersion? string nullable, snapshotId? uuid, projectId? uuid, kind? string nullable, format? string nullable, requestedBy? uuid, createdAt? date-time, snapshotAt? date-time, definitionVersions? string[], filters? CreateExportRequestDto, sourceRevisions? ExportSourceRevisionDto[], files? ExportFileDto[], sections? ExportSectionDto[], labels? ExportLabelDto[], snapshotHash? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-039 · SUP

`GET /api/v1/projects/{projectId}/exports/{exportId}/content`  
Swagger operationId · không khai báo

path · projectId* uuid, exportId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,410,503,500

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

## Tra cứu SUP · FieldInspectionWorkflow

### SWG-041 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks`  
Swagger operationId · không khai báo

path · projectId* uuid

query · afterId? uuid, limit? int32, status? string, search? string

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,500

swagger.runtime 200 · items* FieldTaskViewFact[], nextCursor* uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-042 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · id? uuid, projectId? uuid, defectId? uuid, surveyId? uuid nullable, sourceKind? string nullable, routeVersionId? uuid, segmentSetId? uuid nullable, layoutRevisionId? uuid nullable, slabId? string nullable, purpose? string nullable, mode? string nullable, status? string=["Unknown","NewAssigned","Accepted","Rejected","InProgress","SupplementRequired","Submitted","Completed","Cancelled"] nullable, assignmentId? uuid nullable, assignedToUserId? uuid nullable, version? string nullable, firstStartOriginId? uuid nullable, latestSubmissionId? uuid nullable, mapPublicationId? uuid nullable, crsProfileRevisionId? uuid nullable, requiredMeasurementType? int32, measurementScope? string nullable, instructions? string nullable, dueAt? date-time nullable, repairContext? object nullable, defectTarget? DefectTargetPointFact, taskCode? string nullable, fieldDiscoveryId? uuid nullable, locationReferences? FieldTaskLocationReferencesFact

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-043 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/history`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · assignments* object[], events* object[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-044 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/start-origin`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id* uuid, taskId* uuid, assignmentId* uuid, originId* uuid, contentHash* string, claimedAt* date-time, serverReceivedAt* date-time, verifiedOriginalAt* date-time nullable, timeProvenance* string, routeVersionId* uuid, segmentSetId* uuid nullable, layoutRevisionId* uuid nullable, mapPublicationId* uuid nullable, crsProfileRevisionId* uuid nullable, slabId* string nullable, locationPolicyVersion* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-045 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/geometry`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · schemaVersion* integer=[1], taskId* uuid, projectId* uuid, routeVersionId* uuid, segmentSetId* uuid, layoutRevisionId* uuid nullable, slabId* string nullable, mapPublicationId* uuid nullable, crsProfileRevisionId* uuid nullable, route* object, segments* object[], layout* object nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-053 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/submissions/{submissionId}`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid, submissionId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · id? uuid, taskId? uuid, rootId? uuid, parentId? uuid nullable, revision? int32, serverReceivedAt? date-time, originalReviewDueAt? date-time, readiness? string nullable, missingReasons? string[], contentHash? string nullable, measurements? FieldMeasurementInputFact[], evidence? FieldEvidenceDeclarationFact[], captureType? string nullable, repaired? boolean nullable, unrepairedReason? string nullable, locationProof? ? nullable, evidenceReferences? FieldEvidenceReferenceFact[], currentRepair? ? nullable, visitObservation? FieldVisitObservationFact, locationComparison? FieldLocationComparisonFact

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-057 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/evidence/{fileId}`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid, fileId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · fileId? uuid, state? string nullable, checksum? string nullable, mediaType? string nullable, sizeBytes? int64

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-058 · SUP

`GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/evidence/{fileId}/content`  
Swagger operationId · không khai báo

path · projectId* uuid, taskId* uuid, fileId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500,503

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

## Tra cứu SUP · GeometryWorkflow

### SWG-061 · SUP

`GET /api/v1/projects/{projectId}/crs-profiles/{profileId}`  
Swagger operationId · không khai báo

path · projectId* uuid, profileId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · id? uuid, projectId? uuid, code? string nullable, revision? int32, status? string nullable, definition? CrsProfileInput, createdBy? uuid, createdAt? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-070 · SUP

`GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/geometry-drafts/{draftId}`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid, roadSectionId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,422,500

swagger.runtime 200 · id? uuid, projectId? uuid, roadSectionId? uuid nullable, roadCode? string nullable, roadName? string nullable, status? string nullable, sourceKind? string nullable, sourceCrs? int32, sourceFileId? uuid nullable, sourceChecksum? string nullable, trackIndex? int32 nullable, trackSegmentIndex? int32 nullable, originalCoordinates? GeometryPoint[], editedCoordinates? GeometryPoint[], stationOriginMeters? double, widthProfile? WidthProfileItem[], surveyWidthMeters? double, createdBy? uuid, updatedBy? uuid, version? string nullable, nativeAlignment? NativeAlignmentInput, readiness? GeometryDraftReadiness, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, tessellationToleranceMeters? double nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-072 · SUP

`POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/geometry-drafts/{draftId}/preview`  
Swagger operationId · không khai báo

path · projectId* uuid, draftId* uuid, roadSectionId* uuid

header · Idempotency-Key? string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,422,500

swagger.runtime 200 · sourceCrs? int32, engineeringSrid? int32, lengthMeters? double, metricCenterline? GeometryShape, wgs84Centerline? GeometryShape, roadSurface? GeometryShape, surveyArea? GeometryShape, warnings? string[], crsProfileRevisionId? uuid nullable, sampleOnly? boolean

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-074 · SUP

`POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/geometry-drafts/{draftId}/confirm`  
Swagger operationId · không khai báo

Body swagger.runtime* · expectedCurrentVersionId? uuid nullable, effectiveFrom? date-time, reason? string nullable

path · projectId* uuid, draftId* uuid, roadSectionId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,412,422,428,500,415

swagger.runtime 201 · projectId? uuid, roadSectionId? uuid, routeVersionId? uuid, versionNo? int32, isCurrent? boolean, effectiveFrom? date-time, sourceDraftId? uuid nullable, sourceCrs? int32 nullable, engineeringSrid? int32, stationOriginMeters? double nullable, widthProfile? WidthProfileItem[], surveyWidthMeters? double nullable, metricCenterline? GeometryShape, wgs84Centerline? GeometryShape, lengthMeters? double, metadataStatus? string nullable, approvedBy? uuid nullable, approvedAt? date-time nullable, geometryHash? string nullable, crsProfileRevisionId? uuid nullable, routeSystemId? uuid nullable, routeKind? string nullable, parentRouteVersionId? uuid nullable, junctionOffsetMeters? double nullable, declaredLengthMeters? double nullable, chainageCalibration? ChainageCalibrationInput, crsStatus? string nullable, sampleOnly? boolean

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Invitations

### SWG-086 · SUP

`POST /api/v1/invitations`  
Swagger operationId · không khai báo

Body swagger.runtime* · email* email, role* string, projectIds* uuid[]

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,404,409,403,503,500,415,401

swagger.runtime 201 · id? uuid, status? string nullable, expiresAt? date-time, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · OfflineWorkflow

### SWG-094 · SUP

`GET /api/v1/projects/{projectId}/offline/devices/{registrationId}`  
Swagger operationId · không khai báo

path · projectId* uuid, registrationId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id* uuid, projectId* uuid, actorId* uuid, deviceId* uuid, revision* integer, role* string, encryptionPublicKey* string, signingPublicKey* string, keyFingerprint* string, registeredAt* date-time, revokedAt* date-time nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-097 · SUP

`GET /api/v1/projects/{projectId}/offline/snapshots/{snapshotId}`  
Swagger operationId · không khai báo

path · projectId* uuid, snapshotId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id* uuid, taskId* uuid, assignmentId* uuid, originalActorId* uuid, deviceRegistrationId* uuid, taskVersion* string, assignmentHash* string, contentHash* string, downloadedAt* date-time, snapshot* object

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-100 · SUP

`POST /api/v1/projects/{projectId}/offline/packages/prepare`  
Swagger operationId · không khai báo

Body swagger.runtime* · package? H5EncryptedPackageDto, manifest? OfflineSourceManifestInput, sourceFileId? uuid nullable

path · projectId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,415,428,500

swagger.runtime 201 · id* uuid, projectId* uuid, sourceBatchId* uuid, sourceDeviceRegistrationId* uuid, manifestHash* string, payloadHash* string, packageFingerprint* string, registrationMode* string

swagger.runtime 200 · id* uuid, projectId* uuid, sourceBatchId* uuid, sourceDeviceRegistrationId* uuid, manifestHash* string, payloadHash* string, packageFingerprint* string, registrationMode* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-101 · SUP

`GET /api/v1/projects/{projectId}/offline/packages/{packageId}`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id* uuid, projectId* uuid, originalActorId* uuid, sourceDeviceRegistrationId* uuid, sourceBatchId* uuid, manifestHash* string, payloadHash* string, cipherPackageJson* string, signedManifestJson* string, sourceSignature* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-102 · SUP

`POST /api/v1/projects/{projectId}/offline/grants`  
Swagger operationId · không khai báo

Body swagger.runtime* · packageId? uuid, recipientDeviceRegistrationId? uuid, items? OfflineGrantItemScope[], reason? string nullable

path · projectId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,415,428,500

swagger.runtime 201 · id* uuid, projectId* uuid, packageId* uuid, sourceActorId* uuid, sourceDeviceRegistrationId* uuid, recipientActorId* uuid, recipientDeviceRegistrationId* uuid, role* string, issuedBy* uuid, issuedAt* date-time, expiresAt* date-time, manifestHash* string, scopeJson* string, revokedAt* date-time nullable

swagger.runtime 200 · id* uuid, projectId* uuid, packageId* uuid, sourceActorId* uuid, sourceDeviceRegistrationId* uuid, recipientActorId* uuid, recipientDeviceRegistrationId* uuid, role* string, issuedBy* uuid, issuedAt* date-time, expiresAt* date-time, manifestHash* string, scopeJson* string, revokedAt* date-time nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-103 · SUP

`GET /api/v1/projects/{projectId}/offline/grants/{grantId}`  
Swagger operationId · không khai báo

path · projectId* uuid, grantId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id* uuid, projectId* uuid, packageId* uuid, sourceActorId* uuid, sourceDeviceRegistrationId* uuid, recipientActorId* uuid, recipientDeviceRegistrationId* uuid, role* string, issuedBy* uuid, issuedAt* date-time, expiresAt* date-time, manifestHash* string, scopeJson* string, revokedAt* date-time nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-104 · SUP

`POST /api/v1/projects/{projectId}/offline/grants/{grantId}/revoke`  
Swagger operationId · không khai báo

Body swagger.runtime* · reason? string nullable

path · projectId* uuid, grantId* uuid

header · Idempotency-Key* string, If-Match? string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,415,428,500

swagger.runtime 201 · id* uuid, projectId* uuid, packageId* uuid, sourceActorId* uuid, sourceDeviceRegistrationId* uuid, recipientActorId* uuid, recipientDeviceRegistrationId* uuid, role* string, issuedBy* uuid, issuedAt* date-time, expiresAt* date-time, manifestHash* string, scopeJson* string, revokedAt* date-time nullable

swagger.runtime 200 · id* uuid, projectId* uuid, packageId* uuid, sourceActorId* uuid, sourceDeviceRegistrationId* uuid, recipientActorId* uuid, recipientDeviceRegistrationId* uuid, role* string, issuedBy* uuid, issuedAt* date-time, expiresAt* date-time, manifestHash* string, scopeJson* string, revokedAt* date-time nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-106 · SUP

`GET /api/v1/projects/{projectId}/offline/batches/{batchId}`  
Swagger operationId · không khai báo

path · projectId* uuid, batchId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · batchId? uuid, items? OfflineItemResult[], localQueueInstruction? string nullable, fastTrackOfflineIntake? OfflineFastTrackIntake

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-107 · SUP

`GET /api/v1/projects/{projectId}/offline/origins/{originId}`  
Swagger operationId · không khai báo

path · projectId* uuid, originId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · originId? uuid, kind? string nullable, state? string nullable, code? string nullable, effectId? uuid nullable, canonicalOriginId? uuid nullable, durableAcknowledgment? boolean, serverReceivedAt? date-time, timeProvenance? string nullable, syncLateness? string nullable, claimedFinishedAt? date-time nullable, verifiedFinishedAt? date-time nullable, verifiedSyncDueAt? date-time nullable, outcome? ? nullable, admission? ? nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-110 · SUP

`GET /api/v1/projects/{projectId}/offline/artifacts/{artifactId}`  
Swagger operationId · không khai báo

path · projectId* uuid, artifactId* uuid

header · If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id* uuid, projectId* uuid, parentPackageId* uuid, captureOriginId* uuid, taskId* uuid, originalActorId* uuid, sourceDeviceRegistrationId* uuid, chunkIndex* integer, chunkOffset* int64, chunkLength* int32, plaintextChecksum* string, envelopeFingerprint* string, manifestHash* string, signedManifestJson* string, manifestSignature* string, cipherEnvelopeJson* string

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · PavementWorkflow

### SWG-112 · SUP

`GET /api/v1/projects/{projectId}/pavement-layouts/{layoutId}`  
Swagger operationId · không khai báo

path · projectId* uuid, layoutId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · id? uuid, projectId? uuid, routeVersionId? uuid, segmentSetId? uuid, sourcePlanId? uuid nullable, crsProfileRevisionId? uuid nullable, kind? string nullable, contentHash? string nullable, geometry? PavementGeometryPreviewFact, createdAt? date-time, layout? object nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-115 · SUP

`GET /api/v1/projects/{projectId}/geometry-map-publications/{publicationId}`  
Swagger operationId · không khai báo

path · projectId* uuid, publicationId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · publicationId? uuid, projectId? uuid, routeVersionId? uuid, segmentSetId? uuid, layoutRevisionId? uuid, crsProfileRevisionId? uuid nullable, nativeSrid? int32, profileStatus? string nullable, sampleOnly? boolean, displayToleranceMeters? double, contentHash? string nullable, layers? GeometryMapLayer[], routeSystemId? uuid nullable, roadSectionId? uuid nullable, canonicalLengthMeters? double nullable, declaredLengthMeters? double nullable, chainageStatus? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-116 · SUP

`GET /api/v1/projects/{projectId}/geometry-map-publications/{publicationId}/layers/{layer}`  
Swagger operationId · không khai báo

path · projectId* uuid, publicationId* uuid, layer* string

query · expectedContentHash? string, limit? int32, bbox? double[], cursor? string, routeVersionId? uuid, segmentSetId? uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,412,422,428,500

swagger.runtime 200 · publicationId? uuid, contentHash? string nullable, layer? string nullable, features? GeometryMapFeature[], nextCursor? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-118 · SUP

`GET /api/v1/projects/{projectId}/geometry-location-impacts`  
Swagger operationId · không khai báo

path · projectId* uuid

query · previousRouteVersionId? uuid, newRouteVersionId? uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,412,500

swagger.runtime 200 · GeometryImpactView[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-119 · SUP

`GET /api/v1/projects/{projectId}/geometry-location-impacts/{impactId}`  
Swagger operationId · không khai báo

path · projectId* uuid, impactId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,412,500

swagger.runtime 200 · id? uuid, projectId? uuid, previousRouteVersionId? uuid, newRouteVersionId? uuid, references? GeometryAffectedReferenceFact[], recordedAt? date-time

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · ProcessingV

### SWG-121 · SUP

`POST /api/v1/processing-jobs`  
Swagger operationId · không khai báo

Body swagger.runtime* · datasetId? uuid, scope? BandScopeDto, modelVersionId? uuid, preprocessingVersion* string, configVersion* string, mode* string=["MOCK","REAL"]

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 202,401,403,404,409,422,428,500,400,415

swagger.runtime 202 · id? uuid, status? string nullable, resultId? uuid nullable, attemptNumber? int32, version? string nullable, jobType? string nullable, error? string nullable, gpsRecheckDatasetId? uuid nullable, gpsRecheckVideoFileId? uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-122 · SUP

`GET /api/v1/processing-jobs/{jobId}`  
Swagger operationId · không khai báo

path · jobId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,500

swagger.runtime 200 · id? uuid, status? string nullable, resultId? uuid nullable, attemptNumber? int32, version? string nullable, jobType? string nullable, error? string nullable, gpsRecheckDatasetId? uuid nullable, gpsRecheckVideoFileId? uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-123 · SUP

`POST /api/v1/processing-jobs/{jobId}/retry`  
Swagger operationId · không khai báo

Body swagger.runtime* · reason* string

path · jobId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,202,401,403,404,409,412,422,428,500,400,415

swagger.runtime 200 · id? uuid, status? string nullable, resultId? uuid nullable, attemptNumber? int32, version? string nullable, jobType? string nullable, error? string nullable, gpsRecheckDatasetId? uuid nullable, gpsRecheckVideoFileId? uuid nullable

swagger.runtime 202 · id? uuid, status? string nullable, resultId? uuid nullable, attemptNumber? int32, version? string nullable, jobType? string nullable, error? string nullable, gpsRecheckDatasetId? uuid nullable, gpsRecheckVideoFileId? uuid nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-126 · SUP

`GET /api/v1/validation-runs/{runId}`  
Swagger operationId · không khai báo

path · runId* uuid

HTTP theo nguồn · swagger.runtime 200,401,404,500,403

swagger.runtime 200 · id? uuid, usedCount? int32, excludedCount? int32, bias? double nullable, mae? double nullable, rmse? double nullable, unit? string nullable, exclusionReasons? string[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · ProjectLifecycle

### SWG-129 · SUP

`GET /api/v1/projects/{projectId}/lifecycle`  
Swagger operationId · không khai báo

path · projectId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · projectId? uuid, constructionCompletion? string nullable, operationalClosure? string nullable, warrantyRecorded? boolean, acceptsNewReports? boolean, obligationInventory? string nullable, operationalClosureEligibility? string nullable, outstandingMandatoryObligationIds? uuid[], missingReasons? string[], history? ProjectLifecycleHistoryDto[], version? string nullable, actions? LD06ActionDto[], responsibilities? ObligationResponsibilityDto[], transferableObligations? LD06TransferableObligationDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-130 · SUP

`POST /api/v1/projects/{projectId}/lifecycle/renewed-handling-scope`  
Swagger operationId · không khai báo

Body swagger.runtime* · operationalClosureId? uuid, reason? string nullable, handlingScope? string nullable, basis? string nullable

path · projectId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,428,500,415

swagger.runtime 201 · projectId? uuid, constructionCompletion? string nullable, operationalClosure? string nullable, warrantyRecorded? boolean, acceptsNewReports? boolean, obligationInventory? string nullable, operationalClosureEligibility? string nullable, outstandingMandatoryObligationIds? uuid[], missingReasons? string[], history? ProjectLifecycleHistoryDto[], version? string nullable, actions? LD06ActionDto[], responsibilities? ObligationResponsibilityDto[], transferableObligations? LD06TransferableObligationDto[]

swagger.runtime 200 · projectId? uuid, constructionCompletion? string nullable, operationalClosure? string nullable, warrantyRecorded? boolean, acceptsNewReports? boolean, obligationInventory? string nullable, operationalClosureEligibility? string nullable, outstandingMandatoryObligationIds? uuid[], missingReasons? string[], history? ProjectLifecycleHistoryDto[], version? string nullable, actions? LD06ActionDto[], responsibilities? ObligationResponsibilityDto[], transferableObligations? LD06TransferableObligationDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-131 · SUP

`POST /api/v1/projects/{projectId}/lifecycle/{command}`  
Swagger operationId · không khai báo

Body swagger.runtime* · reason? string nullable, evidenceFileIds? uuid[], sourceActionId? uuid nullable, defectId? uuid nullable, linkedDefectId? uuid nullable, obligationId? uuid nullable, receivingProjectId? uuid nullable, priorRepairDecisionId? uuid nullable, scopeHash? string nullable, newDefect? CandidateDecisionRequestDto

path · projectId* uuid, command* string

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,412,428,500,415

swagger.runtime 201 · projectId? uuid, constructionCompletion? string nullable, operationalClosure? string nullable, warrantyRecorded? boolean, acceptsNewReports? boolean, obligationInventory? string nullable, operationalClosureEligibility? string nullable, outstandingMandatoryObligationIds? uuid[], missingReasons? string[], history? ProjectLifecycleHistoryDto[], version? string nullable, actions? LD06ActionDto[], responsibilities? ObligationResponsibilityDto[], transferableObligations? LD06TransferableObligationDto[]

swagger.runtime 200 · projectId? uuid, constructionCompletion? string nullable, operationalClosure? string nullable, warrantyRecorded? boolean, acceptsNewReports? boolean, obligationInventory? string nullable, operationalClosureEligibility? string nullable, outstandingMandatoryObligationIds? uuid[], missingReasons? string[], history? ProjectLifecycleHistoryDto[], version? string nullable, actions? LD06ActionDto[], responsibilities? ObligationResponsibilityDto[], transferableObligations? LD06TransferableObligationDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · ProjectRoadSections

### SWG-132 · SUP

`POST /api/v1/projects/{projectId}/road-sections`  
Swagger operationId · không khai báo

Body swagger.runtime* · code* string, name? string nullable, srid? int32, coordinates* RoadSectionCoordinateDto[], effectiveFrom? date-time, changeReason* string, operationId? uuid

path · projectId* uuid

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,500,415

swagger.runtime 201 · projectId? uuid, roadSectionId? uuid, roadSectionVersionId? uuid, code? string nullable, versionNo? int32, isCurrent? boolean, effectiveFrom? date-time, changeReason? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-133 · SUP

`POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions`  
Swagger operationId · không khai báo

Body swagger.runtime* · srid? int32, coordinates* RoadSectionCoordinateDto[], effectiveFrom? date-time, changeReason* string, expectedCurrentVersionId? uuid, operationId? uuid

path · projectId* uuid, roadSectionId* uuid

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,500,415

swagger.runtime 201 · projectId? uuid, roadSectionId? uuid, roadSectionVersionId? uuid, code? string nullable, versionNo? int32, isCurrent? boolean, effectiveFrom? date-time, changeReason? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · ProjectWarranties

### SWG-134 · SUP

`POST /api/v1/projects/{projectId}/warranties`  
Swagger operationId · không khai báo

Body swagger.runtime* · roadSectionId? uuid nullable, handoverDocumentId? uuid nullable, handoverDate? date, warrantyStartDate? date, warrantyEndDate? date, retainedValue? double nullable, scope? string nullable, terms? string nullable, sourceDocumentId? uuid nullable, status? string nullable, operationId? uuid

path · projectId* uuid

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,400,401,403,404,409,422,500,415

swagger.runtime 201 · warrantyId? uuid, projectId? uuid, roadSectionId? uuid nullable, handoverDocumentId? uuid nullable, handoverDate? date, warrantyStartDate? date, warrantyEndDate? date, retainedValue? double nullable, scope? string nullable, terms? string nullable, sourceDocumentId? uuid nullable, status? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · RepairEligibility

### SWG-139 · SUP

`GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/eligibility`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid, itemId* uuid

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,409,500

swagger.runtime 200 · eligible? boolean, activation? string nullable, itemId? uuid, bindingId? uuid, policyRevisionId? uuid nullable, policyContentHash? string nullable, policyState? string nullable, rules? RepairMeasurementRule[], assessmentId? uuid nullable, measurementIds? uuid[], originalVerifiedStart? date-time nullable, executionExpiresAt? date-time nullable, sourceMapping? string nullable, warrantySources? RepairWarrantySource[], handoverSources? RepairHandoverSource[], missingReasons? string[], version? string nullable, coverageMapping? RoadCoverageMapping

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · RepairPackages

### SWG-150 · SUP

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/approve`  
Swagger operationId · không khai báo

Body swagger.runtime* · reason? string nullable

path · projectId* uuid, packageId* uuid, itemId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,428,500,415

swagger.runtime 201 · id? uuid, projectId? uuid, defectId? uuid, obligationId? uuid, mode? string nullable, state? string nullable, result? string nullable, effectiveDecisionId? uuid nullable, attemptIds? uuid[], decisionIds? uuid[], version? string nullable, repairPlan? string nullable, checklistVersion? string nullable, proposalPlanHash? string nullable, approvedPlanHash? string nullable, currentBinding? RepairCurrentBindingView, sourceContext? ? nullable, executionTime? object nullable

swagger.runtime 200 · id? uuid, projectId? uuid, defectId? uuid, obligationId? uuid, mode? string nullable, state? string nullable, result? string nullable, effectiveDecisionId? uuid nullable, attemptIds? uuid[], decisionIds? uuid[], version? string nullable, repairPlan? string nullable, checklistVersion? string nullable, proposalPlanHash? string nullable, approvedPlanHash? string nullable, currentBinding? RepairCurrentBindingView, sourceContext? ? nullable, executionTime? object nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-152 · SUP

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/final-confirmation`  
Swagger operationId · không khai báo

Body swagger.runtime* · reason? string nullable

path · projectId* uuid, packageId* uuid, itemId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,428,500,415

swagger.runtime 201 · id? uuid, projectId? uuid, defectId? uuid, obligationId? uuid, mode? string nullable, state? string nullable, result? string nullable, effectiveDecisionId? uuid nullable, attemptIds? uuid[], decisionIds? uuid[], version? string nullable, repairPlan? string nullable, checklistVersion? string nullable, proposalPlanHash? string nullable, approvedPlanHash? string nullable, currentBinding? RepairCurrentBindingView, sourceContext? ? nullable, executionTime? object nullable

swagger.runtime 200 · id? uuid, projectId? uuid, defectId? uuid, obligationId? uuid, mode? string nullable, state? string nullable, result? string nullable, effectiveDecisionId? uuid nullable, attemptIds? uuid[], decisionIds? uuid[], version? string nullable, repairPlan? string nullable, checklistVersion? string nullable, proposalPlanHash? string nullable, approvedPlanHash? string nullable, currentBinding? RepairCurrentBindingView, sourceContext? ? nullable, executionTime? object nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · RepairSafety

### SWG-160 · SUP

`GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/safety-measures/{measureId}`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid, itemId* uuid, measureId* uuid

header · Idempotency-Key? string, If-Match? string

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, defectId? uuid, formalObligationId? uuid, safetyObligationId? uuid, responsibleActorId? uuid, installedAt? date-time nullable, firstCheckDueAt? date-time nullable, currentCheckId? uuid nullable, checks? RepairSafetyCheckView[], warnings? RepairSafetyWarningView[], acknowledgements? RepairSafetyAcknowledgementView[], version? string nullable, eligibleEvidenceLinks? RepairSafetyEvidenceLink[], obligation? ? nullable, resolution? ? nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Repairs

### SWG-164 · SUP

`GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid, itemId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, defectId? uuid, obligationId? uuid, mode? string nullable, state? string nullable, result? string nullable, effectiveDecisionId? uuid nullable, attemptIds? uuid[], decisionIds? uuid[], version? string nullable, repairPlan? string nullable, checklistVersion? string nullable, proposalPlanHash? string nullable, approvedPlanHash? string nullable, currentBinding? RepairCurrentBindingView, sourceContext? ? nullable, executionTime? object nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-165 · SUP

`GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/history`  
Swagger operationId · không khai báo

path · projectId* uuid, packageId* uuid, itemId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · item? RepairItemView, decisions? RepairDecisionHistoryView[], attempts? RepairAttemptHistoryView[], reviewRequests? RepairReviewRequestHistoryView[], intakeSubmissions? RepairIntakeHistoryView[], attemptReviews? RepairReviewHistoryView[], taskBindings? RepairTaskBindingView[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-166 · SUP

`POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/corrections`  
Swagger operationId · không khai báo

Body swagger.runtime* · supersedesDecisionId? uuid, result? string=["UNREPAIRED","REPORTED_AWAITING_REVIEW","CONFIRMED"] nullable, reason? string nullable, basis? RepairCorrectionBasisInput

path · projectId* uuid, packageId* uuid, itemId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,400,401,403,404,409,428,500,415

swagger.runtime 201 · id? uuid, itemId? uuid, obligationId? uuid, supersedesDecisionId? uuid, result? string nullable, reason? string nullable, basis? string nullable, evidenceReferenceIds? uuid[], actorId? uuid, at? date-time, obligationResolved? boolean, itemState? string nullable, version? string nullable

swagger.runtime 200 · id? uuid, itemId? uuid, obligationId? uuid, supersedesDecisionId? uuid, result? string nullable, reason? string nullable, basis? string nullable, evidenceReferenceIds? uuid[], actorId? uuid, at? date-time, obligationResolved? boolean, itemState? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Reporting

### SWG-178 · SUP

`GET /api/v1/projects/{projectId}/reports/summary`  
Swagger operationId · không khai báo

path · projectId* uuid

query · from? date-time, to? date-time, routeVersionId? uuid, segmentSetId? uuid, segmentIds? uuid[]

HTTP theo nguồn · swagger.runtime 200,400,401,403,404,422,500

swagger.runtime 200 · schemaVersion? string nullable, projectId? uuid, readAt? date-time, definitionVersion? string nullable, filters? ReportingFiltersDto, metrics? ReportingMetricDto[], warnings? string[], isolation? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Retention

### SWG-186 · SUP

`GET /api/v1/projects/{projectId}/retention/files/{fileId}`  
Swagger operationId · không khai báo

path · projectId* uuid, fileId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · fileId? uuid, basisHeadId? uuid nullable, basisVersion? string nullable, inventoryVersion? string nullable, inventoryComplete? boolean, classification? string nullable, references? RetentionReferenceView[], applicableObligations? RetentionWarrantyView[], inventoryReasonCodes? string[], activeHoldCount? int32, evaluation? RetentionItemView

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-187 · SUP

`PUT /api/v1/projects/{projectId}/retention/files/{fileId}/basis`  
Swagger operationId · không khai báo

Body swagger.runtime* · warrantyIds? uuid[], expectedReferenceInventoryVersion? string nullable, reason? string nullable

path · projectId* uuid, fileId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,412,422,428,500,400,415

swagger.runtime 200 · id? uuid, fileId? uuid, revision? int32, policyVersion? string nullable, classification? string nullable, referenceInventoryVersion? string nullable, inventoryComplete? boolean, warrantyRefs? RetentionWarrantyView[], confirmedBy? uuid, confirmedAt? date-time, reason? string nullable, supersedesId? uuid nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-188 · SUP

`POST /api/v1/projects/{projectId}/retention/evaluations`  
Swagger operationId · không khai báo

Body swagger.runtime* · fileIds? uuid[]

path · projectId* uuid

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 202,401,403,404,409,422,428,500,400,415

swagger.runtime 202 · id? uuid, projectId? uuid, status? string nullable, createdAt? date-time, evaluatedAt? date-time nullable, policyVersion? string nullable, items? RetentionItemView[], nextCursor? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-189 · SUP

`GET /api/v1/projects/{projectId}/retention/evaluations/{id}`  
Swagger operationId · không khai báo

path · projectId* uuid, id* uuid

query · cursor? uuid, pageSize? int32

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, status? string nullable, createdAt? date-time, evaluatedAt? date-time nullable, policyVersion? string nullable, items? RetentionItemView[], nextCursor? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-190 · SUP

`POST /api/v1/retention/holds`  
Swagger operationId · không khai báo

Body swagger.runtime* · scopeType? string=["PROJECT","FILE"] nullable, scopeId? uuid, reason? string nullable

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,401,403,404,409,422,428,500,400,415

swagger.runtime 201 · id? uuid, scopeType? string nullable, scopeId? uuid, state? string nullable, createdBy? uuid, createdAt? date-time, reason? string nullable, releasedBy? uuid nullable, releasedAt? date-time nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-191 · SUP

`GET /api/v1/retention/holds/{id}`  
Swagger operationId · không khai báo

path · id* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, scopeType? string nullable, scopeId? uuid, state? string nullable, createdBy? uuid, createdAt? date-time, reason? string nullable, releasedBy? uuid nullable, releasedAt? date-time nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-192 · SUP

`POST /api/v1/retention/holds/{id}/release`  
Swagger operationId · không khai báo

Body swagger.runtime* · reason? string nullable

path · id* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,401,403,404,409,412,422,428,500,400,415

swagger.runtime 200 · id? uuid, scopeType? string nullable, scopeId? uuid, state? string nullable, createdBy? uuid, createdAt? date-time, reason? string nullable, releasedBy? uuid nullable, releasedAt? date-time nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · RoadCoverage

### SWG-193 · SUP

`GET /api/v1/projects/{projectId}/road-coverage`  
Swagger operationId · không khai báo

path · projectId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,400,500

swagger.runtime 200 · projectId? uuid, scopes? RoadCoverageScopeView[], sources? RoadCoverageSourceView[], history? RoadCoverageHistoryView[], version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-194 · SUP

`POST /api/v1/projects/{projectId}/road-coverage`  
Swagger operationId · không khai báo

Body swagger.runtime* · scopeObligationId? uuid, expectedScopeHash? string nullable, handoverDocumentId? uuid, handoverVersion? string nullable, sourceKind? string=["WARRANTY","MAINTENANCE_BASIS"] nullable, sourceId? uuid, sourceVersion? string nullable, applicableFromUtc? date-time, applicableToUtc? date-time, provenance? string=["REAL_SOURCE","TEST_ONLY"] nullable, reason? string nullable, supersedesId? uuid nullable

path · projectId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,200,401,403,400,409,428,500,415

swagger.runtime 201 · projectId? uuid, scopes? RoadCoverageScopeFact[], sources? RoadCoverageSourceFact[], history? RoadCoverageMapping[], version? string nullable

swagger.runtime 200 · projectId? uuid, scopes? RoadCoverageScopeFact[], sources? RoadCoverageSourceFact[], history? RoadCoverageMapping[], version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · SurveyAssessments

### SWG-196 · SUP

`GET /api/v1/datasets/{id}/assessments/{assessmentId}`  
Swagger operationId · không khai báo

path · id* uuid, assessmentId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, datasetId? uuid, methodVersion? string nullable, reviewedBy? uuid, reviewedAt? date-time, items? AssessmentItemDto[], version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-198 · SUP

`GET /api/v1/projects/{projectId}/baseline-selections`  
Swagger operationId · không khai báo

path · projectId* uuid

query · segmentSetId? uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · items* SelectedBaselineItem[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-199 · SUP

`GET /api/v1/projects/{projectId}/baseline-selections/{id}`  
Swagger operationId · không khai báo

path · projectId* uuid, id* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, items? BaselineSelectedItemDto[], selectedBy? uuid, selectedAt? date-time, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · SurveyV

### SWG-206 · SUP

`GET /api/v1/survey-tasks/{taskId}`  
Swagger operationId · không khai báo

path · taskId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, scope? BandScopeDto[], operatorId? uuid, status? string nullable, version? string nullable, supplementTaskId? uuid nullable, dueAt? date-time nullable, projectName? string nullable, parentTaskId? uuid nullable, surveyType? string=["BASELINE","PERIODIC","AD_HOC","UNKNOWN"] nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-207 · SUP

`GET /api/v1/survey-plans/{id}`  
Swagger operationId · không khai báo

path · id* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, projectId? uuid, scope? BandScopeDto[], plannedAt? date-time, status? string nullable, version? string nullable, surveyType? string=["BASELINE","PERIODIC","AD_HOC","UNKNOWN"] nullable, completion? SurveyPlanCompletionView, warrantyId? uuid nullable, occurrenceCount? int32 nullable, firstPlannedAt? date-time nullable, lastPlannedAt? date-time nullable, occurrences? SurveyPlanOccurrenceDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-208 · SUP

`GET /api/v1/datasets/{id}`  
Swagger operationId · không khai báo

path · id* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, surveyTaskId? uuid, projectId? uuid, dataVersionId? uuid, submittedBy? uuid nullable, submittedAt? date-time nullable, recordedAt? date-time nullable, deviceId? uuid nullable, scope? BandScopeDto[], integrityStatus? string nullable, telemetryStatus? string nullable, sourceFiles? DatasetSourceFileDto[], pairs? DatasetPairDto[], version? string nullable, surveyId? uuid nullable, videoGpsChecks? DatasetVideoGpsCheckDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-209 · SUP

`GET /api/v1/survey-tasks/{id}/work-package`  
Swagger operationId · không khai báo

path · id* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · schemaVersion? string nullable, task? SurveyTaskV2ResponseDto, dueAt? date-time nullable, accessPoint? PositionDto, geometryRefs? SurveyGeometryRefDto[], scopeVersion? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-212 · SUP

`GET /api/v1/datasets/{datasetId}/coverage`  
Swagger operationId · không khai báo

path · datasetId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,422,500

swagger.runtime 200 · datasetId? uuid, items? DatasetCoverageItemDto[], methodVersion? string nullable, assessmentId? uuid nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

## Tra cứu SUP · Uploads

### SWG-223 · SUP

`POST /api/v1/uploads`  
Swagger operationId · không khai báo

Body swagger.runtime* · purpose* string, projectId? uuid nullable, targetId? uuid nullable, fileName* string, mediaType* string, sizeBytes? int64, checksumSha256* string

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 201,428,401,403,409,422,404,500,400,415

swagger.runtime 201 · id? uuid, fileId? uuid, status? string nullable, partSizeBytes? int32, expiresAt? date-time, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-224 · SUP

`GET /api/v1/uploads/{uploadId}`  
Swagger operationId · không khai báo

path · uploadId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, fileId? uuid, status? string nullable, partSizeBytes? int32, expiresAt? date-time, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-226 · SUP

`POST /api/v1/uploads/{uploadId}/part-urls`  
Swagger operationId · không khai báo

Body swagger.runtime* · partNumbers* int32[]

path · uploadId* uuid

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,428,401,403,404,409,422,503,500,400,415

swagger.runtime 200 · parts? UploadPartUrlResponseDto[]

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-227 · SUP

`POST /api/v1/uploads/{uploadId}/complete`  
Swagger operationId · không khai báo

Body swagger.runtime* · parts* CompletedUploadPartDto[], checksumSha256* string

path · uploadId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 202,428,401,403,404,409,422,412,500,400,415

swagger.runtime 202 · id? uuid, fileId? uuid, status? string nullable, partSizeBytes? int32, expiresAt? date-time, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-228 · SUP

`GET /api/v1/files/{fileId}`  
Swagger operationId · không khai báo

path · fileId* uuid

HTTP theo nguồn · swagger.runtime 200,401,403,404,500

swagger.runtime 200 · id? uuid, status? string nullable, checksumSha256? string nullable, mediaType? string nullable, sizeBytes? int64, version? string nullable, originalName? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-229 · SUP

`GET /api/v1/files/{fileId}/content`  
Swagger operationId · không khai báo

path · fileId* uuid

header · Range? string, If-Range? string

HTTP theo nguồn · swagger.runtime 200,401,403,404,503,500,206,416

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.

## Tra cứu SUP · Users

### SWG-230 · SUP

`GET /api/v1/users/{userId}`  
Swagger operationId · không khai báo

path · userId* uuid

HTTP theo nguồn · swagger.runtime 200,400,403,404,409,500,401

swagger.runtime 200 · id? uuid, displayName? string nullable, role? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-231 · SUP

`PATCH /api/v1/users/{userId}`  
Swagger operationId · không khai báo

Body swagger.runtime* · status* string, role* string, reason* string

path · userId* uuid

header · Idempotency-Key* string, If-Match* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 200,400,403,404,409,412,428,500,415,401

swagger.runtime 200 · id? uuid, displayName? string nullable, role? string nullable, version? string nullable

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

### SWG-232 · SUP

`POST /api/v1/users/{userId}/password-reset`  
Swagger operationId · không khai báo

Body swagger.runtime* · temporaryPassword* string, reason* string

path · userId* uuid

header · Idempotency-Key* string

Mẫu body không có trong nguồn hoặc lệnh không có body. Kiểm tra requestBody trước khi gửi.

HTTP theo nguồn · swagger.runtime 204,400,403,404,409,500,415,401

Không có mẫu phản hồi được chọn. Xem responses theo method và path. Không dựng field từ tên màn.

**UNKNOWN** · Không suy schema JSON từ mã HTTP.
