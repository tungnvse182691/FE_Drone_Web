# Web PM đợt 11–12 — STT, quyền và bộ lọc cần chốt trước khi nối API

Ngày rà soát 16/12/2026. Web `goatH` nền `39f8ec8`, HTML mẫu trong `docs/design/pm-task-1`. Tài liệu này dành cho BE, FE và QA. Chưa kiểm máy chủ bằng phiên PM. Các cột yêu cầu dưới đây là **đề xuất**. FE chỉ gửi tham số đã chốt trong hợp đồng của môi trường đích.

## PM12 ngày 17/12/2026

PM được thêm Crew và Operator. Danh bạ hiện hành dùng operations/members, tìm người để thêm dùng members/eligible, giao việc dùng assignees. Bảng dưới lưu quyết định cũ trước PM12.

## Đợt 12 – Danh bạ chỉ xem và cột STT

Quyết định của chủ dự án ngày 16/12/2026 cho giao diện PM thay thế hướng dẫn thêm thành viên ở các đợt trước. Phạm vi HTML là dữ liệu minh họa. Đối chiếu mã BE `98547def` của đợt 06, chưa kiểm phiên PM trên máy chủ.

| Nội dung | Quy tắc trên Web | Việc cần BE xác nhận trước tích hợp |
|---|---|---|
| Dự án bàn giao | Chỉ hiện dự án Giám sát giao cho PM hiện tại. “Tất cả dự án” cũng giới hạn trong tập này. Đổi dự án phải bỏ lựa chọn cũ. Liên kết ngoài quyền hiển thị thông báo từ chối. | `ProjectListReadModel` và `StaffReadRepository.CheckAccessAsync` xét vai trò PM và tư cách thành viên đang hiệu lực theo ngày. Xác nhận điều này đã tương đương bàn giao bởi Giám sát hay cần thêm điều kiện. Áp dụng cùng phạm vi khi đọc trực tiếp chi tiết, tìm kiếm, đếm và tổng hợp. |
| Danh bạ và liên hệ | Chỉ xem Đội hiện trường và Người bay đang tham gia dự án. Liên hệ và xem việc phải khớp dự án và đúng người. | **P0** Giới hạn cả `GET members` và `GET member-contacts` theo hai vai trò khi người xem là PM, trước phân trang. `StaffReadService.MembersAsync` nhận vai trò tùy chọn. `WebCoordinationRepository.ContactsAsync` loại Reporter nhưng vẫn có thể trả vai trò khác. Kiểm tra bỏ bộ lọc, yêu cầu vai trò khác và trang tiếp theo. |
| Quyền ghi | PM không có nút thêm, đổi hoặc xóa thành viên. Danh sách giao việc W40 vẫn độc lập. | **P0** `StaffReadService.AddMemberAsync` và `EligibleAsync` hiện cho PM thực hiện khi thỏa điều kiện. Chốt cách giới hạn `POST members` và `GET members/eligible` cho quy tắc chỉ xem, đồng thời xác định ai tiếp nhận việc bổ sung nhân sự. Không đổi quyền giao nhiệm vụ. |
| Trạng thái | Dùng `ProjectMemberResponseDto.status`. `ACTIVE` hiển thị “Đang tham gia”. Tách khỏi trạng thái việc, tình trạng tài khoản và mức độ sẵn sàng nhận việc. | Đã có trường. PM chỉ đọc thành viên hiện hành. Không gửi `status` hoặc `includeHistory=true` khi đọc danh sách. Xác nhận tên và mã nào được tìm phía BE vì truy vấn hiện lọc theo tên. |

Đường dẫn nhân sự tính từ `/api/v1/projects/{projectId}/`. Các kiểm tra quyền ở trên phải thực hiện ở BE. Ẩn giao diện không ngăn được lệnh gọi trực tiếp. Khi chạy thử, dùng một PM có dự án được giao, dự án chưa được giao và dự án đã hết quyền. Kiểm danh sách, số tổng, liên hệ và liên kết cũ sau khi đổi quyền.

**Quy tắc STT** Dùng một cột đầu riêng, tiêu đề STT căn với các số. Bảng dùng ô riêng cho tiêu đề và từng giá trị. Danh sách thẻ dành một cột hẹp đứng riêng ở cả 1280 và 390 px. Không ghép số vào mã, tên, nhãn thời gian hay liên kết. Đánh lại số theo kết quả hiển thị sau lọc. Giữ nguyên số ghim bản đồ, mã chặng, ngày lịch và số đoạn.

## Nguồn và thứ tự áp dụng

