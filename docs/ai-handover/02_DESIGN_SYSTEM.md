# 02 — DESIGN SYSTEM: Hệ Thống Thiết Kế RoadGuard V2

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Định hướng Thiết kế (RoadGuard V2 Aesthetic)

RoadGuard V2 áp dụng hai chủ đề song hành (**Solar Orange Light** & **Obsidian Dark**) theo phong cách **Holographic Infrastructure OS** dành cho kỹ sư cầu đường:
- Giao diện giàu dữ liệu kỹ thuật, ưu tiên bản đồ (map-first) và thao tác nhanh.
- **Kỷ luật màu Cam (`#F97316`):** Cam là màu định vị thương hiệu Hoàng Hải — chỉ dùng cho **1 Primary CTA mỗi màn**, trạng thái active/selected và đường nhấn cấu trúc.
- **Chữ viết sắc nét, phân cấp rõ ràng:** `Be Vietnam Pro` cho giao diện tiếng Việt có dấu, `JetBrains Mono` cho mã hồ sơ, tọa độ, lý trình và KPI số.
- **Hiệu năng đồ họa cao:** Ưu tiên gradient tĩnh và bề mặt sắc nét thay cho blur GPU nặng.

---

## 2. Bảng Semantic Tokens Thực tế (Trích xuất từ Source Code)

> Mọi giá trị dưới đây được xác minh trực tiếp từ `src/components/arc/foundation.css` và `src/index.css`.

### 2.1. Bề mặt & Nền (Canvas & Surface Hierarchy)

| Token | Light Mode (`data-theme="light"`) | Dark Mode (`data-theme="dark"`) | Mục đích | Nên dùng | Tránh dùng | Source |
|---|---|---|---|---|---|---|
| `--background` | `#efece6` (Mineral Stone) | `#0e0c0d` (Obsidian) | Nền chính toàn trang | Canvas gốc của app | Không thay bằng `#ffffff` hay `#000000` thuần | `foundation.css` |
| `--surface-raised` | `#ffffff` | `#1c1819` | Thẻ nội dung chính, panel | Card, modal, table container | Không lồng card trong card nhiều tầng | `foundation.css` |
| `--surface-subtle` | `#f7f4ef` | `#141112` | Vùng phụ, nền input, thanh lọc | Filter bar, embedded panel | Không dùng làm chữ | `foundation.css` |
| `--surface-muted` | `#e6e0d7` | `#252021` | Nền trạng thái muted/disabled | Track, chip phụ | Không dùng cho Primary CTA | `foundation.css` |
| `--sidebar-background` | `#181411` (Obsidian Rail) | `#121011` | Thanh điều hướng trái | Signature dark rail ở cả 2 theme | Không đổi thành nền trắng ở Light mode | `foundation.css` |
| `--header-bg` | `rgba(255, 255, 255, 0.80)` | `rgba(20, 17, 18, 0.82)` | Thanh Topbar kính nhẹ | `.rg-topbar-holo` (`blur(8px)`) | Không tăng blur quá `10px` | `foundation.css` |

### 2.2. Chữ & Đường viền (Typography Ink & Borders)

| Token | Light Mode | Dark Mode | Mục đích | Nên dùng | Tránh dùng | Source |
|---|---|---|---|---|---|---|
| `--foreground` | `#171310` | `#f5f2ee` | Chữ chính (WCAG AA/AAA) | Tiêu đề, nội dung chính | Không hardcode `text-black`/`text-white` | `foundation.css` |
| `--text-secondary` | `#4d453e` | `#bdb5ae` | Chữ phụ, mô tả | Subtitle, metadata | Không dùng cho chữ kích thước `< 11px` | `foundation.css` |
| `--text-muted` | `#665d55` | `#988f88` | Nhãn phụ, placeholder | Caption, timestamp | Không dùng cho nội dung cảnh báo quan trọng | `foundation.css` |
| `--border` | `rgba(23, 19, 16, 0.12)` | `rgba(255, 255, 255, 0.11)` | Viền tiêu chuẩn | Card, input, divider | Không dùng viền đen/trắng đặc | `foundation.css` |
| `--border-subtle` | `rgba(23, 19, 16, 0.07)` | `rgba(255, 255, 255, 0.06)` | Viền chia hàng nhẹ | Table row divider | Không dùng làm viền focus | `foundation.css` |
| `--border-strong` | `rgba(249, 115, 22, 0.42)` | `rgba(249, 115, 22, 0.45)` | Viền nhấn hover/active | Card hover, selected item | Không bọc toàn bộ thẻ tĩnh | `foundation.css` |

