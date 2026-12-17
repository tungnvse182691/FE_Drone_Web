# Web · Thiết lập tuyến R4 và giao bay B6

> Thay đổi B6.1 cho WEB áp dụng sau khi nâng cấp. W32 mới bắt buộc thêm `dueAt`.

## Thiết lập tuyến từ phân đoạn đã công bố

| operationId | HTTP | Vai trò và dữ liệu |
|---|---|---|
| `ListProjectRoutes` | `GET /api/v1/projects/{projectId}/routes` | PM, Supervisor đọc các tuyến đã tạo. Giữ `routeId` thật nguyên vẹn khi mở W39. |
| `ListRouteCandidates` | `GET /api/v1/projects/{projectId}/route-candidates` | PM đọc ứng viên từ nguồn hiện hành. Theo `nextCursor` đến khi hết trang. Dùng các cặp đầu cuối `[lng,lat]`, nguồn bề rộng, cảnh báo và `routeIds` để lập nháp. Ứng viên thiếu nguồn có thể vắng `roadSectionVersionId`, `segmentSetId` hoặc dữ liệu hình học. |
| `CreateProjectRoute` | `POST /api/v1/projects/{projectId}/routes` | PM gửi `sections[]` theo thứ tự và `Idempotency-Key`. Thành công trả 201, `routeId`, `geometryVersion`, `ETag` và `Location` của W39. |
| `W39` | `GET /api/v1/projects/{projectId}/routes/{routeId}` | PM, Supervisor xem tim tuyến, các khoảng rộng, phiên bản và `ETag`. |
| `ReplaceProjectRoute` | `PUT /api/v1/projects/{projectId}/routes/{routeId}` | PM gửi cùng cấu trúc, `Idempotency-Key` và đúng giá trị `If-Match` từ W39. Thành công trả 200, giữ `routeId` và trả `geometryVersion` cùng `ETag` hiện hành. |

Mỗi dòng `sections[]` có `roadSectionId`, `roadSectionVersionId`, `segmentSetId` và `reverseSection`. Khi chưa có tuyến và toàn bộ nguồn tạo thành đúng một đường liên tục, BE có thể tự tạo tuyến lúc công bố tập phân đoạn. Dùng tuyến đã tạo nếu có. Dự án đã công bố từ trước có thể dùng ListRouteCandidates và CreateProjectRoute mà không cần công bố lại. Với nháp cần PM xác nhận, Web có thể điền trước thứ tự/chiều phù hợp. Hiện bản xem trước cho PM. Khi có nhánh hoặc nhiều lựa chọn, PM xác nhận thứ tự/chiều trước khi gửi. Dòng chưa đủ nguồn giữ cảnh báo. Đầu vào địa lý và chính sách nối tuyến do BE kiểm. `roadSectionVersionId` và `segmentSetId` khác với `routeId`.

Sau 201/200, đọc W39. Một `sectionId` có thể xuất hiện nhiều lần cho nhiều khoảng rộng. Vẽ theo `fromM`, `toM` và toàn bề rộng `widthM` của mỗi dòng. Khi W39 trả `sourceCurrent: false`, giữ bản xem và báo nguồn đã thay đổi, chặn giao mới cho đến khi PM xử lý tuyến. Với dữ liệu cũ, `sourceCurrent` có thể vắng mặt. Lệnh ghi tuyến dùng một `Idempotency-Key` tối đa 200 ký tự. Với lỗi 409 hoặc 412, giữ nháp, tải lại nguồn/W39 và để PM xác nhận trước khi gửi lại. Với 422, chỉ ra dòng theo `ordinal` nếu API có trả. Khi danh sách tuyến rỗng, PM dùng `ListRouteCandidates` để xem ứng viên hoặc nhận 503 `route_setup_schema_unavailable` nếu thiếu schema.

## B6 · Giao bay tuyến dài và hiển thị hai mép đường

1. Chọn tuyến bằng `ListProjectRoutes` → `W39`. Đọc `centerline`, `sections[].fromM/toM/widthM` và `geometryVersion`. Vẽ hai mép mở theo quy tắc chung. Khi PM chọn chặng, làm nổi cùng khoảng trên cả hai mép. Nguồn lý trình dùng cho giao việc là W39 và nháp nghiệp vụ đã chốt.
2. Chia phủ toàn tuyến từ 0 đến cuối tuyến thành các khoảng nối tiếp dài tối đa 3.000 m. Chặng có thể qua mốc đổi rộng. Đề xuất Giữa đường cho chặng mới. PM chọn một hoặc nhiều vị trí ở từng chặng, theo chiều tăng lý trình. Hiển thị số chặng và số video riêng. Mỗi vị trí trong cùng khoảng có đúng một ô nộp.
3. Chọn một Operator từ `W40` với `routeId` của W39 và `role=OPERATOR`. Gửi một lần `W32` `POST /api/v1/projects/{projectId}/drone-missions` với khóa idempotency dạng UUID. Body gồm `routeId`, `operatorId`, `geometryVersion`, `planMode: "MISSION_POSITIONS"`, `legs[]` và `verificationTargets` (mảng rỗng khi không có điểm). Mỗi phần tử có `legId` UUID riêng, `fromM`, `toM` và `stripId`. Giữ khóa và các `legId` nếu retry đúng lệnh cũ.
4. Kế hoạch thuộc chuyến bay này. Chế độ mới cho phép giao khi W39 vắng `requiredStrips`. BE kiểm nguồn phân đoạn đã công bố, phiên bản hình học, dữ liệu quy chiếu và kế hoạch. Chế độ lịch sử bỏ `planMode` và dùng `requiredStrips` thật từ W39, giữ báo thiếu cấu hình nếu chưa có dữ liệu dải.
5. Mở `W38` → `W33` để đọc chuyến, clip, GPS, độ phủ và danh sách `pendingStripReviews`. Dùng hình ảnh để đối chiếu vị trí quay dọc theo chặng. Chỉ xác nhận kết quả đã xem bằng `confirmDroneStrips` với ETag của W33. Dùng `W34` để yêu cầu bổ sung đúng `legId` nếu cần.

| Thứ tự | Mã `stripId` | Nhãn |
|---:|---|---|
| 1 | `LEFT_EDGE` | Mép trái |
| 2 | `LEFT_LANE` | Làn trái |
| 3 | `CENTER` | Giữa đường |
| 4 | `RIGHT_LANE` | Làn phải |
| 5 | `RIGHT_EDGE` | Mép phải |

Ví dụ W32 4 km gửi ba `legId` cho hai khoảng. 0–3.000 m có Làn trái và Làn phải. 3.000–4.000 m có Giữa đường. W38/W33 dùng `planMode` để nhận biết cách trình bày. Với `MISSION_POSITIONS`, nhóm theo đúng `(fromM,toM)` trong một nhiệm vụ, xếp nhóm theo lý trình và ô theo thứ tự trên. Theo dõi yêu cầu bổ sung theo `parentLegId` và `legId` do BE cấp.

Khi W32 trả 409 `geometry_changed`, tải lại W39 và cho PM kiểm nháp. Lỗi 422 `invalid_scope` cần kiểm các khoảng, vị trí, điểm xác minh và phạm vi tuyến. Lỗi 422 `route_projection_unavailable` cần xử lý nguồn quy chiếu phía BE.
