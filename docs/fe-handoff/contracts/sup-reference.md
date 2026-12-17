# RoadGuard Web Giám sát — API, sidebar và screen flow

**Bàn giao FE · 17:18 ngày 17/12/2026 (UTC+07:00) · BE `1da39eb9` · Web `goatH`**  
API `https://roadguardsystem.tail79aea8.ts.net` · Web QA `https://roadguard-web-goath.vercel.app`

Tài liệu này gom các API Web Giám sát theo màn hình và quyền. Đối chiếu với gói đợt 06 `4.1.0-fe-handoff.4+pm06`, PM11/PM12, B08/B09, PM13 và cấu hình CORS của `1da39eb9`. Phiên Web trên Vercel đã được team Web báo kiểm thành công. Bảng dưới ghi hợp đồng đọc từ mã và gói bàn giao. Các kịch bản ghi dữ liệu và kiểm liên vai trò ở cuối là kịch bản nghiệm thu FE. Các route sidebar là đề xuất cho FE, có thể ánh xạ sang router hiện tại.

**Mục lục** · [Sidebar](#sidebar) · [API client](#api-client) · [Tổng quan](#dashboard) · [Phản ánh](#routing) · [Dự án và hình học](#projects) · [Hiện trường](#field) · [Sửa chữa](#repair) · [Báo cáo](#reports) · [Quản trị](#admin) · [Kịch bản QA](#qa) · [Tra cứu hợp đồng](#api-appendix)

<a id="sidebar"></a>

## 1. Sidebar và cấu trúc URL

Mọi URL trong bảng là đường FE. `/sup` mở `/sup/dashboard`. Chọn dự án ở header, giữ `projectId` trong URL của màn có phạm vi dự án và khôi phục bộ lọc khi quay từ chi tiết. Hàng điều phối phản ánh nhận hồ sơ chưa gán dự án nên dùng phạm vi toàn công ty. Khi xem chi tiết, giữ sáng mục cha, mở tối đa một nhóm trên sidebar. Màn hẹp dùng ngăn điều hướng, màn chi tiết có breadcrumb và nút quay lại đúng danh sách.

| Sidebar | Đường màn hình đề xuất | Mặc định và đường chuyển |
| --- | --- | --- |
| **Tổng quan** | `/sup/dashboard`, `/sup/dashboard?tab=schedule`, `?tab=priorities` | Tất cả dự án có quyền hoặc dự án đang chọn. Thẻ dẫn tới hàng chờ, chi tiết gói, nhiệm vụ hoặc dự án theo nguồn server. |
| **Dự án & tuyến** → Danh mục | `/sup/projects`, `/sup/projects/:projectId` | Danh sách → Hồ sơ bàn giao, vòng đời, bảo hành, PM chính. |
| **Dự án & tuyến** → Tuyến và hình học | `/sup/projects/:projectId/alignment` | Danh sách tuyến → bản đồ, phiên bản công bố, duyệt nháp hình học, phạm vi bảo hành. `/sup/alignment` mở dự án đang chọn. |
| **Dự án & tuyến** → Nhân sự dự án | `/sup/projects/:projectId/members` | PM chính, Crew, Operator hiện hành và lịch sử theo quyền. `team` có thể chuyển đến đây. |
| **Phản ánh** → Điều phối | `/sup/cases?tab=routing`, `/sup/cases/:caseId/routing?reportId=…` | Hàng chờ toàn công ty → mở đúng Report → chuyển tuyến hoặc xin ảnh bổ sung. |
| **Phản ánh** → Lịch sử | `/sup/cases?tab=history`, `/sup/cases/:caseId?reportId=…` | Case → các Report, quyết định điều phối và tiến độ công bố từng Report. |
| **Hiện trường** → Nhiệm vụ đội | `/sup/field-tasks`, `/sup/field-tasks/:taskId` | Lọc theo tuyến, Crew, loại, trạng thái → chi tiết và kết quả đã có quyền xem. |
| **Hiện trường** → Kho lỗi | `/sup/defects`, `/sup/defects/:defectId` | Đồng bộ bộ lọc danh sách và bản đồ. Chọn lỗi theo UUID, giữ mã tra cứu riêng. |
| **Hiện trường** → Kết quả sửa nhanh | `/sup/fast-track`, `/sup/fast-track/:resultId` | Chỉ xem kết quả đã được PM chấp nhận, số đo và ảnh. Giữ liên kết cũ `dispatch` nếu router dùng cùng trang. |
| **Hiện trường** → Đồng bộ | `/sup/offline` | Gói và hiện vật server đã nhận. Các URL `conflicts` và `conflict-center` mở tab tương ứng nếu có dữ liệu. |
| **Sửa chữa** → Duyệt kế hoạch | `/sup/proposals`, `/sup/proposals/:packageId` | Gói đang chờ duyệt → chấm từng lỗi NORMAL → gửi một quyết định cả đợt. Giữ alias `work-packages`, `repair-batches`, `approvals`. |
| **Sửa chữa** → Nghiệm thu | `/sup/acceptance`, `/sup/acceptance/:packageId` | Tách NORMAL, hỗn hợp và chỉ Fast Track. Alias `evidence-closeout`, `field-acceptance`, `signoff` trỏ đúng gói sau khi xác minh ID. |
| **Sửa chữa** → Lịch sử | `/sup/acceptance?tab=history` | Gói đã xác nhận, phiên bản cũ, vòng làm lại và bằng chứng được phép đọc. |
| **Báo cáo & hồ sơ** | `/sup/reports`, `/sup/audit-trail`, `/sup/research-validation`, `/sup/reports?tab=exports` | Chỉ số, dòng chi tiết, nhật ký theo đối tượng, RPT-09 và xuất hồ sơ. Tác vụ khảo sát cũ có thể mở từ mục này sau khi kiểm quyền. |
| **Quản trị** | `/sup/personnel`, `/sup/drones`, `/sup/system-control?tab=catalog`, `?tab=retention` | Tài khoản, danh mục thiết bị, danh mục lỗi và lưu trữ. `admin`, `legal-hold`, `wf-12` giữ làm alias. |
| **Header** | `/sup/notifications`, `/sup/profile` | Thông báo, hồ sơ cá nhân, đổi mật khẩu, đăng xuất. |

PM đặt chính sách, thêm Crew/Operator vào dự án, giao việc, hậu kiểm, duyệt Fast Track từng lỗi và xử lý Drone B6. SUP quản lý tài khoản hệ thống, giao PM chính, điều phối Reporter, duyệt gói và xác nhận cuối. Màn nhân sự dự án của SUP đọc dữ liệu theo quyền. Các URL FE cũ dành cho Drone, AI, gói hoặc xung đột phải kiểm đúng loại hồ sơ và quyền trước khi mở.

<a id="api-client"></a>

## 2. Quy ước cho API client

Trong các bảng, `A = /api/v1`, `P = A/projects/{projectId}`, `C = A/cases/{caseId}`, `G = P/repair-packages/{packageId}`. Mã W/SWG là chỉ mục bàn giao. Tên như `searchRoutingInbox` và `GetPortfolioOperationsSummary` là operationId hoặc tên route của hợp đồng tương ứng. Query ghi trong bảng là query API. Các bộ lọc chỉ dùng ở UI ghi riêng.

- **Phiên và CSRF.** Gọi API với `credentials: "include"` kể cả lấy CSRF và tải ảnh có proof. Đọc `requestToken` và `headerName` từ API CSRF, dùng header trả về cho lệnh ghi Web. Phiên do cookie HttpOnly quản lý. Sau login/renew dùng token CSRF mới cho lệnh tiếp theo nếu token đã gắn với danh tính cũ. Xử lý trình duyệt chặn cookie bên thứ ba bằng trạng thái không giữ được phiên. 
- **Phiên bản.** Giữ nguyên ETag, kể cả dấu nháy. Lấy từ đúng GET của đúng đối tượng. W08/W09 lấy W07, W27 lấy W26, W31 lấy W29 hoặc W26 theo nhánh. Các lệnh dự án cũ có thể dùng `expectedRowVersion` và `operationId` trong JSON, theo từng hàng API.
- **Phát lại.** Khóa nút khi đang gửi. Khi mất phản hồi, lệnh có hỗ trợ idempotency được phát lại với cùng key, payload và phiên bản. Sau khi có biên nhận, lỗi tải lại chỉ thử GET. Với 412, đọc lại và yêu cầu xác nhận lại nội dung thay đổi trước khi lập ý định mới.
- **Dữ liệu và mã.** Dùng UUID để gọi API và tạo deep link. Các mã `caseCode`, `reportCode`, `taskCode`, `defectCode`, `resultCode`, `packageCode`, `missionCode` là mã hiển thị hoặc tìm kiếm khi DTO có hỗ trợ. Khi thiếu mã, dùng tên/nhãn nghiệp vụ. Giữ số gốc và đơn vị trong state. Bản đồ dùng `[kinh độ, vĩ độ]` ở nơi API trả cặp GeoJSON. Số đo hiện trường theo tên trường như `lengthMm` và `volumeM3`.
- **Thời gian.** Ngày phân công, bàn giao, bảo hành là ngày nghiệp vụ Việt Nam `YYYY-MM-DD`. Mốc có giờ như dueAt, asOf, from/to gửi ISO 8601 có offset. Lịch lấy hạn thuộc `[from,to)`. Trình bày giờ UTC+07:00, giữ giá trị gốc khi gửi lại.
- **Danh sách.** Chỉ gửi query đã được hỗ trợ. `nextCursor` là giá trị opaque, gắn với dự án, bộ lọc, thứ tự và quyền. Đổi các giá trị đó thì tải trang đầu, cập nhật lại thứ tự, bỏ kết quả request cũ. Tìm rỗng thì bỏ tham số. Với lọc nội bộ chỉ trên dữ liệu đã tải, ghi phạm vi ngay cạnh bộ lọc.
- **Bằng chứng.** Ghép đúng object ID, `fileId` và ID nguồn. Khi có `contentUrl`, giữ query proof và dùng cookie. Xóa URL blob khi đổi dự án, quyền hoặc phiên. Tải thumbnail theo vùng nhìn, lấy bản gốc khi mở.
- **Lỗi.** Đọc `ProblemDetails.code`, `errors` khi có, và `X-Correlation-ID` hoặc `correlationId`. 400 kiểm query/header/cursor, 401 khôi phục phiên hoặc đăng nhập, 403 hiển thị ngoài quyền hoặc thiếu điều kiện xác thực, 404 đóng chi tiết đã mất, 409 đọc lại trạng thái nghiệp vụ, 412 đọc lại bản mới, 422 hiển thị lỗi ở trường/dòng, 428 lấy đủ khóa hoặc phiên bản, 429/503 hiển thị thử lại theo `Retry-After` nếu có. Mã lỗi cụ thể từng API quyết định cách xử lý. Giữ bản nháp cục bộ cho lỗi có thể sửa.

<a id="dashboard"></a>

## 3. Phiên, Tổng quan và Thông báo

| API | Input | Response/việc FE làm |
| --- | --- | --- |
| `GET A/auth/web/csrf` | Cookie. | `requestToken,headerName`. Lấy trước login và trước lệnh cần CSRF khi phiên thay đổi. |
| `POST A/auth/web/login` | `{email,password}` và CSRF. | Đọc trạng thái phiên và vai trò. Mở đổi mật khẩu trước nếu `mustChangePassword`. |
| `GET A/auth/web/session` | Cookie. | Khởi động lại trang và giữ phiên. Điều hướng theo `user.role=SUPERVISOR`. Đọc `mustChangePassword` ở cấp gốc trước khi mở màn nghiệp vụ. |
| `POST A/auth/web/renew` | CSRF, không body. | Gia hạn theo phiên Web. Gộp nhiều request đồng thời vào một lần renew. |
| `POST A/auth/web/logout` | CSRF, `Idempotency-Key`. | 204. Xóa state theo tài khoản, query cache, ảnh blob và draft có dữ liệu riêng. |
| `GET A/me`, `GET A/profile` | Phiên hiện tại. | Hồ sơ và phiên bản. Đọc profile trước khi sửa. |
| `PUT A/profile` | `{displayName,email,expectedRowVersion,operationId}`, CSRF. | Hồ sơ mới. Khi có xung đột giữ ô nhập và đọc phiên bản mới. |
| `POST A/auth/change-password` | `{currentPassword,newPassword}` theo `ChangePasswordRequestDto`, CSRF. | Tải lại phiên sau thay đổi và xử lý đăng nhập lại theo kết quả. |
| `GET A/projects/operations/summary` · `GetPortfolioOperationsSummary` | `projectIds` lặp cho tập dự án đã chọn, tối đa 100. Bỏ `projectIds` khi xem toàn bộ. Có thể gửi `from,to` theo kỳ. | `asOf,totals,projects[],from,to`. Thẻ toàn danh mục dùng `totals.supervisor.{pendingApproval,newPlans,resubmittedPlans,pendingAcceptance}`. Thẻ từng dự án dùng các trường tương ứng trong `projects[i].supervisor`. Bốn trường là số ở cùng cấp. |
| `GET A/projects/operations/schedule`, `GET P/operations/schedule` · `ListPortfolioOperationsSchedule` / `ListProjectOperationsSchedule` | `from,to,limit,cursor`, bản toàn dự án hỗ trợ `projectIds` lặp. | Nhóm theo `dueAt`, mở theo `sourceKind,projectId,targetId`. Nguồn SUP không có dòng `DRONE_MISSION`. |
| `GET A/projects/operations/priorities`, `GET P/operations/priorities` · `ListPortfolioOperationsPriorities` / `ListProjectOperationsPriorities` | `limit,cursor`, bản toàn dự án hỗ trợ `projectIds` lặp. | Hàng việc ưu tiên do BE tính. Mở đúng nguồn và dự án. Dòng nguồn chưa hỗ trợ chỉ hiện dữ liệu và liên kết cấp dự án. |
| `GET A/notifications/operations` · `ListOperationsNotifications` | `projectId,read,from,to,search,cursor,limit` tùy chọn. | Danh sách theo người nhận. Đổi filter đặt lại cursor. |
| `GET A/notifications`, `GET A/notifications/{notificationId}` | Danh sách cơ bản `cursor,limit`, chi tiết dùng UUID. | Tải nội dung thông báo và dữ liệu tham chiếu trước khi mở màn đích. |
| `POST A/notifications/{notificationId}/read` | UUID, CSRF. | Cập nhật đã đọc và tải lại badge/hàng tương ứng. |
| `POST A/notifications/read-batch`, `GET A/notifications/{notificationId}/scope`, `GET P/weekly-digests/{digestId}`, `GET P/clocks` | Read-batch nhận `{through,limit?,snapshotVersion?}`, key và CSRF. `clocks` có `limit,cursor`. Scope/digest dùng ID ở thông báo. | Tích hợp theo `H6NotificationOperationsController` khi mở tab liên quan. |

**Flow.** Sau phiên và GET dự án trả thành công, tải `summary`. Tải lịch và ưu tiên khi mở tab. Thẻ “Chờ duyệt” mở tập `SUBMITTED` và từng dòng đang chờ SUP. Thẻ “Chờ nghiệm thu” mở tập tương ứng với số do BE trả. Gói chỉ Fast Track có thể đang `SUBMITTED` và mở qua W26 để xác định thao tác. Khi xem toàn bộ dự án, dùng `projectId` của nguồn hoặc yêu cầu chọn dự án trước khi mở danh sách cụ thể. Ở bản đồ tổng quan `mapRoutes[].start` là điểm đặt ghim, W39 dùng để vẽ toàn tuyến. Nối bảo hành theo scope/đoạn của từng dòng `warranties[]`.

<a id="routing"></a>

## 4. Phản ánh — Điều phối và theo dõi

| API | Input | Response/việc FE làm |
| --- | --- | --- |
| `GET A/operations/routing-inbox` · `searchRoutingInbox` | `search,limit,cursor`, hàng chờ toàn công ty. | `items[]` có `caseId,reportId,caseCode,reportCode,point,state,queuedAt,version`. Tìm mã Case/Report hoặc UUID. |
| `GET A/routing-inbox` · W36 | `limit,cursor`. | Danh sách cơ bản W36. Dùng endpoint operations cho tìm, tránh gọi cả hai để ghép. |
| `GET C/routing?reportId=…` · W07 | Hai UUID đúng cặp đang liên kết. | `point,photoFileIds,candidates,sourceId,evaluationVersion,version,caseCode,reportCode` và ETag. Mỗi candidate có `projectId,routeId,centerlineDistanceM,insideEnds,eligible`. |
| `GET A/company/road-map` | `bbox,limit,cursor,includeHistorical`. | Bản đồ công ty, `ETag`/304. Dùng nền đối chiếu, chọn ứng viên chính thức từ W07. |
| `GET C/reports/{reportId}/files/{fileId}` · W41 | Dùng ID ảnh từ đúng Report. | Metadata và `contentUrl`; tải URL trả về với cookie. |
| `POST C/route` · W08 | `{reportId,projectId,routeId,evaluationVersion}`, ETag W07, key và CSRF. | `caseId,state,version` và ETag mới. Tải lại hàng chờ và lịch sử Report. |
| `POST C/supplement-requests` · W09 | `{reportId,reasonCode,message}`, ETag W07, key và CSRF. `reasonCode` 1–100, `message` 1–1.000 sau trim. | Trạng thái `WAITING_REPORTER` trên yêu cầu. Hàng chờ loại yêu cầu mở đến khi Reporter bổ sung. |
| `GET A/cases` · `pm13Cases` / SWG-021 | `projectId,status,pageSize,cursor,search`. Status `UNASSIGNED`, `OPEN`, `AWAITING_EVIDENCE`, `CONCLUDED`, `LINKED`. | Lịch sử theo Case. Dùng đúng `pageSize` và chỉ gửi `projectId` khi người dùng giới hạn dự án. |
| `GET C` · SWG-022 | UUID Case. | Chi tiết Case, mã và phạm vi hiện hành. |
| `GET C/reports` · `pm13ReportsByCase` | `limit,cursor,search`. | Các Report liên kết, tìm theo mã hoặc UUID Report. Đọc `items[].progress` trên từng trang. |
| `GET C/routing-decisions` | `limit,cursor`. | Lịch sử điều phối của luồng tương ứng, hiển thị tách khỏi trạng thái công khai. |

**Flow.** Bấm một dòng hàng chờ → W07 → bản đồ và ảnh của đúng Report. Một Report có một vị trí, dùng GPS ảnh đầu. Khi có lỗi mới ở vị trí khác, Reporter tạo Report riêng. Case có thể chứa nhiều Report, nên chọn Report phải tải lại W07 và dọn thumbnail/ETag cũ. Hiển thị khoảng cách, vị trí so với hai đầu và lý do ứng viên bị vô hiệu. Chỉ xác nhận tuyến `eligible=true`, có GPS, trong phạm vi hai đầu và cách tim tối đa 60 m. `candidates[].routeId` là **UUID phiên bản đoạn công bố cho điều phối**. W39 nhận UUID tuyến Crew R4, dùng riêng. Sau W08 đọc lại Case, Report và hàng chờ. Sau W09 hiện thông báo đang chờ bổ sung cho đúng Report. Với 409 `supplement_request_pending` giữ yêu cầu đã có. Với 412 tải lại W07 và hiển thị ứng viên mới. Ví dụ lệnh dưới, các giá trị trong dấu `<>` phải lấy từ W07.

```json
{
  "reportId": "<reportId>",
  "projectId": "<candidates[i].projectId>",
  "routeId": "<candidates[i].routeId>",
  "evaluationVersion": "<evaluationVersion>"
}
```

**Tiến độ công khai.** Gắn nhãn theo từng Report. `PROCESSING` → Đang xử lý, `ACCEPTED` → Đã tiếp nhận, `REJECTED` → Bị từ chối, `REPAIRED` → Đã sửa xong. Khi `total=0`, hiển thị trạng thái và ẩn phần trăm. Báo cáo A và B trong cùng Case có thể khác tiến độ. Sau nghiệm thu dùng GET `C/reports` để kiểm. W10/W11/W37/W45 và kết luận nghiệp vụ PM thuộc luồng vai trò khác. Các POST triage/routing-decisions thuộc hồ sơ dùng luồng cũ. Màn điều phối mới dùng W08/W09. W09 chuyển sang chờ bổ sung, nên màn này chỉ hiện “Bị từ chối” nếu API tiến độ trả `REJECTED`.

<a id="projects"></a>

## 5. Dự án, nhân sự, tuyến và hình học

| API | Input và kết quả | Cách dùng trong màn |
| --- | --- | --- |
| `GET A/projects` · `ReadProjects` | `search,status,cursor,limit,sort`; có `sort=name`. Trả trang các dự án và `asOf`. | Bộ chọn và danh mục. Một dự án có PM tương lai thì hiển thị ngày hiệu lực từ hồ sơ phân công. |
| `GET P/work-package` · SWG-135 | Đọc hồ sơ dự án, bàn giao, đoạn và bảo hành có quyền. | Trang hồ sơ. Nạp thêm GET `P/routes` cho tuyến R4. |
| `POST A/projects` · SWG-138 | Nhánh `code` dùng `{code,name,primaryPmId,handoverDate,warrantyEndDate,handoverFileIds}`, key và `If-Match` của phiên PDF đã VERIFIED. Nhánh tương thích dùng `projectCode,name,primaryProjectManagerUserId,handover,endDate,operationId`; `handover` có `documentNo,handoverDate,fileId,notes?`. | Wizard thông tin → PDF bàn giao → chọn PM → xem lại. Nhận 201 với định danh dự án, sau đó tải lại hồ sơ và PM chính. |
| `PUT P` · SWG-137 | `{name,description,engineeringUtmSrid,startDate,endDate,expectedRowVersion,operationId}`. | Đọc phiên bản dự án trước khi lưu. Nếu 409 giữ bản nhập và yêu cầu so lại. |
| `GET P/primary-project-manager`, `PUT P/primary-project-manager` · SWG-136 (PUT) | PUT `{primaryProjectManagerUserId,effectiveFrom,reason,expectedCurrentMembershipRowVersion,operationId}`, lý do tối đa 1.000. | Lấy phiên bản phân công từ GET. Dùng danh sách tài khoản PM đủ điều kiện thực tế. DateOnly theo B08, không lùi ngày khi chưa có hiệu lực. |
| `GET P/members` · `ListProjectMembers` | `search,role,status,includeHistory,limit,cursor`. | Danh bạ dự án. Tách người hiện hành và lịch sử phân công. |
| `GET P/operations/members` · `ListOperationsProjectMembers`, `GET P/member-contacts` | Nguồn operations có `search,role,limit,cursor`; nguồn liên hệ có `limit,cursor` theo quyền dự án. | Ghép bằng `userId` và mã thành viên theo DTO. `crewId` cho lọc nhiệm vụ phải lấy từ dữ liệu nghiệp vụ. |
| `GET P/routes` · `ListProjectRoutes` | `limit,cursor`. | Danh sách tuyến R4, từ đó lấy UUID cho W39. |
| `GET P/operations/routes` · `SearchOperationsRoutes` | `holdingTaskId,locked,search,limit,cursor`. | Tìm tuyến và khóa. Dùng `heldByTaskCode`, `holds[].taskCode` để hiển thị và UUID để mở việc đang giữ. |
| `GET P/routes/{routeId}` · W39 | UUID tuyến R4. | `routeId,geometryVersion,centerline,sections[]` với `fromM,toM,widthM,roadSectionVersionId`. Dùng `sourceCurrent` để báo phiên bản cũ nếu trường có mặt. |
| `POST P/road-sections` · SWG-132 | `{code,name,srid,coordinates,effectiveFrom,changeReason,operationId}`. `srid` 32648 hoặc 32649, từ hai điểm. | Tạo đoạn trong hồ sơ dùng API đoạn đường. Xem thứ tự/cấu trúc điểm theo `RoadSectionCoordinateDto`. |
| `POST P/road-sections/{roadSectionId}/versions` · SWG-133 | `{srid,coordinates,effectiveFrom,changeReason,expectedCurrentVersionId,operationId}`. | Tạo phiên bản kế tiếp, giữ phiên bản cũ trong lịch sử. |
| `POST P/warranties` · SWG-134 | `roadSectionId?,handoverDocumentId?,handoverDate,warrantyStartDate,warrantyEndDate,retainedValue?,scope,terms?,sourceDocumentId?,status,operationId`. | Ghi theo phạm vi dự án/đoạn và căn cứ bàn giao. Kiểm ngày và trường đi kèm scope trước khi gửi. |
| `GET P/lifecycle` · SWG-129 | Đọc trạng thái, việc còn mở và phiên bản. | Dùng trước các quyết định vòng đời, giữ ETag. |
| `POST P/lifecycle/{command}` · SWG-131 | `construction-confirmations`, `defect-closures`, `operational-closures`, `obligation-transfers`, `obligation-transfer-acceptances`. Lý do, `evidenceFileIds[]` và ID nguồn theo lệnh, `If-Match` và key. | Chỉ mở từ trạng thái có đủ căn cứ. Xác nhận thi công dùng `sourceActionId`; đóng lỗi dùng `defectId`; chuyển nghĩa vụ dùng `obligationId,receivingProjectId,scopeHash`; nhận chuyển dùng `obligationId,sourceActionId,scopeHash`. |
| `POST P/lifecycle/renewed-handling-scope` · SWG-130 | Căn cứ phạm vi, `RenewedHandlingScopeInput`, ETag và key. | Xử lý hồ sơ gia hạn/phạm vi hỗ trợ theo quyền. Đọc lại vòng đời sau thành công. |

### Upload PDF bàn giao khi tạo dự án

1. `POST A/projects/handover-upload-intents` gửi `{purpose:"DOCUMENT",fileName,mediaType:"application/pdf",sizeBytes,checksumSha256}` với CSRF và key. `projectId` và `targetId` bỏ hoặc null. Giữ `id` của phiên upload, `fileId`, `partSizeBytes` và `expiresAt`.
2. `POST A/uploads/{uploadId}/part-urls` gửi `{partNumbers:[...]}` với key. Tải từng phần bằng PUT URL do BE cấp, giữ ETag từng phần.
3. `GET A/uploads/{uploadId}` lấy ETag phiên upload. `POST A/uploads/{uploadId}/complete` gửi `{parts:[{partNumber,eTag}],checksumSha256}`, key, ETag phiên và CSRF. Poll cùng GET đến `VERIFIED` và lấy **ETag mới**.
4. `POST A/projects` gửi `handoverFileIds:[fileId]` và ETag mới trong `If-Match`. `428 handover_required` yêu cầu PDF và ETag. Nếu file đang xác thực, chờ phiên hoàn tất. Khi upload hết hạn, tạo intent mới và giữ thông tin dự án/PM đã nhập.

### Đọc bổ trợ dự án và tài khoản

| API | Cách dùng |
| --- | --- |
| `GET A/projects/overviews?ids=…` | Gửi `ids` lặp, nhận mảng theo dự án. Dùng cho dữ liệu bổ trợ, số tổng toàn phạm vi lấy summary. |
| `PUT P/locality` | `{locality,reason}`, ETag dự án, key và CSRF. Thao tác SUP trong hồ sơ dự án. |
| `GET A/users/{userId}/organization`, `PUT A/users/{userId}/organization` | Tổ chức của tài khoản. PUT `{organization,reason}`, ETag, key và CSRF. |
| `POST P/warranties` | Tạo bảo hành với `{roadSectionId?,handoverDocumentId?,handoverDate,warrantyStartDate,warrantyEndDate,retainedValue?,scope,terms?,sourceDocumentId?,status,operationId}` và CSRF. 201 trả `warrantyId` và dữ liệu bảo hành. Đọc lại `P/work-package` và summary. 422 `warranty_dates_invalid` hiện ở `warrantyEndDate`. |
| `GET P/task-assignees?taskIds=…` | Gửi `taskIds` lặp để đọc người được gán theo các nhiệm vụ đã tải và có quyền. |

**Flow tuyến đã công bố.** Dự án → `P/operations/routes` hoặc `P/routes` → W39 → phiên bản đoạn, tập phân đoạn hoặc bảo hành. Từ `sections[].roadSectionVersionId`, tra đúng hồ sơ đoạn và phiên bản. Nếu chưa có tuyến R4 thì mở hồ sơ dự án và tra bản trình hình học.

**Flow duyệt hình học.**

1. Vào “Tuyến và hình học” → GET `P/road-geometry-submission` → dùng `draftId` để tải nội dung, readiness và preview của bản đã nộp. Lưu ETag của bản trình. 404 `road_geometry_submission_not_found` hiện “Chưa có hồ sơ trình” và cho xem hình học đã công bố nếu có.
2. Hiển thị `currentReview`, `previousRejection`, `submittedContentVersion` và hình học preview. Chỉ mở “Xác nhận” và “Trả lại” khi `status=SUBMITTED`. Khi trả lại, nhập lý do và giữ nguyên văn để PM thấy trong vòng sau. Khi xác nhận, dùng UUID phiên bản đoạn hiện hành ở `expectedCurrentVersionId` hoặc null nếu tạo đoạn đầu tiên.
3. Sau ghi, đọc lại bản trình và hồ sơ dự án. Xác nhận thành công dùng `confirmedRouteVersionId` của bản trình mới. PM tiếp tục công bố tập phân đoạn; tải lại danh sách tuyến R4 sau khi công bố. Trả lại thì hiện trạng thái `REJECTED` và lý do, chờ PM sửa dữ liệu rồi trình lại.
4. 412 `concurrency_conflict` yêu cầu đọc lại hồ sơ và đối chiếu phiên bản. 409 `road_geometry_submission_required` hoặc `road_geometry_invalid_state` yêu cầu đọc lại trạng thái. 409 `road_section_concurrency_conflict` yêu cầu đọc lại phiên bản đoạn hiện hành. 422 `road_geometry_rejection_reason_required` hiện lỗi vào ô lý do.

| API hình học | Cách dùng |
| --- | --- |
| `GET P/crs-profiles`, `GET P/crs-profiles/{profileId}`, `GET P/route-systems` · SWG-060/061/063 | Nguồn các hệ tuyến và hệ quy chiếu, hiển thị đơn vị và mã CRS. |
| `GET P/road-geometry-submission` | `GeometrySubmissionView`, ETag. Cấp `draftId,roadSectionId,status,version,submittedContentVersion,submittedBy,submittedAt,confirmedRouteVersionId,currentReview,previousRejection`. |
| `POST P/road-geometry-drafts/{draftId}/reject` | `{reason}` 1–2.000 ký tự sau trim, ETag từ GET bản trình, key và CSRF. 200 `GeometrySubmissionView`. |
| `GET P/road-geometry-drafts/{draftId}`, `GET P/road-geometry-drafts/{draftId}/readiness` · SWG-069/064 | Đọc nháp, trạng thái sẵn sàng và dữ kiện đầu vào. |
| `POST P/road-geometry-drafts/{draftId}/preview`, `POST P/road-geometry-drafts/{draftId}/confirm` · SWG-071/073 | Preview không body. Confirm gửi `{expectedCurrentVersionId,effectiveFrom,reason}`, key và ETag theo nháp. Đối chiếu nguồn thẩm định trước khi mở nút. |
| `GET P/road-sections/{roadSectionId}/geometry-drafts/{draftId}`, `POST .../{draftId}/preview`, `POST .../{draftId}/confirm` · SWG-070/072/074 | Cùng hành trình với nháp theo đoạn. Giữ roadSectionId và draftId. |
| `GET P/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry`, `POST .../{routeVersionId}/segment-sets/preview`, `GET .../{routeVersionId}/segment-sets/{setId}` · SWG-075/076/080 | Đọc hình học, xem trước phân đoạn, mở tập đoạn đúng phiên bản. Quyền publish và quyền tạo tuyến điều phối thuộc luồng PM. |
| `GET P/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets` | `pageSize` 1–100, `cursor,status`. `status` nhận `DRAFT,PUBLISHED,SUPERSEDED`. Dùng `items[].id` làm `setId`. |
| `GET P/geometry-package?routeVersionId=…&segmentSetId=…`, `GET P/pavement-layouts/{layoutId}`, `GET P/geometry-map-publications/{publicationId}`, `GET P/geometry-map-publications/{publicationId}/layers/{layer}`, `GET P/geometry-location-impacts[/{impactId}]` · SWG-081/112/115/116/118/119 | Gói hình học, mặt đường, lớp đã công bố và tác động vị trí. Mở theo tham chiếu nguồn. |

**Màn danh mục tuyến.** Vẽ tim và hai mép theo đoạn nếu cần thể hiện bề rộng. Dùng hai đường mở. Mỗi mép lệch `widthM/2` theo mét trước khi chiếu lại lên bản đồ. Giữ hai đầu hở. Nội suy chuyển bề rộng chỉ phục vụ hiển thị, giữ lý trình của API. Hiện trạng thiếu điểm, phiên bản hoặc đoạn là trạng thái dữ liệu riêng.

<a id="field"></a>

## 6. Hiện trường — Nhiệm vụ, kho lỗi, kết quả và đồng bộ

| API | Input | Response/việc FE làm |
| --- | --- | --- |
| `GET P/operations/tasks` · `SearchOperationsTasks` | `routeId,crewId,kind,state,from,to,priority,search,limit,cursor`. | Tìm xuyên tuyến trong một dự án. Dùng `taskId,taskCode,routeId,state` và các mốc từ API để mở. |
| `GET P/crew-tasks` · W17 | `routeId`, tùy chọn `crewId,cursor,limit`. | Danh sách theo tuyến. Dùng operations cho bộ lọc rộng. |
| `GET P/crew-tasks/{taskId}` · W18 | UUID nhiệm vụ. | Chi tiết, tuyến, đội, lỗi và trạng thái theo quyền SUP. `verificationTargets` của B09 là bổ sung cho PM đọc FIELD. |
| `GET P/operations/defects` · `SearchOperationsDefects` | `routeId,roadSectionId,segmentId,typeCode,severity,status,from,to,search,limit,cursor`. | Bộ lọc kho lỗi xuyên tuyến. Dùng cùng tập lọc khi dựng danh sách và điểm bản đồ. |
| `GET P/defects/worklist` · W14 | `routeId,cursor,limit`. | Danh sách lỗi theo tuyến. Giữ `defectId` làm khóa. |
| `GET P/defects`, `GET P/defects/{defectId}`, `GET P/defect-statistics` · SWG-030 (thống kê) | Danh sách/chi tiết cũ theo quyền hoặc thống kê dự án. | Dùng cho màn chi tiết và dữ liệu legacy có đúng nguồn. |
| `GET P/routes/{routeId}/density` · W16 | UUID tuyến và `from,to` dạng `YYYY-MM-DD`. | Mật độ/khối tổng hợp. Tải danh sách/điểm cụ thể từ kho lỗi. |
| `GET P/operations/results` · `SearchOperationsResults` | `taskId,defectId,crewId,routeId,kind,canReview,from,to,search,limit,cursor`. | SUP thấy Fast Track đã ACCEPTED và `canReview=false`. Đọc `revisionId,measurements,before[],after[]` (cặp file/nguồn). |
| `GET P/results` · W22 | `taskId,cursor,limit`. | Kết quả đã được chấp nhận cho nhiệm vụ. Tải theo khi mở chi tiết, tránh gọi từng W22 từ hàng chờ. |
| `GET P/evidence/{fileId}?sourceId=…` · W35 | ID tệp và nguồn khớp ở DTO. | Lấy `contentUrl`. Giữ proof và thêm `thumbnail=true` để lấy WebP tối đa 640×640. Khi 503 `thumbnail_unavailable`, hiện ô trống và nút thử lại. |
| `GET P/fast-track-policies/revisions/{revisionId}` · W06 | Phiên bản lấy từ kết quả. | Xem chính sách lịch sử áp dụng cho kết quả đó. |
| `GET A/catalog/defect-types` · W01 | Phiên Web PM/SUP. | Danh mục hoạt động thuộc sáu mã. Dùng nhãn API cho mã loại lỗi. |
| `GET P/offline/packages`, `GET P/offline/packages/{packageId}` · `ReadProjectsOfflinePackages`, SWG-101 | Danh sách `limit,cursor,search`, chi tiết theo UUID. | Hàng hồ sơ đồng bộ. Hiện trường còn trong máy Crew chỉ có thể mô tả khi có nguồn thiết bị được cấp quyền. |
| `GET P/offline/devices[/{registrationId}]`, `GET P/offline/grants[/{grantId}]`, `GET P/offline/snapshots/{snapshotId}`, `GET P/offline/batches/{batchId}`, `GET P/offline/origins/{originId}`, `GET P/offline/artifacts/{artifactId}` | Thiết bị/grant lấy từ trang có quyền, ID khác lấy từ nguồn hồ sơ. | Các tab kỹ thuật theo hồ sơ, giữ phạm vi dự án/đối tượng. |
| `POST P/offline/packages/prepare`, `POST P/offline/grants`, `POST P/offline/grants/{grantId}/revoke` · SWG-100/102/104 | Thao tác offline cũ cho SUP đủ quyền theo schema. | Chỉ mở với hồ sơ hiện dùng mô hình gói/grant, đọc lại gói và lịch sử sau thao tác. |

**Flow kết quả.** Nhiệm vụ → W18 → W22 theo `taskId`, hoặc mở danh sách kết quả qua operations. Chọn dòng → xem ảnh trước/sau đúng nguồn → mở W06 của phiên bản ghi trên kết quả. Màn hình ghi rõ “PM đã chấp nhận” và mốc nghiệm thu/công bố nếu có dữ kiện hợp lệ. Khi hồ sơ ảnh có sự cố vĩnh viễn, PM xử lý qua luồng xác minh hiện trạng. Ảnh hiện trạng giữ nhãn riêng, và phần ảnh gốc phản ánh đúng dữ liệu còn được phép đọc. SUP xác nhận đợt đủ điều kiện qua W31. Lệnh W19/W20/W23, M06 sự cố và điều phối Crew nằm ngoài hành trình SUP.

<a id="repair"></a>

## 7. Sửa chữa — Duyệt, nghiệm thu và lịch sử

| API | Input | Response/FE |
| --- | --- | --- |
| `GET P/operations/packages` · `SearchOperationsPackages` | `routeId,caseId,defectId,kind,state,fromM,toM,search,limit,cursor`. | Lưới tìm kiếm, dùng `packageCode,waitingFor,state,round` và dữ kiện của dòng. `waitingFor` là field trả về để đọc, bộ query liệt kê ở cột Input. |
| `GET P/repair-packages/submissions` · W24 | `cursor,limit`. | Danh sách gói trình. Có thể mở W26 từ danh sách này hoặc từ kết quả tìm kiếm. |
| `GET G` · W26 | UUID gói. | `packageId,packageCode,planRevisionId,state,kind,items[],fastTrackSummary[],comments[],evidenceRefs,canConfirm`. `canConfirm` trên W26 dành cho gói chỉ Fast Track. Đọc ETag từ phản hồi. |
| `POST G/decision` · W27 | `{planRevisionId,items:[{defectId,decision,reason?}]}`, ETag W26, key, CSRF. | Duyệt hoặc trả cả lần trình. Tải lại W26, danh sách và tổng quan. |
| `GET G/execution` · W29 | Gói có NORMAL đã vào execution. | `round,planRevisionId,rows[],history[],rounds[],currentRoundRequiredCount,currentRoundReceivedCount,normalReviewReady,canConfirm` và ETag. Đọc ảnh, lý do và timing theo từng dòng/vòng. |
| `POST G/final-confirmation` · W31 | `{planRevisionId,round}` nếu có NORMAL; `{planRevisionId}` nếu chỉ Fast Track. ETag tương ứng, key, CSRF. | Trạng thái đóng, `routeReleased`. Đọc lại gói, tuyến và các Report liên quan. |

### 7.1 Duyệt kế hoạch có NORMAL

1. Chọn gói → W26 → xem lần trình hiện hành, tuyến và mỗi lỗi NORMAL. Khóa draft theo `projectId + packageId + planRevisionId`. Hiện phần Fast Track đã duyệt trong mục bằng chứng tham chiếu.
2. Chấm đủ từng `defectId` NORMAL một lần. `PASS` bỏ `reason`; `RETURN` cần lý do 1–2.000 ký tự. Modal xem lại số dòng đạt/trả và lý do. Gửi một W27. Có một RETURN thì cả lần trình được trả. PM trình lại sẽ tạo phiên bản để duyệt lại.
3. Khi phiên bản thay đổi, giữ nháp cũ để đối chiếu tại máy nếu cần và yêu cầu chấm lại trên dòng mới. Đọc W26 để hiện nhãn chính xác sau 409/412.

```json
{
  "planRevisionId": "<revisionUuid>",
  "items": [
    {"defectId": "<normalDefect1>", "decision": "PASS"},
    {"defectId": "<normalDefect2>", "decision": "RETURN", "reason": "Cần bổ sung phương án theo hiện trạng."}
  ]
}
```

### 7.2 Xác nhận cuối và công bố

| Loại gói | Nguồn trước W31 | Điều kiện và body | Đối chiếu sau W31 |
| --- | --- | --- | --- |
| NORMAL hoặc hỗn hợp | W26 nhận diện gói → W29 phiên bản execution và ETag. | `canConfirm=true`, dùng `planRevisionId` và `round` hiện tại. Gói còn lỗi cần làm lại hoặc chưa đồng bộ đủ vẫn chờ theo vòng. | `CLOSED`, `routeReleased=true`; kiểm tuyến và trang gói. |
| Chỉ Fast Track | W26 và ETag W26. | `canConfirm=true`, gửi `planRevisionId`. Vào thẳng xác nhận cuối, Crew đã sửa, bỏ bước duyệt kế hoạch và điều động lại. | `CLOSED`, `routeReleased=false` cho nhánh không giữ khóa thi công NORMAL. |

Crew có thể nộp sau hạn. FE hiển thị trễ khi có mốc/trạng thái server, và mở bước phụ thuộc khi dữ liệu cần thiết đã nộp. Khi NORMAL đã giao hợp lệ trong hạn bảo hành, tiếp tục tới nghiệm thu dù bảo hành qua mốc, tuyến giữ trong thời gian xử lý theo BE. Lịch sử vòng cũ vẫn đọc được. Khi xử lý tái phát, mã lỗi mới và liên kết nguồn do PM xác nhận. 

Sau W31, BE tự công bố kết quả đủ điều kiện cho đúng người báo, gồm ảnh sau sửa có quyền xem và các lỗi Fast Track đã nằm trong đợt. Đọc `GET C/reports` từng Report. Ví dụ A và B cùng gắn lỗi D1 thì cả A và B có thể lên “Đã sửa xong” sau khi D1 được xác nhận. Report C gắn D2 còn chờ thì giữ trạng thái trước đó. Mở Mobile Reporter để kiểm ảnh trong đúng tài khoản nhận. FE SUP chỉ gọi W31 cho đợt này, đọc lại tiến độ công bố, và giữ mã gói/mã lỗi trong lịch sử.

### 7.3 Mở hồ sơ sửa chữa cũ

Với liên kết chứa `itemId` của gói legacy, dùng `GET P/repair-packages/{packageId}/items` rồi `GET G/items/{itemId}` và `/history`. Nếu có dữ kiện planning, dùng `GET G/planning`, `GET G/items/{itemId}/planning`, `GET G/items/{itemId}/source-defect`. Hai nhánh đọc nguồn gồm `GET G/items/{itemId}/source-evidence/{evidenceId}/content` và `GET G/items/{itemId}/source-tasks/{taskId}/{geometry|history|submissions/{submissionId}|evidence/{fileId}|evidence/{fileId}/content}`. API item-level SWG-150 và SWG-152 dành cho hồ sơ cũ đủ điều kiện. Gói R4 nhận quyết định cả đợt tại W27/W31.

<a id="reports"></a>

## 8. Báo cáo, nhật ký, kiểm định và xuất hồ sơ

| API | Input | Màn và dữ liệu |
| --- | --- | --- |
| `GET P/reports/summary` · SWG-178 | `from,to,routeVersionId,segmentSetId,segmentIds` theo kỳ/phạm vi. | Chỉ số, `metrics[].code`, tình trạng dữ liệu và mốc đọc. Giữ nguyên mã và ngữ nghĩa chỉ số. |
| `GET P/reports/items` · `ReadProjectsReportsItems` | `metric,from,to,routeVersionId,segmentSetId,segmentIds,cursor,pageSize,search`. `pageSize` 1–200. | Mở chi tiết từ `metrics[].code` đã nhận, dùng cùng bộ lọc. |
| `GET P/reports/timeline` · `ReadProjectsReportsTimeline` | `aggregateType,aggregateId,from,to,cursor,pageSize`. Chỉ `aggregateType=Project` có `search,sourceType,sort=newest\|oldest`. | Nhật ký theo nguồn. Hỗ trợ `Project,SurveyRequest,SurveyDataVersion,DatasetAssessment,BaselineSelection`. Với Project, `aggregateId=projectId`. Hiện cảnh báo khi API báo PARTIAL. |
| `GET P/validation-runs` · `listProjectValidationRuns` | `limit=25&runOffset=0&pairOffset=0`. limit 1–100, offset không âm. | Hai danh sách `runs[]` và `pairs[]`. Dùng `nextRunOffset`, `nextPairOffset` độc lập. |
| `GET A/validation-runs/{runId}` · SWG-126 | UUID từ `runs[].runId`. | Mở kết quả kiểm định đúng phiên bản. Ghép cặp theo mẫu, phiên bản đoạn, loại phép đo và đơn vị. |
| `GET P/exports` | Danh sách theo cursor/limit. | Lịch sử tác vụ xuất của người có quyền, dùng ID của tác vụ để mở. |
| `POST P/exports` · SWG-036 | `{kind,format,segmentIds?,defectIds?,from?,to?,includeOriginalFiles?,repairItemIds?,repairPackageIds?}`, key và CSRF. `DOSSIER` dùng PDF/ZIP; `TRAINING` chỉ ZIP, cần đối chiếu quyền nguồn nhãn. PDF bỏ file gốc. | Tạo job theo bộ lọc đã xác nhận, giữ ID và trạng thái. |
| `GET P/exports/{exportId}`, `GET .../{exportId}/manifest`, `GET .../{exportId}/content` · SWG-037/038/039 | ID tác vụ. | Theo dõi tiến trình → đọc manifest, phần thiếu và hạn → tải file khi sẵn sàng và vẫn còn quyền. |

**Flow.** Chọn dự án, kỳ và phiên bản tuyến → đọc summary → mở danh sách cùng `metric` → xem nhật ký đúng aggregate → xuất đúng phạm vi đã xem. Phân biệt số 0 với dữ liệu PARTIAL/UNAVAILABLE. Với RPT-09, tăng offset của đúng khối đang tải thêm. Khi xuất cần tách đang tạo, hoàn tất, thiếu tài liệu, lỗi và hết hạn. Khi tải gặp 403/404 thì đọc lại thông tin tác vụ và bỏ URL cũ.

**Khảo sát, dữ liệu bay và AI lịch sử.** SUP có thể xem các nguồn khảo sát cũ nếu dịch vụ và phạm vi cho phép. Trên dự án hiện hành, API của chuyến B6, W12/W13 và các hàng thẩm định ứng viên thuộc PM. Màn SUP dùng dữ liệu khảo sát có provenance thực tế, RPT-09 hoặc thống kê dự án. Hiện trang “Chưa có nguồn dữ liệu” nếu liên kết lịch sử bị thiếu.

| API bổ trợ khảo sát | Tham số và điểm vào |
| --- | --- |
| `GET P/survey-plans`, `GET P/survey-tasks` · `ReadProjectsSurveyPlans` / `ReadProjectsSurveyTasks` | `limit,cursor,search,routeVersionId,stationM`. Dùng cho tab khảo sát đọc dữ liệu cũ. |
| `GET A/survey-plans/{id}`, `GET A/survey-tasks/{taskId}`, `GET A/survey-tasks/{id}/work-package` · SWG-206/207/209 | Hồ sơ, nguồn triển khai và trạng thái của khảo sát cũ. |
| `GET A/datasets/{id}`, `GET A/datasets/{datasetId}/coverage`, `GET A/datasets/{id}/assessments/{assessmentId}` · SWG-208/212/196 | Mở tập dữ liệu/độ phủ/đánh giá đã liên kết. |
| `GET P/road-coverage`, `POST P/road-coverage`, `GET P/baseline-selections[/{id}]` · SWG-193/194/198/199 | Hồ sơ độ phủ/baseline theo luồng khảo sát đã có. Lệnh ghi SUP dùng dữ liệu nguồn và phiên bản chính thức. |
| `GET P/processing-jobs`, `GET A/processing-jobs/{jobId}`, `POST A/processing-jobs`, `POST A/processing-jobs/{jobId}/retry` · SWG-121–123 | Màn kỹ thuật có nguồn được xác minh. Giữ trạng thái xử lý, lỗi và quyền nguồn. |
| `GET P/ai-mock-runs[/{runId}]`, `GET P/ai-mock-runs/{runId}/result` · SWG-003/004 | Danh sách `limit,cursor,search,datasetId,surveyTaskId`. Chi tiết/thực nghiệm cần cờ cấu hình và nguồn hợp lệ. Dùng cho QA/lab theo phạm vi. |

<a id="admin"></a>

## 9. Quản trị — Tài khoản, drone, danh mục, lưu trữ

| API | Input | Kết quả/luồng |
| --- | --- | --- |
| `GET A/users` · `ReadUsers` | `search,role,status,limit,cursor,projectId,sort`. | Tìm tài khoản theo quyền SUP. Dùng role do API công bố cho bộ lọc. Mở chi tiết theo userId. |
| `GET A/users/{userId}`, `PATCH A/users/{userId}` · SWG-230/231 | PATCH `{status,role,reason}`, ETag của GET, key, CSRF. | Hiện điều kiện thay vai trò/trạng thái, xác nhận rồi đọc lại. Khi 409/412, lấy bản mới và xem lại. |
| `PATCH A/users/{userId}/phone-number` | `{phoneNumber}`, `If-Match,Idempotency-Key`, CSRF. | 204. Tải lại nguồn liên hệ có quyền. Kiểm phiên bản trước thao tác. |
| `POST A/users/{userId}/password-reset` · SWG-232 | `{temporaryPassword,reason}`, key và CSRF. | 204. Hiện xác nhận reset; thông tin cấp tài khoản dùng kênh riêng. |
| `POST A/admin/users/{userId}/password-reset` · SWG-001 | Luồng cũ dùng `AdminPasswordResetRequestDto` với `operationId` và phiên bản trong JSON. | Mở chỉ khi FE đang duy trì đúng quy trình legacy. |
| `POST A/invitations` · SWG-086 | `{email,role,projectIds}`, `Idempotency-Key` và CSRF. | Mời nhân sự, giữ biên nhận và kết quả. Phân công PM chính của dự án đi qua API riêng. |
| `GET A/drones`, `GET A/drones/{droneId}` | Danh sách `status,cursor,limit`, status `ACTIVE,MAINTENANCE,RETIRED`. | `items,nextCursor`, chi tiết `id,serialNo,model,status,checklistVersion,version` và ETag. Tìm theo ô local chỉ khi ghi rõ phạm vi dữ liệu đã tải. |
| `POST A/drones` | `{serialNo,model?,status,checklistVersion?,reason}`, key, CSRF. | Đăng ký thiết bị, tải lại danh sách. Thiết bị dùng thử tạo trong phạm vi QA được duyệt. |
| `PATCH A/drones/{droneId}` | `{model?,status?,checklistVersion?,reason}`, ETag chi tiết, key, CSRF. | Chỉ gửi các trường cần đổi. Với field nullable, kiểm rõ ý định xóa khi gửi null. |
| `GET A/catalog/defect-types` · W01 | Danh mục đọc chính thức cho B0. | Dùng chung với kho lỗi và kết quả. Phần quản trị cũ `/catalog/defect-types/admin` có thể bị từ chối với SUP, giữ W01 làm nguồn hiển thị. |
| `GET P/retention/files/{fileId}` · SWG-186 | ID tệp được phép đọc của hồ sơ. | `basisVersion`, `referenceInventoryVersion`, căn cứ, tham chiếu và điều kiện. Lấy ETag basis trước khi xác nhận. |
| `PUT P/retention/files/{fileId}/basis` · SWG-187 | `{warrantyIds,expectedReferenceInventoryVersion,reason}`, ETag basis, key, CSRF. | Cập nhật căn cứ. Khi inventory thay đổi đọc lại tệp và các tham chiếu. |
| `GET P/retention/evaluations`, `POST P/retention/evaluations` · SWG-188 (POST) | GET `limit,cursor,search`; POST `{fileIds?}` theo phạm vi có quyền, key và CSRF. | POST 202 và `Location`. Theo dõi từ ID trong phản hồi. |
| `GET P/retention/evaluations/{id}` · SWG-189 | `cursor,pageSize` cho dòng đánh giá. | Kết quả eligibility và reason codes. Hiện tình trạng đánh giá, không dùng điều kiện đánh giá để suy ra đã xóa. |
| `POST A/retention/holds`, `GET A/retention/holds/{id}`, `POST A/retention/holds/{id}/release` · SWG-190/191/192 | Tạo `{scopeType,scopeId,reason}` với key. `scopeType` nhận `PROJECT` hoặc `FILE`. Gỡ `{reason}`, key và ETag từ GET hold. Lệnh ghi có CSRF. | Biên nhận hold, phạm vi áp dụng, trạng thái giữ/gỡ. Bắt buộc xác nhận rõ phạm vi và lý do trước khi gửi. |

<a id="qa"></a>

## 10. Lộ trình dựng màn và ma trận test FE

Dựng hai hành trình trước khi nối dữ liệu hàng loạt. Bản HTML cần có trạng thái loading, trống, chọn sai quyền, xung đột, ảnh lỗi, ghi thành công rồi GET lỗi và viewport hẹp. Khi nối API, chạy theo thứ tự **phiên và sidebar → W36/W07/W41/W08/W09 → W24/W26/W27/W29/W31 → dự án và dữ liệu đọc → báo cáo/quản trị**. Các module có thể chia theo nhóm sidebar. Dùng chung một client session, xử lý lỗi và query với PM.

| Ca | Vai trò và thao tác | Kết quả cần kiểm |
| --- | --- | --- |
| Q01 · Phiên | SUP đăng nhập tại Vercel, reload deep link, renew, logout. Kiểm tài khoản bắt đổi mật khẩu và PM mở đường `/sup`. | Phiên giữ và nút ghi có CSRF. Một lỗi 401 kích hoạt một vòng phục hồi. Hết quyền thì khóa đúng route, bỏ dữ liệu/ảnh cũ. |
| Q02 · Tổng quan | SUP mở toàn bộ rồi giới hạn một dự án. Bấm thẻ duyệt, nghiệm thu, lịch và ưu tiên khi có và khi thiếu dữ liệu. | Số lấy từ summary. Lịch giữ [from,to), thiếu một mốc bị xử lý. Mở đúng dự án/nguồn. SUP không nhận dòng chuyến B6. |
| Q03 · Phiên bản dự án | SUP tạo một dự án QA, giao PM theo B08. Kiểm trước/sau 00:00 Việt Nam, cập nhật bằng phiên bản cũ. | PM thấy đúng phạm vi từ ngày hiệu lực. Form giữ dữ liệu khi xung đột. |
| Q04 · Tuyến | Dự án chưa công bố, đã công bố, nhiều phiên bản và tuyến dùng chung đoạn bị giữ. Mở bản đồ 390 và 1280 px. | Đúng UUID theo luồng, đúng phiên bản, giữ logic khóa. Hai mép mở, bề rộng chuyển theo đoạn. |
| Q04b · Duyệt hình học | PM trình nháp. SUP mở preview, trả lại vì thiếu dữ kiện. PM sửa rồi trình lại. Hai SUP thử xử lý cùng bản. | GET bản trình cấp đúng ETag, lần trình mới giữ lý do cũ, ETag cũ cần đọc lại. Xác nhận trả UUID phiên bản đoạn. Sau PM công bố phân đoạn, đọc được tuyến R4. |
| Q05 · Điều phối | Tạo hai Report trong cùng Case, ảnh khác nhau. Mở W07 cạnh nhau. Thử trong ngưỡng, ngoài 60 m, ngoài đầu tuyến, thiếu GPS. | Mỗi Report có ảnh/ứng viên đúng. Chỉ mở W08 với ứng viên đủ điều kiện. Điều phối dùng ID phiên bản đoạn từ W07. |
| Q06 · Bổ sung | SUP gửi W09 cho Report A, Reporter A nộp bổ sung và Reporter B mở Report của mình. Thử gửi lại khi yêu cầu đang mở. | A nhận đúng yêu cầu, B giữ trạng thái. A về lại hàng chờ sau khi nộp hợp lệ. Một yêu cầu mở tại một thời điểm. |
| Q07 · Đồng thời | Hai SUP mở một Report hoặc gói. Một người gửi trước, người kia gửi ETag cũ. Thử replay cùng key và sửa payload dùng key đó. | 412/409 theo hợp đồng, đọc lại và hiển thị đúng thay đổi. Replay cùng ý định tạo một kết quả nghiệp vụ. |
| Q08 · Tìm kiếm | Limit 2, mã ở trang cuối, có tên trùng hoặc có dấu, đổi dự án và bộ lọc khi request đang chạy. | Tìm toàn tập theo API, reset cursor, phản hồi cũ bị loại. Mã hiển thị giữ nguyên khi đọc lại. |
| Q09 · Nhiệm vụ | PM giao một Crew nhiều lỗi cùng tuyến. Crew tải đủ ảnh rồi nhận, đo offline, nộp sau hạn, có một Fast Track được PM chấp nhận. | SUP thấy nhiệm vụ và tiến độ BE đã nhận; Fast Track đã chấp nhận có đúng phiên bản/số đo/ảnh. Dữ liệu muộn vẫn đi tiếp khi đã nộp đủ. |
| Q10 · Ảnh | Đọc thumbnail của kết quả, mở ảnh gốc, thử ảnh mờ, sai sourceId, proof hết hạn, quyền thay đổi và 503 thumbnail. | Dùng đúng cặp tệp/nguồn, thử lại metadata hợp lệ, xóa blob khi mất quyền, ghi đúng nhãn ảnh hiện trạng khi có ngoại lệ. |
| Q11 · Duyệt | Hai NORMAL và ba Fast Track. Thử thiếu/trùng dòng, RETURN trắng hoặc >2.000 ký tự. PM trình lại sau khi trả. | Lỗi nằm trên dòng. Một RETURN trả cả đợt. Phiên bản trình lại cần chấm mới, Fast Track chỉ đọc. |
| Q12 · NORMAL/mixed | Sau duyệt, PM giao Crew. Crew có một lỗi cần làm lại, nộp muộn và bảo hành hết giữa kỳ. PM hậu kiểm đủ vòng. SUP xác nhận W31. | W31 chờ đủ vòng và dùng ETag W29 hiện tại. Đóng thành công rồi nhả tuyến, lịch sử còn đủ. |
| Q13 · Chỉ Fast Track | PM trình đợt gồm Fast Track đã chấp nhận. SUP dùng W26 và xác nhận W31. | Bỏ round, không giao Crew đi lại. Gói CLOSED, đọc đúng cờ `routeReleased=false`. |
| Q14 · Công bố | Hai người báo cùng lỗi D1, một người có thêm Report D2 đang chờ. Kiểm trước/sau xác nhận đợt D1. | Chỉ Report đủ điều kiện chuyển “Đã sửa xong”, đúng người xem ảnh sau sửa. D2 còn nguyên trạng thái. |
| Q15 · Báo cáo | Dùng cùng kỳ cho summary/items/timeline/export. Kiểm phân trang RPT-09 và tệp chưa sẵn sàng/hết hạn. | Mốc, metric, phạm vi quyền và trạng thái dữ liệu đúng; offset độc lập. |
| Q16 · Quản trị | Thử tìm và đổi tài khoản, đăng ký drone, đổi trạng thái, hold/release, đánh giá retention. Thử PM gọi thao tác chỉ SUP và dùng phiên bản cũ. | Form hiện lỗi ở đúng thao tác, có biên nhận hoặc từ chối rõ, GET sau ghi nhất quán. |
| Q17 · Liên kết cũ | Mở bookmark cũ trong proposals, acceptance, khảo sát, xung đột, từ thông báo dự án khác. | Điều hướng theo nguồn và quyền hiện tại; hồ sơ gói cũ dùng đúng định danh. |
| Q18 · Hiển thị | Sáng/tối tại 1280×800, 390×844, thao tác bàn phím, xem một Case nhiều Report/gói nhiều lỗi. | Sidebar mở một nhóm, focus hợp lý, không tràn, từ chi tiết quay về giữ lọc. |

Ghi kết quả QA kèm phiên bản BE/FE, vai trò, ID thử, tên API, HTTP/correlation ID và trạng thái trước–sau. Không ghi thông tin đăng nhập, token, proof ảnh hay dữ liệu cá nhân thật. Kiểm các lệnh ghi trên một dự án thử được phép.

## 11. Căn cứ kỹ thuật và giới hạn

- **CURRENT_VERIFIED qua đọc mã và hợp đồng.** BE `1da39eb9`; đối chiếu `OperationsController`, `CaseRoutingController`, `ReportsController`, `CaseReportDetailsController`, `CrewTasksController.NormalPackages`, `NormalRepairContracts`, `StaffDirectoryController`, `GeometryWorkflowController`, `ReportingController`, `WebAuthController`, `WebCookieConfiguration` và các DTO tương ứng.
- **TARGET_CONFIRMED.** PM được thêm Crew/Operator. SUP xác nhận cuối để công bố sửa xong cho Reporter, gồm cả đợt chỉ Fast Track. Báo cáo Reporter giữ phạm vi một lỗi/vị trí trên mỗi Report.
- **PROPOSED.** Tên sidebar, URL màn, thứ tự triển khai và ma trận kiểm thử là thiết kế bàn giao FE. Có thể tiếp tục dùng component/alias hiện hành.
- **UNKNOWN trên server.** Bảng điều phối và nghiệm thu có dữ liệu thật, các lệnh quản trị/vòng đời và các tab legacy cần QA ở môi trường có fixture hợp lệ. Các ca ở mục 10 chưa được chạy trong lần soạn tài liệu.
- **Nguồn gói.** `ROADGUARD-WEB-MOBILE-DOT-06-IMPLEMENT.zip` (bộ nền), `20261217-0310-RoadGuard-Web-PM12-b3efaa3b.zip`, `20261217-1123-RoadGuard-Web-B08-B09-e74efeb3.zip`, `20261217-1419-RoadGuard-Web-PM13-bebb11ce.zip` và `20261217-1605-RoadGuard-Web-goath-cors-1da39eb9.md` trong News/Web. Khi nối kiểu dữ liệu dùng OpenAPI của gói và DTO của SHA nêu trên. Các mục phụ lục SWG dùng kiểm phạm vi/điều kiện của hồ sơ cũ.

<a id="api-appendix"></a>

## 12. Phụ lục hợp đồng SWG cho hồ sơ hiện hành và hồ sơ cũ

Bảng ghi method, đường dẫn, DTO, header cấp endpoint và mã HTTP từ hợp đồng SWG tại SHA `1da39eb9`. Quyền thực tế còn phụ thuộc dự án, nguồn và trạng thái hồ sơ. Với những luồng đã có hợp đồng R4, PM12 hoặc PM13, dùng bảng màn hình tương ứng để chọn đúng query và nhánh. Lệnh dùng cookie Web gửi CSRF theo mục 2.

### Điều phối, lịch sử và đồng hồ

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-014 | `GET /api/v1/projects/{projectId}/receiving-requests` | -- | 200 JSON/stream / 400/401/403 |
| SWG-015 | `GET /api/v1/projects/{projectId}/receiving-requests/{requestId}` | -- | 200 BusinessDutyView / 401/403/404 |
| SWG-017 | `POST /api/v1/projects/{projectId}/receiving-requests/{requestId}/appointment` | JSON `BusinessDutyAppointmentInput`, Idempotency-Key*, If-Match* | 201 BusinessDutyView, 200 BusinessDutyView / 400/401/403/404/409 |
| SWG-021 | `GET /api/v1/cases` | -- | 200 CasePageDto / 400/401/403/404/409/503 |
| SWG-022 | `GET /api/v1/cases/{caseId}` | -- | 200 InternalCaseDto / 401/403/404/409/412/503 |
| SWG-023 | `POST /api/v1/cases/{caseId}/triage` | JSON `CaseTriageDto`, Idempotency-Key*, If-Match* | 200 InternalCaseDto / 400/401/403/404/409/412/428/503 |
| SWG-028 | `POST /api/v1/projects/{projectId}/clocks/{clockId}/extensions` | JSON `ClockExtensionInput`, Idempotency-Key*, If-Match* | 201 JSON/stream, 200 JSON/stream / 400/401/403/404/409 |
| SWG-029 | `POST /api/v1/projects/{projectId}/clocks/{clockId}/appointments` | JSON `BusinessDutyAppointmentInput`, Idempotency-Key*, If-Match* | 201 JSON/stream, 200 JSON/stream / 400/401/403/404/409 |
| SWG-030 | `GET /api/v1/projects/{projectId}/defect-statistics` | -- | 200 DefectStatisticsRead / 400/401/403/404 |

### Hồ sơ hiện trường theo phiên bản cũ

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-041 | `GET /api/v1/projects/{projectId}/field-inspection-tasks` | Idempotency-Key, If-Match | 200 JSON/stream / 400/401/403/500 |
| SWG-042 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}` | Idempotency-Key, If-Match | 200 FieldTaskViewFact / 400/401/403/404/409/500 |
| SWG-043 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/history` | Idempotency-Key, If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-044 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/start-origin` | Idempotency-Key, If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-045 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/geometry` | Idempotency-Key, If-Match | 200 JSON/stream / 400/401/403/404/409/500 |
| SWG-053 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/submissions/{submissionId}` | Idempotency-Key, If-Match | 200 FieldSubmissionViewFact / 400/401/403/404/409/500 |
| SWG-057 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/evidence/{fileId}` | Idempotency-Key, If-Match | 200 FieldTaskEvidenceFile / 400/401/403/404/409/500 |
| SWG-058 | `GET /api/v1/projects/{projectId}/field-inspection-tasks/{taskId}/evidence/{fileId}/content` | -- | 200 binary stream / 400/401/403/404/409/500/503 |