### 2.3. Màu Thương Hiệu & Trạng Thái (Brand Accent & Status)

| Token | Light Mode | Dark Mode | Mục đích | Nên dùng | Tránh dùng | Source |
|---|---|---|---|---|---|---|
| `--accent` | `#f97316` | `#f97316` | Solar Orange thương hiệu | Primary CTA, active indicator | **Không dùng thay màu lỗi (`--danger`)** | `foundation.css` |
| `--accent-strong` | `#ea580c` | `#fb8a3c` | Trạng thái hover/pressed | Hover nút cam, emphasis | Không dùng làm nền lớn | `foundation.css` |
| `--accent-ink` | `#b53808` | `#ff9447` | Chữ cam đạt độ tương phản AA | Link, breadcrumb active, mã | Không dùng `#f97316` chữ nhỏ trên nền trắng | `foundation.css` |
| `--accent-subtle` | `#fff7ed` | `rgba(249, 115, 22, 0.18)` | Nền highlight nhẹ | Selected row, soft banner | Không phủ toàn trang | `foundation.css` |
| `--success` | `#146c35` | `#4ade80` | Hoàn thành / Đạt nghiệm thu | Badge `PASSED`, Toast success | Không dùng cho nút CTA chính | `foundation.css` |
| `--warning` | `#9a4106` | `#fbbf24` | Cảnh báo SLA / Cần đối soát | Clock warning, Reconcile banner | Không dùng cho lỗi nghiêm trọng | `foundation.css` |
| `--danger` | `#b41538` | `#fb7185` | Lỗi API / Từ chối / Hủy | Error alert, nút xóa, `REJECTED` | Không thay bằng màu cam | `foundation.css` |
| `--info` | `#075985` | `#38bdf8` | Thông tin trung tính | Info badge, trạng thái đang chạy | Không dùng cho thành công | `foundation.css` |

### 2.4. Typography, Spacing, Radius, Shadow & Motion

| Nhóm | Token thực tế | Giá trị | Source |
|---|---|---|---|
| **Fonts** | `--font-display`, `--font-body`, `--font-mono` | `'Be Vietnam Pro', 'Roboto', system-ui, sans-serif` / `'JetBrains Mono', monospace` | `foundation.css` |
| **Font Scale** | `--text-xs` → `--text-5xl` | `12px, 13px, 15px, 17px, 20px, 22px, 28px, 34px, 40px` (`--text-field`: `14px` desktop, `16px` mobile `<640px` chống zoom iOS) | `foundation.css` |
| **Control Height** | `--control-height-sm / md / lg` | `2rem (32px)` / `2.5rem (40px)` / `2.75rem (44px)` | `foundation.css` |
| **Radius** | `--radius-control / panel / surface / pill` | `10px` / `14px` / `18px` / `9999px` | `foundation.css` |
| **Spacing** | `--space-1` → `--space-24` | `4px, 8px, 12px, 16px, 18px, 20px, 24px, 32px, 40px, 48px, 56px, 64px` | `foundation.css` |
| **Motion** | `--duration-instant / fast / standard / considered / spring` | `100ms / 150ms / 200ms / 360ms / 440ms` (`--ease-enter`, `--ease-standard`, `--ease-spring`). Tôn trọng `@media (prefers-reduced-motion: reduce)`. | `foundation.css` |
| **Focus** | `--focus-outline` | `2px solid #b53808` (offset `2px`) — chỉ vẽ khi focus bằng bàn phím (`:focus-visible`). | `foundation.css` |

---

## 3. Quy tắc Hiệu ứng, Kính & Hiệu năng GPU

- **Nền Ambient (`.rg-ambient-stage`):** Dùng `radial-gradient` tĩnh trên `.rg-orb-1..3` (đã loại bỏ `filter: blur(95px)` ở `a9db592` vì gây repaint GPU nặng).
- **Thẻ nội dung (`.rg-holo-card`, `.rg-holo-surface`):** Dùng bề mặt sắc nét `var(--rg-surface-strong, var(--glass-bg))` kèm `border: 1px solid var(--border)` và `box-shadow: var(--shadow-raised)`. **Không thêm `backdrop-filter: blur(18px)` lên từng thẻ trong danh sách/bảng.**
- **Topbar & Overlay (`.rg-topbar-holo`, `.login-glass-card`):** Được phép dùng `backdrop-filter: blur(8px)` đến `blur(18px)` vì chỉ có 1 lớp cố định duy nhất.
- **Pointer Spotlight:** Không gắn `document.addEventListener('pointermove')` gọi `getBoundingClientRect()` để cập nhật CSS var toàn trang.

