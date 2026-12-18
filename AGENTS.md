# RoadGuard V2 · PM và Supervisor

PM.html, SUP.html và DESIGN.md là chuẩn thẩm mỹ về màu sắc, chữ, khoảng cách và component theo vai trò. Chỉ giao diện sáng 1280×720. Không giữ theme tối, breakpoint thiết bị, mẫu cũ hoặc dùng !important để che xung đột.

Cấu trúc điều hướng (sidebar), nhóm chức năng và nhãn hiển thị được phép tối ưu theo luồng nghiệp vụ thực tế và khả năng BE cung cấp, không khóa cứng thứ tự menu theo HTML tĩnh. Mỗi thao tác nghiệp vụ và mục điều hướng phải có căn cứ trong docs/fe-handoff/02_API_SPEC_SUPERVISOR_PM.md, 03_SCREEN_FLOW.md và operations.json. Không bịa KPI, nút hoặc bộ lọc ngoài hợp đồng BE. Không tự chọn tuyến. Giữ nguyên quyền server, router, alias, ngữ cảnh dự án, Auth, CSRF, ETag, QueryClient và MapLibre. Ảnh và bản đồ phải đúng Report.

Chỉ làm trên feat/ui-v2-redesign. Không ghi QA chung. Fixture chỉ ở test. Không log bí mật hoặc URL proof. Chạy check-s1, build, unit test, fe-local-verify và kiểm thử QA cả hai vai trò trước khi kết luận. Chỉ phát hành Vercel Preview.
