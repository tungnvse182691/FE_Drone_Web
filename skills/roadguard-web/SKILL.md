---
name: roadguard-web
description: Thiết kế, tạo preview, triển khai và review UI RoadGuard Web cho PM và Supervisor, đồng bộ nhận diện với Mobile Crew. Dùng khi thay đổi layout, dashboard, bảng, form, MapLibre, ảnh bằng chứng, điều hướng, responsive, typography hoặc theme.
---

# RoadGuard Web UI

1. Đọc [AGENTS.md](../../AGENTS.md), [rule layout](../../.agents/rules/web-layout.md), [DESIGN.md](DESIGN.md) và tài liệu Web trong bảng đọc của AGENTS. Dùng Superpowers theo giai đoạn hiện tại. Dùng UI/UX Pro Max để soát bố cục, khả năng tiếp cận và tương tác khi môi trường có skill. Bản dự án nằm trong repo Mobile tại `.agents/skills/ui-ux-pro-max/SKILL.md`. Nếu thiếu skill, soát theo checklist Web. Lấy computed style từ HTML B trước khi chọn component React.
2. Dùng [phiếu màn hình và quy trình bàn giao](../../docs/ai-handover/WEB-MOBILE-LAYOUT-GUIDE.md). Ghi vai trò, tác vụ, route, quyền, đối tượng, nguồn từng trường, bước tiếp theo và trạng thái lỗi. Mở màn Web liên quan và mẫu Mobile phù hợp trước khi sửa. Tra router, contract, DTO và hiện trạng BE khi kết luận một chức năng tích hợp được.
3. Chọn bố cục theo tác vụ. Dùng bảng cho danh sách cần so sánh, bản đồ và danh sách cho tác vụ có vị trí, panel cho kiểm tra nhanh, trang riêng cho bằng chứng nhiều mục hoặc biểu mẫu dài. Giữ định danh, thứ tự ưu tiên, thanh điều hướng và đường quay về. Sử dụng bố cục hẹp theo quy tắc Web.
4. Với màn mới hoặc đổi cấu trúc/thứ tự thao tác, dùng [quy trình từ HTML đến triển khai](../../docs/ai-handover/HTML-FIRST-UI-WORKFLOW.md). Dựng khung điều hướng trước, rồi màn chính, màn con và popup. Dùng dữ liệu mẫu có nhãn, thử như đúng vai trò và đưa người phụ trách duyệt trước khi nhân rộng hoặc nối API. Với chỉnh sửa cục bộ, kiểm trực tiếp màn đang có theo phạm vi. Nếu thiếu trường API, ghi điểm thiếu và cách UI thể hiện. Fixture chỉ dùng trong preview hoặc test đã tách khỏi chế độ tích hợp.
5. Dùng Playwright kiểm luồng và Chrome DevTools kiểm layout, font, console và mạng. Kiểm sáng/tối, desktop và màn hẹp, bàn phím, tên tiếng Việt dài, dữ liệu trống/lỗi và trạng thái gửi. Rà hai lượt theo checklist layout. Khi bàn giao ghi nguồn thiết kế, tệp thay đổi, kết quả kiểm và các trường BE cần bổ sung.

**PM và Giám sát · ưu tiên giao diện** — [HTML B đã duyệt và quy trình đối chiếu](../../docs/design/pm-rebuild/README.md) quyết định bố cục, màu, chữ, khoảng cách và tương tác khi có khác biệt với V2, Stitch hoặc Mobile. Với màn riêng của Giám sát, dựng HTML cùng khung B và đúng quyền trước. Chỉ chuyển từng màn sang React sau khi kiểm ảnh sáng/tối, phạm vi dự án và responsive. Dữ liệu mẫu chỉ dùng trong HTML và kiểm thử.