---

## 4. Design Anti-Patterns (DO / DON'T)

| Lỗi phổ biến (DON'T) | Hậu quả thực tế | Cách làm chuẩn RoadGuard V2 (DO) |
|---|---|---|
| **Rainbow Dashboard** (mỗi thẻ KPI 1 màu xanh/tím/hồng/vàng rực) | Rối mắt, mất bản sắc Hoàng Hải, trông như template AI đại trà | Nền thẻ thống nhất `.rg-holo-card`, icon đặt trong hộp `bg-[var(--rg-surface-subtle)]`, chỉ dùng màu ngữ nghĩa cho trạng thái tăng/giảm/cảnh báo. |
| **Hardcode `bg-white`, `text-black`, `bg-slate-900`** | Vỡ tương phản khi người dùng đổi Light ↔ Dark Mode | Dùng semantic CSS vars: `bg-[var(--surface-raised)]`, `text-[var(--foreground)]`, `text-[var(--text-secondary)]`, `border-[var(--border)]`. |
| **Chèn Banner lỗi lên trên Header** (lỗi cũ trên `/login`) | Đẩy tụt toàn bộ Header gây CLS nặng và trùng lặp thông báo | Hiển thị lỗi inline bên trong thẻ form hoặc vùng section bị lỗi. Header luôn cố định tại `top: 0`. |
| **Full-page spinner khi tải lại 1 phần dữ liệu** | Mất ngữ cảnh, người dùng không thể thao tác phần đã tải xong | Giữ dữ liệu hiện có + hiển thị `<BackgroundRefreshPill />`, chỉ skeleton ở đúng section đang pending. |
| **Nhúng Base64 ảnh lớn hoặc `src="/logo.png"`** | Phình JS bundle hoặc lỗi vỡ ảnh khi deploy subpath | Import tĩnh qua Vite ES module (`import brandLogoUrl from '@/assets/brand-logo.webp'`). |
| **Chỉnh Global CSS để vá 1 màn hình cục bộ** | Gây regression z-index/padding hàng loạt màn khác | Scoped utility classes hoặc CSS module riêng của component. |
| **Lạm dụng `will-change` hoặc animation chặn tương tác** | Tăng RAM GPU và kéo dài INP (`> 100ms`) | Chỉ animate `transform`/`opacity` ngắn (`140–200ms`), tắt sạch khi `prefers-reduced-motion: reduce`. |

---

## 5. Một vùng cuộn nội dung — bắt buộc

Áp dụng cho toàn bộ RoadGuard Web PM/SUP, gồm các màn hiện có và các task sau này.

- Mỗi màn nghiệp vụ có đúng một vùng cuộn nội dung chính. Header và Sidebar nằm ngoài luồng cuộn nội dung, không chặn hoặc chuyển hướng thao tác cuộn trên trang.
- Card, bảng dữ liệu, danh sách, Timeline và panel chi tiết nằm trong luồng của vùng cuộn chính. Cấm scroll trong scroll và nhiều thanh cuộn dọc đồng thời trong một màn nghiệp vụ. Không dùng `max-height`, `overflow-y-auto` hay `overflow-scroll` để thu nhỏ vùng dữ liệu.
- Ưu tiên bố cục responsive và xuống dòng. Dùng phân trang hoặc tải thêm cho tập dữ liệu dài. Không dùng thanh cuộn ngang để vá bố cục.
- Modal Dialog có thể cuộn một lần ở phần thân. Khóa cuộn nền khi mở và giữ nguyên vị trí sau khi đóng. Nội dung con trong dialog không tạo vùng cuộn khác.
- Nhập liệu, chọn dữ liệu, refetch và cập nhật trạng thái phải giữ vị trí cuộn. Kiểm tra trên viewport hẹp và với dữ liệu dài, kể cả khi mở và đóng dialog.

## 6. Quy tắc trình bày Hoàng Hải

- Không dùng icon trang trí trước tiêu đề. Icon chỉ dùng cho điều hướng, thao tác, trạng thái hoặc dữ liệu bản đồ.
- Không lặp dữ liệu đã có ở breadcrumb, header, card hoặc badge. Tái sử dụng props, context và query cache để tránh request trùng.
- Không hardcode dữ liệu nghiệp vụ. Màu sắc dùng semantic variables. CTA có nền gradient dùng `[background:var(--cta-bg)]` và badge trạng thái dùng `whitespace-nowrap shrink-0`.
