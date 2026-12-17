# RoadGuard · Project Dashboard

FE01–FE11 chỉ thiết kế, căn chỉnh, kiểm thử Playwright và chụp ảnh ở 1280×720 CSS px. Không triển khai responsive hay kiểm thử kích thước khác. Light-only Cam – Đen. Loại bỏ nhánh, biến, class, nút và kiểm thử chuyển giao diện tối. Sidebar đen than là màu cố định trên giao diện sáng.

Astra medium tự quyết bố cục và mật độ theo tác vụ. Lấy cảm hứng từ [shadcn-admin](https://github.com/satnaing/shadcn-admin). Không sao chép dữ liệu, KPI hay tính năng mẫu.

## Màu
Một chủ đề duy nhất. Sidebar #111315, hover #1C1F24, chữ #F4F4F5, active chỉ thị cam #EA580C. Primary #EA580C, nền chọn #FFF1E9. Dùng #C2410C cho CTA chữ trắng để đạt tương phản, hover #983006. Vùng làm việc #F8FAFC, panel #FFFFFF, viền #E4E4E7, chữ #0F172A. Không bật dark mode hoặc đổi theme trong V2. Focus cam có khoảng tách. Không dựa riêng vào màu.


## Phân cấp thông tin
Ưu tiên việc đang xử lý, vị trí, bằng chứng và quyết định. Dùng chữ có dấu Việt rõ ràng, số thẳng cột, mã dễ phân biệt. Nút, tab và badge không rớt dòng. Giữ nguyên lý do từ BE. Mỗi vùng quyết định chỉ có một hành động chính. Cuộn trong vùng dữ liệu, giữ điều khiển quan trọng trong tầm nhìn.

## S1
- Chọn Report giữ dấu chọn bằng nền cam nhẹ và vạch trái. Đổi Report thay pin, ảnh và ứng viên cùng lúc. Chỉ ảnh có quyền, không icon ảnh giả. Hiển thị trạng thái không có tọa độ hoặc không tìm thấy tuyến. Không tô kín mặt đường. Khi có tim và bề rộng chuẩn, vẽ hai mép hở cách tim widthM/2 theo mét. Làm mượt chỉ để hiển thị.
- Rỗng ban đầu “Chưa có phản ánh chờ điều phối”. Rỗng sau tìm “Không tìm thấy mã này” cùng Xóa tìm kiếm. Tải lần đầu dùng khung giữ kích thước. Lỗi mạng giữ danh sách và cho thử lại đúng GET. Ứng viên không đủ điều kiện nêu lý do do BE cung cấp. Không tự suy lý do. Tab theo thứ tự đọc, Esc đóng hộp và trả focus. Kiểm độ tương phản và dấu tiếng Việt.


## Thành phần chung
- Dùng Sidebar, Header, Main và SidebarTooltip trong src/components/v2/DashboardShell.tsx. Ghi tùy chọn desktop trong roadguard.v2.sidebar. Khi thu nhỏ, hover hoặc focus icon phải đọc được tên. Thu hàng chờ độc lập, giữ truy vấn, lựa chọn và nháp.
- DataTable dùng TanStack Table cho dòng và cột. Giữ nguyên thứ tự, lọc và cursor của BE. Chỉ dùng Tabs khi có nhiều chế độ xem được mô tả trong screen flow. Dialog dùng cho quyết định và ảnh phóng to, trả focus về nút đã mở. Không biến thao tác hiển thị thành lệnh ghi.

## Bản đồ từ S1 đến FE11

Dùng src/components/v2/RoadMap.tsx cho mọi màn V2. Bật scrollZoom, chặn cuộn lan, resize theo khung. Phóng lớn giữ tâm, zoom và lựa chọn. Esc thu bản đồ. Không dùng màu nền tối. Khi xa giữ nét tuyến, khi gần hiển thị hai nét tròn mở, không tô và không nối hai đầu.

S1 lấy tim từ CompanyMap. Khi khớp dự án, đoạn và phiên bản đã chọn mới đọc Geo để lấy wgs84Centerline và widthProfile. Không đủ hồ sơ thì chỉ vẽ tim. buildRoadCorridorOutline dùng offset mét từ đầu tuyến, nửa bề rộng mỗi phía, smoothstep trong 4 m quanh mốc, rút ngắn theo đoạn ngắn và giới hạn miter. Không ghi ngược tọa độ, lý trình hay tính lại điều kiện chuyển dự án.


## Duyệt mẫu
Chụp 1280×720 cho trạng thái mặc định, thu sidebar và mở rộng bản đồ. S1 ba cột đã duyệt là chuẩn về mật độ, độ tương phản và thao tác. Từng phân hệ tự chọn bố cục theo mục tiêu công việc.
