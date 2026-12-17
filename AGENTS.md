# Hoàng Hải Web · PM và Giám sát

## Nguồn chuẩn và phạm vi

- Dùng [skill dựng HTML](skills/roadguard-web/SKILL.md) cho giao diện và thao tác. UI chuẩn là `PM.html` và `SUP.html` đóng băng tại `G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM/`. Tài liệu lịch sử dùng để tra cứu.
- Tra `G:/My Drive/ChatGPTRP/News/news.md` và bản tin QA PM29 `G:/My Drive/ChatGPTRP/News/Web/20261217-2216-RoadGuard-Web-PM29-54bf8afa.md` (17/12/2026, BE `54bf8afa`). Mở `README.md` trong ZIP cùng tên rồi đọc `maps.md`, `operations.md` hoặc `communications.md` theo phạm vi. Dùng `openapi.pm29.json` cho 33 đường dẫn thay đổi trên nền PM13 `bebb11ce`. Tra handoff Supervisor `1da39eb9` cho phần còn áp dụng và xem [trạng thái PM29](docs/design/sup-html/BE-UX-PM-SUP.md#trạng-thái-pm29--17122026). Nếu thiếu căn cứ về trường, quyền hoặc luồng, ghi rõ để chủ dự án chốt.
- Dùng **Sol 6.2 medium** cho implementation, gồm cả các lần sửa code. **Astra** chỉ dùng cho spec, kế hoạch và review.

## Quy tắc dựng và kiểm tra

- PM và SUP dùng chung shell, token, kích thước và thành phần trong [DESIGN](skills/roadguard-web/DESIGN.md) và [LAYOUT](skills/roadguard-web/LAYOUT.md). Giữ phạm vi và hành vi riêng theo vai trò. Trước khi đổi menu/route, đọc `src/config/navigationCore.ts`, `src/components/layout/Sidebar.tsx` và `src/App.tsx`.
- Dùng MapLibre theo version hiện có. ROAD WIDTH của tuyến R4 lấy từng đoạn W39, vẽ hai mép hở lệch `widthM/2` mét theo phiên bản. Map lỗi có list. Lọc 1–2 điều kiện inline, từ 3 dùng popup/sheet. Sort trong scope đang lọc. Kiểm popup/Back, cuộn và focus, lịch tuần/tháng Việt Nam, ảnh theo nguồn, loading/error/empty, sáng/tối và responsive theo [rule layout](.agents/rules/web-layout.md).
- Trước khi triển khai, đối chiếu [ma trận HTML-first](docs/ai-handover/HTML-FIRST-UI-WORKFLOW.md). Giữ Q01–Q16 và Q04b của Supervisor, kịch bản PM ghi riêng. Chạy `node docs/design/pm-rebuild/check-source-reference.mjs`. Gắn `CURRENT_VERIFIED`, `TARGET_CONFIRMED`, `PROPOSED` hoặc `UNKNOWN` theo đúng loại bằng chứng. Checker xác nhận cấu trúc nguồn; ca chưa chạy trên API thật giữ `UNKNOWN`.
