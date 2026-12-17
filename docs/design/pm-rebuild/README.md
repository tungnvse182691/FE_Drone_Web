# PM và Giám sát · dựng theo HTML đóng băng

## Nguồn chuẩn

- `G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM/PM.html`
- `G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM/SUP.html`

Không dùng SUP pending cũ. Handoff mới nhất trong `G:/My Drive/ChatGPTRP/News/Web/` gồm Supervisor screenflow `1da39eb9` và PM13 `bebb11ce`. HTML quyết định bố cục/tương tác, handoff quyết định API/quyền/flow. Route/menu phải đối chiếu mã hiện tại.

## Quy tắc

PM và SUP dùng shell chung, SUP giữ behavior riêng. MapLibre dùng version package thực tế và chiều rộng biến thiên. 1–2 filter inline, nhiều hơn popup/sheet. Sort chỉ trong scope. Preview, timeline, calendar, map fallback, loading/error/empty, sáng/tối, responsive và keyboard Back/Escape là tiêu chí.

## Kiểm tra

Ma trận màn/API và Q01–Q16 nằm trong [HTML-FIRST-UI-WORKFLOW](../../ai-handover/HTML-FIRST-UI-WORKFLOW.md). Chạy checker offline:

```powershell
node docs/design/pm-rebuild/check-source-reference.mjs
```

Checker đọc HTML, `navigationCore.ts` và `App.tsx`, không mock, không server, không live write. Kết quả cấu trúc không thay thế preview hoặc API/deployment.
