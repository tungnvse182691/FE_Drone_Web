# 03 · Sơ đồ màn hình đề xuất · 54bf8afa

Mã sau mũi tên là khóa chính xác của [02](02_API_SPEC_SUPERVISOR_PM.md) và [operations.json](operations.json). Mỗi lệnh nghiệp vụ có một đích. Tải lại sau lệnh là bước đồng bộ riêng. Mở/đóng panel, Back, chọn hàng, phóng bản đồ và xác nhận lần cuối là thao tác giao diện. Không tạo endpoint cho thao tác cục bộ. Không có trong bảng thì mặc định ẩn.

```text
Đăng nhập → Phiên → chọn đúng không gian theo role
SUP
 ├ Tổng quan → Lịch và ưu tiên
 ├ Phản ánh → Điều phối → Chi tiết Report ngay trên bản đồ
 ├ Dự án → PM chính · Hình học · Tuyến
 ├ Giám sát → Nhiệm vụ · Kho lỗi · Kết quả
 ├ Sửa chữa → Chờ duyệt · Chờ nghiệm thu
 └ Quản trị và tra cứu → Tài khoản · Drone · Báo cáo
PM
 ├ Tổng quan → Lịch và ưu tiên
 ├ Dự án và tuyến → Nhân sự · Hình học · Tuyến · Chính sách
 ├ Điều phối → Crew · Chuyến bay · Đồng bộ
 ├ Hư hỏng → Xác minh · AI · Kho lỗi · Kết quả
 ├ Sửa chữa → Kế hoạch · Thực hiện
 └ Báo cáo và hồ sơ
```

## Màn chuẩn S1 · Điều phối phản ánh SUP
1. Hàng chờ liên dự án. Không bắt chọn dự án trước. Mở searchRoutingInbox, mặc định theo BE. Ô “Mã hồ sơ hoặc phản ánh” truyền search khi có nội dung. Sort có queuedAtAsc/Desc, caseCodeAsc/Desc, reportCodeAsc/Desc, reportCountAsc/Desc. Dùng limit và cursor. Không gọi song song W36 cho cùng danh sách.
2. Dòng dùng caseId + reportId. Hiển thị reportCode, caseCode, queuedAt và reportCount nếu có. Không dùng reportCount làm số lỗi. Khi chọn dòng, xóa lựa chọn ứng viên cũ, gọi W07 với reportId. Chỉ áp dụng phản hồi còn đúng hàng. Không gọi W07 cho cả trang.
3. Bản đồ dùng point.longitude, point.latitude. Đọc CompanyMap theo bbox với includeHistorical=true khi cần tra phiên bản. Nối projectId + roadSectionId + routeVersionId. W07.routeId không phải routeId W39. Chọn ứng viên có eligible=true. Không tự tính khoảng cách 60 m để thay quyết định BE. Không có GPS thì khóa giao.
4. Ảnh theo photoFileId và đúng Report, W41 → Photo bằng contentUrl có proof, thêm &thumbnail=true. Nếu 503 thumbnail_unavailable cho phép mở bản gốc khi còn quyền. Sau giao thì xóa ảnh và cache liên quan. Không dùng URL cũ khi đổi người.
5. Một CTA “Chuyển dự án” → W08 với reportId, projectId, routeId, evaluationVersion cùng lần đọc W07, If-Match và Idempotency-Key. Không tự chọn kể cả chỉ có một ứng viên. “Yêu cầu bổ sung” → W09 theo schema với lý do và lời nhắn. Hai lệnh loại trừ nhau khi đang gửi. Không có nút bác, xóa hoặc chuyển hàng loạt trên màn này.
6. Sau thành công đọc lại hàng chờ, giữ tìm kiếm và vị trí danh sách. Khi 409/412, tải lại W07, bỏ chọn tuyến, giữ lời nhắn, yêu cầu xác nhận mới. 403/404 bỏ ảnh và đọc lại quyền. Khi lỗi bản đồ vẫn đọc được hàng chờ và lý do. Không tự chuyển hồ sơ.

