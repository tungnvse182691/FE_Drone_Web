# RoadGuard Web DESIGN.md

**PM và Giám sát · ưu tiên giao diện** — [HTML B đã duyệt và quy trình đối chiếu](../../docs/design/pm-rebuild/README.md) quyết định bố cục, màu, chữ, khoảng cách và tương tác khi có khác biệt với V2, Stitch hoặc Mobile. Với màn riêng của Giám sát, dựng HTML cùng khung B và đúng quyền trước. Chỉ chuyển từng màn sang React sau khi kiểm ảnh sáng/tối, phạm vi dự án và responsive. Dữ liệu mẫu chỉ dùng trong HTML và kiểm thử.

RoadGuard Web là bàn làm việc của PM và Supervisor. Nhận diện Hoàng Hải đi cùng Mobile qua nền ấm sáng/tối, dấu nhấn cam, mã dễ quét, trạng thái có nhãn, bề mặt gọn và cùng thứ tự đọc **đối tượng → trạng thái/hạn → bằng chứng → bước tiếp theo**. Bố cục Web ưu tiên so sánh hồ sơ, bản đồ và thao tác bằng bàn phím.

## Căn cứ thiết kế

- **Web runtime** tại `39f8ec8`. [foundation.css](../../src/components/arc/foundation.css), [index.css](../../src/index.css), [OfficeLayout](../../src/components/layout/OfficeLayout.tsx), [catalog component](../../docs/ai-handover/03_COMPONENT_CATALOG.md). [Design system V2](../../docs/ai-handover/02_DESIGN_SYSTEM.md) mô tả hệ thống. Khi bảng tài liệu và computed style khác nhau, kiểm theme, accent và cascade trong mã rồi cập nhật bảng.
- **Mobile đối chiếu** tại `2b31f5eeae41f61b316e2b83da43b598174edd04`. Đọc `src/design-tokens.ts`, `skills/DESIGN.md`, `docs/design/shared-390/LAYOUT-GUIDE.md`, `docs/design/shared-390/roadguard-390.css` và `docs/design/crew-390/reference/README.md`. Crew 390 duyệt tại `1b35a5a` là chuẩn bố cục và tỷ lệ cho bản mẫu. Mobile runtime dùng `warmColors` và bộ chữ theo vai trò. Chọn hình tham chiếu từ đúng màn, phiên bản và theme. Bộ HTML Crew, Reporter và Drone trong bàn giao Mobile R4 dùng để đối chiếu mẫu tương tác.
- **Hợp đồng Web** theo [AGENTS.md](../../AGENTS.md). Kiểm OpenAPI, route, type và quyền đang áp dụng ở thời điểm thực hiện. Hình mẫu giải thích cách trình bày và thao tác. Spec và hợp đồng xác định chức năng.
- **Tài liệu cũ**. Các worklog ghi palette vàng đồng và bản đồ màn Stitch thuộc các mốc lịch sử. Dùng token V2 cho Web mới và giữ phạm vi đổi màu theo task.

## 1. Token ngữ nghĩa

Bảng dưới dùng theme **Solar Orange / Obsidian** với accent cam mặc định. HEX dùng để đối chiếu. Giao diện Web gọi biến CSS hoặc lớp component tương ứng.

| Ý nghĩa | Web | Mobile warm | Sáng / tối |
| --- | --- | --- | --- |
| Nền chính | `--background` | `background` | `#efece6` / `#0e0c0d` |
| Bề mặt chính | `--surface-raised` | `surface` | `#ffffff` / `#1c1819` |
| Bề mặt phụ | `--surface-subtle` | `shell` | `#f7f4ef` / `#141112` |
| Chữ chính | `--foreground` | `onSurface` | `#171310` / `#f5f2ee` |
| Chữ phụ | `--text-secondary` | `secondary` | `#4d453e` / `#bdb5ae` |
| Nhấn thương hiệu | `--accent` | `accent` | `#f97316` / `#f97316` |
| Chữ nhấn | `--accent-ink` | `accentText` | `#b53808` / `#ff9447` |
| Thành công | `--success` | `positive` | `#146c35` / `#4ade80` |
| Cảnh báo | `--warning` | `attention` | `#9a4106` / `#fbbf24` |
| Lỗi hoặc từ chối | `--danger` | `negative` | `#b41538` / `#fb7185` |
| Thông tin | `--info` | `informative` | `#075985` / `#38bdf8` |

Dùng component nút chính của Web với `--cta-bg` và `--cta-fg`, kiểm tương phản ở đủ trạng thái. Cam thương hiệu dành cho nhận diện, lựa chọn hoặc điểm nhấn. Trạng thái luôn có nhãn chuẩn theo loại bản ghi. Viền, overlay, focus, hover, disabled và lớp sơn MapLibre lấy từ nguồn hiện tại của từng nền tảng.

### Palette của bản HTML PM Task 1

