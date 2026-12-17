# 01 · Nghiệp vụ quản lý đường · PM29 · 54bf8afa

Giám sát (SUP) điều phối phản ánh, quản lý phạm vi dự án và quyết định nghiệm thu. PM thực hiện trong dự án có phân công hiệu lực. Hệ thống phân biệt Report (một phản ánh), Case (hồ sơ có thể gom nhiều phản ánh), điểm nguồn, lỗi trong kho, nhiệm vụ và gói sửa. Không dùng chung ID. Một người báo hai lỗi tạo hai Report. Gắn nhiều nguồn cùng lỗi không nhân đôi số lỗi.

## Ma trận quyền của giao diện mới
Mỗi ô là phạm vi cho phép trên màn đề xuất. – nghĩa là không mở. Đọc ID trong [02](02_API_SPEC_SUPERVISOR_PM.md). PM/SUP có thể đọc dữ liệu khác nhau trên cùng URL.

|Nghiệp vụ|Xem|Tạo|Sửa hoặc điều phối|Xóa|Duyệt|
|---|---|---|---|---|---|
|Dự án, PM chính|Cả hai theo phạm vi|SUP|SUP|–|–|
|Nhân sự dự án|Cả hai|PM thêm Crew/Operator|–|–|–|
|Tài khoản và drone|SUP|SUP đăng ký drone|SUP cập nhật drone|–|–|
|Hình học|Cả hai|PM|PM lập nháp, trình|–|SUP xác nhận hoặc trả|
|Tuyến R4, chính sách|Cả hai theo chi tiết được cấp|PM|PM|–|PM phát hành chính sách|
|Phản ánh chưa phân|SUP|–|SUP chuyển hoặc yêu cầu bổ sung|–|–|
|Case thuộc dự án|PM, SUP theo nguồn|–|PM xác minh|–|PM chốt Case|
|Nhiệm vụ Crew|Cả hai|PM|PM giao, đổi, hạn theo quyền|–|PM hậu kiểm|
|Chuyến bay, ứng viên AI B6|PM|PM|PM yêu cầu bổ sung|–|PM xét nguồn|
|Gói sửa|Cả hai|PM trình|PM rút khi hợp lệ, giao và kiểm vòng|–|SUP xét kế hoạch và xác nhận cuối|
|Lịch, thông báo, báo cáo|Cả hai theo phạm vi|–|Đánh dấu thông báo cá nhân|–|–|

## Use case và user story
|Mã|Câu chuyện|Điều kiện và thao tác chính|Kết quả và tình huống không đạt|
|---|---|---|---|
|S1|Là Giám sát, tôi muốn phân phản ánh để đúng PM xử lý.|Chọn Report đang chờ, xem ảnh và ứng viên W07, chọn thủ công rồi W08.|Đọc lại hàng chờ. Thiếu GPS hoặc không có ứng viên hợp lệ thì không giao. W09 khi có căn cứ.|
|S2|Là Giám sát, tôi muốn bàn giao dự án để PM có phạm vi làm việc.|Tạo dự án, đối chiếu PM, ngày hiệu lực và thông tin bàn giao.|Đọc lại PM chính theo ngày nghiệp vụ Việt Nam. Không tạo lại vì chưa thấy sau chuyển ngày.|
|S3|Là Giám sát, tôi muốn kiểm hình học để xác nhận đúng phiên bản tuyến.|Mở hồ sơ đã trình, xem hình học và nguồn rộng, xác nhận hoặc trả.|Đọc lại phiên bản mới. Mất phiên bản thì tải lại trước quyết định.|
|S4|Là Giám sát, tôi muốn kiểm từng lần trình để duyệt đúng phương án.|Mở hàng chờ SUBMITTED, W26 rồi W27.|Đọc trạng thái sau quyết định. Không cộng các hàng chờ giao nhau.|
|S5|Là Giám sát, tôi muốn xác nhận hoàn tất để trả kết quả đúng người báo.|Gói đủ điều kiện, đọc lại phiên bản và vòng, W31.|Kiểm tra từng Report đủ điều kiện. Không công bố toàn bộ Case.|
|S6|Là Giám sát, tôi muốn tìm drone để tránh đăng ký trùng.|Tìm serial trước khi tạo, đối chiếu danh mục.|Đọc lại đúng droneId. Không chọn thay Operator khi PM giao.|
|P1|Là PM, tôi muốn chuẩn bị tuyến để giao việc trên đúng đoạn.|Dự án hiệu lực, hình học và bộ phân đoạn đã công bố, chọn nguồn theo thứ tự.|Tạo tuyến rồi W39. Thiếu nguồn thì dừng ở bước đó.|
|P2|Là PM, tôi muốn phát hành chính sách để cả đội áp dụng cùng quy tắc.|Kiểm W01 và W02, cấu hình đủ sáu loại, lưu và phát hành.|Đọc lại ready. Việc đã giao giữ phiên bản cũ.|
|P3|Là PM, tôi muốn giao nhiều lỗi cùng tuyến để giảm chuyến đi.|Đã có chính sách, tuyến và người hợp lệ, W14 → W19 → W18 → W20.|OFFERED. Nếu thay đổi, giữ nháp, chỉ rõ dòng và đọc lại.|
|P4|Là PM, tôi muốn xác minh nhiều phản ánh để tránh tạo lỗi trùng.|Chọn Case, nhóm theo Report, gắn hoặc tạo ngay tại điểm đủ nguồn.|Chốt W11 một lần khi đủ điểm. Thiếu điểm thì mở đúng nhóm.|
|P5|Là PM, tôi muốn xem bằng chứng để duyệt sửa nhanh hoặc chuyển kế hoạch.|Mở W22 theo nhiệm vụ, kiểm quyền và ảnh trước/sau.|W23 rồi đọc lại. Sự cố chưa có resultId đi theo W18.|
|P6|Là PM, tôi muốn giao chuyến theo làn để kiểm đủ mặt đường.|Tuyến hợp lệ, chọn chặng, vị trí, hạn và Operator, W32.|W33 theo từng legId. Thiếu clip thì bổ sung đúng chặng.|
|P7|Là PM, tôi muốn xem nguồn AI để tránh gắn sai lỗi.|Mở đúng chuyến và phiên bản clip. Kiểm điểm nguồn trước quyết định.|W13 khi đủ nguồn. 409 source_not_ready thì chưa duyệt.|
|P8|Là PM, tôi muốn trình phương án và kiểm từng lỗi để SUP nghiệm thu.|Chọn lỗi đủ điều kiện, W25. Sau duyệt mới W28 đối với NORMAL.|W29 và W30 sau khi vòng đã nộp đủ. Giữ lỗi đạt khi yêu cầu làm lại.|
|P9|Là PM, tôi muốn bổ sung nhân sự để giao đúng người.|Chọn từ members/eligible trong dự án. Gửi AddMember.|Đọc lại danh bạ. W40 chỉ dùng chọn người cho việc cụ thể.|
|C1|Là PM hoặc Giám sát, tôi muốn xem việc đến hạn để xử lý đúng ưu tiên.|Chọn phạm vi, thời gian, đọc tổng, lịch và ưu tiên.|Đi đúng nguồn theo projectId và targetId. Không cộng trang.|
|C2|Là PM hoặc Giám sát, tôi muốn tra cứu lịch sử để giải thích quyết định.|Mở báo cáo theo đối tượng, đọc tiếp bằng cursor.|Chỉ hiện dữ liệu đã nhận. Không suy nội dung còn trên điện thoại.|

