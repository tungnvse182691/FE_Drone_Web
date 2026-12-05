# Blockers

| ID | Phạm vi | Endpoint | HTTP | Correlation ID |
| --- | --- | --- | ---: | --- |
| V3-B01 | Dataset lịch sử 1, PM | GET /api/v1/datasets/{datasetId} | 404 | 13da8032-0697-482c-be0a-c60275c9a404 |
| V3-B01 | Task lịch sử 1, PM | GET /api/v1/survey-tasks/{taskId}/datasets?limit=50 | 404 | a597dfca-4fb0-44a6-ab2d-ecdc5fb7e11f |
| V3-B01 | Dataset lịch sử 2, PM | GET /api/v1/datasets/{datasetId} | 404 | 1f5ef289-702e-4ece-9bb6-95333aa57107 |
| V3-B01 | Task lịch sử 2, PM | GET /api/v1/survey-tasks/{taskId}/datasets?limit=50 | 404 | 717cd867-f7e4-48f9-92e3-f97269655b62 |

Login qua preview 4405 thành công và cả hai fixture lịch sử chưa đọc được. Chưa xác định tài nguyên bị xóa hay nằm ngoài scope hiện tại. Cần tìm dataset thật được cấp quyền để probe 10/25/50/100 và đo 252. Chưa thay page size dựa trên benchmark cũ.

Probe sau đó xác nhận PM nhận 200 với 0 dự án tại GET /api/v1/projects, correlation ID `ffd6b378-56b3-4994-8cd5-783762d172f5`. Sup nhận 200 với 8 dự án ở trang đầu, correlation ID `19f02538-33ff-4a49-b0d5-7901c8d1ba0a`. Job Sup 156 phát hiện dùng được để đo pagination và candidate. Fixture 252 có quyền PM vẫn chưa xác định được.
