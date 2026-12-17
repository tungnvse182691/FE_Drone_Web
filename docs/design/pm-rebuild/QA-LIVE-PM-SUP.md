# GoatH · Kịch bản kiểm tra PM và Giám sát trên API thật

Mốc đầu d6d10b1. HTML B và sup-*.html là chuẩn giao diện. Nguồn nghiệp vụ do BE cung cấp trong News/Web ngày 17/12/2026 gồm PM13 bebb11ce (README.md, ui-flow.yaml và openapi.pm13.json) và cập nhật phiên 1da39eb9 lúc 16:05. Các ca dưới đây là mục cần kiểm chứng. Khi BE chưa xác nhận, ghi câu hỏi trước khi đổi thiết kế.

## Điều kiện và cách ghi kết quả

Dùng https://roadguard-web-goath.vercel.app qua Tailscale, tài khoản thử đã cấp, không chặn hay thay phản hồi API. Chạy từng vai trò riêng, chỉ ghi vào dữ liệu QA được phép. Ghi phiên bản, vai trò, màn, bước, mã HTTP hoặc kết quả hiển thị và bước còn chặn. Thiếu dữ liệu thì đánh dấu chưa chạy. Không lưu cookie, mật khẩu, URL ký hay ảnh riêng vào báo cáo.

| Ca | Mục đích và thao tác | Kết quả cần thấy |
|---|---|---|
| A1 PM, A2 SUP | Mở dashboard khi chưa có phiên, đăng nhập, tải lại, thử gia hạn khi có điều kiện, mở đường dẫn vai trò kia rồi đăng xuất và Back | Đúng vai trò, đọc được dự án, giữ phiên sau F5, không lộ dữ liệu chéo, thoát xóa phiên |
| B1 Tổng quan | Chuyển tất cả và từng dự án, bấm từng chỉ số, đổi trang và Back, mở ngày trong lịch | Tổng và danh sách cùng phạm vi, giữ lọc, SUP không gọi thẩm định PM |
| B2 Dự án | Tìm dự án và người, xem liên hệ, việc và chuyến bay, PM thêm Crew hoặc Operator hợp lệ trên dự án QA | Mã ngắn, UUID khi mở, không trùng, đúng quyền |
| B3 Bản đồ | Chọn tuyến, đoạn, lỗi thiếu GPS, mở rộng, quay về và thử nhập hình học sai | Danh sách và ghim đồng bộ, không tạo tọa độ giả, giữ lựa chọn |
| C1 SUP điều phối | Tìm hai Report cùng Case, xem chứng cứ, chọn tuyến hợp lệ, thử điểm thiếu GPS và ngoài 60 m | Chỉ điều phối đúng Report, từ chối điểm sai, đọc lại sau ghi |
| C2 PM xác minh | Mở đúng điểm, chọn tuyến khi có nhiều ứng viên, đi tới FIELD hoặc drone | Giữ caseId, reportId, pointId và dự án, chặn khi không đối chiếu được |
| D1 Crew | Tạo nháp đo nhiều lỗi cùng tuyến, đọc W18 trên phiên khác, kiểm đích và W20, mở kết quả | Chặn khác tuyến và sai tập điểm, hiển thị ảnh theo nhóm, số đo, đơn vị và chính sách ghim |
| D2 Drone | Chọn người bay, drone và hạn, W32 → W33, chọn chặng, xem clip, W12 → W13 | Vẽ hình học lúc giao, nguồn lịch sử chỉ đọc, 409 xóa lựa chọn, chỉ quyết định khi đúng phiên bản và GPS |
| E1 NORMAL | PM trình gói, SUP trả hoặc duyệt W27, PM giao Crew và hậu kiểm từng dòng, SUP W29 → W31 | Một quyết định cả gói, đúng vòng và ETag, kiểm trạng thái sau ghi |
| E2 Fast Track | PM kiểm kết quả, SUP xác nhận gói thuần hoặc hỗn hợp, mở từng Report | Gói thuần dùng W26 không gửi vòng, không giao lại Crew, chỉ công bố đúng Report đủ điều kiện |
| F1 Hỗ trợ | Mở thông báo nguồn, hồ sơ, ngoại tuyến, lưu trữ và quản trị | Tôn trọng vai trò, dự án, trạng thái hết quyền và Back |
| F2 Báo cáo | Lọc nhật ký, báo cáo, chuyển trang độc lập hai danh sách RPT-09 | Đúng đơn vị và cặp nguồn, không lặp dòng, thấy rõ dữ liệu trống |

Với mỗi màn, kiểm tra ở 390 và 1280 px, sáng và tối, bàn phím, nhãn cạnh số, trạng thái tải/rỗng/lỗi, tránh tràn ngang. Thử tìm kiếm, phân trang, đổi dự án, tải lại và Back. Đối chiếu HTTP thật sau thao tác. Không lặp POST khi chưa rõ kết quả.
