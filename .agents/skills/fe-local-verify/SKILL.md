---
name: fe-local-verify
description: Kiểm tra build, luồng PM và SUP, mạng và ảnh bằng Playwright MCP trước khi duyệt UI RoadGuard.
---
# Kiểm tra local

FE01–FE11 chỉ thiết kế, căn chỉnh, kiểm thử Playwright và chụp ảnh ở 1280×720 CSS px. Không triển khai responsive hay kiểm thử kích thước khác. Light-only Cam – Đen. Loại bỏ nhánh, biến, class, nút và kiểm thử chuyển giao diện tối. Sidebar đen than là màu cố định trên giao diện sáng.

1. Đọc AGENTS.md, DESIGN.md và docs/fe-handoff/04_LOCAL_QA.md. Ghi SHA, nguồn API, role và dữ liệu. Kiểm package-lock, dùng npm ci chỉ khi cần cài ở checkout riêng. npm run build, rồi npm run dev -- --host 127.0.0.1 --strictPort --port 5173. Kiểm origin được cấp CORS. Dùng địa chỉ thực tế từ Vite. Không dùng secret trong prompt, URL hay ảnh.
2. Dùng @playwright/mcp được cấu hình cho workspace. Đặt browser_resize với width=1280, height=720 trước khi mở màn. Dùng browser_navigate và browser_snapshot. Dùng bộ chọn role và accessible name. Đăng nhập bằng phiên thử riêng. Nếu không có thông tin thì chỉ chạy fixture và đánh dấu API thật NOT RUN. Không dùng endpoint production để thử lệnh ghi.
3. Xác nhận innerWidth === 1280 && innerHeight === 720. Chụp browser_take_screenshot với fullPage=false, kể cả popup. Đọc browser_console_messages và browser_network_requests. Không ghi headers nhạy cảm. Dùng browser_evaluate kiểm document.documentElement.scrollWidth <= document.documentElement.clientWidth, so scrollWidth/clientWidth trên nút, badge, tab và kiểm line-height thực tế. So ảnh trực tiếp về focus, dấu, nhãn dài, tràn, footer che nội dung. Kiểm cả bàn phím và focus.
4. Đối chiếu từng request với method, path, field và role của màn. Kiểm ID thay đổi khi chọn dòng và mô phỏng phản hồi đảo thứ tự. Dùng fixture đã loại PII hoặc môi trường riêng cho ghi. Không bấm lệnh thay đổi dữ liệu chung. Thử lỗi có chủ đích phải có trạng thái mong đợi. 401 kiểm phiên trước đăng nhập không mặc định là P0.
5. Mở lại cùng case sau mỗi sửa. Lỗi quyền, sai hồ sơ, lệnh trùng, JS crash và HTTP ngoài dự kiến chặn luồng là P0. Vỡ layout, không dùng được bàn phím hoặc thiếu trạng thái là P1. Khi cần BE hoặc quyền, ghi blocker, không sửa giả ở FE. Dừng Vite và đóng tab test do mình mở. Báo bảng kết quả, ảnh đã che PII và ca chưa chạy. Không tự deploy.
