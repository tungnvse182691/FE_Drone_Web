# Bản đồ chuyển giao diện PM và SUP

## Wave 6–10 · CÒN ĐIỂM TREO · đã mở 24/24 màn trên Preview

Đã duyệt Wave 1–5. Đã tích hợp phạm vi 50/50 màn. Bảng audit gốc bên dưới là mốc trước chuyển đổi. 24 trang sau đã được tích hợp, không suy ra 50/50 đạt nghiệm thu.

|Lane|Màn hình|Route|HTML 1-1|Playwright|Phạm vi kiểm chứng và hợp đồng|
|---|---|---|---|---|---|
|A|PM Gói sửa chữa|/pm/proposals|Danh sách và lập kế hoạch|Đã kiểm tra khóa CKVG4 trên Preview, chưa có gói thành công|[W25 bị chặn do CKVG4 thiếu điểm](BE_W13_W25_CKVG4.md)|
|A|SUP Duyệt kế hoạch|/sup/proposals|Hàng chờ|Rỗng|Chưa có kế hoạch để thử W27|
|A|PM Nghiệm thu sửa chữa|/pm/acceptance|Bộ lọc|Rỗng|Chưa có lần nộp Crew để thử W30|
|A|SUP Nghiệm thu|/sup/acceptance|Hàng chờ|Rỗng|Chưa có bằng chứng W35 và hồ sơ đủ điều kiện W31|
|A|SUP Lịch sử sửa chữa|/sup/closed|Bộ lọc|Rỗng|Chưa có gói CLOSED|
|B|PM Công bố tiến độ|/pm/publication|Tìm kiếm và phân trang|Rỗng|Chưa tạo phản ánh người dân trên dự án QA|
|B|PM Báo cáo chỉ số|/pm/reports|Khác nhóm chỉ số|Đạt, không còn UUID|Dùng summary, giữ PARTIAL/UNAVAILABLE|
|B|SUP Báo cáo chỉ số|/sup/reports|Khác số thẻ|Đạt, không còn UUID|Dùng summary và items theo dự án|
|B|SUP Xuất hồ sơ|/sup/exports|Giới hạn theo quyền|SUP không gọi exports, PM 200|Tài khoản SUP toàn cục không có tư cách thành viên dự án|
|B|PM Thực nghiệm AI|/pm/research-validation|Có khối mẫu và nhãn|Thiếu bộ khảo sát|Ứng viên W12 không thay thế tập thực nghiệm|
|B|SUP Kiểm định|/sup/research-validation|Có phiên và đối chiếu|Thiếu phiên|Cần phiên kiểm định để xem chi tiết|
|B|PM Nhật ký hoạt động|/pm/audit-trail|Timeline chia ngày|Đã mở và lọc|Đọc timeline của dự án|
|B|SUP Nhật ký hoạt động|/sup/audit-trail|Khác thanh lọc|Đã mở|Đọc timeline của dự án|
|C|PM Lưu trữ hồ sơ|/pm/retention|Thẻ dự án|Chưa có đợt đánh giá|Không thay đổi chính sách lưu trữ|
|C|SUP Lưu trữ hồ sơ|/sup/system-control?tab=retention-legal-hold|Khác bố cục tệp và lệnh giữ|Đã mở|Không thay đổi trạng thái giữ hồ sơ|
|C|SUP Tài khoản|/sup/personnel|Bảng và modal|Lọc, xóa lọc, hai modal đạt|Không thay đổi tài khoản|
|C|SUP Thiết bị Drone|/sup/drones|Bảng thiết bị|Hai dòng, modal và Esc|Không thay đổi thiết bị|
|C|SUP Danh mục lỗi|/sup/system-control?tab=defect-catalog|Tên loại theo BE|GET 200, sáu loại|Chỉ GET, POST và PUT bị chặn 403 theo mã BE|
|C|PM Hồ sơ cá nhân|/pm/profile|Thẻ hồ sơ|Đã mở|Không đổi mật khẩu hoặc cập nhật tài khoản|
|C|SUP Hồ sơ cá nhân|/sup/profile|Khác form mẫu SUP|Đã mở|Không đổi mật khẩu hoặc cập nhật tài khoản|
|D|PM Tổng quan|/pm/dashboard|Khác phạm vi portfolio|Một lỗi xác nhận|Chỉ dùng chỉ số từ API|
|D|SUP Tổng quan|/sup/dashboard|Bốn KPI và bản đồ|Đã mở|Chỉ dùng chỉ số từ API|
|D|PM Thông báo|/pm/notifications|Chỉ đối chiếu hộp thư|GET 200, 0 chưa đọc|Không đánh dấu đã đọc trong QA|
|D|SUP Thông báo|/sup/notifications|Chỉ đối chiếu hộp thư|GET 200, 0 chưa đọc|Không đánh dấu đã đọc trong QA|

### Kiểm định độc lập ở 1280×720

- Đợt đầu kiểm tra 23/24 màn Wave 6–10 và 7 màn hồi quy. S1 không tính thay cho Xuất hồ sơ. Không thấy tràn ngang toàn trang. Chặn chéo trên UI đạt 6/6 lượt, chưa kiểm tra riêng phản hồi 403 của API.
- PDF mở trang 1/1. Y63KM phát và tua sau giây 100, nhận ba phản hồi 206. MapLibre mở rộng 582×346 → 1254×694, Esc khôi phục, canvas thay đổi theo viewport. Chưa xác nhận kéo mép, đo khoảng cách hai nét hay chuyển bề rộng trên tuyến thực tế chỉ rộng 3 m.
- Bản 056fd94 gặp React #185 tại Tài khoản SUP, UUID trong báo cáo và lỗi 400 khi nhập mã S1 sai. Bản 5a772d7 ổn định bộ chọn phiên, tra tên phân đoạn và kiểm tra mã theo NormalizeIdSearch. Không suy từ kiểm tra giao diện sang xác nhận thao tác ghi.
- Hộp thư có phần phụ ngoài dự án bị chặn trong QA. Không gửi lệnh đọc tất cả. Thiếu dữ liệu để kiểm chứng toàn bộ W26–W31, W35, W07–W09 và các chỉ số nhiều trang.

- Kiểm lại trên 5a772d7 đạt Tài khoản (cả hai phạm vi), báo cáo PM/SUP và S1. Mã sai bị chặn trước khi gọi API, ZZZZZ trả 200. Màn thứ 24 là /sup/exports. Khoảng thời gian đảo ngược được chặn nhưng GET lịch sử trả 403 access_forbidden.
- BE 54bf8afa, ExportService.AuthorizeAsync và ExportRepository.SourceAuthority yêu cầu tư cách thành viên hiện hành cho hồ sơ chung. StaffReadRepository.MembersAsync với includeHistory=false kiểm tra ngày Việt Nam, trạng thái và vai trò. FE đọc đủ các trang thành viên trước khi mở chức năng. Xuất theo hạng mục ở chi tiết nghiệm thu có phạm vi quyền riêng (ExportRepository.ResourceAuthority).

- Bản Preview cuối 87ecd27 trả HTTP 200, không bị SSO chặn. SUP không có nút tạo, kiểm tra lại quyền chỉ gọi members (200). PM đọc lịch sử trống (200), mở và đóng form bằng X và Esc. Không gửi tạo, chưa kiểm tệp tải xuống. Không có lỗi console, mạng hoặc tràn ngang trong lượt này. Hai P1 và hai P2 đã qua kiểm lại. Không chạy lại toàn bộ 24 màn trên cùng bản cuối.
- Đối chiếu sau QA vẫn thấy 8 dự án [TEST-TAY] ở mỗi vai trò, SHA-256 danh sách trùng mốc trước nạp ở Lane DATA. Không xác nhận toàn bộ dữ liệu con. Phiên mới trước đăng nhập có 401 session/renew và console tương ứng, sau đó login và session đều 200.
- Trong ZIP, ảnh và báo cáo gốc mô tả lần đầu. Ưu tiên recheck/recheck.md và recheck/export-final.md cùng ảnh tương ứng khi đọc kết luận. Chưa chứng nhận khớp 1-1 tất cả nội dung.

### Tích hợp và kiểm tra

