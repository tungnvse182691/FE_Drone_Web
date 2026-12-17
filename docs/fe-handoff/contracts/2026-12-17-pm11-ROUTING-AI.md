# Tìm Case, Report, chuyến bay và ứng viên AI

Các API dưới đây dùng phiên Web PM hoặc Supervisor theo quyền của luồng gốc. Phạm vi quyền được kiểm tra ở mỗi lần đọc. Các tham số tìm và lọc chạy trước khi trả trang. Mỗi trang trả `items` và `nextCursor` khi còn kết quả. Mặc định `limit=50`, chấp nhận từ 1 tới 100. Gửi lại nguyên cursor với cùng tài khoản, dự án và bộ lọc. Khi đổi bộ lọc hoặc gặp `400 invalid_cursor`, tải trang đầu. Hàng chờ phản ánh dữ liệu hiện tại. Khi một chuyến đổi mức ưu tiên hoặc một mục rời hàng chờ, FE tải lại trang đầu.

| Mã | Kết quả trong mã BE | OperationId và phạm vi |
| --- | --- | --- |
| S06 | Đã có | `searchProjectVerificationInbox` – PM trong dự án |
| S16 | Đã có | `searchRoutingInbox` – Supervisor, hàng chờ chưa định tuyến của công ty |
| S12, S17 | Đã có phần chuyến B6 | `searchProjectDroneMissions` – PM trong dự án |
| S17 | Đã có tìm ứng viên thuộc lớp dữ liệu chuyến B6 | `searchProjectAiCandidates` – PM trong dự án |
| B04 | Đã có các trường truy vết từ nguồn đã xác minh. BE báo thiếu nguồn nếu chưa ghép được clip | W12 và `searchProjectAiCandidates` – PM trong dự án. Chuyến đầy đủ đọc W33 theo quyền hiện hành |

### S06 · Hàng chờ xác minh của PM

```http
GET /api/v1/projects/{projectId}/operations/verification-inbox?search=5bf92e44&routeId={routeId}&status=OPEN&history=ACTIVE&limit=2
GET /api/v1/projects/{projectId}/operations/verification-inbox?history=HISTORICAL&from=2026-12-01T00:00:00Z&to=2026-12-18T00:00:00Z&limit=2
```

`search` tìm chính xác UUID đầy đủ hoặc theo một phần mã hex của `caseId` và `reportId`. Có thể bỏ dấu gạch nối. Tìm theo mã, trạng thái, tuyến và thời gian tạo điểm chờ. `from` được tính vào khoảng, `to` loại trừ. Thứ tự mặc định `queuedAt` tăng dần rồi `pointId` theo thứ tự ổn định của SQL. Có thể chọn `OPEN`, `AWAITING_EVIDENCE`, `CONCLUDED`, `LINKED`. `history` mặc định `ACTIVE`. `HISTORICAL` chọn điểm đã kết thúc liên kết Case–Report hoặc của Case đã ra khỏi hàng chờ. `ALL` gộp hai trạng thái trong cùng phạm vi PM.

Mỗi dòng gồm `pointId`, `caseId`, `reportId`, `projectId`, `routeId`, `candidateRouteIds`, `roadSectionVersionId`, `point`, `version`, `ready`, `missingReason`, `status`, `isHistorical` và `queuedAt`. Khi chưa có tuyến đã gắn nguồn, bộ lọc tuyến khớp các tuyến ứng viên dùng cùng phiên bản đoạn đường. Nếu có nhiều tuyến ứng viên, `routeId` để trống. Dòng lịch sử có `isHistorical=true`, `ready=false` và `missingReason=historical`. Với mục đang chờ, đọc `GET /api/v1/cases/{caseId}/verification` để lấy trạng thái hiện tại của toàn Case. Tìm kiếm giới hạn ở UUID nghiệp vụ. Bỏ tham số khi ô tìm trống.

### S16 · Hàng chờ định tuyến của Supervisor

```http
GET /api/v1/operations/routing-inbox?search=5bf92e44-185f-4a0a-a691-149b24e8dece&limit=2
```

Tìm `caseId` và `reportId` theo cùng quy tắc UUID. Hàng chờ gồm liên kết đang hoạt động của Case chưa định tuyến. Report còn yêu cầu bổ sung chưa đáp ứng được loại khỏi hàng chờ theo W36. Thứ tự `queuedAt` tăng dần rồi ID liên kết ổn định. Sau khi chọn, mở W07 với cả `caseId` và đúng `reportId` đã trả. `version` thuộc Case và `state` là `AWAITING_ROUTING`.

