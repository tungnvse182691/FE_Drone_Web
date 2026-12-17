---
name: fe-contract-screen
description: Dựng một màn RoadGuard theo hợp đồng đã kiểm tra, không phát sinh tính năng.
---
# Một màn mỗi lượt
Đọc AGENTS.md và DESIGN.md. Tìm màn trong 03_SCREEN_FLOW.md. Mở operations.json và 02_API_SPEC_SUPERVISOR_PM.md theo key. Lập bảng nhãn | key hoặc LOCAL | role | điều kiện | input | response | lỗi | GET đọc lại. Không có bằng chứng thì ẩn. Không suy API từ code cũ, Swagger đơn lẻ, route Mobile hoặc tên trường. So adapter thật ở src/api. Chỉ ràng buộc hợp đồng, quyền, trạng thái, lỗi và phạm vi chức năng. Astra medium tự thiết kế bố cục. Test selector, adapter, nháp và quyền trước khi gắn mạng. Gọi fe-local-verify. Dừng ở ảnh duyệt nếu là S1.