- Preview [bản tích hợp 056fd94](https://roadguard-fe11-review-hoang-anh21.vercel.app) trả HTTP 200 tại / và /pm/dashboard khi chưa đăng nhập. Hai phiên SUP và PM đăng nhập thành công. Chưa xác nhận độc lập mã commit của BE đang chạy.

- Merge A a62fd81, B 9a10f22, C 47b54e9, D daa2370. Lane C từng sửa App.tsx trong a277a68, đã hoàn nguyên ở bcf9adb trước merge. Diff cuối giữa các lane không trùng và không vượt phạm vi. Luồng chính nối /sup/personnel, giữ /sup/team và nhân sự PM.
- TypeScript và build đạt, 601/601 node:test đạt, Vitest chạy qua một bộ chuyển tiếp tạm vì repo không có Vitest. S1 đạt 7 ánh xạ và 4 ca âm.
- Bỏ đếm phát hiện AI từ các trang, bỏ giây ở nhật ký và nghiệm thu, dọn nhánh LegacyProposalApprovalDetail, LegacyAcceptanceList. Crew, hồ sơ phản ánh và ngoại tuyến vẫn dùng các rule còn hiệu lực trong crewScreens.css, caseWorkspace.css, officeSupport.css. Đã loại rule hồ sơ và thông báo cũ, chuyển rule báo cáo đang dùng ra khỏi records.css.
- Ràng buộc W25 và dữ liệu thực tế xem [Lane DATA](lanes/LANE_DATA_REPORT.md). Không có quyền ghi danh mục lỗi theo controller 54bf8afa. Không tạo số tổng khi BE không cung cấp.

### Tệp đã loại bỏ

- `src/pages/(pm)/notifications/NotificationsFeed.tsx`
- `src/pages/(pm)/repair-proposals/CreateProposalModal.tsx`
- `src/pages/(pm)/repair-proposals/DefectRepairProfiles.tsx`
- `src/pages/(pm)/repair-proposals/NotificationSupervisorPanel.tsx`
- `src/pages/(pm)/repair-proposals/PlanningPanel.tsx`
- `src/pages/(pm)/repair-proposals/ProposalBOQCard.tsx`
- `src/pages/(pm)/repair-proposals/ProposalDetailModal.tsx`
- `src/pages/(pm)/repair-proposals/ProposalFilterBar.tsx`
- `src/pages/(pm)/repair-proposals/ProposalHeader.tsx`
- `src/pages/(pm)/repair-proposals/ProposalModals.tsx`
- `src/pages/(pm)/repair-proposals/ProposalPDFPreviewModal.tsx`
- `src/pages/(pm)/repair-proposals/ProposalStats.tsx`
- `src/pages/(pm)/repair-proposals/ProposalTable.tsx`
- `src/pages/(pm)/repair-proposals/ProposalTableRow.tsx`
- `src/pages/(pm)/repair-proposals/RepairSafetyPanel.tsx`
- `src/pages/(pm)/repair-proposals/SafetyResolutionPanel.tsx`
- `src/pages/(pm)/repair-proposals/SafetyResolveForm.tsx`
- `src/pages/(pm)/repair-proposals/SourceDefectPanel.tsx`
- `src/pages/(pm)/repair-proposals/useProposalChainage.ts`
- `src/pages/(pm)/repair-proposals/useRepairProposalsState.ts`
- `src/pages/(sup)/evidence-closeout/AfterViewer.tsx`
- `src/pages/(sup)/evidence-closeout/ComparisonViewer.tsx`
- `src/pages/(sup)/proposal-approval/ApprovalDetailHeader.tsx`
- `src/pages/(sup)/proposal-approval/ApprovalItemsTable.tsx`
- `src/pages/(sup)/proposal-approval/ApprovalModals.tsx`
- `src/pages/(sup)/proposal-approval/ApprovalStatsBar.tsx`
- `src/pages/(sup)/proposal-approval/BatchApproveModal.tsx`
- `src/pages/(sup)/proposal-approval/DefectPhotoModal.tsx`
- `src/pages/(sup)/proposal-approval/ItemsFilterBar.tsx`
- `src/pages/(sup)/proposal-approval/ItemsTableRow.tsx`
- `src/pages/(sup)/proposal-approval/useProposalApprovalState.ts`
- `src/pages/(sup)/risk-analytics/RiskExportsTable.tsx`
- `src/pages/(sup)/risk-analytics/RiskMetricsGrid.tsx`
- `src/pages/(sup)/system-control/DefectCatalogTab.tsx`
- `src/pages/(sup)/system-control/DefectTypeAdminPanel.tsx`
- `src/pages/(sup)/system-control/LegalHoldCard.tsx`
- `src/pages/(sup)/system-control/RetentionLegalHoldTab.tsx`
- `src/pages/records.css`

## Wave 5 · Đã duyệt 8d7aad5

|Màn|Đường dẫn có projectId|Phạm vi|
|---|---|---|
|PM Chuyến bay|/pm/surveys?flightMode=b6|Danh sách, chặng cần xử lý, chi tiết, xác nhận dải, bổ sung W34 và tạo W32|
|PM Thẩm định AI|/pm/ai-inbox?tab=ai-candidates|Hàng chờ, bằng chứng gắn với ứng viên, bản đồ và kết luận W13|
|PM Đồng bộ ngoại tuyến|/pm/offline|Tra cứu gói theo dự án được giao|
|SUP Đồng bộ ngoại tuyến|/sup/offline|Tra cứu gói và thông tin theo quyền giám sát|

Bỏ LegacyCreateSurvey, LegacyDroneMissionAIReview và CSS không còn dùng. Giữ luồng tạo W32, khóa bản nháp và khóa gửi lại. Không tạo số liệu tổng hợp từ trang hiện tại, không suy ra nhiệm vụ chưa đồng bộ. Không có nút thu hồi hoặc giải quyết xung đột từ danh sách gói. SWG-104 mô tả thu hồi quyền nhưng luồng màn hình chưa chốt thao tác này. Không cấp quyền từ danh sách thiết bị chưa có hợp đồng. Liên kết bộ dữ liệu khảo sát cũ không được dùng như mã nhiệm vụ B6.

Dữ liệu QA đọc ngày 18/12/2026. Tám dự án PM ngoài TEST-TAY có bảy chuyến, gồm chuyến 8JUGG cần bổ sung ở QA12-02. Hàng chờ AI và danh sách gói ngoại tuyến trống ở cả tám dự án. Đã mở video thật 1.920 px của chuyến 8JUGG và hộp thoại W34, không gửi lệnh. W32 có năm thẻ và bản đồ tuyến RG-QA-AUTO-01. Chưa kiểm chứng khung nhận diện và thao tác W13 trên ứng viên thật, chi tiết gói có dữ liệu hay ghi thay đổi chuyến bay.

Điều chỉnh Wave 4. Thời hạn đội hiển thị đến phút theo giờ Việt Nam. PM xem chính sách hiện hành bên cạnh kết quả sửa nhanh. Phân biệt dự án trống với lọc không có kết quả. Lịch sử phản ánh có gợi ý tìm mã hồ sơ.

## Wave 4 · Đã duyệt `a2a1911`

|Màn|Đường dẫn có projectId|Phạm vi|
|---|---|---|
|PM Phân công đội|/pm/field-tasks|Danh sách, chi tiết, giao đội, đổi đội, gia hạn, sự cố theo quyền|
|SUP Nhiệm vụ đội|/sup/field-tasks|Tra cứu nhiệm vụ và lịch sử, không có lệnh PM|
|PM Kết quả hiện trường|/pm/fast-track?view=results|Kết quả đồng bộ, ảnh và số đo nếu có|
|PM Duyệt sửa nhanh|/pm/fast-track?view=fast|Danh sách sửa nhanh và quyết định theo trạng thái|
|SUP Kết quả sửa nhanh|/sup/fast-track|Kết quả đã chấp nhận, chỉ đọc|

Bỏ LegacyFieldTasks, LegacyFastTrackDispatch, LegacyAssignCrew, bảng đo cũ và các thành phần chỉ dùng trong nhánh cũ. Giao gói theo W28 yêu cầu rà soát phạm vi toàn gói. Không tự chọn tuyến hoặc chuyển lệnh ghi từ liên kết cũ.

QA đọc ngày 18/12/2026. Dự án QA-GPS-NOTE20-1217 có bốn nhiệm vụ. Tám dự án PM ngoài TEST-TAY chưa có kết quả đồng bộ khi kiểm tra. Chưa nghiệm thu ảnh trước và sau, quyết định hậu kiểm hay ghi thay đổi nhiệm vụ. Không tự tổng hợp KPI từ trang dữ liệu.

Điều chỉnh Wave 3. S1 chỉ trả items và nextCursor. Kho lỗi SUP sắp xếp theo mã, mức độ và lý trình khi có tuyến. PM có nhắc điểm thiếu và mở bản đồ trong phạm vi dự án nếu hồ sơ chưa có tuyến. Ảnh gốc SB3VK có kích thước 64 × 48 px, tâm ảnh tối.

## Wave 3 · Đã duyệt `8f5fc66`

|Màn|Đường dẫn|Phạm vi kiểm tra|
|---|---|---|
|SUP Điều phối|/sup/cases|Danh sách, chi tiết ba cột, sắp xếp, lý do và nháp bổ sung|
|SUP Lịch sử|/sup/history|SupervisorHistory, độc lập với trang công bố PM|
|PM Xác minh|/pm/ai-inbox?projectId=…|Danh sách và điểm cần xử lý theo dự án|
|PM Hồ sơ|/pm/ai-inbox?projectId=…&record=operations&caseId=…|Đối chiếu ảnh theo quyền, bản đồ và điều kiện kết luận|
|SUP Kho lỗi|/sup/defects?projectId=…|SupervisorDefects dùng chung thư viện ảnh với PM, tách khỏi OfficeMap|

Dữ liệu kiểm tra ngày 18/12/2026. Tám dự án ngoài TEST-TAY trong danh sách PM đều trả danh sách lỗi trống. KJSWU và 49Z3N của RG-QA-AUTO-01 thiếu kết quả tại điểm. Chưa kiểm chứng ảnh của lỗi đã xác nhận hay thao tác ghi kết luận. Tài khoản SUP và PM không cung cấp kết quả thay Crew. Danh bạ dự án của SUP trả displayName, không có fullName hoặc username riêng.

## Wave 2 · Đã duyệt `21d5936`

|Màn|Route|Thành phần mới hoặc đã viết lại|
|---|---|---|
|PM dự án|/pm/projects và /pm/projects/:id|ProjectList, ProjectGridView, ProjectOverview, thông tin dự án|
|SUP dự án|/sup/projects và /sup/projects/:id|Danh sách, bộ lọc, tạo, sửa, đóng vận hành và liên kết Giao PM|
|PM nhân sự|/pm/personnel và /pm/team|Danh bạ, liên hệ, thêm thành viên|
|SUP nhân sự|/sup/team|Thành viên dự án và PrimaryPmDialog|
|PM sửa nhanh|/pm/field-tasks?view=policy|policy/FastTrackPolicy.tsx, policy.css, bản nháp và phát hành|

Đã tách trang chính sách và fastTrackPolicyForm khỏi field-tasks. Không tạo nút gỡ thành viên đã lưu vì hợp đồng không có endpoint. Không tính tổng KPI từ trang dữ liệu. Danh bạ yêu cầu projectId nên khi chưa chọn dự án, PM chọn dự án trước khi tra cứu. Thẻ chính sách đọc trạng thái thực tế khi đi vào vùng nhìn. SUP quản trị tài khoản /sup/personnel vẫn thuộc Wave 9.

### Kiểm tra bổ sung Wave 1

- Bản đồ PM hiện nét đứt ở giữa hai mép, chọn bề rộng tại zoom 17,5. Khung 300 px để thẻ nằm trọn trong 720 px.
- Phân biệt đoạn bề rộng và phân đoạn vận hành. GET road-geometry-submission của RG-QA-R4-01 trả CONFIRMED. Khóa nhập đè bản gốc. Bản sửa đổi theo roadSectionId là luồng riêng (BE 54bf8afa, GeometryWorkflowPersistenceService.cs dòng 172–179, 221–223). Modal ghi rõ thứ tự GeoJSON và tọa độ nguồn. Thu gọn trạng thái rỗng SUP.
- Cả 16 dự án không có lỗi đã xác nhận. 5 điểm ngoài TEST-TAY đều missing_result, không có bằng chứng. Không thể tạo lỗi qua source-decisions nếu thiếu kết quả CONFIRMED và ảnh. Đã kiểm thử độc lập hai thông báo rỗng. Chưa xác minh ảnh chi tiết thật.
- Các thao tác ghi trên môi trường dùng chung chưa được chạy.

## Wave 1 · Đã duyệt tại 9eac69f

Build đạt, 573/573 test đạt. Kiểm tra chỉ đọc, không ghi dữ liệu. Chưa nghiệm thu thao tác ghi hoặc chi tiết lỗi khi danh sách rỗng. Các dòng ❌ dưới đây lưu hiện trạng trước khi chuyển.

|Màn|Ruột mới trong src/pages/(pm)|Trạng thái|
|---|---|---|
|PM alignment|AlignmentSegments, SegmentTools, BranchPreviewForm, alignmentEditor.css|Đã duyệt giao diện|
|SUP alignment|AlignmentApprovalList, SupPublishedRoutes, supGeometry.css, AlignmentSegments|Đã duyệt giao diện|
|PM map|RouteMapLayout, routeMap.css, ProjectMapPreviewCard|Đã duyệt giao diện|
|SUP map|RouteMapLayout, routeMap.css, OfficeMap|Đã duyệt giao diện|
|PM defects|PmDefects, pmDefectRecords, pmDefects.css|Chờ dữ liệu chi tiết|

Đã xóa AlignmentHeader, AlignmentSidebar, AlignmentModals, AlignmentAddBranchModal, AlignmentMapLegend và alignmentMapMarkers. Giữ riêng SUP Kho lỗi cho Wave 3.

## Kiểm kê gốc

FE 47b769b · feat/ui-v2-redesign · mốc so sánh 6be9a10 trước Espresso · BE 54bf8afa · 1280×720 sáng. Chỉ đọc mã, không chạy lại trình duyệt. Một dòng là một khóa router mẫu theo vai trò. Modal và route con nằm dưới màn chủ. Không tính alias thành màn mới.

PM dùng docs/design/pm-task-1/index.html, app.js:27–40 và các registerPM. SUP dùng SUP.html đính kèm, dòng 2582–2592 và SUP.register. Trong docs/design/pm-rebuild, sup-projects.html:1430 có router PM. Các bản sup-overview, sup-inbox, sup-acceptance, sup-control là lát cắt, không thay thế router SUP đầy đủ.

✅ ĐÃ PORT RUỘT 1-1 theo khung JSX chính, không chứng nhận giống từng pixel. ❌ CÒN RUỘT V1 CŨ gồm cả port một phần, còn cấu trúc trước Espresso hoặc nhánh cũ phải rà. Không đồng nghĩa toàn màn xấu hay phải xóa phần đã duyệt. ⚠️ CHƯA CÓ / LỆCH API BE dành cho khoảng trống hợp đồng riêng bên dưới. Chỉ số diff +/− là bằng chứng bổ trợ, không phải tiêu chí duy nhất. CSS dưới đây là import trực tiếp hoặc bắc cầu cần kiểm tra, không mặc định mọi selector đều V1. Nền chung src/index.css và src/components/arc/foundation.css.

## Kế hoạch 48 mục còn phải rà và chuyển

|Đợt|Phạm vi|Màn theo khóa mẫu|
|---|---|---|
|1|Hình học và bản đồ|P alignment · S alignment · P map · S map · P defects|
|2|Dự án, thành viên và chính sách|P projects · S projects · P personnel · S members · P policy|
|3|Phản ánh và điểm lỗi|S routing · S history · P queue · P case · S defects|
|4|Đội và kết quả|P crew · S tasks · P results · P fasttrack · S fast|
|5|Bay, AI và đồng bộ|P drone · P ai · P offline · S offline|
|6|Gói và nghiệm thu|P packages · S proposals · P acceptance · S acceptance · S closed|
|7|Công bố và báo cáo|P publication · P reports · S reports · S exports · P research|
|8|Kiểm định, nhật ký và lưu trữ|S research · P audit · S audit · P retention · S retention|
|9|Quản trị và hồ sơ|S personnel · S drones · S catalog · P profile · S profile|
|10|Tổng quan và thông báo|P overview · S overview · P notifications · S notifications|

## Đối chiếu từng trang

P = PM, S = SUP. Số sau App là dòng src/App.tsx. Mỗi trạng thái tính cho cả đường mở chi tiết. Dùng chung component thì sửa một lần và kiểm cả hai quyền.

|Đợt|Mẫu|Trang|Đường dẫn · App|Ruột mẫu|JSX thực tế|CSS liên quan|Nhãn|
|---|---|---|---|---|---|---|---|
|1|P alignment|Tim tuyến & phân đoạn|/pm/alignment · 127|geo-layout, nhập GeoJSON, trình và chia đoạn|src/pages/(pm)/AlignmentSegments.tsx · AlignmentHeader + AlignmentSidebar + AlignmentModals|RoadMap.css, geoWorkspace.css, routePages.css, mapInspector.css, officeProjects.css|❌|
|1|S alignment|Duyệt tim tuyến|/sup/alignment · 192|hồ sơ, đoạn tuyến, quyết định|src/pages/(pm)/AlignmentSegments.tsx · AlignmentApprovalList → AlignmentSegments, kiểm tra từng hồ sơ|RoadMap.css, geoWorkspace.css, routePages.css, mapInspector.css, officeProjects.css|❌|
|1|P map|Bản đồ tuyến|/pm/map · 126|geo-layout, geo-routes, chi tiết tuyến|src/pages/(pm)/OfficeMap.tsx · OfficeMap → ProjectMapPreviewCard|RoadMap.css, geoWorkspace.css, routePages.css, mapInspector.css, officeProjects.css|❌|
|1|S map|Bản đồ tuyến|/sup/map · 190|geo-layout, lọc tuyến và điểm|src/pages/(pm)/OfficeMap.tsx · OfficeMap chung PM, panel map-results|RoadMap.css, geoWorkspace.css, routePages.css, mapInspector.css, officeProjects.css|❌|
|1|P defects|Kho lỗi|/pm/defects · 135|geo-points, chi tiết điểm|src/pages/(pm)/OfficeMap.tsx · nhánh defects của OfficeMap, rg-geo-points|RoadMap.css, geoWorkspace.css, routePages.css, mapInspector.css, officeProjects.css|❌|
|2|P projects|Danh mục dự án|/pm/projects · 123|office-project-columns, chi tiết|src/pages/(pm)/ProjectList.tsx · ProjectListFilters + ProjectOverview|RoadMap.css, geoWorkspace.css, mapInspector.css, officeProjects.css|❌|
|2|S projects|Danh mục dự án|/sup/projects · 187|work-row, biên nhận, tạo/sửa|src/pages/(pm)/ProjectList.tsx · ProjectList chung và ProjectOverview|RoadMap.css, geoWorkspace.css, mapInspector.css, officeProjects.css|❌|
|2|P personnel|Nhân sự dự án|/pm/personnel · 171|office-staff-columns, liên hệ|src/pages/(sup)/PersonnelManagement.tsx · PmPersonnel trong PersonnelManagement|officeSupport.css, officeProjects.css|❌|
|2|S members|Nhân sự dự án|/sup/team · 232|office-layout, danh sách theo dự án|src/pages/(sup)/PersonnelManagement.tsx · SupervisorProjectTeam chung PersonnelManagement|officeSupport.css, officeProjects.css|❌|
|2|P policy|Chính sách sửa nhanh|/pm/field-tasks?view=policy · 142|policy-types, bản nháp và phát hành|src/pages/(pm)/FieldTasks.tsx · CrewFastTrackPolicy trong FieldTasks|crewScreens.css|❌|
|3|S routing|Điều phối S1|/sup/cases/:caseId? · 181|cases-filters, cases-photo, cases-footer|src/features/dispatch/DispatchGuard.tsx · DispatchGuard → DispatchPage + DispatchDetail, giữ 3 cột|RoadMap.css, DispatchDetail.css, dispatch.css|❌|
|3|S history|Lịch sử phản ánh|/sup/history · 198|đối chiếu ảnh, yêu cầu, tiến độ|src/pages/(pm)/PublicationProgress.tsx · PublicationProgress dùng chung PM|caseWorkspace.css, records.css|❌|
|3|P queue|Xác minh phản ánh|/pm/ai-inbox · 134|inbox-row, inbox-meter|src/pages/(pm)/AIReviewInbox.tsx · InboxEntry, case-workspace|RoadMap.css, caseWorkspace.css, geoWorkspace.css, flightWorkspace.css|❌|
|3|P case|Chi tiết hồ sơ|/pm/ai-inbox?caseId=… · 134|inbox-point, nguồn và kết luận|src/pages/(pm)/AIReviewInbox.tsx · AIReviewInbox theo query, kiểm cả DefectDetailVerify|RoadMap.css, caseWorkspace.css, geoWorkspace.css, flightWorkspace.css|❌|
|3|S defects|Kho lỗi|/sup/defects · 191|sup-field-facts, chi tiết và lọc|src/pages/(pm)/OfficeMap.tsx · OfficeMap dùng chung chế độ defects|RoadMap.css, geoWorkspace.css, routePages.css, mapInspector.css, officeProjects.css|❌|
|4|P crew|Phân công đội|/pm/field-tasks · 142|crew-table, giao và đổi đội|src/pages/(pm)/FieldTasks.tsx · CrewFieldTasks và nhánh LegacyFieldTasks|crewScreens.css|❌|
|4|S tasks|Nhiệm vụ đội|/sup/field-tasks · 201|sup-field-filter-grid, xem nhiệm vụ|src/pages/(pm)/FieldTasks.tsx · SupervisorFieldTasks trong FieldTasks|crewScreens.css|❌|
|4|P results|Kết quả hiện trường|/pm/fast-track?view=results · 146|crew-proof, khối lượng|src/pages/(pm)/FastTrackDispatch.tsx · CrewResults và LegacyFastTrackDispatch|crewScreens.css|❌|
|4|P fasttrack|Duyệt sửa nhanh|/pm/fast-track?resultId=…&taskId=… · 146|crew-proof-group, quyết định|src/pages/(pm)/FastTrackDispatch.tsx · CrewListPosition theo resultId và taskId|crewScreens.css|❌|
|4|S fast|Kết quả sửa nhanh|/sup/fast-track · 199|ảnh trước/sau và chính sách|src/pages/(pm)/FastTrackDispatch.tsx · FastTrackDispatch dùng chung theo role|crewScreens.css|❌|
|5|P drone|Chuyến bay|/pm/surveys?flightMode=b6 · 128|flight-rows, tạo, chi tiết, bổ sung|src/pages/(pm)/SurveyRequests.tsx · FlightRequests + CreateFlightMission + DroneMissionAIReview, giữ thẻ W32|flightWorkspace.css|❌|
|5|P ai|Thẩm định AI|/pm/ai-inbox?tab=ai-candidates · 134|hàng chờ, so sánh, quyết định|src/pages/(pm)/AIReviewInbox.tsx · AIReviewInbox → FlightCandidateWorkspace|RoadMap.css, caseWorkspace.css, geoWorkspace.css, flightWorkspace.css|❌|
|5|P offline|Đồng bộ ngoại tuyến|/pm/offline · 143|office-layout, gói và chi tiết|src/pages/(pm)/OfflineCoordination.tsx · OfflineCoordination + OfflineDetail|officeSupport.css|❌|
|5|S offline|Đồng bộ ngoại tuyến|/sup/offline · 202|xung đột và bàn giao|src/pages/(pm)/OfflineCoordination.tsx · OfflineCoordination chung PM|officeSupport.css|❌|
|6|P packages|Gói sửa chữa|/pm/proposals · 148|repair-table, rút và giao|src/pages/(pm)/RepairProposals.tsx · RepairProposals + ProposalApprovalDetail + AssignCrew|crewScreens.css, repairPackageLayout.css, supervisorPlanList.css|❌|
|6|S proposals|Duyệt kế hoạch|/sup/proposals · 205|repairs-choice, lịch sử, quyết định|src/pages/(pm)/RepairProposals.tsx · RepairProposals + SupervisorPackageDetail|crewScreens.css, repairPackageLayout.css, supervisorPlanList.css|❌|
|6|P acceptance|Nghiệm thu sửa chữa|/pm/acceptance · 158|repair-history-entry, đánh giá|src/pages/(sup)/AcceptanceList.tsx · AcceptanceList + EvidenceCloseoutDetail|crewScreens.css, repairPackageLayout.css|❌|
|6|S acceptance|Nghiệm thu|/sup/acceptance · 213|repairs-report, bằng chứng|src/pages/(sup)/AcceptanceList.tsx · SupervisorAcceptanceList + EvidenceCloseoutDetail|crewScreens.css, repairPackageLayout.css|❌|
|6|S closed|Lịch sử sửa chữa|/sup/closed · 214|repairs-log, báo cáo đóng|src/pages/(sup)/AcceptanceList.tsx · SupervisorAcceptanceList history|crewScreens.css, repairPackageLayout.css|❌|
|7|P publication|Công bố tiến độ|/pm/publication · 159|biên nhận và tiến độ sửa|src/pages/(pm)/PublicationProgress.tsx · PublicationProgress + ReportProgress|caseWorkspace.css, records.css|❌|
|7|P reports|Báo cáo chỉ số|/pm/reports · 165|office-layout, bảng chỉ số|src/pages/(sup)/risk-analytics/ReportingMenu.tsx · ReportingMenu, office-reporting-panel|officeReporting.css|❌|
|7|S reports|Báo cáo chỉ số|/sup/reports · 223|sup-reports-cards và detail|src/pages/(sup)/RiskAnalytics.tsx · RiskAnalytics → ReportingMenu|officeReporting.css|❌|
|7|S exports|Xuất hồ sơ|/sup/exports · 224|danh sách và xác nhận xuất|src/pages/(sup)/risk-analytics/ReportingMenu.tsx · ReportingMenu dùng lại cho exports|officeReporting.css|❌|
|7|P research|Thực nghiệm AI|/pm/research-validation · 161|researchRecords và chi tiết|src/pages/(sup)/research/ResearchWorkspace.tsx · ResearchWorkspace, Dialog|officeReporting.css|❌|
|8|S research|Kiểm định|/sup/research-validation · 217|sup-tabs, dữ liệu kiểm định|src/pages/(sup)/research/ResearchWorkspace.tsx · ResearchWorkspace chung PM|officeReporting.css|❌|
|8|P audit|Nhật ký hoạt động|/pm/audit-trail · 163|audit-view, audit-day, audit-entry|src/pages/(sup)/AuditTrail.tsx · AuditTrail → ProjectAuditTrail|officeReporting.css|❌|
|8|S audit|Nhật ký hoạt động|/sup/audit-trail · 219|sg-events và audit-day|src/pages/(sup)/AuditTrail.tsx · ProjectAuditTrail chung PM|officeReporting.css|❌|
|8|P retention|Lưu trữ hồ sơ|/pm/retention · 167|archiveRecords, xem hồ sơ|src/pages/(sup)/SystemControl.tsx · SystemControlWorkspace|officeSupport.css, records.css|❌|
|8|S retention|Lưu trữ hồ sơ|/sup/system-control?tab=retention-legal-hold · 226|căn cứ, đánh giá và giữ hồ sơ|src/pages/(sup)/SystemControl.tsx · SystemControl theo tab|officeSupport.css, records.css|❌|
|9|S personnel|Tài khoản|/sup/personnel · 231|sup-admin-filter, bảng, form|src/pages/(sup)/PersonnelManagement.tsx · SupervisorPersonnel dùng chung PersonnelManagement|officeSupport.css, officeProjects.css|❌|
|9|S drones|Thiết bị Drone|/sup/drones · 186|sup-admin-facts, droneForm|src/pages/(sup)/DroneRegistry.tsx · DroneRegistry, RgInput/RgSelect|officeSupport.css, officeProjects.css, droneRegistry.css|❌|
|9|S catalog|Danh mục lỗi|/sup/system-control?tab=defect-catalog · 226|bảng danh mục và chi tiết|src/pages/(sup)/SystemControl.tsx · SystemControl → DefectCatalogTab|officeSupport.css, records.css|❌|
|9|P profile|Hồ sơ cá nhân|/pm/profile · 173|office-layout và thông tin tài khoản|src/pages/(pm)/ProfilePage.tsx · ProfileWorkspace + ControlDialog|officeSupport.css|❌|
|9|S profile|Hồ sơ cá nhân|/sup/profile · 233|sg-rows, đổi mật khẩu, đăng xuất|src/pages/(pm)/ProfilePage.tsx · ProfilePage chung PM|officeSupport.css|❌|
|10|P overview|Tổng quan|/pm/dashboard · 121|office-layout, office-metrics, work-row|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx · PMDashboard + WorkRows, giữ phần đã duyệt|operationsCalendar.css|❌|
|10|S overview|Tổng quan|/sup/dashboard · 184|sg-metrics, sg-list-row|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx · SupDashboard + DashboardPriorityRows, giữ phần đã duyệt|operationsCalendar.css|❌|
|10|P notifications|Thông báo|/pm/notifications · 174|danh sách đọc/chưa đọc và chi tiết|src/pages/(pm)/NotificationsHandoffHub.tsx · NotificationInbox trong NotificationsHandoffHub|officeSupport.css, records.css|❌|
|10|S notifications|Thông báo|/sup/notifications · 235|sg-rows, lọc và mở thông báo|src/pages/(pm)/NotificationsHandoffHub.tsx · NotificationsHandoffHub chung PM|officeSupport.css, records.css|❌|
|—|P calendar|Lịch công việc|/pm/calendar · 122|cal-columns, cal-grid, cal-agenda|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx · OperationsCalendar, ngày, chip, agenda và giờ|operationsCalendar.css|✅|
|—|S calendar|Lịch công việc|/sup/calendar · 185|cal-columns, cal-grid, cal-agenda|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx · OperationsCalendar, ngày, chip, agenda và giờ|operationsCalendar.css|✅|

## Chi tiết, modal và kiểm tra hợp đồng

|Màn chủ|Cửa sổ hoặc trạng thái cần đối chiếu|Nguồn mẫu và điểm nối|
|---|---|---|
|Chung|Picker, tìm nhanh, bộ lọc, chips, xem ảnh, phóng map, thoát Esc|app.js, SUP modal, DashboardShell, RoadMap. Loại màn đổi trạng thái mẫu và theme|
|Tổng quan, dự án|Tạo công việc, chi tiết chỉ số, tạo/sửa dự án, giao PM, liên hệ|office.js:592–594, SUP:3111–3113 và 3811. Chỉ dùng hành động có quyền|
|Hình học|Dán GeoJSON, xem trước, trình, xác nhận/trả, tạo và công bố bộ đoạn, hồ sơ đoạn|geo.js:502/542/789, AlignmentModals, AlignmentAddBranchModal, PageModalSlot. ⚠️ GeoQueue là GET từng dự án theo GeometryWorkflowController.cs:46, thiếu bản trình trả 404 theo GeometryWorkflowPersistenceService.cs:108–118. Không suy trạng thái hàng loạt|
|Điều phối, xác minh|Bổ sung, chuyển tuyến, so ảnh, lịch sử, xử lý điểm, kết luận, rời nháp|inbox.js:228, SUP:4405. W08/W09 chỉ SUP, W10/W11/W15 theo PM|
|Đội|Phát hành chính sách, giao, chuyển đội, gia hạn, bằng chứng, kết luận và sự cố|crew.js:640, SUP:6760. W05/W20/W21/W42/W23 theo quyền|
|Chuyến bay|Tạo W32, chặng, yêu cầu bổ sung, xác nhận dải, hàng chờ AI, xem chi tiết ứng viên|flight.js:773, create-survey/CreateFlightMission.tsx, drone-review/FlightCandidateWorkspace.tsx. Không thay logic legId, W39 và khóa gửi|
|Ngoại tuyến|Chi tiết gói, xung đột và thu hồi bàn giao|office.js:594, SUP:6760. ⚠️ 03_SCREEN_FLOW chỉ xác nhận tra cứu ngoại tuyến, không suy quyền ghi từ mẫu|
|Sửa chữa|Rút kế hoạch, giao thi công, đánh giá, liên kết tái phát, duyệt/trả, bằng chứng và nghiệm thu|repairs.js:372, SUP:7321. Không dùng bản xem minh họa người báo làm thao tác thật|
|Báo cáo, nhật ký|Chi tiết chỉ số, bộ lọc ngày, timeline, xác nhận xuất|workbench.js:31, office.js:594, SUP:7961. Đối chiếu quyền Exports riêng|
|Quản trị|Tài khoản, form Drone, loại lỗi, giữ hồ sơ, căn cứ, đánh giá|SUP:8499. ⚠️ DefectTypeAdministrationController.cs:19–30 có GET/POST/PUT. W01 đọc loại lỗi không cấp quyền chỉnh danh mục. Cần ánh xạ API quản trị cụ thể trước khi thêm nút|
|Hồ sơ, thông báo|Đổi mật khẩu, đăng xuất, xem chi tiết và đánh dấu đọc|SUP:3112–3113. ⚠️ ProfileController.cs:27/51 có GET/PUT nhưng operations.json không có path profile tương ứng. Không kết luận BE thiếu endpoint|
|Lịch|Chọn ngày, điều hướng tháng, lọc và danh sách trong ngày|calendar.js:200 và SUP.calendar → dashboard/OperationsCalendar.tsx:140 trở đi. Cùng cal-columns, cal-board, cal-grid, cal-chip, cal-agenda và cal-slot. Có phân trang, lỗi và tải riêng theo dữ liệu thật|

## Phụ lục route thực, trang con và alias

Danh sách tự trích từ App.tsx. Các route bổ sung ngoài menu mẫu được ghi để tránh bỏ sót khi kiểm tra nhánh cũ. Redirect không có ruột riêng.

|App|Vai trò|Path|Đích thực tế|
|---|---|---|---|
|121|P|dashboard|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx|
|122|P|calendar|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx|
|123|P|projects|src/pages/(pm)/ProjectList.tsx|
|124|P|projects/:id|src/pages/(pm)/ProjectOverview.tsx|
|125|P|projects/:id/alignment|src/pages/(pm)/AlignmentSegments.tsx|
|126|P|map|src/pages/(pm)/OfficeMap.tsx|
|127|P|alignment|src/pages/(pm)/AlignmentSegments.tsx|
|128|P|surveys|src/pages/(pm)/SurveyRequests.tsx|
|129|P|surveys/create|src/pages/(pm)/CreateSurvey.tsx|
|130|P|surveys/:id|src/pages/(pm)/DroneMissionAIReview.tsx|
|131|P|surveys/:id/review|src/pages/(pm)/DroneMissionAIReview.tsx|
|132|P|drone-mission|src/pages/(pm)/DroneMissionAIReview.tsx|
|133|P|drone-mission/:id|src/pages/(pm)/DroneMissionAIReview.tsx|
|134|P|ai-inbox|src/pages/(pm)/AIReviewInbox.tsx|
|135|P|defects|src/pages/(pm)/OfficeMap.tsx|
|136|P|defects/:id/verify|src/pages/(pm)/DefectDetailVerify.tsx|
|137|P|defects/:id/verify-a|src/pages/(pm)/DefectDetailVerify.tsx|
|138|P|defects/:id/verify-b|src/pages/(pm)/DefectDetailVerify.tsx|
|139|P|repair-batches/create|`<Route path="repair-batches/create" element={<Navigate to="/pm/proposals" replace />} />`|
|140|P|repair-batches/:id/submit|`<Route path="repair-batches/:id/submit" element={<Navigate to="/pm/proposals" replace />} />`|
|141|P|repair-batches/assign|src/pages/(pm)/AssignCrew.tsx|
|142|P|field-tasks|src/pages/(pm)/FieldTasks.tsx|
|143|P|offline|src/pages/(pm)/OfflineCoordination.tsx|
|144|P|conflicts|`<Route path="conflicts" element={<Navigate to="/pm/offline" replace />} />`|
|145|P|conflict-center|src/pages/(pm)/OfflineCoordination.tsx|
|146|P|fast-track|src/pages/(pm)/FastTrackDispatch.tsx|
|147|P|dispatch|src/pages/(pm)/FastTrackDispatch.tsx|
|148|P|proposals|src/pages/(pm)/RepairProposals.tsx|
|149|P|proposals/:id|src/pages/(sup)/ProposalApprovalDetail.tsx|
|150|P|work-packages|src/pages/(pm)/RepairProposals.tsx|
|151|P|work-packages/:id|src/pages/(sup)/ProposalApprovalDetail.tsx|
|152|P|repair-batches|src/pages/(pm)/RepairProposals.tsx|
|153|P|repair-batches/:id|src/pages/(sup)/ProposalApprovalDetail.tsx|
|154|P|work-orders/confirm|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|155|P|work-orders/:id/confirm|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|156|P|evidence-closeout|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|157|P|evidence-closeout/:id|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|158|P|acceptance|src/pages/(sup)/AcceptanceList.tsx|
|159|P|publication|src/pages/(pm)/PublicationProgress.tsx|
|160|P|acceptance/:batchId|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|161|P|research-validation|src/pages/(sup)/research/ResearchWorkspace.tsx|
|162|P|rpt-09|src/pages/(sup)/ResearchValidation.tsx|
|163|P|audit-trail|src/pages/(sup)/AuditTrail.tsx|
|164|P|rpt-10|src/pages/(sup)/AuditTrail.tsx|
|165|P|reports|src/pages/(sup)/risk-analytics/ReportingMenu.tsx|
|166|P|risk-analytics|src/pages/(sup)/RiskAnalytics.tsx|
|167|P|retention|src/pages/(sup)/SystemControl.tsx|
|168|P|system-control|src/pages/(sup)/SystemControl.tsx|
|169|P|wf-12|src/pages/(sup)/SystemControl.tsx|
|170|P|legal-hold|src/pages/(sup)/SystemControl.tsx|
|171|P|personnel|src/pages/(sup)/PersonnelManagement.tsx|
|172|P|team|src/pages/(sup)/PersonnelManagement.tsx|
|173|P|profile|src/pages/(pm)/ProfilePage.tsx|
|174|P|notifications|src/pages/(pm)/NotificationsHandoffHub.tsx|
|181|S|cases/:caseId?|src/features/dispatch/DispatchGuard.tsx|
|182|S|ai-inbox|src/features/dispatch/DispatchGuard.tsx|
|184|S|dashboard|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx|
|185|S|calendar|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx|
|186|S|drones|src/pages/(sup)/DroneRegistry.tsx|
|187|S|projects|src/pages/(pm)/ProjectList.tsx|
|188|S|projects/:id|src/pages/(pm)/ProjectOverview.tsx|
|189|S|projects/:id/alignment|src/pages/(pm)/AlignmentSegments.tsx|
|190|S|map|src/pages/(pm)/OfficeMap.tsx|
|191|S|defects|src/pages/(pm)/OfficeMap.tsx|
|192|S|alignment|src/pages/(pm)/AlignmentSegments.tsx|
|193|S|surveys|src/pages/(pm)/SurveyRequests.tsx|
|194|S|surveys/:id|src/pages/(pm)/DroneMissionAIReview.tsx|
|195|S|surveys/:id/review|src/pages/(pm)/DroneMissionAIReview.tsx|
|196|S|drone-mission|src/pages/(pm)/DroneMissionAIReview.tsx|
|197|S|drone-mission/:id|src/pages/(pm)/DroneMissionAIReview.tsx|
|198|S|history|src/pages/(pm)/PublicationProgress.tsx|
|199|S|fast-track|src/pages/(pm)/FastTrackDispatch.tsx|
|200|S|dispatch|src/pages/(pm)/FastTrackDispatch.tsx|
|201|S|field-tasks|src/pages/(pm)/FieldTasks.tsx|
|202|S|offline|src/pages/(pm)/OfflineCoordination.tsx|
|203|S|conflicts|`<Route path="conflicts" element={<Navigate to="/sup/offline" replace />} />`|
|204|S|conflict-center|src/pages/(pm)/OfflineCoordination.tsx|
|205|S|proposals|src/pages/(pm)/RepairProposals.tsx|
|206|S|proposals/:id|src/pages/(sup)/ProposalApprovalDetail.tsx|
|207|S|work-packages|src/pages/(pm)/RepairProposals.tsx|
|208|S|work-packages/:id|src/pages/(sup)/ProposalApprovalDetail.tsx|
|209|S|repair-batches|src/pages/(pm)/RepairProposals.tsx|
|210|S|approvals|`<Route path="approvals" element={<Navigate to="/sup/proposals" replace />} />`|
|211|S|approvals/:id|src/pages/(sup)/ProposalApprovalDetail.tsx|
|212|S|approvals/:id/reject|`<Route path="approvals/:id/reject" element={<Navigate to="/sup/proposals" replace />} />`|
|213|S|acceptance|src/pages/(sup)/AcceptanceList.tsx|
|214|S|closed|src/pages/(sup)/AcceptanceList.tsx|
|215|S|acceptance/:batchId|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|216|S|field-acceptance|`<Route path="field-acceptance" element={<Navigate to="/sup/acceptance" replace />} />`|
|217|S|research-validation|src/pages/(sup)/research/ResearchWorkspace.tsx|
|218|S|rpt-09|src/pages/(sup)/ResearchValidation.tsx|
|219|S|audit-trail|src/pages/(sup)/AuditTrail.tsx|
|220|S|rpt-10|src/pages/(sup)/AuditTrail.tsx|
|221|S|evidence-closeout|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|222|S|evidence-closeout/:id|src/pages/(sup)/EvidenceCloseoutDetail.tsx|
|223|S|reports|src/pages/(sup)/RiskAnalytics.tsx|
|224|S|exports|src/pages/(sup)/risk-analytics/ReportingMenu.tsx|
|225|S|risk-analytics|src/pages/(sup)/risk-analytics/ReportingMenu.tsx|
|226|S|system-control|src/pages/(sup)/SystemControl.tsx|
|227|S|admin|src/pages/(sup)/SystemControl.tsx|
|228|S|retention|src/pages/(sup)/SystemControl.tsx|
|229|S|wf-12|src/pages/(sup)/SystemControl.tsx|
|230|S|legal-hold|src/pages/(sup)/SystemControl.tsx|
|231|S|personnel|src/pages/(sup)/PersonnelManagement.tsx|
|232|S|team|src/pages/(sup)/PersonnelManagement.tsx|
|233|S|profile|src/pages/(pm)/ProfilePage.tsx|
|234|S|signoff|`<Route path="signoff" element={<Navigate to="/sup/acceptance" replace />} />`|
|235|S|notifications|src/pages/(pm)/NotificationsHandoffHub.tsx|

## Bằng chứng mã nguồn

Đếm dòng thay đổi từ git diff --numstat 6be9a10..47b769b. Danh sách gồm các entry và component con có nhánh cũ, modal hoặc form. CSS ghi đường dẫn đầy đủ ở cuối. Đồ thị import tĩnh không chứng minh CSS đang thắng ở runtime.

|File|+ / −|Dấu vết JSX hoặc lớp bố cục|
|---|---|---|
|src/components/common/PhotoLightboxModal.tsx|3/3|PageModalSlot, ArcButton|
|src/components/common/SelfPhoneNumberForm.tsx|1/1|ArcButton|
|src/components/ui/BasicFormControls.tsx|1/1|RgCheckboxProps|
|src/components/ui/FormControls.tsx|1/1|RgNumberFieldProps, RgSelectProps, RgComboboxProps, RgMultiSelectProps, RgSwitchProps, RgDatePickerProps, RgDateRangePickerProps|
|src/components/ui/MapWorkspaceBar.tsx|1/1|MapWorkspaceBarProps, HTMLButtonElement, MapToolButtonProps|
|src/components/ui/PmDetailControls.tsx|1/1|Button, HTMLButtonElement, Dialog, DialogContent|
|src/features/dispatch/DispatchDetail.tsx|0/0|DispatchReading, DispatchMap, DispatchDetailPhoto, dispatch-detail, dispatch-detail__header, dispatch-detail__empty, dispatch-detail__button|
|src/features/dispatch/DispatchDetailMap.tsx|2/2|DispatchRoadMap, DispatchDetailMapProps, dispatch-detail__map, dispatch-detail__map-status, dispatch-detail__map-label|
|src/features/dispatch/DispatchDetailPhoto.tsx|0/0|dispatch-detail__photo, dispatch-detail__photo-open, dispatch-detail__photo-enlarge, dispatch-detail__photo-state, dispatch-detail-dialog, dispatch-detail-dialog__image, dispatch-detail__button|
|src/features/dispatch/DispatchGuard.tsx|0/0|CaseNavigationGuard, DispatchPage|
|src/features/dispatch/DispatchPage.tsx|2/4|DispatchInbox, DispatchInboxTable, DispatchDetail, rg-v2-dispatch, rg-v2-fold, rg-v2-queue, rg-v2-queue-header|
|src/pages/(pm)/AIReviewInbox.tsx|4/4|CaseNavigationGuard, FlightCandidateWorkspace, OperationsCaseInbox, CaseReportMediaProvider, ArcSkeleton, ArcAlert, ArcButton|
|src/pages/(pm)/AlignmentSegments.tsx|7/7|AlignmentApprovalList, PageModalSlot, RgTextarea, ArcButton, AlignmentModals, AlignmentAddBranchModal, RgSelect|
|src/pages/(pm)/AssignCrew.tsx|8/8|LegacyAssignCrew, CrewPackageAssignment|
|src/pages/(pm)/CreateSurvey.tsx|20/20|LegacyCreateSurvey, ProjectRouteConfig, RgSelect, FlightCorridorMap, pm-flight|
|src/pages/(pm)/DefectDetailVerify.tsx|1/1|ArcButton, case-workspace, case-back, case-defect-split, case-panel, case-section-head, case-panel-body|
|src/pages/(pm)/DroneMissionAIReview.tsx|48/48|FlightCandidateWorkspace, LegacyDroneMissionAIReview, ArcButton, rg-alert, rg-panel|
|src/pages/(pm)/FastTrackDispatch.tsx|0/0|CrewListPosition, CrewResults, LegacyFastTrackDispatch, DispatchSection|
|src/pages/(pm)/FieldTasks.tsx|2/2|CrewFastTrackPolicy, CrewFieldTasks, SupervisorFieldTasks, LegacyFieldTasks, CrewListPosition, CrewTaskDetails, CrewTaskList|
|src/pages/(pm)/NotificationsHandoffHub.tsx|2/2|PageHeader, ArcButton, PageSubView, RgSearchField, office-support, office-support-panel, office-support-link|
|src/pages/(pm)/OfficeMap.tsx|3/3|ProjectMapPreviewCard, office-projects-ui, office-line, rg-geo-points, rg-link, rg-geo-panel|
|src/pages/(pm)/OfflineCoordination.tsx|3/3|PageHeader, ArcButton, PageSubView, RgSearchField, office-support, rg-subcard, rg-hint|
|src/pages/(pm)/ProfilePage.tsx|6/6|PageHeader, ArcButton, ControlDialog, RgSearchField, RgInput, RgPasswordField, office-support|
|src/pages/(pm)/ProjectList.tsx|1/1|ProjectListHeader, ProjectListFilters, ProjectGridView, ProjectTableView, ProjectDetailsDialog, office-projects-ui, office-project-layout|
|src/pages/(pm)/ProjectOverview.tsx|8/8|ProjectFacts, ProjectOverviewHeader, ProjectMapPreviewCard, ProjectHighlightsGrid, ProjectPersonnelCard, ProjectWarrantyCard, ProjectRenewScopeCard|
|src/pages/(pm)/PublicationProgress.tsx|1/1|CaseReportProgressPanel, CaseProgressDetail, case-panel, case-report, rg-row-title, case-workspace, case-workspace-title|
|src/pages/(pm)/RepairProposals.tsx|4/4|SupervisorPlanList, CaseNavigationGuard, RepairProposalsContent, RepairTransferSection, ArcButton|
|src/pages/(pm)/SurveyRequests.tsx|3/3|FlightRequests, CaseNavigationGuard, FlightOperationsList, ArcAlert, pm-flight-stack, rg-empty, pm-flight|
|src/pages/(pm)/ai-review/DrawerClusterDeduplication.tsx|6/6|DrawerClusterDeduplicationProps, Icon|
|src/pages/(pm)/ai-review/DrawerDecisionBanners.tsx|0/0|DrawerDecisionBannersProps, Icon|
|src/pages/(pm)/ai-review/DrawerDecisionForm.tsx|0/0|CaseClassification, RgTextarea|
|src/pages/(pm)/ai-review/DrawerHeader.tsx|4/4|DrawerHeaderProps, Icon|
|src/pages/(pm)/ai-review/DrawerMediaViewer.tsx|8/8|CaseReportImage|
|src/pages/(pm)/ai-review/DrawerMergedReportsList.tsx|5/5|PageModalSlot|
|src/pages/(pm)/ai-review/DrawerReportDetails.tsx|4/4|ReportProgress, ReportEvidence|
|src/pages/(pm)/ai-review/DrawerReporterInfo.tsx|0/0|ArcButton|
|src/pages/(pm)/ai-review/FieldObservationDetail.tsx|4/4|ArcButton, RgSelect, RgTextarea|
|src/pages/(pm)/ai-review/LinkReportsModal.tsx|5/5|PageModalSlot, ArcButton|
|src/pages/(pm)/ai-review/NoDefectModal.tsx|1/1|PageModalSlot, RgTextarea, RgSelect, ArcButton|
|src/pages/(pm)/ai-review/OperationsCaseDetail.tsx|6/6|CaseHeading, CaseLocation, RgTextarea, RgSelect, OperationsMapCanvas, CasePhoto, CaseReportProgressPanel|
|src/pages/(pm)/ai-review/PhotoZoomModal.tsx|1/1|PageModalSlot, ArcButton, CaseReportImage|
|src/pages/(pm)/ai-review/PublishModal.tsx|1/1|CaseReportDetail, PageModalSlot, RgCheckbox, RgTextarea, ArcButton|
|src/pages/(pm)/ai-review/RequestSurveyModal.tsx|2/2|PageModalSlot, RgTextarea, RgSelect, ArcButton|
|src/pages/(pm)/ai-review/ReviewDetailDrawer.tsx|3/3|ReviewDetailDrawerProps, DrawerHeader, DrawerReportDetails, DrawerReporterInfo|
|src/pages/(pm)/ai-review/ReviewDetailPage.tsx|1/1|ArcButton, ArcAlert, ArcSkeleton|
|src/pages/(pm)/ai-review/ReviewModals.tsx|0/0|React, ReviewModalsProps, SpatialMergeModal, PhotoZoomModal|
|src/pages/(pm)/ai-review/SpatialMergeModal.tsx|1/1|PageModalSlot, ArcButton, rg-label|
|src/pages/(pm)/ai-review/TriageProjectModal.tsx|2/2|PageModalSlot, RgSelect, RgCheckbox, RgTextarea, ArcButton|
|src/pages/(pm)/alignment/AlignmentAddBranchModal.tsx|10/10|AlignmentAddBranchModalProps, PageModalSlot, RgInput, ArcButton, RgTextarea, RgNumberField|
|src/pages/(pm)/alignment/AlignmentAddModal.tsx|4/4|AlignmentAddModalProps, PageModalSlot, RgInput, RgNumberField, ArcButton, rg-label|
|src/pages/(pm)/alignment/AlignmentEditModal.tsx|8/8|AlignmentEditModalProps, PageModalSlot, RgInput, RgNumberField, ArcButton, rg-label|
|src/pages/(pm)/alignment/AlignmentImportModal.tsx|1/1|AlignmentImportModalProps, PageModalSlot, ArcButton, OperationsMapCanvas, rg-geo-import|
|src/pages/(pm)/alignment/AlignmentModals.tsx|0/0|AlignmentModalsProps, AlignmentImportModal, AlignmentEditModal, AlignmentAddModal, AlignmentSplitModal|
|src/pages/(pm)/alignment/AlignmentSidebar.tsx|19/19|AlignmentSidebarProps|
|src/pages/(pm)/alignment/AlignmentSplitModal.tsx|5/5|AlignmentSplitModalProps, PageModalSlot, RgNumberField, ArcButton|
|src/pages/(pm)/create-survey/CreateFlightMission.tsx|13/13|FlightDraft, FlightRouteMap, FlightRouteDiagram, FlightRouteWidths, pm-flight-field, pm-flight, pm-flight-head|
|src/pages/(pm)/create-survey/CreateSurveyForm.tsx|26/26|RgSelect, pm-flight-board, pm-flight-planning, pm-flight-inspect, pm-flight-mapping|
|src/pages/(pm)/dashboard/OfficeCalendarPage.tsx|0/0|OperationsCalendar|
|src/pages/(pm)/dashboard/OperationsCalendar.tsx|0/0|OfficeRole, CrewPreview, pm-cal, cal-columns, cal-toolbar, cal-navigation, cal-filters|
|src/pages/(pm)/defect-verify/DefectRecurrenceForm.tsx|2/2|rg-grid, rg-footer|
|src/pages/(pm)/defect-verify/DefectVerifyForm.tsx|3/3|RgSelect, RgTextarea, ArcButton, PageModalSlot|
|src/pages/(pm)/drone-review/DetectionFrameDialog.tsx|2/2|ArcButton|
|src/pages/(pm)/drone-review/FlightCandidateWorkspace.tsx|8/8|FlightMissionDetail, FlightCandidateEvidence, rg-link, pm-flight, rg-empty, rg-alert, pm-flight-head|
|src/pages/(pm)/drone-review/FlightMissionDetail.tsx|8/8|FlightClipPlayer, FlightRouteDiagram, FlightRouteMap, FlightRouteWidths, rg-empty, pm-flight, pm-flight-head|
|src/pages/(pm)/fast-track/AuditModal.tsx|1/1|PageModalSlot, ArcButton|
|src/pages/(pm)/fast-track/CrewResults.tsx|14/14|CrewResultSort, CrewError, CrewPinnedPolicy, CrewActionDialog, CrewDialogActions, crew-results, crew-stt-head|
|src/pages/(pm)/fast-track/DefectDetailModal.tsx|2/2|PageModalSlot, ArcButton, RgSelect, RgNumberField, RgInput|
|src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx|4/4|CrewTeam, RepairPolicyView|
|src/pages/(pm)/fast-track/FastTrackModals.tsx|0/0|React, PolicyRuleSelection, FastTrackModalsProps, PolicyModal|
|src/pages/(pm)/fast-track/PolicyModal.tsx|2/2|RepairPolicyView, PageModalSlot, ArcButton, RgSelect, RgInput, RgCheckbox, RgNumberField|
|src/pages/(pm)/fast-track/RoadCoverageConfirmModal.tsx|6/6|ArcButton, PageModalSlot, RgSelect, RgCheckbox, RgDatePicker, RgTextarea|
|src/pages/(pm)/field-tasks/CrewActionDialog.tsx|2/2|crew-dialog, pm-crew|
|src/pages/(pm)/field-tasks/CrewMeasureForm.tsx|10/10|CrewPolicyLink, CrewError, CrewActionDialog, CrewDialogActions, crew-callout, crew-target-identity|
|src/pages/(pm)/field-tasks/CrewTaskDetail.tsx|10/10|CrewActionDialog, CrewError, CrewPolicyLink, CrewDialogActions, CrewPreview, CrewPinnedPolicy, CrewAssignment|
|src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx|36/36|RepairLateClaimsPanel|
|src/pages/(pm)/project-overview/AddProjectMemberModal.tsx|17/17|PageModalSlot, ArcButton|
|src/pages/(pm)/project-overview/ProjectMemberDetail.tsx|3/3|CrewAssignments, rg-link|
|src/pages/(pm)/projects/CloseProjectModal.tsx|13/13|PageModalSlot, ArcButton, RgTextarea|
|src/pages/(pm)/projects/CreateProjectModal.tsx|7/7|PageModalSlot, RgInput, RgSelect, RgDatePicker, RgFileDropzone, ArcButton|
|src/pages/(pm)/projects/EditProjectModal.tsx|3/3|PageModalSlot, RgInput, ArcButton|
|src/pages/(pm)/projects/ProjectDetailsDialog.tsx|4/4|ProjectFacts, office-project-dialog, office-project-entry, office-project-facts, office-line|
|src/pages/(pm)/repair-proposals/CreateProposalModal.tsx|14/14|PageModalSlot, ArcButton, RgInput, RgSelect, RgNumberField, RgTextarea, rg-label|
|src/pages/(pm)/repair-proposals/PmRepairDetail.tsx|5/5|RepairAction, repair-stack, repair-button, repair-panel, repair-section-head, repair-muted, repair-sequence|
|src/pages/(pm)/repair-proposals/PmRepairWorkspace.tsx|5/5|CrewActionDialog, repair-package, repair-button, repair-panel, repair-section-head, repair-stack, repair-pad|
|src/pages/(pm)/repair-proposals/ProposalDetailModal.tsx|44/44|ArcButton, RepairSubmissionDetails, RepairItemActions|
|src/pages/(pm)/repair-proposals/ProposalModals.tsx|0/0|ProposalModalsProps, CreateProposalModal|
|src/pages/(pm)/repair-proposals/RepairLateClaimDetail.tsx|59/59|ArcButton, RepairLateClaimDetailProps, RgSelect, RgTextarea, RgCheckbox|
|src/pages/(pm)/repair-proposals/RepairSubmissionDetails.tsx|31/31|RepairLateClaimsPanel, RgSelect|
|src/pages/(pm)/surveys/DroneSimulatorModal.tsx|33/33|PageModalSlot, ArcButton|
|src/pages/(pm)/surveys/SurveyCalendar.tsx|31/31||
|src/pages/(pm)/surveys/SurveyRecordDetailModal.tsx|48/48|PageModalSlot, ArcButton|
|src/pages/(pm)/surveys/SurveyWorkspaceNav.tsx|0/0|pm-flight-segment|
|src/pages/(sup)/AcceptanceList.tsx|30/30|SupervisorAcceptanceList, LegacyAcceptanceList, repair-package, repair-heading, repair-button, repair-panel|
|src/pages/(sup)/AuditTrail.tsx|0/0|ProjectAuditTrail|
|src/pages/(sup)/DroneRegistry.tsx|6/6|RgInput, RgSelect, RgTextarea, ControlFilterDialog, RgSearchField, office-projects-ui, office-panel|
|src/pages/(sup)/EvidenceCloseoutDetail.tsx|1/1|SupervisorPackageDetail, CaseItem|
|src/pages/(sup)/PersonnelManagement.tsx|7/7|SupervisorProjectTeam, SupervisorPersonnel, ProjectMemberDirectory, ArcButton, office-projects-ui, office-line, office-panel|
|src/pages/(sup)/ProposalApprovalDetail.tsx|0/0|SupervisorPackageDetail, LegacyProposalApprovalDetail|
|src/pages/(sup)/ResearchValidation.tsx|8/8|ProjectValidation, office-reporting-panel, office-reporting-section-head, rg-table-wrap, rg-table, office-report-analysis, office-research-run|
|src/pages/(sup)/RiskAnalytics.tsx|3/3|ArcButton, rg-records, office-reporting-panel, office-reporting-section-head, rg-table-wrap, rg-table|
|src/pages/(sup)/SystemControl.tsx|1/1|ProjectRetentionDetailModal, office-support, office-support-link|
|src/pages/(sup)/audit-trail/ProjectAuditTrail.tsx|14/14|ProjectHistory, ProjectPicker, office-reporting-section-head, office-audit-entry-detail, office-report-inline-filters, office-report-filter-fields, office-report-filter-wide|
|src/pages/(sup)/evidence-closeout/CloseoutModals.tsx|0/0|React, CloseoutModalsProps, ReworkModal, ExportPdfAModal|
|src/pages/(sup)/evidence-closeout/DeclareConstructionModal.tsx|27/27|CaseItem, rg-label|
|src/pages/(sup)/evidence-closeout/ExportPdfAModal.tsx|14/14|PageModalSlot, ArcButton, rg-label|
|src/pages/(sup)/evidence-closeout/ExportZipModal.tsx|17/17|PageModalSlot, ArcButton, rg-label|
|src/pages/(sup)/evidence-closeout/ReworkModal.tsx|2/2|PageModalSlot, RgCheckbox, RgInput, RgTextarea, ArcButton, rg-label|
|src/pages/(sup)/proposal-approval/ApprovalDetailHeader.tsx|8/8|PageHeader, ArcButton|
|src/pages/(sup)/proposal-approval/ApprovalModals.tsx|0/0|ArcButton, RgTextarea|
|src/pages/(sup)/proposal-approval/BatchApproveModal.tsx|8/8|PageModalSlot, RgTextarea, ArcButton|
|src/pages/(sup)/proposal-approval/DefectPhotoModal.tsx|7/7|PageModalSlot, ArcButton|
|src/pages/(sup)/proposal-approval/SupervisorPackageDetail.tsx|5/5|SupervisorPackageStatus, PageModalSlot, repair-panel, repair-section-head, repair-muted, repair-sequence, repair-item|
|src/pages/(sup)/research/AiRunDetailPanel.tsx|2/2|ProjectMockRuns, RgSearchField, rg-subcard, rg-kv-k, rg-kv-v|
|src/pages/(sup)/research/ResearchWorkspace.tsx|4/4|RgSelect, ProjectResearch, office-research-evidence, office-reporting-panel, office-reporting-section-head, office-research-tools, rg-records|
|src/pages/(sup)/risk-analytics/DossierDetailModal.tsx|15/15|PageModalSlot, ArcButton|
|src/pages/(sup)/risk-analytics/NewExportModal.tsx|7/7|PageModalSlot, RgSelect, RgInput, RgCheckbox, ArcButton|
|src/pages/(sup)/risk-analytics/ReportingMenu.tsx|12/12|ProjectReport, office-reporting-panel, office-reporting-section-head, office-report-inline-filters, office-research-run, office-report-metric-list, rg-records|
|src/pages/(sup)/risk-analytics/RiskModals.tsx|0/0|React, RiskModalsProps, NewExportModal, DossierDetailModal|
|src/pages/(sup)/risk-analytics/TimeRangeModal.tsx|2/2|PageModalSlot, RgDatePicker, RgSelect, ArcButton|
|src/pages/(sup)/system-control/AddPersonnelModal.tsx|31/31|PageModalSlot, RgInput, RgSelect, RgDatePicker, ArcButton|
|src/pages/(sup)/system-control/ControlDialog.tsx|0/0|ArcButton, office-support-head, office-control-dialog-context, office-control-dialog-body|
|src/pages/(sup)/system-control/ControlFilterDialog.tsx|0/0|ControlDialog, office-support-filter-form, office-support-actions|
|src/pages/(sup)/system-control/EditUserModal.tsx|30/30|PageModalSlot, RgInput, RgSelect, ArcButton|
|src/pages/(sup)/system-control/LegalHoldModal.tsx|15/15|ControlDialog, RgTextarea, RgInput, RgSelect, ArcButton|
|src/pages/(sup)/system-control/ProjectRetentionDetailModal.tsx|32/32|ProjectRetentionDetailModalProps, ControlDialog, ArcButton|
|src/pages/(sup)/system-control/ResetPasswordModal.tsx|17/17|PageModalSlot, ArcButton, RgInput|
|src/pages/(sup)/system-control/RetentionBasisForm.tsx|1/1|RgCheckbox, RgTextarea, rg-footer|
|src/pages/(sup)/system-control/SuspendUserModal.tsx|8/8|PageModalSlot, RgTextarea, ArcButton|
|src/pages/(sup)/system-control/UserDetailModal.tsx|25/25|PageModalSlot, ArcButton|

## Đường dẫn CSS

- src/components/v2/RoadMap.css
- src/features/dispatch/DispatchDetail.css
- src/features/dispatch/dispatch.css
- src/pages/(pm)/ai-review/caseWorkspace.css
- src/pages/(pm)/alignment/geoWorkspace.css
- src/pages/(pm)/alignment/routePages.css
- src/pages/(pm)/dashboard/operationsCalendar.css
- src/pages/(pm)/drone-review/reviewWorkspace.css
- src/pages/(pm)/field-tasks/crewScreens.css
- src/pages/(pm)/officeSupport.css
- src/pages/(pm)/project-overview/mapInspector.css
- src/pages/(pm)/projects/officeProjects.css
- src/pages/(pm)/repair-proposals/repairPackageLayout.css
- src/pages/(pm)/surveys/flightWorkspace.css
- src/pages/(sup)/droneRegistry.css
- src/pages/(sup)/proposal-approval/supervisorPlanList.css
- src/pages/(sup)/risk-analytics/officeReporting.css
- src/pages/records.css

## Kiểm tra trước khi duyệt từng đợt

Mở trực tiếp trang, chi tiết, modal và trạng thái không dữ liệu tại 1280×720. So cột, vị trí toolbar, hàng, khối chi tiết, footer và vùng cuộn với mẫu tương ứng. Chụp cặp ảnh cùng trạng thái. Không dùng màu nền, Sidebar hay số dòng diff làm bằng chứng hoàn tất. Không tiêu thụ TEST-TAY. Lịch đã khớp khung chính vẫn cần ảnh kiểm tra trực quan. Không thay các khối Tổng quan và thẻ W32 đã duyệt nếu không có sai khác cụ thể.

### Các nhánh trước Espresso cần kiểm tra riêng

- src/pages/(pm)/AssignCrew.tsx:26 → LegacyAssignCrew
- src/pages/(pm)/CreateSurvey.tsx:57 → LegacyCreateSurvey
- src/pages/(pm)/DroneMissionAIReview.tsx:34 → LegacyDroneMissionAIReview
- src/pages/(pm)/FastTrackDispatch.tsx:29 → LegacyFastTrackDispatch
- src/pages/(pm)/FieldTasks.tsx:34 → LegacyFieldTasks
- src/pages/(sup)/AcceptanceList.tsx:48 → LegacyAcceptanceList
- src/pages/(sup)/ProposalApprovalDetail.tsx:24 → LegacyProposalApprovalDetail
