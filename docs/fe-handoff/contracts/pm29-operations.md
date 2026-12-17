# PM29 · Lịch, hàng chờ và thẻ hiện trường

Phần bổ sung cho PM13 trên nhánh `anh`, nền `1da39eb9`. Xem OpenAPI phần thay đổi. Ví dụ chỉ trích các trường cần dùng, dùng dữ liệu minh họa. Chưa xác nhận triển khai.

`P` là `/api/v1/projects/{projectId}`. PM cần tư cách thành viên còn hiệu lực. SUP đọc trong phạm vi hiện có. Tất cả danh sách bên dưới dùng GET, `limit` từ 1 đến 100, mặc định 25. Đọc tiếp bằng `cursor` lấy từ `nextCursor`, giữ nguyên tham số và tài khoản. Bỏ cursor khi đổi phạm vi, bộ lọc, thứ tự hoặc kích thước trang. Tham số sort, queue hoặc cursor sai trả 400. `asOf` giữ mốc tính hạn, dữ liệu vẫn có thể thay đổi giữa các lần đọc.

## C03 · Lịch và ưu tiên

Gọi `P/operations/schedule?from=2026-12-31T17:00:00Z&to=2027-01-01T17:00:00Z&limit=2` để lấy ngày 01/01 giờ Việt Nam. Bản nhiều dự án dùng `/api/v1/projects/operations/schedule` và lặp `projectIds`. Lọc `from <= dueAt < to`. Mỗi trang trả `dayCounts` cho toàn truy vấn theo ngày UTC+7 và loại, chỉ liệt kê nhóm có dữ liệu. Đọc một lần, không cộng lại giữa các trang.

```json
{"items":[{"sourceKind":"CREW_TASK","kind":"SURVEY","title":"SURVEY · H8TYX","crewId":"58cad5d0-7114-47d0-a2fa-e5ddc4b44569","crewName":"Đội A"}],"dayCounts":[{"date":"2027-01-01","kind":"SURVEY","count":3}]}
```

Lịch PM và SUP có `CREW_TASK/SURVEY`, `CREW_TASK/FIELD` và `DEADLINE_CLOCK` của người đang xem. Chỉ lịch PM có `DRONE_MISSION/DRONE_MISSION`. Dùng `sourceKind,projectId,targetId` mở chi tiết. Đổi `schedule` thành `priorities`, bỏ khoảng ngày để lấy thứ tự ưu tiên của BE. Ví dụ PM có `CREW_TASK/MEASURE` và `CREW_RESULT/OBSERVATION`, SUP có `REPAIR_PACKAGE/PLAN`. Hai nguồn lịch và ưu tiên có thông tin đội và tiêu đề khi dòng là nhiệm vụ.

## C04 · Đối chiếu bộ đếm SUP

`P/operations/packages?queue=newPlans&limit=2` lọc trước khi chia trang. Cả bốn giá trị đều đòi hỏi `waitingFor=SUPERVISOR`.

| queue | Điều kiện |
|---|---|
| pendingApproval | SUBMITTED |
| newPlans | SUBMITTED và đúng một lần trình |
| resubmittedPlans | SUBMITTED và nhiều lần trình |
| pendingAcceptance | DISPATCHED đã đủ điều kiện chờ SUP theo vòng và kết quả hiện hành |

Gói chỉ Fast Track ở SUBMITTED lần đầu thuộc cả pendingApproval và newPlans. Khi trình lại, gói thuộc pendingApproval và resubmittedPlans. So sánh tổng lúc dữ liệu đứng yên và cùng dự án.

## C05 · Ảnh hiện trường

`tasks`, `defects`, `packages`, `schedule` và `priorities` có thể trả `"previewEvidence":{"fileId":"4f8bb630-1468-4803-85e0-4d24c7e91d42","sourceId":"cbda5f26-4a12-4302-97dc-eb8f7a83a717"}`. Dùng W35 `P/evidence/{fileId}?sourceId={sourceId}`, giữ proof trên URL được cấp khi thêm `thumbnail=true`. Nếu null, hết quyền hoặc ảnh lỗi thì dùng ảnh thay thế. Không đổi nguồn sang ảnh Reporter.

BE chọn ảnh từ kết quả Crew có nguồn đã tiếp nhận và upload đã xác minh. Thẻ lỗi khớp đúng lỗi, thẻ gói lấy theo các lỗi thuộc phiên bản hiện hành. SUP chỉ nhận ảnh Fast Track đã chấp nhận trong tập này. Ảnh NORMAL, AI và ảnh Reporter nằm ngoài tập xem trước. Trên lịch và ưu tiên, chỉ nguồn CREW_TASK và CREW_RESULT dùng ảnh này.

## C06 · Sắp xếp toàn tập

Dùng một khóa kèm `Asc` hoặc `Desc`, ví dụ `P/operations/tasks?sort=dueAtDesc&limit=2`. Khi bỏ sort, BE giữ thứ tự PM13. Khi có sort, giá trị thiếu ở cuối, UUID tăng dần phân định dòng bằng nhau.

| Danh sách dưới P/operations | Khóa |
|---|---|
| tasks | code, dueAt |
| results | code, receivedAt, acceptedAt |
| packages | code, submittedAt |
| defects | code, severity, fromM |
| routes | name |

`code` dùng mã hiển thị PM13. `acceptedAt` lấy lần duyệt ACCEPT của kết quả đang ACCEPTED. `submittedAt` dùng lần trình kế hoạch hiện tại. `severityDesc` đi từ CRITICAL xuống LOW, UNKNOWN cuối. `fromMAsc` và `fromMDesc` cần `routeId`, dùng đầu đoạn đầu tiên khớp phiên bản đoạn của lỗi. Đây là lý trình đoạn, chưa có lý trình chính xác từng điểm. `name` dùng tên đoạn đầu tuyến hiện tại làm nhãn vì bảng tuyến chưa có tên riêng.

## C07 · Thẻ và liên kết sau nghiệm thu

- `P/operations/tasks` và W18 `P/crew-tasks/{taskId}` trả cho PM/SUP các trường như `{"title":"SURVEY · H8TYX","crewName":"Đội A","policyRevisionNo":1}`. Tiêu đề ghép loại với mã. Tên hiện hành lấy theo crewId của lượt giao, có thể null. Không có bản chụp tên trước khi đổi tên. Hiển thị phiên bản theo `revisionId` và `policyRevisionNo` đã ghim.
- `P/operations/results` có thể trả `{"taskCode":"H8TYX","defectCode":"HA2TT","severity":"HIGH","canReview":true,"acceptedAt":null}`. Dùng quyền BE trả về.
- `P/operations/packages` có thể trả `{"routeName":"Đường A","normalCount":2,"fastTrackCount":1,"kind":"NORMAL"}`. Hai số cùng dương cho biết gói hỗn hợp.
- Sau W31, kể cả mở gói trực tiếp, gọi `P/operations/packages?search={packageId}`, chọn đúng `packageId`, đọc `caseIds` rồi gọi `/api/v1/cases/{caseId}/reports` theo quyền cho từng Case. Liên kết hiện hành xác định tập cần làm mới. Xem tiến độ riêng từng Report, không suy ra trạng thái công bố từ tình trạng đóng gói. Nếu không có liên kết thì làm mới danh sách liên quan.
