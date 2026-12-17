> V2 dùng DESIGN.md và AGENTS.md ở gốc repo. Hướng dẫn thẩm mỹ dưới đây chỉ dành cho giao diện cũ. Giữ các điều kiện nghiệp vụ và kiểm thử còn áp dụng.

# Thiết kế HTML Hoàng Hải

`PM.html` và `SUP.html` trong `G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM/` là hai bản UI đóng băng. Lấy cascade cuối và trạng thái tương đương của đúng vai trò. Handoff Supervisor `1da39eb9` và PM13 `bebb11ce` quy định API, quyền và hành trình.

## Token shell chung

| Token | Sáng | Tối |
|---|---|---|
| `--bg` | `#efece6` | `#0e0c0d` |
| `--surface` / `--soft` | `#fff` / `#f7f4ef` | `#1c1819` / `#241f1f` |
| `--ink` / `--muted` / `--line` | `#171310` / `#635a51` / `#e6e0d8` | `#f5f2ee` / `#c5bcb5` / `#3c3432` |
| `--brand` / `--tint` | `#b53808` / `#fff0df` | `#ff9447` / `#3c291d` |
| `--good` / `--warn` / `--bad` / `--info` | `#146c35` / `#9a4106` / `#b41538` / `#075985` | `#4ade80` / `#fbbf24` / `#fb7185` / `#38bdf8` |
| `--control-line` / `--focus` | `#85796b` / `#555` | `#85776f` / `#ccc` |

- `--accent: #f97316`. Ngoài điều hướng, dùng cam cho hành động chính, biểu tượng, nhãn và lớp dữ liệu bản đồ có ý nghĩa. Viền trung tính mảnh phân tách card/sidebar/flyout. Vòng focus trung tính có tương phản tối thiểu 3:1.
- Sidebar, drawer và flyout cùng dùng `linear-gradient(180deg, #181411 0%, #201814 100%)`, viền `#605e5b`. Chữ và icon điều hướng luôn `#BDB3A8`, kể cả hover và active. Hover `#302820`, active `#46301f` với chữ đậm 700, hover trên active `#533921`, focus `2px solid #ddd` lệch `-2px`. Thương hiệu **Hoàng Hải** màu `#F5F1EB`, dưới là **Hệ thống bảo trì bảo hành** màu `#BDB3A8`.
- Body `14px/1.52 "Be Vietnam Pro","Segoe UI Variable Text","Segoe UI",Roboto,system-ui,sans-serif`, số tabular. H1 `clamp(23px, 2.05vw, 32px)`, H2 18 px, H3 15 px, chữ nhỏ 12 px. Mã dùng `"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif`, 13 px, weight 650, spacing `.012em`, số tabular.
- Sidebar 244 px mở, 68 px thu gọn. Header sticky 68 px desktop, 60 px mobile. Breakpoint drawer ở dưới 768 px, chiều rộng `min(295px, 88vw)`. Rail flyout rộng 245 px, cách trái 72 px. Icon điều hướng/header 19 px, mục chính tối thiểu 36 px, mục con 38 px với chữ 13 px. Logo 40 × 40 px.
- Lưới chung gap 16 px, panel bo 16 px viền 1 px, padding nội dung phổ biến 19 × 21 px. Dialog thường `min(580px, 94vw)`, tối đa `90dvh`, bo 21 px. Viewer ảnh `min(900px, 95vw)`, ảnh `object-fit: contain`, tối đa `62vh`. Lấy biến thể kích thước màn cụ thể từ HTML.
- Motion dùng 120 ms cho phản hồi ngắn, 170 ms khi hiện, 220 ms cho layout và 230 ms cho drawer, với `cubic-bezier(.2,.7,.2,1)` cho các chuyển động dùng `--motion-ease`.
- Giữ số cạnh nhãn, card vừa nội dung, cột STT đầu danh sách ở cả desktop và mobile. Đánh lại STT theo kết quả sau lọc, giữ nguyên định danh và số ghim bản đồ. Gom ảnh hiện trường theo nhóm nguồn và giữ thứ tự từng nhóm.

Xem [LAYOUT](LAYOUT.md) để áp dụng vào màn, popup, bộ lọc, lịch và bản đồ W39.
