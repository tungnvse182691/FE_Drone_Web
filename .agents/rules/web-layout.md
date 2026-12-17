> V2 dùng DESIGN.md và AGENTS.md ở gốc repo. Hướng dẫn thẩm mỹ dưới đây chỉ dành cho giao diện cũ. Giữ các điều kiện nghiệp vụ và kiểm thử còn áp dụng.

# Đối chiếu HTML Hoàng Hải

Dùng [skill dựng HTML](../../skills/roadguard-web/SKILL.md) cho từng vai trò. Chuẩn UI là `PM.html` và `SUP.html` tại `G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM/`. Handoff hiện hành là Supervisor `1da39eb9` và PM13 `bebb11ce`.

- Đặt HTML và Web ở trạng thái tương đương về dự án, tab, dữ liệu và bước xử lý. Đối chiếu header, sidebar, thành phần chung, tab, thứ tự khối, kích thước, khoảng cách, chữ, màu, icon và điểm ngắt. Dùng [DESIGN](../../skills/roadguard-web/DESIGN.md) cho token chính xác và [LAYOUT](../../skills/roadguard-web/LAYOUT.md) cho hành vi. Sidebar 244/68 px, header 68/60 px. Sidebar, drawer và flyout giữ cùng gradient/hệ màu ở hai theme.
- Đi danh sách → chi tiết → màn con, popup và xác nhận. Active theo route và mục cha, sidebar mở một nhóm. Back khôi phục dự án, lọc, cuộn và focus. 1–2 filter inline, từ 3 filter dùng popup/sheet. Sort trong scope list đang lọc. Kiểm Tab, Enter/Space, Escape và focus return.
- Lịch tuần bắt đầu Thứ Hai và lịch tháng theo Việt Nam, lấy hạn trong `[from,to)`, mở đúng nguồn. Timeline giữ thứ tự, ảnh giữ ID và phiên bản nguồn. Hiện đủ loading/empty/error, mất quyền và lỗi đọc lại. PM có B6 và quản lý hiện trường; SUP giữ luồng điều phối Report, duyệt, nghiệm thu và quyền quản trị.
- MapLibre theo version hiện có, có list khi map lỗi. ROAD WIDTH tính từ `sections[].widthM` của W39, dựng hai mép mở lệch `widthM/2` mét theo lý trình và phiên bản, giữ UUID riêng theo luồng.
- So sáng/tối ở 390, 768, 1024, 1280 và 1440 px. Khi có bằng chứng hình ảnh, lưu theo nhiệm vụ, vai trò, màn và trạng thái. Checker là `CURRENT_VERIFIED` về cấu trúc nguồn. Ghi các bước chưa chạy bằng API thật là `UNKNOWN`.