- Đọc `ROADGUARD-WEB-MOBILE-DOT-06-IMPLEMENT/00-DOC-TRUOC.md`, `01-QUYET-DINH-VA-API.md`, `WEB/API-INDEX.md`, `WEB/openapi.yaml` bản `4.1.0-fe-handoff.4+pm06`, `WEB/ui-flow.yaml` và hai tệp `lan2-overrides` khi dùng Docker R4 lần 2. Phần đợt 06 được ưu tiên khi khác tài liệu cũ. OpenAPI bàn giao là bản thiết kế, cần đối chiếu Swagger máy chủ.
- Đã đối chiếu chữ ký đọc ở commit BE `98547def` trong `RoadGuardSystem.API/Controllers`. Xem `CrewTasksController` và các phần `CrewReview`, `NormalPackages`, `CandidatesController`, `CaseRoutingController`, `DefectsController.Sources`, `DroneMissionsController`, `ProjectsController`, `StaffDirectoryController`, `ReportingController`, `NotificationsController`, `DiscoveryCollectionsController`. Đường dẫn ngắn trong bảng tính từ `/api/v1`. Ký hiệu **P** là `/projects/{projectId}`.
- Hai thay đổi cần nhớ khi đọc tài liệu đợt 07. W17 đã hỗ trợ `crewId=member.userId` cùng `routeId`. W31 do Giám sát xác nhận và BE tự công bố cho từng phản ánh đủ điều kiện. W45 chỉ dành cho cơ chế cũ còn được phép. Màn công bố thủ công trong HTML là ca mô phỏng cũ. Trước tích hợp phải thống nhất lại màn này và nhánh chỉ sửa nhanh theo đợt 06.

## Các quyết định cần BE phản hồi trước khi FE nối

**P0** là vướng mắc có thể khiến PM bỏ sót việc, lỗi hoặc hồ sơ. BE vui lòng chỉ rõ lệnh đọc hiện có nếu đã đáp ứng. Nếu cần bổ sung, chốt phạm vi, quyền PM, tên tham số và dữ liệu trả về trong OpenAPI, kèm mẫu ít nhất hai trang.

| Màn PM và bộ lọc trên HTML | Đọc được theo đợt 06 | P0 đề nghị BE chốt |
|---|---|---|
| Phân công đội, tìm mã việc, đội, tuyến, loại và trạng thái | W17 `P/crew-tasks` bắt buộc tuyến, nhận `crewId`, `cursor`, `limit`. W18 đọc chi tiết. | Cách liệt kê nhiều tuyến. Cho tìm mã hoặc tên, lọc loại, trạng thái, khoảng hạn, trễ hạn và đã nộp trễ. Xếp việc cần giải quyết trước, cùng hạn có khóa phụ ổn định. Trễ hạn vẫn giữ tuyến theo quy tắc nghiệp vụ. |
| Lịch, chọn ngày, tuần, tháng và nhóm việc | W17 theo tuyến và W38 theo dự án đều phân trang. Chưa thấy truy vấn lịch gộp theo khoảng ngày trong bộ này. | Trả đúng việc hiện trường và chuyến bay theo khoảng ngày, loại, người phụ trách, trạng thái. Chốt mốc ngày theo hạn hay theo lịch thực hiện. Lịch mẫu đặt theo hạn. Số trên ô ngày và danh sách mở từ ô phải cùng phạm vi. |
| Kho lỗi và điểm bản đồ, tìm mã, loại, tuyến, lọc mức độ trong kho | W14 `P/defects/worklist` cần `routeId`. W16 lọc thời gian cho mật độ. W39 đọc hình học. GET `P/defects` riêng có status, type, segmentId. | Xác nhận nguồn danh sách nhiều tuyến, tìm mã, loại lỗi, mức độ kể cả chưa đánh giá, trạng thái, đoạn và khoảng ghi nhận. Giữ ID, phiên bản và liên kết nguồn bằng chứng nếu dùng danh sách khác. Không lấy số điểm một trang làm tổng bản đồ. |
| Kết quả hiện trường, lọc trạng thái và xem riêng Sửa nhanh | W22 `P/results` bắt buộc `taskId`, có cursor và limit. | Danh sách chờ hậu kiểm theo dự án qua nhiều nhiệm vụ, lọc nhóm xử lý, tuyến, đội, trạng thái và ngày nộp. Tránh mở từng nhiệm vụ để tìm việc chờ. Khối lượng tổng theo đơn vị và toàn bộ tập lọc nếu hiển thị tổng. |
| Xác minh phản ánh, tìm mã hồ sơ hoặc báo cáo và chọn trạng thái | W37 `P/verification-inbox` là các điểm chờ. W10 đọc từng hồ sơ. W36 dành cho Giám sát. | Nguồn để PM tra cả hồ sơ sẵn sàng, đã kết luận, theo mã, tuyến kể cả chưa rõ tuyến và khoảng ngày. Chốt đơn vị phân trang theo hồ sơ hay điểm. Tránh tách thiếu một phần hồ sơ qua các trang. |
| Gói sửa chữa và nghiệm thu, mỗi danh sách lọc theo trạng thái riêng | W24 `P/repair-packages/submissions` có cursor và limit. W26 đọc gói, W29 đọc thực hiện có NORMAL. | Cho tìm theo mã gói, tuyến, giai đoạn, trạng thái, hạn và phần chờ PM. Tách gói thuần sửa nhanh, thuần kế hoạch và hỗn hợp. Trả phiên bản và vòng hiện hành. FE đọc lại chi tiết để xác định quyền thao tác. |
| Chuyến bay, lọc sẵn sàng AI. Hàng chờ AI, lọc chờ duyệt, chưa rõ nguồn, đã duyệt | W38 `P/drone-missions` phân trang. W33 đọc chuyến. W12 `P/ai-candidates` cần `missionId`, đọc ứng viên chờ. | W38 cần mã, tuyến, người bay, hạn, trạng thái nhận tệp, bay bù, mức sẵn sàng AI. Chốt cách đọc hàng chờ nhiều chuyến và lịch sử đã duyệt. Phân biệt chưa có nguồn và danh sách rỗng. Khi `source_not_ready`, giữ khóa W13. |
| Tất cả dự án, Tổng quan, việc ưu tiên, tra cứu liên dự án | `ListProjectOverviews` nhận 1–100 ids, trả từng dự án theo quyền. Dữ liệu mẫu bao phủ 10 dự án. | Xác nhận những danh sách nào hỗ trợ nhiều dự án, phân trang và sắp xếp toàn phạm vi, thời điểm chốt, số lượng theo bộ lọc. Khi chưa có số tổng theo quyền, hiển thị theo từng dự án. Tránh cộng các trang hoặc tự ghép thứ tự ưu tiên. |

