# Web PM và Supervisor · Tìm dự án, nhân sự và thông báo

## Kết nối API

| Mục | Gọi API | Phạm vi và dữ liệu trả về |
| --- | --- | --- |
| S01 · Chọn dự án | `GET /api/v1/projects?sort=name&status=ACTIVE&search=duong%20so%203&limit=2` | PM thấy dự án có vai trò PM đang hiệu lực. Supervisor thấy danh mục dự án của Supervisor. Tìm chuỗi con theo `name`, `projectCode`. `status` có thể bỏ hoặc chọn `PLANNING`, `ACTIVE`, `CLOSED`. Mỗi dòng có `projectId`, `projectCode`, `name`, `status` và thông tin PM chính hiện hành nếu có. |
| S02 · Nhân sự dự án | `GET /api/v1/projects/{projectId}/operations/members?role=CREW&search=dang&limit=2` · `ListOperationsProjectMembers` | PM thuộc dự án và Supervisor đọc danh bạ hiện hành gồm Crew và Operator đang hoạt động. Bỏ `role` để xem cả hai, hoặc chọn `CREW` / `OPERATOR`. Tìm theo tên hiển thị hoặc UUID đầy đủ của `userId` hay `membershipId`. Dòng trả các trường membership và `membershipVersion`. |
| S09 · Thông báo | `GET /api/v1/notifications/operations?projectId={projectId}&read=false&from=2026-12-01T00:00:00Z&to=2027-01-01T00:00:00Z&search=doi%20be%20rong&limit=2` · `ListOperationsNotifications` | Hộp thư của chính PM hoặc Supervisor đang đăng nhập. Các bộ lọc đều tùy chọn. `search` tìm nội dung `message`, mã hoặc tên dự án gắn với nguồn thông báo mà BE xác thực. `from` tính từ mốc đã cho, `to` tính đến trước mốc đã cho. Dùng ISO 8601 với `Z` hoặc offset; mã hóa dấu `+` thành `%2B`. Dòng trả `id`, `message`, `resourceId`, `read`, `occurredAt`, `version` và metadata đã có khi truy được nguồn. Inbox lọc theo dự án chỉ trả thông báo của người nhận còn quyền đọc nguồn trong dự án đó. |
| S14 · Tài khoản Supervisor | `GET /api/v1/users?projectId={projectId}&role=CREW&status=ACTIVE&search=dang&limit=2` | Có `projectId` thì chỉ đọc tài khoản có membership đang hiệu lực trong dự án với đúng vai trò của tài khoản. Tìm theo tên, email hoặc `userId` UUID đầy đủ. `role` và `status` dùng bộ lọc hiện có. Supervisor có thể dùng `sort=name` cho danh sách tài khoản toàn hệ thống. Quyền đọc danh sách tài khoản và thông tin liên hệ thuộc Supervisor. |
| S18 · Chọn người giao việc | `GET /api/v1/projects/{projectId}/assignees?routeId={routeId}&role=OPERATOR&sort=name&search=dang&limit=2` · `W40` | PM trong dự án. Bắt buộc chọn `routeId` thuộc dự án và `role=CREW` hoặc `OPERATOR`. BE lấy người đang hoạt động đủ điều kiện giao việc theo membership dự án, sau đó tìm theo tên hoặc `userId` UUID đầy đủ. Dòng trả `userId`, `displayName`. Điều kiện lọc theo tuyến xác nhận tuyến thuộc dự án. |

Tìm tên và nội dung theo chuỗi con, không phân biệt hoa thường và dấu tiếng Việt. Tìm `dang` sẽ khớp tên `Đặng`. `search` bỏ khoảng trắng hai đầu, tối đa 255 ký tự sau khi cắt. Ô tìm trống thì bỏ tham số. Tham số lọc vai trò là giá trị vai trò riêng. Giao diện chọn dự án của PM tìm theo tên hoặc mã dự án.

Thứ tự S01, S02, S14 và S18 theo tên tiếng Việt tăng dần, sau đó theo ID tăng dần khi tên bằng nhau trong thứ tự của BE. S02 dùng `membershipId` để phân trang và nhận diện dòng membership. S01 dùng `projectId`, S14 và S18 dùng `userId`. S09 mới trước theo `occurredAt`, tiếp đến `id` giảm dần. Thứ tự giới thiệu ở đây dùng cho các lệnh gọi trong bảng, trong đó Web gửi `sort=name` ở S01 và S18. S14 tự dùng thứ tự tên khi có `projectId`.

