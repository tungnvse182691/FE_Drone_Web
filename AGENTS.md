# RoadGuard UI V2

FE01–FE11 chỉ thiết kế, căn chỉnh, kiểm thử Playwright và chụp ảnh ở 1280×720 CSS px. Không triển khai responsive hay kiểm thử kích thước khác. Light-only Cam – Đen. Loại bỏ nhánh, biến, class, nút và kiểm thử chuyển giao diện tối. Sidebar đen than là màu cố định trên giao diện sáng.

Astra medium trực tiếp thiết kế và viết UI, CSS, component. Sol chỉ hỗ trợ script hoặc unit test ngoài phần thẩm mỹ. Không khóa wireframe hoặc kích thước từng vùng. Đọc DESIGN.md, docs/fe-handoff/01–04, operations.json và S1.controls.json. Dùng fe-contract-screen cho API, quyền, trạng thái, lỗi và phạm vi chức năng. Dùng fe-local-verify để kiểm tra. Các mẫu thiết kế chỉ để tham khảo.

Chỉ làm trên feat/ui-v2-redesign. S1 ba cột đã được duyệt. Tiếp tục FE03–FE11, giữ nguyên ngữ cảnh dự án và phân quyền khi điều hướng. Chạy kiểm tra hợp đồng, build, Playwright và smoke đọc QA cho hai vai trò. Chỉ phát hành Vercel Preview trên nhánh này.

Guard và quyền server là bắt buộc. Không tạo API mới từ tên nút. Bảng S1 trong 03 là phạm vi nghiệp vụ, thao tác cục bộ không phát sinh ghi. Ảnh và bản đồ đúng Report. Không ghi QA chung. Fixture chỉ nằm ở test. Không log thông tin riêng, token hoặc URL proof. Giữ Auth, CSRF, ETag, QueryClient, router, alias và MapLibre. CSS V2 cách ly. Không dọn thay đổi ngoài phạm vi. Không thêm nút chết, thống kê tự tính hoặc dữ liệu giả trong app.
