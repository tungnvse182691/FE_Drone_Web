# Web PM và Supervisor · Tra cứu và bảng điều hành

Bàn giao S03, S04, S05, S07, S15 và B02 trên nhánh `anh`, từ base `c0dd5a22`. Hợp đồng dưới đây được đối chiếu với controller và truy vấn BE trong working tree. Ví dụ dùng dữ liệu minh họa. Xem kết quả kiểm thử trong biên bản bàn giao chính.

## Cách gọi

- API Web dùng cookie đăng nhập. PM cần là thành viên dự án còn hiệu lực. Supervisor dùng phạm vi đọc theo vai trò hiện hành. Nếu PM yêu cầu dự án ngoài quyền, API trả `403 access_forbidden`. API bảo vệ mọi trang bằng quyền hiện tại.
- Mặc định `limit=25`, khoảng hợp lệ 1–100. API xét toàn bộ nguồn thuộc quyền trước khi phân trang, trả `{items,nextCursor,asOf}`. Gửi lại `nextCursor` dưới tham số `cursor` cùng các bộ lọc và `limit` của trang trước. Đổi bộ lọc thì bắt đầu trang mới. `nextCursor=null` là hết trang. `asOf` cố định để tính quá hạn trên các trang liên tiếp, còn dữ liệu có thể thay đổi giữa các lần đọc.
- `search` tối đa 255 ký tự sau khi bỏ khoảng trắng hai đầu. Chuỗi UUID đầy đủ khớp chính xác theo các trường định danh dưới đây. Chuỗi còn lại tìm theo đoạn ký tự trên các trường ghi rõ, bỏ qua hoa/thường và dấu tiếng Việt, kể cả Đ/đ. Ký tự như `%` được tìm theo nghĩa thông thường. Các mục dùng UUID hiển thị khi hệ thống chưa có mã nghiệp vụ riêng.
- `from` nhận từ mốc bao gồm và `to` nhận đến mốc loại trừ, gửi ISO 8601 có múi giờ. Dùng trường thời gian của từng màn như mô tả bên dưới. `400 validation_error` cho tham số ngoài miền. `400 invalid_cursor` cho cursor đã đổi phạm vi hoặc không đọc được. `503 service_unavailable` khi thiếu bảng nguồn.

## Phạm vi và operationId

| Yêu cầu | GET | operationId |
| --- | --- | --- |
| S03 · Điều phối Crew | `/api/v1/projects/{projectId}/operations/tasks` | `SearchOperationsTasks` |
| S04 · Kho lỗi và điểm bản đồ | `/api/v1/projects/{projectId}/operations/defects` | `SearchOperationsDefects` |
| S05 · Tuyến bảo hành và khóa tuyến | `/api/v1/projects/{projectId}/operations/routes` | `SearchOperationsRoutes` |
| S07 · Gói sửa và nghiệm thu | `/api/v1/projects/{projectId}/operations/packages` | `SearchOperationsPackages` |
| S15 · Hậu kiểm Crew | `/api/v1/projects/{projectId}/operations/results` | `SearchOperationsResults` |
| B02 · Lịch một dự án | `/api/v1/projects/{projectId}/operations/schedule` | `ListProjectOperationsSchedule` |
| B02 · Ưu tiên một dự án | `/api/v1/projects/{projectId}/operations/priorities` | `ListProjectOperationsPriorities` |
| B02 · Lịch liên dự án | `/api/v1/projects/operations/schedule` | `ListPortfolioOperationsSchedule` |
| B02 · Ưu tiên liên dự án | `/api/v1/projects/operations/priorities` | `ListPortfolioOperationsPriorities` |
| B02 · Tổng liên dự án | `/api/v1/projects/operations/summary` | `GetPortfolioOperationsSummary` |

## S03 · Nhiệm vụ Crew