Mỗi API nhận `limit=1..100`. Mặc định S01 / S02 / S14 là 20, S09 là 25, W40 là 50. Dùng tiếp `nextCursor` nguyên giá trị sau khi URL-encode ở yêu cầu sau, và chỉ dừng khi `nextCursor` là `null` hoặc không có. Các trang có `items`, `nextCursor`, `asOf`; trang W40 có `items` và `nextCursor`. Số lượng trong trang hiện tại khác tổng kết quả.

Ví dụ W40 với dữ liệu minh họa. Gửi `routeId={routeId}&role=CREW&sort=name&limit=2` để lấy trang đầu.

```json
{
  "items": [
    {"userId": "00000000-0000-4000-8000-000000000001", "displayName": "An"},
    {"userId": "00000000-0000-4000-8000-000000000002", "displayName": "Bình"}
  ],
  "nextCursor": "<cursor BE trả>"
}
```

Giữ nguyên bộ lọc và bổ sung cursor đã URL-encode để lấy trang kế tiếp.

```json
{
  "items": [
    {"userId": "00000000-0000-4000-8000-000000000003", "displayName": "Đặng"}
  ],
  "nextCursor": null
}
```

Cursor của các lệnh gọi trên gắn với tài khoản, vai trò và bộ lọc. Cursor khác màn, dự án, tuyến, bộ lọc hoặc thứ tự trả 400 nếu yêu cầu đã có quyền đọc. Khi đổi tìm kiếm, lọc, tuyến hoặc dự án, FE hủy yêu cầu cũ, bỏ cursor, đặt lại STT và bỏ kết quả về muộn của yêu cầu cũ. BE đọc quyền và dữ liệu hiện hành ở mỗi lượt. Các thay đổi về dữ liệu hoặc membership có thể làm các trang sau thay đổi.

## B01 · Bàn giao dự án và quyền nhân sự

- S01 là nguồn danh sách dự án theo quyền. PM hợp lệ theo membership hiệu lực gồm cả PM không giữ vai trò chính. `GET /api/v1/projects/{projectId}/primary-project-manager` trả PM chính hiện hành hoặc `null`. Supervisor dùng `GET /api/v1/projects/{projectId}/handover-documents` cho danh sách hồ sơ bàn giao của dự án.
- PM thuộc dự án có trạng thái Active tiếp tục tra người đủ điều kiện thêm qua `GET /api/v1/projects/{projectId}/members/eligible?role=CREW` và thêm Crew hoặc Operator đã có tài khoản đủ điều kiện bằng `POST /api/v1/projects/{projectId}/members` với JSON `{"userId":"<UUID tài khoản>"}`, `Idempotency-Key` và CSRF theo phiên Web. Sau khi thêm, đọc lại S02. BE kiểm tra lại quyền PM, dự án Active, trạng thái người được thêm, vai trò và membership trong giao dịch. `userId` định danh tài khoản dùng để giao việc hoặc thêm người. `membershipId` định danh quan hệ nhân sự với một dự án.
- Supervisor được chuyển **PM chính** bằng `PUT /api/v1/projects/{projectId}/primary-project-manager`, với `primaryProjectManagerUserId`, `effectiveFrom` là ngày hiện tại của BE theo UTC cho lệnh mới, `reason`, `expectedCurrentMembershipRowVersion` từ lượt đọc và `operationId`. Đọc lại endpoint PM chính và S01 sau khi ghi. Điều chuyển hoặc thu hồi quyền Crew/Operator chưa có lệnh trong phạm vi bàn giao này.
- S02 là danh bạ tác nghiệp hai vai trò. Endpoint quản trị `GET /api/v1/projects/{projectId}/members` có hợp đồng membership riêng. W40 dùng để chọn người nhận việc, còn `members/eligible` dùng khi thêm người vào dự án.

## Bằng chứng

Cơ sở đối chiếu `anh@c0dd5a226fed8c6fb0425d06c729148a523ce5e8` và xác nhận của chủ sản phẩm tiếp tục quyền PM thêm Crew/Operator. Nguồn triển khai gồm `ProjectsController.List`, `StaffDirectoryController.OperationsMembers`, `StaffDirectoryController.Users`, `CrewTaskRoutesController.ListAssignees` và `H6NotificationOperationsController.SearchInbox`. Ba ca HTTP với SQL Server riêng trong đợt `pm12-focus.trx` đã đạt. `WebDirectorySearchesTheWholeAuthorizedScopeBeforePagingAndBindsCursors` kiểm S01/S02/S14. `ListsEligibleCrewAndOperatorsWithStablePaginationAndProjectAccess` kiểm danh sách W40. `WebInboxFiltersByLiveProjectRecipientReadAndTimeBeforeSlicing` kiểm S09. Trạng thái server và nghiệm thu trên FE chưa được xác minh ở đây.