### Hình học, dự án và quyền đọc

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-060 | `GET /api/v1/projects/{projectId}/crs-profiles` | Idempotency-Key, If-Match | 200 CrsProfileView[] / 400/401/403/404/412 |
| SWG-061 | `GET /api/v1/projects/{projectId}/crs-profiles/{profileId}` | Idempotency-Key, If-Match | 200 CrsProfileView / 400/401/403/404/412 |
| SWG-063 | `GET /api/v1/projects/{projectId}/route-systems` | Idempotency-Key, If-Match | 200 RouteSystemView[] / 400/401/403/404/412 |
| SWG-064 | `GET /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/readiness` | Idempotency-Key, If-Match | 200 GeometryDraftReadiness / 400/401/403/404/412/422 |
| SWG-069 | `GET /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}` | Idempotency-Key, If-Match | 200 GeometryDraftView / 400/401/403/404/412/422 |
| SWG-070 | `GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/geometry-drafts/{draftId}` | Idempotency-Key, If-Match | 200 GeometryDraftView / 400/401/403/404/412/422 |
| SWG-071 | `POST /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/preview` | Idempotency-Key, If-Match, X-CSRF-TOKEN | 200 GeometryPreview / 400/401/403/404/412/422 |
| SWG-072 | `POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/geometry-drafts/{draftId}/preview` | Idempotency-Key, If-Match, X-CSRF-TOKEN | 200 GeometryPreview / 400/401/403/404/412/422 |
| SWG-073 | `POST /api/v1/projects/{projectId}/road-geometry-drafts/{draftId}/confirm` | JSON `GeometryConfirmInput`, Idempotency-Key*, If-Match*, X-CSRF-TOKEN | 201 RoadGeometryVersionView / 400/401/403/404/409/412/422/428 |
| SWG-074 | `POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/geometry-drafts/{draftId}/confirm` | JSON `GeometryConfirmInput`, Idempotency-Key*, If-Match*, X-CSRF-TOKEN | 201 RoadGeometryVersionView / 400/401/403/404/409/412/422/428 |
| SWG-075 | `GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/geometry` | Idempotency-Key, If-Match | 200 RoadGeometryVersionView / 400/401/403/404/412 |
| SWG-076 | `POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/preview` | JSON theo DTO, Idempotency-Key, If-Match, X-CSRF-TOKEN | 200 SegmentPreview / 400/401/403/404/412/422 |
| SWG-080 | `GET /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions/{routeVersionId}/segment-sets/{setId}` | Idempotency-Key, If-Match | 200 SegmentSetView / 400/401/403/404/412 |
| SWG-081 | `GET /api/v1/projects/{projectId}/geometry-package` | Idempotency-Key, If-Match | 200 GeometryPackageView / 400/401/403/404/412 |
| SWG-086 | `POST /api/v1/invitations` | JSON theo DTO, Idempotency-Key* | 201 InvitationResponseDto / 400/403/404/409/503 |
| SWG-112 | `GET /api/v1/projects/{projectId}/pavement-layouts/{layoutId}` | Idempotency-Key, If-Match | 200 PavementLayoutView / 400/401/403/404/412 |
| SWG-115 | `GET /api/v1/projects/{projectId}/geometry-map-publications/{publicationId}` | Idempotency-Key, If-Match | 200 GeometryMapManifest / 400/401/403/404/412 |
| SWG-116 | `GET /api/v1/projects/{projectId}/geometry-map-publications/{publicationId}/layers/{layer}` | Idempotency-Key, If-Match | 200 GeometryMapPage / 400/401/403/404/409/412/422/428 |
| SWG-118 | `GET /api/v1/projects/{projectId}/geometry-location-impacts` | Idempotency-Key, If-Match | 200 GeometryImpactView[] / 400/401/403/412 |
| SWG-119 | `GET /api/v1/projects/{projectId}/geometry-location-impacts/{impactId}` | Idempotency-Key, If-Match | 200 GeometryImpactView / 400/401/403/404/412 |
| SWG-129 | `GET /api/v1/projects/{projectId}/lifecycle` | -- | 200 ProjectLifecycleViewDto / 400/401/403/404 |
| SWG-130 | `POST /api/v1/projects/{projectId}/lifecycle/renewed-handling-scope` | JSON `RenewedHandlingScopeInput`, Idempotency-Key*, If-Match* | 201 ProjectLifecycleViewDto, 200 ProjectLifecycleViewDto / 400/401/403/404/409/428 |
| SWG-131 | `POST /api/v1/projects/{projectId}/lifecycle/{command}` | JSON `LD06LifecycleInputDto`, Idempotency-Key*, If-Match* | 201 ProjectLifecycleViewDto, 200 ProjectLifecycleViewDto / 400/401/403/404/409/412/428 |
| SWG-132 | `POST /api/v1/projects/{projectId}/road-sections` | JSON `CreateRoadSectionRequestDto` | 201 RoadSectionVersionResponseDto / 400/401/403/404/409 |
| SWG-133 | `POST /api/v1/projects/{projectId}/road-sections/{roadSectionId}/versions` | JSON `CreateRoadSectionVersionRequestDto` | 201 RoadSectionVersionResponseDto / 400/401/403/409 |
| SWG-134 | `POST /api/v1/projects/{projectId}/warranties` | JSON `CreateWarrantyRequestDto` | 201 CreateWarrantyResponseDto / 400/401/403/404/409 |
| SWG-135 | `GET /api/v1/projects/{projectId}/work-package` | -- | 200 ProjectWorkPackageResponseDto / 401/403/404 |
| SWG-136 | `PUT /api/v1/projects/{projectId}/primary-project-manager` | JSON `ReassignPrimaryProjectManagerRequestDto` | 200 ReassignPrimaryProjectManagerResponseDto / 400/401/403/404/409 |
| SWG-137 | `PUT /api/v1/projects/{projectId}` | JSON `UpdateProjectRequestDto` | 200 UpdateProjectResponseDto / 400/401/403/404/409 |
| SWG-138 | `POST /api/v1/projects` | JSON theo DTO, Idempotency-Key | 201 CreateProjectResponseDto / 400/401/403/404/409/422 |