## Các danh sách còn lại

**P1** là các bộ lọc nên bổ sung hoặc xác minh. **Dùng lại** nghĩa là đã có nguồn phù hợp cho phần ghi rõ trong bảng. Tìm kiếm trong HTML chạy trên dữ liệu mẫu. Trên một số danh sách, ô tìm chỉ hiện từ năm dòng.

| Màn hình | Có trong HTML | Việc tiếp theo |
|---|---|---|
| Danh mục, bộ chọn trên đầu trang, Hồ sơ cá nhân và danh sách dự án trong Tổng quan, Báo cáo | Bộ chọn tìm tên hoặc mã. Danh mục dùng chung bộ chọn. Các danh sách dự án dài trong ba màn còn lại có ô tìm tại chỗ. | **Dùng lại** GET `/projects` có search, status, cursor, limit. Xác minh tìm theo mã và tiếng Việt không dấu. Phân biệt trạng thái dự án và tình trạng bảo hành. |
| Nhân sự, chọn người thực hiện | Tìm tên hoặc mã và lọc vai trò, xem nhiệm vụ. Danh bạ PM chỉ đọc. | Xem điều kiện **P0** ở đầu tài liệu. Dùng ListProjectMembers và ListProjectMemberContacts trong phạm vi được phép. W40 cần tuyến và vai trò để chọn người giao việc. **P1** tìm tên/mã trong W40 khi nhiều ứng viên. |
| Tuyến bảo hành, tim tuyến, phân đoạn | Tìm tên tuyến hoặc mã việc ở danh sách bên bản đồ. Chọn tuyến trong trình sửa. Đoạn đã có số và lý trình. | **Dùng lại** ListProjectRoutes phân trang và W39. **P1** tìm tuyến, lọc đang được giữ, trả mã việc giữ tuyến. Danh sách đoạn ngắn dùng số đoạn, không cần bộ lọc riêng. |
| Chính sách sửa nhanh | Chọn dự án ở đầu trang, danh sách theo dự án. Sáu loại cố định. | **P1** lọc chưa thiết lập, nháp và đang áp dụng ở danh mục nhiều dự án. W02 chỉ đọc từng dự án. W06 đọc đúng phiên bản ghim. Không thêm lọc cho sáu loại cố định. |
| Đồng bộ ngoại tuyến | Tìm tên, mã, trạng thái. | **P1** xác định nguồn theo nhiệm vụ, đội, thời gian đồng bộ gần nhất, trạng thái và lý do bị trả. Các danh sách offline/packages hoặc grants riêng chưa đủ chứng minh tình trạng nộp của Crew. Không suy ra dữ liệu còn trên thiết bị. |
| Công bố tiến độ | Mẫu cũ có lọc trạng thái. | **P1** ưu tiên lịch sử theo Report, mã hồ sơ, trạng thái công khai, ngày xác nhận và bằng chứng được phép. BE xác định phạm vi, tránh hiển thị thao tác W45 đại trà. |
| Báo cáo chỉ số, việc còn lại | Tìm dự án, mở việc theo từng dự án. | **Dùng lại có điều kiện** `P/reports/summary` và `items` có from, to, routeVersionId, segmentSetId, segmentIds. Items cần metric và dùng pageSize, cursor. Chốt định nghĩa chỉ số và quyền trước khi thêm lọc thời gian, đoạn. |
| Nhật ký hoạt động | Nhóm hoạt động, sắp mới nhất trước. | **P1** thời gian, người thao tác, loại, mã đối tượng. `P/reports/timeline` cần aggregateType và aggregateId, phù hợp lịch sử một đối tượng. Cần xác nhận nguồn nhật ký chung, gồm quyền xem chi tiết. |
| Thực nghiệm AI | Tìm tên dự án hoặc mã thực nghiệm. | **P1** chốt nguồn danh sách thực nghiệm và lọc theo mã, phiên bản mô hình, ngày, trạng thái. Chưa xác định danh sách chạy thử và đánh giá là một nguồn. |
| Lưu trữ hồ sơ | Tìm tên, mã, trạng thái. | **P1** loại hồ sơ, tình trạng, ngày đóng. Chưa thể dùng danh sách đánh giá lưu trữ thay cho danh mục hồ sơ PM khi chưa khớp đối tượng và quyền. |
| Thông báo và Tìm nhanh | Tìm theo nội dung, mã hoặc dự án. Ctrl+K tìm chức năng và hồ sơ mẫu. | **P1** GET `/notifications` trong mã nhận cursor và limit. Xác nhận lọc chưa đọc, dự án, nhóm sự kiện, khoảng ngày. Tìm toàn bộ hồ sơ cần nguồn tìm theo quyền. Khi chưa có chỉ tìm trong dữ liệu đã tải và nêu phạm vi. |

