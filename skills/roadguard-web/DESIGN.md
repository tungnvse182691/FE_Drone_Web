# Thiết kế HTML Hoàng Hải

PM dùng [HTML B](../../docs/design/pm-unslop/office.js) và [mẫu Tổng quan](../../docs/design/pm-rebuild/overview.js). Giám sát dùng các mẫu `sup-*.html` trong [pm-rebuild](../../docs/design/pm-rebuild/). Lấy kích thước, font, màu và breakpoint của đúng màn từ HTML và CSS đã duyệt.

Trong [preview PM Task 1](../../docs/design/pm-task-1/index.html), nền và màu nhấn ngoài thanh bên theo Review10. Nền sáng và tối là `#efece6` và `#0e0c0d`, màu nhấn lần lượt là `#b53808` và `#ff9447`. Thanh bên, ngăn điều hướng trên điện thoại và menu khi thu gọn dùng cùng nền `linear-gradient(180deg, #181411 0%, #201814 100%)` ở hai giao diện. Chữ và biểu tượng điều hướng dùng màu `#BDB3A8` ở cả hai giao diện, kể cả khi rê chuột hoặc đang chọn. Tên **Hoàng Hải** dùng màu `#F5F1EB` và đứng trên dòng nhỏ **Hệ thống bảo trì bảo hành** màu `#BDB3A8`. Cột STT đứng đầu danh sách ở cả hai kích thước và đánh lại số theo kết quả sau lọc. Số ghim trên bản đồ vẫn theo định danh điểm. Token của bản mẫu nằm trong [preview.css](../../docs/design/pm-task-1/preview.css).

Card, thanh bên, ngăn điều hướng và menu thu gọn dùng đường viền trung tính mảnh khi cần phân tách. Dùng nền và độ đậm chữ để phân biệt mục đang chọn. Focus bàn phím dùng vòng viền trung tính có độ tương phản tối thiểu 3:1. Ngoài vùng điều hướng, màu cam dùng cho hành động chính, biểu tượng, nhãn và lớp dữ liệu bản đồ có ý nghĩa.

Thanh bên rộng 244 px khi mở và 68 px khi thu. Header cao 68 px trên desktop, 60 px trên điện thoại. Giữ số cạnh nhãn, cột STT riêng, card vừa nội dung và ảnh hiện trường theo nhóm như HTML.