### Đồng bộ ngoại tuyến, khảo sát và xử lý

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-094 | `GET /api/v1/projects/{projectId}/offline/devices/{registrationId}` | If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-097 | `GET /api/v1/projects/{projectId}/offline/snapshots/{snapshotId}` | If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-100 | `POST /api/v1/projects/{projectId}/offline/packages/prepare` | JSON `OfflinePackageExportInput`, Idempotency-Key*, If-Match | 201 JSON/stream, 200 JSON/stream / 400/401/403/404/409/415/428/500 |
| SWG-101 | `GET /api/v1/projects/{projectId}/offline/packages/{packageId}` | If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-102 | `POST /api/v1/projects/{projectId}/offline/grants` | JSON `OfflineHandoverGrantInput`, Idempotency-Key*, If-Match | 201 JSON/stream, 200 JSON/stream / 400/401/403/404/409/415/428/500 |
| SWG-103 | `GET /api/v1/projects/{projectId}/offline/grants/{grantId}` | If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-104 | `POST /api/v1/projects/{projectId}/offline/grants/{grantId}/revoke` | JSON `OfflineGrantRevokeInput`, Idempotency-Key*, If-Match | 201 JSON/stream, 200 JSON/stream / 400/401/403/404/409/415/428/500 |
| SWG-106 | `GET /api/v1/projects/{projectId}/offline/batches/{batchId}` | If-Match | 200 OfflineBatchResult / 400/401/403/404/409/500 |
| SWG-107 | `GET /api/v1/projects/{projectId}/offline/origins/{originId}` | If-Match | 200 OfflineItemResult / 400/401/403/404/409/500 |
| SWG-110 | `GET /api/v1/projects/{projectId}/offline/artifacts/{artifactId}` | If-Match | 200 JSON/stream / 400/401/403/404/500 |
| SWG-121 | `POST /api/v1/processing-jobs` | JSON `CreateProcessingJobRequestDto`, Idempotency-Key* | 202 ProcessingJobResponseDto / 401/403/404/409/422/428 |
| SWG-122 | `GET /api/v1/processing-jobs/{jobId}` | -- | 200 ProcessingJobResponseDto / 401/403/404/409 |
| SWG-123 | `POST /api/v1/processing-jobs/{jobId}/retry` | JSON `RetryProcessingJobRequestDto`, Idempotency-Key*, If-Match* | 200 ProcessingJobResponseDto, 202 ProcessingJobResponseDto / 401/403/404/409/412/422/428 |
| SWG-126 | `GET /api/v1/validation-runs/{runId}` | -- | 200 ValidationResultDto / 401/404 |
| SWG-193 | `GET /api/v1/projects/{projectId}/road-coverage` | -- | 200 RoadCoverageReadView / 400/401/403 |
| SWG-194 | `POST /api/v1/projects/{projectId}/road-coverage` | JSON `RoadCoverageInputDto`, Idempotency-Key*, If-Match* | 201 RoadCoverageReadFact, 200 RoadCoverageReadFact / 400/401/403/409/428 |
| SWG-196 | `GET /api/v1/datasets/{id}/assessments/{assessmentId}` | -- | 200 AssessmentView / 401/403/404 |
| SWG-198 | `GET /api/v1/projects/{projectId}/baseline-selections` | -- | 200 anonymous object: items (BaselineSelectedItemDto[]) / 401/403/404 |
| SWG-199 | `GET /api/v1/projects/{projectId}/baseline-selections/{id}` | -- | 200 BaselineView / 401/403/404 |
| SWG-206 | `GET /api/v1/survey-tasks/{taskId}` | -- | 200 SurveyTaskV2ResponseDto / 401/403/404 |
| SWG-207 | `GET /api/v1/survey-plans/{id}` | -- | 200 SurveyPlanV2ResponseDto / 401/403/404 |
| SWG-208 | `GET /api/v1/datasets/{id}` | -- | 200 DatasetDetailView / 401/403/404 |
| SWG-209 | `GET /api/v1/survey-tasks/{id}/work-package` | -- | 200 SurveyTaskWorkPackage / 401/403/404 |
| SWG-212 | `GET /api/v1/datasets/{datasetId}/coverage` | -- | 200 DatasetCoverageResponseDto / 401/403/404/422 |