## Vòng đời và điều kiện
Các nhãn tiếng Việt sau là mô tả nghiệp vụ. Chỉ dùng mã có ở schema và response tương ứng, không biến mũi tên thành enum.

- Report → chờ điều phối → bổ sung rồi đánh giá lại hoặc chuyển dự án → PM xác minh → kết luận. Reporter chỉ thấy Đang xử lý, Đã tiếp nhận, Bị từ chối, Đã sửa xong. Kết quả sửa và ảnh sau chỉ công khai khi SUP xác nhận đúng đợt, kể cả Fast Track.
- Dự án có PLANNING, ACTIVE, CLOSED. Không suy ra quyền chuyển trạng thái từ danh sách lọc. Hình học nháp → xem trước → trình → SUP trả hoặc xác nhận → PM lập và công bố bộ phân đoạn → tạo tuyến R4.
- Chính sách nháp → phát hành → phiên bản giao việc được ghim. SURVEY không buộc có lỗi trước. MEASURE cần danh sách không trùng, một tuyến. FIELD dùng bộ định danh điểm. NORMAL qua gói. DRAFT chưa khóa → OFFERED → nhận online → làm offline → đồng bộ đủ. Quá hạn vẫn nhận kết quả và ghi trễ. Không tự mở tuyến vì quá hạn.
- Kết quả PENDING_PM → PM xét → ACCEPTED nếu đạt. Chụp tại chỗ 3–5 ảnh mỗi bộ, khóa bộ trước mới chụp bộ sau. Không tái tạo ảnh trước khi mất tệp. Sự cố đã ký chỉ dùng action BE cấp.
- Gói SUBMITTED → SUP duyệt hoặc trả → APPROVED → giao NORMAL → DISPATCHED → đủ vòng → PM kiểm → vòng làm lại hoặc chờ SUP → W31 → COMPLETED. Gói chỉ Fast Track không giao lại Crew. NORMAL khóa đến xác nhận cuối kể cả đã hết bảo hành. Tái phát là lỗi mới liên kết lỗi cũ qua W44.
- Chuyến được giao → Operator nhận kèm drone → nộp đủ clip → xử lý GPS/AI. Tính trễ ở lần nộp đủ đầu tiên, không chờ AI. Không suy từ ngày xử lý. Thiếu dữ liệu cũ giữ null.

## KHÔNG CÓ Ở BE (OUT OF SCOPE) hoặc chưa đủ căn cứ mở UI
Không mở quản trị sáu loại lỗi, giao riêng Fast Track, công bố hàng loạt sau W31, tải ảnh thay ảnh trước đã ký, tự chọn tuyến đầu tiên, thêm bộ lọc không có tham số, tỷ lệ SUP duyệt hoặc KPI AI tự tính. Không tự mở nút xóa, xuất, realtime hay phê duyệt hàng loạt từ tên collection. Có GET danh sách export không đồng nghĩa được tạo export ở mọi màn.