- Bộ lọc `routeId`, `crewId`, `kind`, `state`, `from`, `to`, `priority`. UUID tìm trên nhiệm vụ, tuyến, Crew hoặc gói. Từ khóa tìm UUID nhiệm vụ, tên Crew, mã và tên đoạn đường thuộc tuyến.
- Dòng có `taskId,projectId,routeId,crewId,crewName,kind,state,dueAt,round,packageId,priority`. Lọc ngày theo `dueAt`. `OVERDUE` là việc đang chờ hoặc đang thực hiện chưa có thời điểm kết thúc, có hạn trước `asOf`. `DUE` là việc cùng nhóm nhưng còn hạn, và `OTHER` là các việc khác.
- `kind` nhận `SURVEY|MEASURE|FIELD|NORMAL`. `state` nhận `DRAFT|OFFERED|AWAITING_REPLACEMENT|ACCEPTED|SUBMITTED|COMPLETED`.

Ví dụ `/tasks?search=doi%20bao%20tri&state=ACCEPTED&priority=OVERDUE&limit=25`.

## S04 · Defect và bản đồ

- Bộ lọc `routeId`, `roadSectionId`, `segmentId`, `typeCode`, `severity`, `status`, `from`, `to`. UUID tìm định danh lỗi. Từ khóa tìm UUID lỗi, tên hoặc mã loại lỗi, mã hoặc tên đoạn đường. Lọc tuyến theo phiên bản đoạn đường được tuyến sử dụng. `segmentId` khớp phân loại nguồn còn hiệu lực.
- Danh sách theo phạm vi kho lỗi W14 gồm `VERIFIED|RESOLVED|CLOSED`, loại trừ `REPAIR_PATCH`. Mức độ `CRITICAL|HIGH|MEDIUM|LOW|UNKNOWN` theo thứ tự ưu tiên. Ngày lọc theo `reportedAt`.
- Dòng có `defectId,projectId,roadSectionId,roadSectionVersionId,routeIds,segmentIds,typeCode,typeName,severity,status,reportedAt,coordinates`. Dùng chính `items` cho danh sách và lớp điểm. `coordinates` là `[kinh độ,vĩ độ]` hoặc `null` khi nguồn không có điểm hiển thị. Dòng vẫn xuất hiện nếu điểm là `null`. W16 phục vụ lớp mật độ.

Ví dụ `/defects?search=mat%20duong&severity=HIGH&status=VERIFIED`.

## S05 · Tuyến bảo hành

- Bộ lọc `locked`, `holdingTaskId`. UUID tìm theo tuyến hoặc việc đang giữ tuyến. Từ khóa tìm UUID của tuyến hoặc việc giữ tuyến, mã và tên đoạn đường thuộc tuyến.
- Dòng có `routeId,projectId,geometryVersion,warrantyEndsAt,locked,heldByTaskId,sections,holds`. Mỗi phần tử `holds` có `taskId,holdingRouteId,sharedRoadSectionIds`. Dùng mảng này khi nhiều việc giữ các đoạn của cùng tuyến. `heldByTaskId` là phần tử đầu, ưu tiên khóa của chính tuyến. `sections` có `ordinal,roadSectionId,roadSectionVersionId,code,name,fromM,toM`. Mở W39 để đọc hình học tuyến theo `routeId`.

Ví dụ `/routes?search=duong%20deo&locked=true`.

## S07 · Gói sửa và danh sách nghiệm thu

- Bộ lọc `routeId`, `caseId`, `defectId`, `kind`, `state`, `fromM`, `toM`. UUID tìm trên gói, tuyến, phiên bản trình hiện tại, nhiệm vụ, vụ việc hoặc lỗi liên kết. Từ khóa tìm UUID gói, vụ việc và lỗi. `kind` nhận `NORMAL|FAST_TRACK_ONLY`. `state` nhận `SUBMITTED|RETURNED|APPROVED|DISPATCHED|CLOSED|WITHDRAWN`.
- Dòng có `packageId,projectId,routeId,planRevisionId,revision,submittedAt,taskId,round,kind,state,waitingFor,defectIds,caseIds,sections`. `revision` đếm lần trình đã lưu, `submittedAt` là thời gian trình phiên bản hiện tại. `waitingFor` có thể là `PROJECT_MANAGER`, `SUPERVISOR`, `CREW` hoặc `null`. Vụ việc lấy từ quan hệ cùng dự án lưu trong liên kết điểm đang hiệu lực, kết luận đã ghi hoặc liên kết hiện hành của phản ánh nguồn.
- Lọc lý trình cần `routeId` và chọn gói có đoạn kế hoạch giao với khoảng yêu cầu. API dùng phiên bản hình học đã ghim, hoặc tuyến cũ còn đúng phiên bản nếu chưa có bảng ghim cho phiên bản đó. `sections` trả `roadSectionId,roadSectionVersionId,fromM,toM`. Đây là khoảng đoạn đường, còn lý trình đúng tại điểm lỗi chưa có trong nguồn này. Gói chỉ có kết quả sửa nhanh hoặc thiếu ánh xạ phiên bản có thể trả `sections: []` và không xuất hiện khi lọc lý trình. FE giữ tìm kiếm trên các dòng chi tiết đã tải bên trong một gói.

