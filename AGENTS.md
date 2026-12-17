# RoadGuard UI V2 · Quyết định 18/12/2026

Đọc DESIGN.md, docs/fe-handoff/01–04, operations.json và S1.controls.json. HTML cũ chỉ tra hành vi. Quy tắc V2 thay luật HTML-first và dark mode riêng cho V2. Giữ kiểm thử Q01–18, Q04b ở phạm vi áp dụng. Sol 6.2 medium thực hiện thay đổi code, Astra lập kế hoạch, điều phối và review. Dùng Superpowers, fe-contract-screen, fe-local-verify. UI UX Pro Max hỗ trợ bố cục và Impeccable rà ảnh. Quyết định chủ dự án cao hơn đề xuất từ skill.

Chỉ FE00–02, SUP /sup/cases và alias. Dừng sau ảnh duyệt 1440×900, 1280×720, 390×844. Không deploy. Không push hay cập nhật server BE nếu chưa được chủ dự án xác nhận. Tách nhánh BE nếu phải chuẩn bị code.

Guard và quyền server là bắt buộc. Không tạo API mới từ tên nút. Bảng S1 trong 03 là phạm vi nghiệp vụ, thao tác cục bộ không phát sinh ghi. Ảnh và bản đồ đúng Report. Không ghi QA chung. Fixture chỉ nằm ở test. Không log thông tin riêng, token hoặc URL proof. Giữ Auth, CSRF, ETag, QueryClient, router, alias và MapLibre. CSS V2 cách ly. Không dọn thay đổi ngoài phạm vi. Không thêm nút chết, thống kê tự tính hoặc dữ liệu giả trong app.
