# API Read Matrix

| Phase | Reader | Method và path | Phạm vi và dependency | Kiểm tra / reuse |
| --- | --- | --- | --- | --- |
| P00/P03 | WebSession | GET /api/v1/auth/web/session | Cookie WebSession trước khi render các reader được bảo vệ | Giữ renew và scope theo auth epoch |
| P00/P03 | Danh mục dự án | GET /api/v1/projects | Vai trò đã xác thực | Query dùng chung, cần xác minh runtime theo PM/Sup |
| P00/P08 | Thông báo | GET /api/v1/notifications | Vai trò đã xác thực và filter theo consumer | Trace P00 thấy 4 GET, chưa phân loại trùng vì cần đối chiếu param và thời điểm |
| P01 | Dataset | GET /api/v1/datasets/{datasetId} | Đọc song song với task, xác minh quan hệ task và project trước khi nhận scope | React Query `ai-review-mission` theo epoch, actor, role, task, dataset. Freshness mặc định 30 giây và retention 10 phút. Dùng chung với nút mở kết quả. |
| P01 | Survey task | GET /api/v1/survey-tasks/{taskId} | Task ID từ route và phải thuộc cùng dự án với dataset | Chung query và vòng đời với dataset. Auth epoch mới tách key. Logout dọn QueryClient. |
| P01 | Work | GET /api/v1/projects/{projectId}/ai-videos | Filter datasetId, offset và limit | Bind job, attempt, source video |
| P01 | Detection | GET /api/v1/projects/{projectId}/ai-jobs/{jobId}/detections | Work đã xác minh, offset và limit | Kiểm offset, limit, jobId, attemptId và hasMore |
| P01 | Candidate facts | GET /api/v1/projects/{projectId}/ai-candidates/{detectionId} | Detection ID theo job/work/attempt | Scope REAL, dataset version, video, timestamp và bounding box |
| P01 | Candidate decision | GET /api/v1/projects/{projectId}/candidate-decisions | Current decision PM, link sang Defect nếu có | Giữ đọc hiện hành, không suy từ confidence |
| P01 | Decision theo ID | GET /api/v1/projects/{projectId}/candidate-decisions/{decisionId} | Theo disposition và quyền | Giữ ranh giới Sup |
| P01 | Video metadata | GET /api/v1/files/{fileId} | Source file ID từ work | VERIFIED, MIME, version và size |
| P01 | Telemetry | GET /api/v1/projects/{projectId}/ai-videos/{workId}/telemetry | PM và source đã xác minh | Kiểm GPS theo đúng video và attempt |

Critical path AI hiện tại đi từ WebSession qua dataset và work, rồi tách sang danh sách, candidate đã chọn và metadata video. Current decision phụ thuộc facts. Telemetry hiện chờ dữ liệu nguồn video. Dashboard, sửa chữa, project chi tiết và các endpoint còn lại cần bổ sung consumer, filter, cache key, freshness, invalidation, latency và byte khi thực hiện phase tương ứng.
