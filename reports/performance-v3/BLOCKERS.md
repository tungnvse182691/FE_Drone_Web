# Blockers

V3-B01 cũng chặn benchmark P03/P04 PM với dữ liệu thật. Cần PM có ít nhất một dự án trong phạm vi và có dữ liệu khảo sát, kết quả AI hoặc gói sửa chữa để đo mốc Dashboard. Ca chi tiết dự án cần dự án có quyền đọc thành viên và vòng đời.

| ID | Phạm vi | Endpoint | HTTP | Correlation ID |
| --- | --- | --- | ---: | --- |
| V3-B01 | Dataset lịch sử 1, PM | GET /api/v1/datasets/{datasetId} | 404 | 13da8032-0697-482c-be0a-c60275c9a404 |
| V3-B01 | Task lịch sử 1, PM | GET /api/v1/survey-tasks/{taskId}/datasets?limit=50 | 404 | a597dfca-4fb0-44a6-ab2d-ecdc5fb7e11f |
| V3-B01 | Dataset lịch sử 2, PM | GET /api/v1/datasets/{datasetId} | 404 | 1f5ef289-702e-4ece-9bb6-95333aa57107 |
| V3-B01 | Task lịch sử 2, PM | GET /api/v1/survey-tasks/{taskId}/datasets?limit=50 | 404 | 717cd867-f7e4-48f9-92e3-f97269655b62 |

Login qua preview 4405 thành công và cả hai fixture lịch sử chưa đọc được. Chưa xác định tài nguyên bị xóa hay nằm ngoài scope hiện tại. Cần tìm dataset thật được cấp quyền để probe 10/25/50/100 và đo 252. Chưa thay page size dựa trên benchmark cũ.

Probe sau đó xác nhận PM nhận 200 với 0 dự án tại GET /api/v1/projects, correlation ID `ffd6b378-56b3-4994-8cd5-783762d172f5`. Sup nhận 200 với 8 dự án ở trang đầu, correlation ID `19f02538-33ff-4a49-b0d5-7901c8d1ba0a`. Job Sup 156 phát hiện dùng được để đo pagination và candidate. Fixture 252 có quyền PM vẫn chưa xác định được.

| ID | Phạm vi | Endpoint | HTTP | Correlation ID |
| --- | --- | --- | ---: | --- |
| V3-B02 | Facts AI, đối chứng Sup cùng job 156 | GET /api/v1/projects/{projectId}/ai-candidates/{detectionId} | 500 | `39a2f777-c14a-4d8b-86bb-4df71af676d8`, `68e1c4ff-b14a-421b-b611-94b159005e1b`, `7e9b4e49-37e3-4e9d-ab1c-e19422ca4d96` |

Checkpoint FE `0387f52` cũng ghi nhận một HTTP 500 trong nhóm facts/decision trên lượt chi tiết chưa hoàn tất. Trace lượt FE thiếu correlation ID. Chưa xác định được nguyên nhân 500 hay mức đồng thời nào làm tỷ lệ lỗi thay đổi.

Probe toàn job xác nhận HTTP 500 tại cả bốn mức đồng thời. Correlation ID mẫu theo cap 4/6/8/12 lần lượt là `dc4818fa-3cd5-4875-b3dd-9f8f91abf8b7`, `7bc33331-3300-4535-99b0-1edf37b035f6`, `e031b405-23d5-411f-b8fe-778764b94ad8` và `fd591721-f660-496a-bc18-00e38e911b6a`. Một số lượt lỗi transport thiếu HTTP response. Chưa có đủ dữ kiện xác định nguyên nhân nội bộ Backend.

Cần fixture Sup có disposition và khiếm khuyết liên kết để đo GET decision/defect theo quyền. Nghiệm thu mutation PM cần tài khoản được cấp project và quyền ghi trên fixture kiểm thử.
Job Sup 156 vẫn có thể dùng cho phần P01 độc lập. Nghiệm thu 252 và thao tác ghi cần PM có quyền trên fixture kiểm thử như V3-B01. Mẫu chi tiết TASK Sup ở P05 chạy thành công trên fixture hiện có. P02/P09 còn thiếu trace runtime, chưa xác định blocker Backend cho hai thay đổi này.

P06-A chưa tìm thấy Case Sup có đồng thời `reportIds` và `defectIds` ở các trang đầu được dò bằng `GET /api/v1/cases?pageSize=100&projectId=…`. Cả tám scope trả HTTP 200. Fixture có phản ánh và chưa liên kết Defect dùng được cho phép đo loại GET trùng. Cần Case đọc được với ít nhất một Defect đã liên kết để đo phân loại có dữ liệu trên cả hai role.

P07-B: `GET /api/v1/projects/{projectId}/defects/{defectId}` trả 403 trên fixture Sup tìm từ danh sách nhiệm vụ FIELD. Trace thiếu error code và correlation ID. Cần fixture mà cùng vai trò đọc được cả Defect lẫn các nhiệm vụ FIELD để đo đầy đủ modal.