## Quy tắc FE và tiêu chí QA

1. Dự án chọn một lần ở đầu trang. Chỉ hiện lọc tuyến khi có ý nghĩa. Khi đổi dự án, bỏ lựa chọn tuyến hoặc người ngoài phạm vi. Tách bộ lọc danh sách khỏi thao tác chuyển dự án.
2. STT do FE hiển thị theo thứ tự sau lọc và sắp xếp. Bắt đầu từ 01 cho mỗi danh sách độc lập. Khi nối thêm trang, tiếp tục từ số bản ghi duy nhất đã hiển thị. Đổi điều kiện thì đặt lại cursor và STT. Không dùng STT làm ID, ghép ảnh, mở hồ sơ hoặc gửi lên BE. Điểm bản đồ giữ số trùng ghim. Ô ngày, chặng A1, số đoạn, mốc video và điều khiển điều hướng không cần đánh số lần hai.
3. Với dữ liệu phân trang, BE áp dụng quyền và bộ lọc trước khi cắt trang. Dùng khóa sắp xếp ổn định có ID phân giải khi trùng. Cursor được gửi nguyên văn, đúng phạm vi và điều kiện ban đầu. Bỏ phản hồi cũ khi PM đổi bộ lọc nhanh. Không dùng bộ lọc cục bộ để kết luận toàn hệ thống không có kết quả.
4. Thống nhất trường tìm kiếm, hỗ trợ có dấu và không dấu, ngày địa phương Việt Nam, khoảng từ đầu ngày đến trước đầu ngày kế tiếp. Tách chưa nộp quá hạn và đã nộp trễ. Đếm theo đối tượng duy nhất. Chỉ ghi tổng khi BE trả tổng theo quyền và điều kiện. Nếu chưa có, ghi số đã tải và cho tải thêm.
5. QA thử hai trang có cùng hạn và bản ghi khớp chỉ nằm trang hai. Lọc kết hợp, xóa lọc, đổi dự án khi đang tải, mở chi tiết rồi quay lại, kiểm STT liên tục và ID đúng. Kiểm danh sách gốc trống, không khớp, 403, lỗi mạng và phiên hết hạn riêng. Dùng PM chỉ được xem một phần dự án để kiểm cả dữ liệu lẫn tổng.
6. Trước khi viết adapter, yêu cầu BE đánh dấu từng dòng P0 là dùng lại, mở rộng hoặc chưa hỗ trợ, ghi operationId và ví dụ truy vấn, phản hồi, phân trang, lỗi quyền. FE cập nhật tài liệu này theo bản server đã kiểm. Giữ fixture tách khỏi luồng API thật.
