# LIVING PROJECT TIMELINE V3 — DESIGN & IMPLEMENTATION SPEC

## 1. Cấu trúc 6 mốc + Vòng đời bảo hành tách riêng
- **Chuỗi 6 mốc dọc xen kẽ trái/phải:**
  1. `01` Bàn giao công trình
  2. `02` Xác nhận tim tuyến
  3. `03` Bay Drone và thu thập dữ liệu
  4. `04` Phân tích và thẩm định
  5. `05` Điều phối và sửa chữa
  6. `06` Nghiệm thu
- **Theo dõi bảo hành & Đóng vận hành:** Đặt riêng tại thanh `.pt-lifecycle-strip` phía dưới chuỗi 6 mốc — giữ nguyên 100% nghiệp vụ đóng vận hành từ Backend (`projectClosureQuery`), bấm mở trực tiếp popup Đóng vận hành, không tự đánh dấu kết thúc dự án.

## 2. Đã loại bỏ hoàn toàn theo chuẩn V3 Anti-Slop
- Bỏ thanh gradient tiến độ ngang xanh-cam và tỷ lệ `X/7`.
- Bỏ hoàn toàn neon glow, radar pulse, vòng xoay orbital và hiệu ứng phình node.
- Bỏ mũi tên navigate trang trí (`ArrowRight`) trên card timeline và trên tiêu đề link trong popup.
- Bỏ phần lặp tên dự án (đã hiển thị thống nhất trên `OfficeProjectSelect` của Global Header).

## 3. Dây dẫn mảnh 2px (`FlowConnector`)
- `filled`: xanh lá thành công (`--pt-wire-done`) với dòng sáng mảnh chạy bên trong.
- `moving`: vàng cảnh báo (`--pt-wire-active`) với dòng sáng mảnh chạy bên trong.
- `idle`: xám trung tính (`--pt-wire-idle`), luôn nhìn thấy ở cả Light & Dark Mode, không animation.
- `blocked`: đỏ ngữ nghĩa (`--pt-wire-blocked`), tĩnh, không gây hiểu nhầm tiến triển.

## 4. Cải tiến Popup & Lịch sử sự kiện (Section 14 & 15)
- **Bay Drone (03):** Gộp danh sách dữ liệu khảo sát (datasets) **inline** ngay trong từng nhiệm vụ, không dựng khối dropdown riêng gây nhầm thành đợt bay khác; bỏ UI lịch bay riêng trong Timeline.
- **Phân tích AI (04):** Thay `Job #bc06622b` bằng tên nghiệp vụ dễ hiểu `Lượt phân tích AI 01`, `Lượt phân tích AI 02`, ...; giữ phân biệt AI chạy xong với PM đã thẩm định.
- **Lịch sử sự kiện:** Bỏ các đoạn văn kỹ thuật lặp và ẩn gọn section lịch sử khi không có sự kiện (vẫn luôn hiển thị lỗi API thật kèm nút Thử lại nếu lỗi).
