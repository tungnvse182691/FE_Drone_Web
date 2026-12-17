---
name: roadguard-web
description: Dựng và đối chiếu Web PM và Giám sát từ HTML đóng băng với route và API thật theo bàn giao BE.
---
> V2 dùng DESIGN.md và AGENTS.md ở gốc repo. Hướng dẫn thẩm mỹ dưới đây chỉ dành cho giao diện cũ. Giữ các điều kiện nghiệp vụ và kiểm thử còn áp dụng.


# Từ HTML đến Web

1. Đọc [AGENTS.md](../../AGENTS.md), [rule layout](../../.agents/rules/web-layout.md), [DESIGN](DESIGN.md) và [LAYOUT](LAYOUT.md). Chọn PM.html hoặc SUP.html trong `G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM/` theo vai trò và trạng thái.
2. Đọc tin và handoff Web hiện hành, gồm Supervisor `1da39eb9` và PM13 `bebb11ce`, cùng OpenAPI liên quan. Nếu khác biệt về trường, quyền hoặc luồng, ghi màn, bước, endpoint/trường, ảnh hưởng và quyết định cần chốt.
3. Lập ma trận [HTML-first](../../docs/ai-handover/HTML-FIRST-UI-WORKFLOW.md). Giữ Q01–Q16 và Q04b theo spec Supervisor, ghi riêng phạm vi PM. Đọc `src/config/navigationCore.ts`, `src/components/layout/Sidebar.tsx`, `src/App.tsx` và chạy `node docs/design/pm-rebuild/check-source-reference.mjs`.
4. Dựng shell bằng token/size từ HTML, giữ hành vi theo vai trò. Đối chiếu menu, popup/Back, lọc/sort theo scope, lịch tuần/tháng Việt Nam, timeline, ảnh theo nguồn và hai mép W39 lệch `widthM/2` mét theo từng đoạn.
5. So sáng/tối, responsive, keyboard và các trạng thái lỗi. Khi tích hợp trong phạm vi cho phép, kiểm API thật, ghi `CURRENT_VERIFIED` cho bằng chứng đã quan sát, `TARGET_CONFIRMED` cho handoff, `PROPOSED` cho dự kiến và `UNKNOWN` cho ca chưa chạy.

Dùng **Sol 6.2 medium** cho implementation, gồm cả sửa code. Dành **Astra** cho viết spec, lập kế hoạch và review.
