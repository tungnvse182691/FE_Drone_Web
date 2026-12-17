# PM13 · Tổng quan và lịch Web

Phạm vi là thay đổi trên nhánh `anh` từ `e74efeb3`. Đối chiếu SHA triển khai trong bản tin phát hành.

## Tổng quan

`GET /api/v1/projects/operations/summary` giữ `asOf`, `totals`, `projects[]` và các số cũ. Lặp `projectIds` để giới hạn dự án, bỏ để lấy tất cả dự án có quyền. PM chỉ xem dự án có tư cách đang hiệu lực. Các bộ đếm dưới đây có ở cả `totals` và mỗi phần tử `projects[]`. Không hiển thị khối ngoài quyền khi thiếu hoặc null.

| Trường PM | Đối chiếu trong `/api/v1/projects/{projectId}/operations` |
|---|---|
| `pm.verificationCases` | `/verification-inbox?history=ACTIVE` đếm mỗi Case một lần, gồm ca đang đợi bằng chứng |
| `pm.verifiedDefects` | `/defects?status=VERIFIED` loại REPAIR_PATCH |
| `pm.pendingResults` | `/results?canReview=true` chỉ các kết quả PENDING_PM thuộc luồng hậu kiểm |
| `pm.returnedPackages` | `/packages?state=RETURNED` theo phiên bản hiện hành |

Khi xem tất cả, chọn dự án trước khi mở danh sách. Tải lại cả tổng và danh sách sau thay đổi. `asOf` không cố định dữ liệu giữa hai lần gọi.

Hai tham số ISO 8601 tùy chọn `from` và `to` chỉ lọc **tiến độ PM** theo `assignedAt` trong [from, to). Bỏ cả hai để lấy mọi thời điểm, kể cả chuyến cũ thiếu ngày giao. Nếu có bộ lọc, loại những chuyến thiếu ngày giao. BE trả 400 khi from ≥ to.

- **Đội đã nộp đủ / đội đã nhận** dùng `pm.submittedCrews / pm.acceptedCrews`. Mỗi cặp dự án và Crew có nhiệm vụ đã nhận được tính một lần. Mọi nhiệm vụ đã nhận trong phạm vi phải ở SUBMITTED hoặc COMPLETED của vòng hiện tại.
- **Chuyến đủ dữ liệu / chuyến đã giao** dùng `pm.completeMissions / pm.missions`. Mỗi chuyến OFFERED hoặc ACCEPTED tính một lần. Chỉ chuyến ACCEPTED đủ clip PASSED hiện hành cho mọi chặng, đủ độ phủ và xác nhận dải như W33, không còn yêu cầu bổ sung mở mới được tính đủ. Nộp lại không tăng mẫu số. `firstSubmittedAt` chỉ phục vụ hạn nộp ban đầu.
- Mẫu số bằng 0 thì hiển thị “Chưa có nhiệm vụ” hoặc “Chưa có chuyến”.

SUP đọc `supervisor.pendingApproval` gồm `newPlans` (lần đầu) và `resubmittedPlans` (đã trình lại). `supervisor.pendingAcceptance` đếm các gói DISPATCHED đủ điều kiện chờ SUP nghiệm thu. Đối chiếu danh sách `/packages` theo `waitingFor=SUPERVISOR` trên từng dòng và trạng thái SUBMITTED hoặc DISPATCHED.

## Bản đồ và bảo hành

Mỗi dự án có `mapRoutes[]` gồm `routeId`, `geometryVersion`, điểm đầu `start` theo [kinh độ, vĩ độ] và `roadSectionIds[]` theo thứ tự. Đặt ghim khi có cặp tọa độ hợp lệ. Mở W39 để vẽ toàn tuyến hiện hành. Mỗi dòng `warranties[]` giữ `warrantyId`, `scope`, `roadSectionId`, `warrantyEndDate` và `status`. Ghép theo phạm vi và đoạn, không dùng ngày lớn nhất làm ngày hết bảo hành toàn dự án.

## Lịch

`GET /api/v1/projects/operations/schedule` và `GET /api/v1/projects/{projectId}/operations/schedule` cần `from`, `to` theo **hạn** [from, to). PM nhận thêm dòng `sourceKind=DRONE_MISSION` cho chuyến OFFERED hoặc ACCEPTED có hạn trong khoảng. Dùng `missionId` (cũng là `targetId`), `projectId` mở W33. Dòng có `routeId`, `state`, `dueAt`, `operatorId`, `operatorName`, `droneId`, `droneName`. Tên hoặc thiết bị chưa có có thể null hoặc vắng mặt. SUP không nhận dòng chuyến bay. Phân trang dùng `nextCursor` và giữ nguyên bộ lọc.