Ví dụ `/packages?routeId={routeId}&fromM=2600&toM=3400&state=DISPATCHED`.

## S15 · Hàng chờ hậu kiểm

- Bộ lọc `taskId`, `defectId`, `crewId`, `routeId`, `kind`, `canReview`, `from`, `to`. UUID tìm trên kết quả, mã client của kết quả, nhiệm vụ, lỗi, tuyến và Crew. Từ khóa tìm UUID kết quả/nhiệm vụ/lỗi, mã kết quả đã lưu, tên Crew, mã hoặc tên đoạn đường. `kind` nhận `OBSERVATION|VERIFICATION|FAST_TRACK`. Ngày lọc theo `receivedAt` của kết quả.
- Dòng có `resultId,projectId,taskId,routeId,defectId,crewId,crewName,code,kind,state,round,receivedAt,canReview`. `canReview=true` khi PM có thể xử lý kết quả `PENDING_PM`. Supervisor thấy kết quả `FAST_TRACK` đã `ACCEPTED`. Phạm vi như W22, loại trừ dòng B5 `NORMAL` và xác minh thuộc gói B5. Mở nhiệm vụ và kết quả theo ID khi người dùng chọn hàng.

Ví dụ `/results?canReview=true&kind=VERIFICATION&limit=25`.

## B02 · Tổng, lịch và ưu tiên

- Ba API liên dự án mặc định dùng mọi dự án trong quyền. Có thể lặp `?projectIds={id1}&projectIds={id2}`, tối đa 100 giá trị. Tổng trả `{asOf,totals,projects}` cho toàn bộ phạm vi, gồm `projects`, `routes`, `openCrewTasks`, `openDefects`, `openPackages` trong `totals`. Mỗi phần tử `projects` có `projectId,projectCode,name,routes,openCrewTasks,openDefects,openPackages`. `openCrewTasks` đếm việc chưa `COMPLETED`. `openDefects` đếm `OPEN` và `VERIFIED`, loại trừ `REPAIR_PATCH`. `openPackages` đếm gói đã trình và chưa `CLOSED` hoặc `WITHDRAWN`.
- Lịch cần cả `from` và `to`. Dòng có `id,projectId,targetId,sourceKind,kind,state,routeId,dueAt`. Nguồn là hạn nhiệm vụ Crew đang mở (`CREW_TASK`) và đồng hồ đang mở được giao cho chính người gọi (`DEADLINE_CLOCK`). Lịch dựa trên hạn đã lưu. Mission B6 chưa có nguồn giờ bay trong API này.
- Ưu tiên trả `id,projectId,targetId,sourceKind,kind,state,routeId,dueAt,overdue`. Đọc theo thứ tự BE, gồm hạn đã quá, hạn sắp tới, rồi việc chờ xử lý chưa có hạn. Cả hai vai trò có đồng hồ được giao và gói chờ xử lý theo vai trò (`REPAIR_PACKAGE`). PM có thêm hạn nhiệm vụ Crew (`CREW_TASK`) và kết quả chờ hậu kiểm (`CREW_RESULT`). Dùng `sourceKind` cùng `projectId`, `id` và `targetId` để mở đối tượng tương ứng.

Ví dụ `/api/v1/projects/operations/schedule?from=2026-12-17T00%3A00%3A00%2B07%3A00&to=2026-12-18T00%3A00%3A00%2B07%3A00`.
