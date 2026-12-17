---
name: roadguard-web
description: Dựng và đối chiếu màn PM và Giám sát từ HTML Hoàng Hải với API thật theo bàn giao Web mới nhất của BE.
---

# Từ HTML đến Web

1. Mở [bản HTML đã duyệt](../../docs/design/pm-rebuild/README.md) và [thiết kế](DESIGN.md). Chọn đúng vai trò, màn và trạng thái.
2. Đọc bàn giao Web mới nhất theo [AGENTS.md](../../AGENTS.md). Dùng luồng và OpenAPI do BE cấp để lập kịch bản trước khi sửa.
3. Đối chiếu từng màn theo [web-layout](../../.agents/rules/web-layout.md). Dùng API thật khi tích hợp và kiểm thử. Ghi riêng những trạng thái chưa có dữ liệu.
4. Nếu thiếu trường hoặc quy trình BE khác HTML, ghi màn, bước, endpoint hoặc trường, ảnh hưởng và quyết định cần chốt trước khi đổi thiết kế.
