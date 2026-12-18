# RoadGuard V2 · PM và Supervisor

PM.html và SUP.html là chuẩn duy nhất về thẩm mỹ, bố cục, màu, chữ và component theo vai trò. Đọc DESIGN.md. Astra medium trực tiếp viết UI. Chỉ giao diện sáng 1280×720. Không giữ theme tối, breakpoint thiết bị, mẫu cũ hoặc dùng !important để che xung đột.

Chỉ lấy CSS và cấu trúc thị giác từ HTML. Mỗi thao tác nghiệp vụ phải có trong docs/fe-handoff/02_API_SPEC_SUPERVISOR_PM.md, 03_SCREEN_FLOW.md và operations.json. Kiểm tra 01–04, S1.controls.json và fe-contract-screen. Không lấy script, nhãn mẫu, dữ liệu, KPI, nút hoặc bộ lọc ngoài hợp đồng. Không tự chọn tuyến. Giữ nguyên quyền server, router, alias, ngữ cảnh dự án, Auth, CSRF, ETag, QueryClient và MapLibre. Ảnh và bản đồ phải đúng Report.

Chỉ làm trên feat/ui-v2-redesign. Không ghi QA chung. Fixture chỉ ở test. Không log bí mật hoặc URL proof. Chạy check-s1, build, unit test, fe-local-verify và Playwright đọc QA cả hai vai trò trước khi kết luận. Chỉ phát hành Vercel Preview.