### S17 · Chuyến bay và ứng viên qua nhiều chuyến

```http
GET /api/v1/projects/{projectId}/operations/drone-missions?search=Dang&routeId={routeId}&state=ACCEPTED&limit=2
GET /api/v1/projects/{projectId}/operations/ai-candidates?search={candidateId}&sourceStatus=READY&decision=UNDECIDED&limit=2
```

Danh sách chuyến tìm UUID của chuyến hoặc Operator, hoặc tên hiển thị của Operator. Tên khớp một phần, không phân biệt hoa thường, dấu tiếng Việt và `đ`/`d`. `search` tối đa 80 ký tự. Có thể lọc `routeId`, `operatorId` và `state` với `OFFERED`, `ACCEPTED`, `DECLINED`. Chuyến đã nhận có yêu cầu bổ sung còn mở, clip hiện hành `GPS_GAP` hoặc `SUPPLEMENT_REQUIRED` trả `needsSupplement=true` và lên đầu. Sau đó sắp theo `missionId` ổn định. Tóm tắt trả `missionId`, `projectId`, `routeId`, `operatorId`, `operatorName`, `state`, `needsSupplement`, `version`. Đọc W33 để xem chi tiết chuyến.

Danh sách ứng viên tìm qua nhiều chuyến nếu bỏ `missionId`. `search` tối đa 80 ký tự, khớp UUID của `candidateId` hoặc `sourceId`, một phần mã hex, hoặc một phần mã loại lỗi. Thứ tự `candidateId` ổn định. `decision` nhận `UNDECIDED`, `CONFIRM`, `LINK`, `DISMISS`. `sourceStatus` nhận `READY` khi nguồn khung hình ghép được đúng bản clip hiện hành, `HISTORICAL` khi nguồn ghép đúng bản clip lưu lịch sử và `SOURCE_NOT_READY` khi thiếu chứng cứ ghép. Mỗi dòng trả `candidateId`, `missionId`, `sourceId`, `code`, `sourceStatus`, `decision`, `canDecide`, `version`, `point` và `trace`. Nếu môi trường thiếu bảng nguồn `AiMissionFrames` hoặc bảng chuyến `DroneMissions`, API trả `409 source_not_ready`.

### B04 · Nguồn khung hình và quyền đọc chuyến

W12 và danh sách ứng viên bổ sung `trace` khi phía BE xác minh được bằng chứng khung hình. `frameFileId`, `frameFileVersion`, `timestampMs` và `boundingBox` ghi đúng khung hình. Thời điểm tính bằng mili giây kể từ đầu video. Hộp `{x,y,width,height}` nằm trên hệ toạ độ ảnh chuẩn hoá từ 0 đến 1, gốc ở góc trên trái. `frameWidth` và `frameHeight` có mặt khi nhà sản xuất cung cấp số pixel. `coordinateSystem=EPSG:4326` áp dụng cho điểm đo `point`, có tên trường `latitude`, `longitude`, `accuracyMeters`. `routeVersionId` và `geometryVersion` thuộc bằng chứng ứng viên. `missionGeometryVersion` thuộc snapshot chuyến và có thể là phiên bản ở phạm vi tuyến khác.

BE chỉ điền `clipId`, `legId`, `clipGeneration` và `missionGeometryVersion` khi tìm được đúng một bản clip khớp video đã ghim cho khung hình, thuộc chuyến/dự án đúng và chặng nằm trong snapshot. `sourceVideoFileId` và `sourceVideoFileVersion` là định danh từ bằng chứng của nhà sản xuất. Khi `sourceStatus` khác `READY`, FE khoá quyết định phụ thuộc vào liên kết này và giữ trạng thái chờ xác minh. Với màn tìm nhiều chuyến, bật thao tác W13 chỉ khi `canDecide=true` rồi dùng `version` trước khi gửi. W13 giữ giao thức và các điều kiện xác minh nguồn hiện hành.

Quyền đang triển khai của W33/W38/W12 dành cho PM trong phạm vi tương ứng. W33 cũng phục vụ Operator qua nhánh nhiệm vụ được giao. Supervisor dùng W36/W07 cho định tuyến Case–Report. Chưa có API chuyến B6 dành cho Supervisor trong phạm vi bàn giao này.

Các truy vấn và nhánh kiểm tra trên đã được bổ sung ở BE. Ca HTTP dùng fixture có báo cáo ghép nhiều điểm, chuyến cần bổ sung và bằng chứng AI ghim vào một clip. Bản server và nguồn tạo khung hình B6 ở môi trường triển khai chưa được xác minh.
