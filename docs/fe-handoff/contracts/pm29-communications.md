# PM29 · Thông báo, chuyến bay và lịch sử dự án

CURRENT_VERIFIED trên mã cục bộ nhánh anh, nền 1da39eb9. Chưa xác minh triển khai. OpenAPI 3.0.3 bổ sung giữ operationId của hai route có tên trong controller. Các ví dụ dưới đây rút gọn phản hồi và dùng dữ liệu minh họa. A là `/api/v1`, P là `/api/v1/projects/{projectId}`.

## C06 · Sắp xếp

- SUP gọi `GET A/drones?search=042&sort=modelAsc&limit=2`. Ví dụ `{"items":[{"serialNo":"QA-042","model":"QA"}],"nextCursor":null}`. Tìm chuỗi con trong số sê-ri, không phân biệt hoa thường. Chọn serialNoAsc, serialNoDesc, modelAsc hoặc modelDesc. Mặc định theo UUID.
- PM có quyền dự án hoặc SUP gọi `GET P/reports/items?metric=verifiedSourceBytes&sort=newest&pageSize=2`. Ví dụ `{"items":[{"metric":"verifiedSourceBytes","sourceTime":"2026-12-16T08:00:00Z"}],"nextCursor":null}`. Chọn oldest, newest, codeAsc hoặc codeDesc. Mặc định UUID. Khi sắp xếp, sourceTime lấy theo thời điểm nhận Report, tạo Case, ghi nhận Defect, yêu cầu khảo sát, tải file hoặc chọn baseline. displayCode lấy theo mã Report, Case, Defect khi có. Nguồn thiếu trường sắp xếp dùng UUID để phân thứ tự.
- Lọc và sắp xếp trước phân trang. Giá trị null xếp cuối. Cùng khóa chính thì xét UUID. Truyền nguyên nextCursor vào cursor, bỏ cursor khi đổi bộ lọc hoặc thứ tự. Báo cáo dùng pageSize 1–200, các danh sách khác dùng limit 1–100. Đọc lại từ đầu nếu dữ liệu thay đổi.

## C08 · Nhật ký Project

PM có quyền dự án hoặc SUP gọi `GET P/reports/timeline?aggregateType=Project&aggregateId={projectId}&action=CREW.DecideNormalPackage&sort=newest&pageSize=2`. action khớp chính xác, phân biệt hoa thường. Ví dụ `{"items":[{"action":"CREW.DecideNormalPackage","previousState":"SUBMITTED","nextState":"RETURNED"}]}`. Giữ cảnh báo PARTIAL.

- Nhóm khảo sát gồm tạo, nhận, hủy, từ chối, giao lại, yêu cầu bổ sung, nộp bộ dữ liệu, đánh giá và chọn baseline. FIELD.* ghi lịch sử nhiệm vụ hiện trường. REPAIR.* và audit sửa chữa gồm đề xuất, duyệt, giao, làm lại, thực hiện, bổ sung, đánh giá và nghiệm thu. AI gồm tạo/chạy lại job, mock và kết quả cuối mỗi lần thử.
- Case gồm case_routed, case_routing_decided, case_triage, case_link, case_split, case_conclude, case_publish. REPORT.PUBLISHED có một eventId ổn định cho mỗi cặp công bố và Report còn liên kết. source.id là UUID Report, source.version tham chiếu lần công bố.
- CREW.* dựa trên biên nhận lệnh còn lưu trong dự án, thời gian tạo biên nhận. Các action gồm Assign, Reassign, ResultBatch, SubmitNormal, Review, SubmitNormalPackage, DecideNormalPackage, DispatchNormalPackage, ReviewNormalAttempt, ConfirmNormalPackage, WithdrawNormalPackage. ResultBatch tham chiếu nhiệm vụ. ReviewNormalAttempt tham chiếu lần thực hiện với nextState ACCEPTED, REWORK hoặc VERIFY_AGAIN khi có. Không trả khóa, lý do riêng tư hoặc nội dung biên nhận.
- actorDisplay dùng tên tài khoản hiện còn hoạt động. Thiếu người thực hiện thì xem actorKind và actorUnavailableReason. Không suy trạng thái trước/sau hoặc mã hiển thị khi nguồn thiếu. Chưa bao phủ lịch sử ứng viên Case, toàn bộ trạng thái AI trung gian hoặc lệnh thiếu biên nhận.

## C09 · Thông báo

PM/SUP gọi `GET A/notifications/operations?projectId={projectId}&read=false&sort=oldest&limit=2` (ListOperationsNotifications). Ví dụ `{"asOf":"2026-12-16T08:00:00Z","unreadCount":3}`. Tổng theo quyền người nhận, dự án, thời gian và tìm kiếm trước lọc read và phân trang. Mặc định newest. Chưa có chỉ số cần xử lý.

`POST A/notifications/read-batch` cần Idempotency-Key và X-CSRF-TOKEN khi dùng cookie. Ví dụ `{"projectId":"11111111-1111-4111-8111-111111111111","through":"2026-12-16T08:00:00Z","limit":100}` trả `{"updated":3,"hasMore":false,"through":"2026-12-16T08:00:00Z","snapshotVersion":"AAAAAAAAAAM="}`. Dùng asOf làm through. Khi hasMore, giữ dự án, through, snapshotVersion và đổi khóa cho lô mới. Thử lại cùng lô giữ nguyên khóa và body. Bỏ projectId tác động toàn hộp thư đủ quyền. Lệnh không lọc theo search hay from.

## C10 · Chuyến bay PM

`GET P/operations/drone-missions?needsSupplement=true&aiState=WAITING_FOR_CLIPS&sort=dueAtAsc&limit=2` (searchProjectDroneMissions). Ví dụ `{"items":[{"missionCode":"QW234","needsSupplement":true,"aiState":"WAITING_FOR_CLIPS","supplementLegs":[{"legId":"11111111-1111-4111-8111-111111111111","state":"GPS_GAP"}]}]}`. Chọn codeAsc, codeDesc, dueAtAsc, dueAtDesc. Mặc định ưu tiên nhiệm vụ cần bổ sung. W33 phải được đọc lại trước thao tác, nhất là khi clip bị thay.

aiState gồm NOT_CONNECTED, WAITING_FOR_CLIPS, PROCESSING, RETRYING, FAILED, COMPLETED theo clip hiện hành đã PASS và nguồn AI. supplementLegs lấy yêu cầu còn mở hoặc clip hiện hành GPS_GAP, SUPPLEMENT_REQUIRED của nhiệm vụ ACCEPTED. Không cấp quyền AI cho SUP, ảnh đại diện, phát clip lịch sử hoặc giao thiết bị cho PM.

## Kiểm tra cục bộ

21/21 ca HTTP với SQL Server qua các bộ lọc H6NotificationOperationsHttpTests, RegistryPaginationAndBearer, MissionPositionsRequire, Anh02ReportingHttpTests và ExactCaseCommandWireReplayConflictAndStaleVersion. Đã kiểm tra công bố Report, giới hạn dự án khi đọc hàng loạt, thứ tự và cursor. Chưa thử mọi action CREW hoặc AI thật.
