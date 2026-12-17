> V2 dùng DESIGN.md và AGENTS.md ở gốc repo. Hướng dẫn thẩm mỹ dưới đây chỉ dành cho giao diện cũ. Giữ các điều kiện nghiệp vụ và kiểm thử còn áp dụng.

# Layout PM và Giám sát

## Shell, danh sách và chi tiết

- Dùng chung sidebar/rail/drawer, header với bộ chọn dự án, tìm nhanh, chuông, đổi theme và lối vào hồ sơ, breadcrumb, page/section header, tab, bảng hoặc list, card chỉ số, calendar, bản đồ và panel chi tiết. Lấy thứ tự, token và biến thể từ [DESIGN](DESIGN.md) và đúng HTML.
- Thứ tự nhóm PM là Dự án & tuyến → Điều phối hiện trường → Xử lý hư hỏng → Sửa chữa → Báo cáo & hồ sơ. SUP dùng cùng thứ tự sau khi HTML dời nhóm hiện trường, rồi thêm Quản trị. Tổng quan là mục trực tiếp. Chuông và hồ sơ nằm ở vị trí chuyên dụng. Palette tìm nhanh là bề mặt riêng.
- Dùng route thật để chọn mục và mục cha của màn con. Mở tối đa một nhóm, duy trì header cố định và vùng cuộn sidebar riêng. Rail mở flyout; drawer khóa nền và trả focus cho nút mở khi đóng. Giữ `projectId` ở URL màn theo dự án. Điều phối Report chưa gán dự án lấy phạm vi công ty.
- Đi theo danh sách → chi tiết → màn con hoặc popup → xác nhận → đọc lại. Breadcrumb và nút Back đưa về đúng danh sách, giữ dự án, tab, truy vấn/lọc, vị trí cuộn và focus. Modal có tên, nút đóng, focus đầu hợp lý, Tab trong modal, Escape và trả focus. Nếu Back đóng popup thì xử lý lớp trên cùng trước khi đổi trang. Màn hẹp dùng một cột và drawer/sheet theo HTML.
- 1–2 điều kiện lọc hiển thị inline. Từ 3 điều kiện dùng popup/sheet. Giữ bộ lọc đang áp dụng khi mở/đóng và có thao tác xóa theo màn. Sort chỉ đổi thứ tự tập hiện tại sau lọc, đúng phạm vi vai trò/dự án và dữ liệu list. Nếu API hỗ trợ tìm hoặc sort toàn tập, gửi tham số theo hợp đồng trước phân trang. Khi query hoặc scope đổi, reset cursor và loại phản hồi cũ.
- Giữ các trạng thái đang tải, trống, không quyền, lỗi ảnh, xung đột và đã lưu nhưng đọc lại lỗi. Nếu ghi có biên nhận và GET lỗi, thử lại GET. Đối chiếu cả keyboard Tab, Enter/Space, Escape, Back và focus return.

## Lịch, timeline và ảnh

- Lịch tuần/tháng theo ngày Việt Nam (`Asia/Ho_Chi_Minh`, UTC+07), tuần bắt đầu Thứ Hai. Giữ ngày đang chọn khi đổi mode, nút Hôm nay, trước/sau và danh sách việc theo ngày. Dùng hạn `[from,to)` với cả hai mốc cho API lịch và điều hướng bằng `sourceKind`, ID nguồn, `projectId`. PM có dòng chuyến B6 theo quyền, SUP xem công việc và gói theo nguồn của vai trò. Timeline giữ thứ tự hợp đồng và hiển thị múi giờ Việt Nam.
- Thẻ dùng ảnh đầu đủ quyền của từng nhóm. Mở popup ảnh gốc của đúng đối tượng và phiên bản, giữ thứ tự và hỗ trợ điều hướng ảnh bằng bàn phím. W35 dùng cặp `fileId` / `sourceId` theo evidence, W41 theo đúng Case/Report/file. Lấy thumbnail/gốc theo hợp đồng, có lỗi và thử lại, dọn blob khi mất quyền hoặc đổi phạm vi. Tách ảnh trước/sau và ảnh hiện trạng ngoại lệ bằng nhãn đúng nguồn.

## Bản đồ và ROAD WIDTH

- Dùng bản MapLibre đã khóa trong repo. Kích thước container thích ứng với viewport, panel và drawer. Giữ list thay thế khi bản đồ lỗi.
- ROAD WIDTH là bề rộng địa lý toàn phần từ GET W39 `P/routes/{routeId}` của đúng UUID tuyến Crew R4. Từ `centerline` và `sections[]` cùng `geometryVersion`, chia theo `fromM,toM`. Dựng hai đường mép với độ lệch vuông góc về mỗi phía là `widthM/2` mét trong hệ tọa độ cục bộ tính bằng mét, rồi chiếu lại kinh/vĩ độ cho MapLibre. Nối khúc quanh, để hở hai đầu. Nội suy chuyển bề rộng chỉ phục vụ hiển thị và giữ nguyên lý trình API. CSS/line-width chỉ điều khiển nét biểu diễn trên màn hình.
- Mở đúng `roadSectionVersionId` của từng đoạn. Giữ `sourceCurrent` nếu có để báo phiên bản cũ và giữ khóa tuyến theo dữ liệu BE, kể cả khi chia sẻ đoạn. Nếu chưa có tuyến R4, mở hồ sơ dự án và bản trình hình học. Thiếu điểm, đoạn, bề rộng hoặc phiên bản là trạng thái dữ liệu riêng. W07 cấp UUID phiên bản đoạn cho điều phối. W33 dùng snapshot hình học và dải khi giao chuyến PM, giữ `geometryVersion` và từng `legId` của snapshot.

## Vai trò và đối chiếu

PM điều hành Crew/Operator, chính sách sửa nhanh, đo/hậu kiểm, chuyến B6 và AI, trình gói và công bố tập phân đoạn. SUP điều phối từng Report, giao PM chính, duyệt bản trình hình học và gói NORMAL, xác nhận cuối theo loại gói, xem Fast Track đã được PM chấp nhận và quản trị theo quyền.

Đặt cùng trạng thái dự án, tab, dữ liệu và bước xử lý trước khi so sánh. Kiểm ở 390×844, 768, 1024, 1280×800 và 1440 px trong cả hai theme. Ghi kết quả theo vai trò, màn, trạng thái và phiên bản. Ca live chưa chạy là `UNKNOWN`.
