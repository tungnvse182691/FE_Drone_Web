# HOÀNG HẢI V3 — ADAPTIVE ENGINEERING INTERFACE

## 1. Triết lý thiết kế
- **Industrial precision meets modern digital clarity** — Dense & Clean Engineering UI cho hạ tầng đường bộ, GIS, CAD/GeoJSON, Drone, AI và nghiệm thu.
- **Token Lock (Hoàng Hải Design System):**
  - **Light Mode (Mineral Stone):** Canvas `#EFECE6`, Surface `#FFFFFF` / `rgba(255,255,255,0.94)`, Secondary `#F7F4EF`, Foreground `#171310`, Sidebar `#181411`, Brand `#F97316 / #EA580C / #B53808`.
  - **Dark Mode (Obsidian):** Canvas `#0E0C0D`, Surface `#1C1819`, Secondary `#141112`, Foreground `#F5F2EE`, Sidebar `#121011`, Brand `#F97316 / #FF9447`.
  - Màu cam Solar Orange giữ nghiêm ở mức 10–15% diện tích (CTA, active nav/tab, focus, selected, border nhấn).
- **Typography:** `Be Vietnam Pro` cho toàn bộ UI; `JetBrains Mono` + `tabular-nums` cho mã hồ sơ, ngày giờ UTC+7, tọa độ, lý trình Km và phiên bản.

## 2. Anti-AI-Slop Gate
- Loại bỏ hoàn toàn: neon glow, radar pulse, vòng xoay orbital trang trí, thanh gradient tiến độ ngang, mũi tên navigate trang trí trên card/link, hover scale gây giật, card lồng card nhiều tầng.
- Ngoại lệ có chủ đích duy nhất: dây dẫn Timeline 2px (`FlowConnector`), loading skeleton thực, theme ripple hiện có, motion phản hồi ngắn (`150–160ms`), kính mờ GIS HUD (`62%`).

## 3. Adaptive Responsive Architecture
- **Media queries** điều khiển App Shell & Sidebar mobile overlay.
- **CSS Container Queries** (`#main-content` gắn `container: main-workspace / inline-size`, `.rg-office-header` gắn `container: office-header / inline-size`) giúp Timeline, bảng, form và toolbar tự thích ứng theo chiều rộng hữu dụng thực tế khi Sidebar hoặc Inspector đóng/mở.
- **Unified Popup System (`OverlayKit.tsx`):** Chuẩn hóa 4 mức kích thước tối đa `S (420px)` · `M (640px)` · `L (980px)` · `XL (1280px)` với `min(calc(100vw - 24px), ...)` cho mobile/laptop.
