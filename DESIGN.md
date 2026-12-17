# RoadGuard · Hệ thiết kế vận hành V2

Mục tiêu trong ba giây người trực biết đang xem phản ánh nào, đường nào phù hợp và có thể làm gì tiếp. Dành không gian cho công việc. Tránh banner chào, thẻ tổng số và dòng hướng dẫn lặp tiêu đề.

## Màu
Một chủ đề duy nhất. Sidebar #111315, hover #1C1F24, chữ #F4F4F5, active chỉ thị cam #EA580C. Primary #EA580C, nền chọn #FFF1E9. Dùng #C2410C cho CTA chữ trắng để đạt tương phản, hover #983006. Vùng làm việc #F8FAFC, panel #FFFFFF, viền #E4E4E7, chữ #0F172A. Không bật dark mode hoặc đổi theme trong V2. Focus cam có khoảng tách. Không dựa riêng vào màu.

## Khung và nhịp
- Sidebar 240px, thu 64px. Tối đa sáu nhóm, một nhóm mở, giữ sáng cha khi vào chi tiết. Topbar 56px, breadcrumb và tài khoản. Chọn dự án một lần khi màn có phạm vi dự án. Không ép chọn trước ở hàng chờ SUP. Nội dung rộng tối đa 1440px, lề 24px, ở 1280 dùng 16px. Dùng lưới 4/8/12/16/24/32.
- Inter có dấu Việt hoặc system-ui. H1 24/32 600, h2 16/24 600, thân 14/21, meta 13/19. Số tabular-nums. Dòng bảng 48px, lọc và nút 40px, icon 18px. Nhãn đặt trên ô, đơn vị sát giá trị. Hiện lỗi dưới trường. Bán kính 8px điều khiển và 12px panel. Viền 1px, bóng nhẹ riêng popover. Không card lồng card, gradient trang trí, icon vô nghĩa hay ALL CAPS kéo dài.
- Một CTA đậm ở vùng quyết định. Nút, tab, mã, badge nowrap. Khi hẹp di chuyển cả nút xuống hàng hoặc vào menu có nhãn. Tên đường dài tối đa hai dòng có cách xem đầy đủ. Không ellipsis cho lý do từ chối. Không dựng mock thống kê để lấp chỗ trống.

## Màn chuẩn S1
```text
240  Điều phối phản ánh                         Giám sát
     ┌ Hàng chờ 344–376 ──┬ Bản đồ liên tục ───────────────┐
     │ Tìm mã    Sắp xếp  │ vị trí · đường đang đối chiếu │
     │ Report · giờ       │                                │
     │ Case · số báo cáo  ├ Ảnh và thông tin phản ánh ─────┤
     │ …                  │ ○ dự án / đoạn / khoảng cách  │
     │                    │ Bổ sung      Chuyển dự án      │
     └────────────────────┴────────────────────────────────┘
```
- 1440×900 dùng danh sách 368px, khe 16px. 1280×720 dùng 320px, bản đồ tối thiểu 240px. Header, vùng chọn và thanh quyết định là ba mức ưu tiên. Cuộn độc lập danh sách và chi tiết. Hành động sticky trong chi tiết không che nội dung cuối. Không ghim CTA nếu chưa mở phản ánh. Từ 1024 trở xuống thu sidebar. Dưới 768 dùng danh sách → chi tiết, Back giữ vị trí. Kiểm thêm 390×844.
- Chọn Report giữ dấu chọn bằng nền cam nhẹ và vạch trái. Đổi Report thay pin, ảnh và ứng viên cùng lúc. Chỉ ảnh có quyền, không icon ảnh giả. Hiển thị trạng thái không có tọa độ hoặc không tìm thấy tuyến. Không tô kín mặt đường. Khi có tim và bề rộng chuẩn, vẽ hai mép hở cách tim widthM/2 theo mét. Làm mượt chỉ để hiển thị.
- Rỗng ban đầu “Chưa có phản ánh chờ điều phối”. Rỗng sau tìm “Không tìm thấy mã này” cùng Xóa tìm kiếm. Tải lần đầu dùng khung giữ kích thước. Lỗi mạng giữ danh sách và cho thử lại đúng GET. Ứng viên không đủ điều kiện nêu lý do do BE cung cấp. Không tự suy lý do. Tab theo thứ tự đọc, Esc đóng hộp và trả focus. Kiểm zoom 200%, độ tương phản và dấu tiếng Việt.

## Quyết định duyệt mẫu
So ảnh 1440 và 1280 cùng dữ liệu. Chỉ nhân rộng khi người xem chỉ được trong 3 giây hàng đã chọn, vị trí, bước kế và lý do nút bị khóa. Ghi thành token và component dùng chung trước khi nhân bản. Không yêu cầu “làm đẹp hơn” chung chung, nêu vùng, vấn đề và tiêu chí đo được.