### Hồ sơ sửa chữa cũ theo từng mục

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-139 | `GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/eligibility` | -- | 200 RepairEligibilityReadView / 400/401/403/404/409 |
| SWG-150 | `POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/approve` | JSON `RepairDecisionInput`, Idempotency-Key*, If-Match* | 201 RepairItemView, 200 RepairItemView / 400/401/403/404/409/428 |
| SWG-152 | `POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/final-confirmation` | JSON `RepairDecisionInput`, Idempotency-Key*, If-Match* | 201 RepairItemView, 200 RepairItemView / 400/401/403/404/409/428 |
| SWG-160 | `GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/safety-measures/{measureId}` | Idempotency-Key, If-Match | 200 RepairSafetyView / 400/401/403/404 |
| SWG-164 | `GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}` | -- | 200 RepairItemView / 401/403/404 |
| SWG-165 | `GET /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/history` | -- | 200 RepairHistoryView / 401/403/404 |
| SWG-166 | `POST /api/v1/projects/{projectId}/repair-packages/{packageId}/items/{itemId}/corrections` | JSON `RepairCorrectionInput`, Idempotency-Key*, If-Match* | 201 RepairCorrectionView, 200 RepairCorrectionView / 400/401/403/404/409/428 |

### Báo cáo, quyền và lưu trữ

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-001 | `POST /api/v1/admin/users/{userId}/password-reset` | JSON `AdminPasswordResetRequestDto` | 200 AdminPasswordResetResponseDto / 400/401/403/404/409 |
| SWG-036 | `POST /api/v1/projects/{projectId}/exports` | JSON `CreateExportRequestDto`, Idempotency-Key*, X-CSRF-TOKEN | 202 ExportJobViewDto / 400/401/403/404/409/422/428/503 |
| SWG-037 | `GET /api/v1/projects/{projectId}/exports/{exportId}` | -- | 200 ExportJobViewDto / 400/401/403/404 |
| SWG-038 | `GET /api/v1/projects/{projectId}/exports/{exportId}/manifest` | -- | 200 ExportManifestV1Dto / 400/401/403/404 |
| SWG-039 | `GET /api/v1/projects/{projectId}/exports/{exportId}/content` | -- | 200 binary / 400/401/403/404/409/410/503 |
| SWG-178 | `GET /api/v1/projects/{projectId}/reports/summary` | -- | 200 ProjectSummaryV1 / 400/401/403/404/422 |
| SWG-179 | `GET /api/v1/projects/{projectId}/reports/items` | -- | 200 ReportingItemsPageDto / 400/401/403/404/422 |
| SWG-180 | `GET /api/v1/projects/{projectId}/reports/timeline` | -- | 200 ReportingTimelinePageDto / 400/401/403/404/422 |
| SWG-186 | `GET /api/v1/projects/{projectId}/retention/files/{fileId}` | -- | 200 RetentionFileView / 401/403/404 |
| SWG-187 | `PUT /api/v1/projects/{projectId}/retention/files/{fileId}/basis` | JSON `ConfirmRetentionBasisRequest`, Idempotency-Key*, If-Match* | 200 RetentionBasisView / 401/403/404/409/412/422/428 |
| SWG-188 | `POST /api/v1/projects/{projectId}/retention/evaluations` | JSON `CreateRetentionEvaluationRequest`, Idempotency-Key* | 202 RetentionEvaluationView / 401/403/404/409/422/428 |
| SWG-189 | `GET /api/v1/projects/{projectId}/retention/evaluations/{id}` | -- | 200 RetentionEvaluationView / 401/403/404 |
| SWG-190 | `POST /api/v1/retention/holds` | JSON `CreateRetentionHoldRequest`, Idempotency-Key* | 201 RetentionHoldView / 401/403/404/409/422/428 |
| SWG-191 | `GET /api/v1/retention/holds/{id}` | -- | 200 RetentionHoldView / 401/403/404 |
| SWG-192 | `POST /api/v1/retention/holds/{id}/release` | JSON `ReleaseRetentionHoldRequest`, Idempotency-Key*, If-Match* | 200 RetentionHoldView / 401/403/404/409/412/422/428 |
| SWG-230 | `GET /api/v1/users/{userId}` | -- | 200 ActorResponseDto / 400/403/404/409 |
| SWG-231 | `PATCH /api/v1/users/{userId}` | JSON `AccountUpdateRequestDto`, Idempotency-Key*, If-Match* | 200 ActorResponseDto / 400/403/404/409/412/428 |
| SWG-232 | `POST /api/v1/users/{userId}/password-reset` | JSON `AdminResetPasswordV2RequestDto`, Idempotency-Key* | 204 JSON/stream / 400/403/404/409 |