## Danh sách nối màn
|Màn và mục đích|Đọc khi mở hoặc theo ngữ cảnh|Nút nghiệp vụ → khóa API|Không mở|
|---|---|---|---|
|Phiên Web|AuthSession, AuthCsrf|Đăng nhập → AuthLogin, gia hạn → AuthRenew, đăng xuất → AuthLogout|Chọn vai trò giả|
|Tổng quan cả hai|ReadProjects, GetPortfolioOperationsSummary, ListPortfolioOperationsPriorities, ListPortfolioOperationsSchedule|Đổi phạm vi → GetPortfolioOperationsSummary, xem lịch dự án → ListProjectOperationsSchedule, việc ưu tiên → ListProjectOperationsPriorities|Cộng trang, lịch thiếu from/to|
|Thông báo|ListOperationsNotifications|Đã đọc → ReadNotice, đọc nhóm → NoticeBatch|Thông báo của người khác|
|SUP dự án|ReadProjects, Work, ProjectPM|Tạo → NewProject, cập nhật → EditProject, giao PM → GivePM|Xóa dự án|
|PM nhân sự|ListOperationsProjectMembers, Contacts|Tìm người → ListEligibleProjectMembers, thêm → AddMember|Dùng W40 thay danh bạ, SUP thêm người|
|PM hình học|CrsList, Systems, GeoDraft, CheckDraft|Tạo hệ tọa độ → CrsNew, hệ tuyến → SystemNew, lập nháp → GeoNew, lưu → GeoSave, xem trước → GeoPreview, trình → GeoSubmit|Tự xác nhận|
|SUP duyệt hình học|GeoQueue, GeoDraft, GeoPreview|Trả → GeoReject, xác nhận → GeoApprove|Sửa thay PM|
|PM phân đoạn|Geo, Segments, SetDetail|Xem trước → SetPreview, tạo → SetCreate, lưu → SetSave, công bố → PublishSet|Đổi version ngầm|
|Tuyến|SearchOperationsRoutes, RouteList, W39, GeoPackage|PM chọn đoạn → RouteSources, tạo → RouteCreate, lưu thay đổi → RouteReplace|Tự suy routeId từ work-package|
|PM chính sách|W01, W02, W04, W06|Lưu nháp → W03, phát hành → W05|Chỉnh danh mục, ghi đè phiên bản cũ|
|SUP điều phối|searchRoutingInbox, W07, CompanyMap, W41, Photo|Chuyển → W08, bổ sung → W09|Tự gán ứng viên|
|PM xác minh|searchProjectVerificationInbox, W10, Reports, ReportEvidence|Gắn hoặc tạo theo nguồn hợp lệ → W15, chốt Case → W11|Chốt riêng từng Report, dùng W41 sau giao|
|Tra cứu Case|Cases, Reports, W46 trong phạm vi PM|Xem xác minh PM → W10|Công bố lại W45 sau nghiệm thu|
|Kho lỗi và bản đồ|SearchOperationsDefects, W14, W16, Pins, Lines|Đọc nguồn hiện trường → W35, PM liên kết tái phát → W44|Lấy số lượng từ viewport, gắn nguồn vào lỗi đã nghiệm thu|
|Điều phối Crew|SearchOperationsTasks, W17, W18, W40 chỉ PM|PM tạo nháp → W19, giao → W20, đổi → W21, đổi hạn → W42|Tự bỏ dòng lỗi trước khi giao|
|Kết quả và sự cố|SearchOperationsResults, W22, W18, M06, CrewTaskEvidenceContent theo quyền|PM xét → W23, xác minh sự cố → W18IncidentRequestVerification, kết luận → W18IncidentConclude|Duyệt sự cố không có action|
|PM chuyến bay|searchProjectDroneMissions, W38, W39, W40, W33|Giao → W32, xác nhận dải → confirmDroneStrips, yêu cầu bổ sung → W34, xem video → Video, đọc nội dung → VideoRange|Giao không hạn, tải MP4 gốc tự động|
|PM AI|searchProjectAiCandidates, W12, W33|Quyết định → W13|Coi clip mới nhất là nguồn|
|Gói sửa|SearchOperationsPackages, W24, W26|PM trình → W25, rút → W43, SUP quyết định → W27, PM giao → W28|Rút gói đã giao|
|Thực hiện và nghiệm thu|W26, W29 nếu có NORMAL|PM xét từng lần → W30, SUP xác nhận → W31|Gọi W29 bắt buộc với gói chỉ Fast Track|
|SUP nhân sự và drone|ReadUsers, DroneList, DroneInfo|Đăng ký drone → DroneAdd, sửa → DroneEdit|Tự thêm quyền tài khoản|
|Báo cáo và lịch sử|ReadProjectsReportsItems, ReadProjectsReportsTimeline, Exports, Validation theo quyền|Mở đợt AI → ReadProjectsAiMockRuns, xem lưu trữ → ReadProjectsRetentionEvaluations|Tự tạo nút xuất ở mọi bảng|
|Đồng bộ, khảo sát cũ|ReadProjectsOfflinePackages, ReadProjectsSurveyPlans, ReadProjectsSurveyTasks|Xem nhiệm vụ Crew → W18|Suy dữ liệu chưa đồng bộ, dùng khảo sát cũ thay B6|

## Điều kiện theo luồng
- W19 tạo một nháp cho nhiều lỗi một tuyến. W18 so danh tính từng điểm, không chỉ đếm, đối chiếu trạng thái DRAFT, quyền ASSIGN, loại, tuyến, hạn, danh sách lỗi. W20 dùng revision và ETag vừa đọc. Lỗi giao giữ lựa chọn. Thiếu chính sách dẫn tới W02.
- W32 lấy W39 và W40, nhập dueAt. 4 km hai khoảng, 0–3 km trái/phải, 3–4 km giữa tạo ba legId. Không thêm màn cấu hình GPS. Đọc [hướng dẫn tuyến](contracts/2026-12-16-route-setup-R4-B6.md) và [thời gian](contracts/2026-12-17-b61-B6.1.md).
- SUP phân biệt queue pendingApproval, newPlans, resubmittedPlans, pendingAcceptance. W31 dùng phiên bản gói mới nhất, đúng round nếu có NORMAL. Nếu W26 và W29 lệch, tải lại. Chỉ hiển thị xong sau GET xác nhận.
- Dữ liệu có điều kiện hoặc route tham khảo trong phụ lục không tự động trở thành nút. Những thao tác chưa có mẫu, quyền hoặc mô tả lỗi rõ phải kiểm chứng trước khi mở. Không biến cây điều hướng thành danh sách tất cả endpoint.

## Kiểm trước khi viết component
Chạy node docs/fe-handoff/check-s1.mjs. [S1.controls.json](S1.controls.json) giới hạn bảy thao tác dữ liệu cho vùng S1. Phiên và shell kiểm riêng. Kiểm này chỉ bắt lỗi trong khai báo. Khi test Playwright phải đối chiếu cả DOM và request thật, kể cả nút do agent thêm ngoài khai báo. W37 là danh sách nền khi không cần tìm nâng cao. ListProjectMembers là danh sách thành viên cơ bản. Không gọi cả hai phiên bản danh sách cho cùng màn.