Trong [preview PM Task 1](../../docs/design/pm-task-1/index.html), nền và màu nhấn ngoài thanh bên theo Review10. Nền sáng và tối là `#efece6` và `#0e0c0d`, màu nhấn lần lượt là `#b53808` và `#ff9447`. Thanh bên, ngăn điều hướng trên điện thoại và menu khi thu gọn dùng cùng nền `linear-gradient(180deg, #181411 0%, #201814 100%)` ở hai giao diện. Chữ và biểu tượng điều hướng dùng màu `#BDB3A8` ở cả hai giao diện, kể cả khi rê chuột hoặc đang chọn. Tên **Hoàng Hải** dùng màu `#F5F1EB` và đứng trên dòng nhỏ **Hệ thống bảo trì bảo hành** màu `#BDB3A8`. Cột STT đứng đầu danh sách ở cả hai kích thước và đánh lại số theo kết quả sau lọc. Số ghim trên bản đồ vẫn theo định danh điểm. Token của bản mẫu nằm trong [preview.css](../../docs/design/pm-task-1/preview.css).

Card, thanh bên, ngăn điều hướng và menu thu gọn dùng đường viền trung tính mảnh khi cần phân tách. Dùng nền và độ đậm chữ để phân biệt mục đang chọn. Focus bàn phím dùng vòng viền trung tính có độ tương phản tối thiểu 3:1. Ngoài vùng điều hướng, màu cam dùng cho hành động chính, biểu tượng, nhãn và lớp dữ liệu bản đồ có ý nghĩa.

## 2. Chữ, biểu tượng và nhịp

- Web dùng `--font-body` / `--font-display` theo foundation với Be Vietnam Pro, fallback Roboto và system. Dùng `--font-mono` cho mã, tọa độ hoặc số cần căn cột. Mobile Crew warm dùng Roboto. Tính đồng bộ đến từ thứ bậc và nhịp đọc, font theo runtime mỗi nền tảng.
- Màn Web dùng cùng mức chữ cho tiêu đề ngang cấp. Ưu tiên cỡ semantic hiện có, ví dụ `--text-2xl` cho tiêu đề trang thông thường, `--text-xl` cho tiêu đề nhóm nổi bật, `--text-base` cho nội dung, `--text-sm` cho metadata. Dùng văn bản thật để kiểm dấu tiếng Việt, zoom và làm nổi mã.
- Dùng icon từ component Web đang dùng ở đúng ngữ cảnh, giữ icon có cùng độ đậm và ý nghĩa giữa bảng, bản đồ và viewer. Nút chỉ icon có tên truy cập. Header và Sidebar đang dùng `src/assets/brand-logo.webp`. Tái sử dụng asset thương hiệu trong shell.
- Dùng `--space-*`, `--radius-control`, `--radius-panel`, `--radius-surface` và các biến chiều cao control hiện có. Mật độ thực dụng cho bảng, khoảng thở cho form và bằng chứng. Dùng border và phân nhóm trước khi tăng bóng. Giữ một lớp hiệu ứng nhẹ ở vùng cố định nếu shell đã dùng. Tôn trọng reduced motion.

## 3. Chuyển mẫu Mobile sang Web

| Mẫu Mobile Crew | Hành vi tương ứng trên Web |
| --- | --- |
| Dock và header | Sidebar theo quyền và header của `OfficeLayout`. Ở viewport hẹp dùng nút mở điều hướng của Web. |
| Lịch tuần và tiến độ | Hiển thị mốc và bộ lọc hạn có dữ liệu thật. Dashboard dùng số tổng hợp có thể mở về danh sách tương ứng. |
| Thẻ nhiệm vụ | Bảng Desktop có mã, tên, trạng thái, hạn nếu có và thao tác. Màn hẹp ưu tiên mã, trạng thái, hạn và mở chi tiết. |
| Sheet chi tiết ngắn | Drawer hoặc dialog cho một quyết định ngắn. Hồ sơ nhiều ảnh, bản đồ chính hoặc nhiều trường có trang/vùng làm việc riêng. |
| Map nhỏ và danh sách | Web có thể đặt MapLibre và danh sách cạnh nhau. Shared ID cho hàng, marker, chi tiết. Hẹp thì xếp dọc hoặc chuyển giữa Danh sách và Bản đồ, giữ lựa chọn. |
| Viewer ảnh và ngữ cảnh GPS | Hiển thị ảnh theo nhóm bằng chứng từ contract, giữ ảnh đang chọn khi xem toàn màn. Dữ liệu vị trí có nhãn và đơn vị, ưu tiên ảnh đủ lớn. |
| Đồng bộ | Trình bày tiến độ và phản hồi BE tại đúng hồ sơ nếu Web có dữ liệu; giữ trạng thái chờ và hoàn tất riêng. |

Khung B dùng sidebar 244 px, thu còn 68 px, header 68 px hoặc 60 px trên điện thoại. Main tối đa 1640 px, padding 26px clamp(16px,2.2vw,38px) 50px và 18px 14px 36px trên điện thoại. Chỉ số Tổng quan dùng 4 cột, còn 2 ở ≤1220 px và 1 ở ≤600 px. Số và nhãn nằm cạnh nhau. Theo đúng media query trong preview.css và office.js.

Đọc [rule layout](../../.agents/rules/web-layout.md) và [hướng dẫn dựng màn](../../docs/ai-handover/WEB-MOBILE-LAYOUT-GUIDE.md) để đưa chuẩn này vào task.