### Upload và tệp có quyền đọc

Áp dụng cho màn có nguồn được BE cấp quyền. Tạo dự án mới dùng intent dành riêng cho PDF bàn giao ở mục 5. `files/{fileId}` và `/content` chỉ dùng khi nguồn trả quyền theo hợp đồng này. Ảnh hiện trường vẫn dùng W35, ảnh Reporter dùng W41. Sau khi PUT phần dữ liệu lên kho tệp, lấy ETag của từng phần và gọi complete; xác minh tệp bằng GET upload. Nếu 409 `upload_part_urls_expired` và BE trả `renewalAllowed=true`, lấy URL phần mới với key mới cho phần cần tiếp tục. Đọc lại phiên cho các xung đột khác.

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-223 | `POST /api/v1/uploads` | JSON theo DTO, Idempotency-Key* | 201 UploadSessionResponseDto / 428/401/403/409/422/404 |
| SWG-224 | `GET /api/v1/uploads/{uploadId}` | – | 200 UploadSessionResponseDto / 401/403/404 |
| SWG-226 | `POST /api/v1/uploads/{uploadId}/part-urls` | JSON theo DTO, Idempotency-Key* | 200 UploadPartUrlsResponseDto / 428/401/403/404/409/422/503 |
| SWG-227 | `POST /api/v1/uploads/{uploadId}/complete` | JSON theo DTO, Idempotency-Key*, If-Match* | 202 UploadSessionResponseDto / 428/401/403/404/409/422/412 |
| SWG-228 | `GET /api/v1/files/{fileId}` | – | 200 FileMetadataResponseDto / 401/403/404 |
| SWG-229 | `GET /api/v1/files/{fileId}/content` | – | 200 binary / 401/403/404/503 |

### Nguồn AI của hồ sơ khảo sát cũ

| ID | HTTP | Input | Response |
| --- | --- | --- | --- |
| SWG-004 | `GET /api/v1/projects/{projectId}/ai-mock-runs/{runId}/result` | – | 200 AiResultV1 / 401/403/404/409 |
| SWG-005 | `GET /api/v1/projects/{projectId}/ai-candidates/{detectionId}` | – | 200 AiCandidateFactsV1 / 401/403/404/409 |

Mở ứng viên legacy theo `detectionId` đã được kết quả thực nghiệm trả về và quyền đọc nguồn. Ứng viên B6 dùng API riêng của PM.

Dấu * ở cột Input đánh dấu header bắt buộc theo chỉ mục. Với lệnh dùng version hoặc operationId trong JSON, lấy đúng phiên bản của đối tượng và giữ cùng operationId khi phát lại cùng ý định.
