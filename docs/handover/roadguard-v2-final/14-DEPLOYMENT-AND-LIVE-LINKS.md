# 14 — Deployment, Live Links, Known Limitations & Rollback

## 1. Cấu hình Deployment hiện tại
- **Provider:** Vercel (kết nối GitHub `khoa025ne/FE_Drone_Web`, nhánh `main`)
- **Production URL:** `https://fe-drone-web.vercel.app`
- **Build Command:** `npm run build` (hoặc `vite build`, với `VITE_ENABLE_SYSTEM_LAB` unset → `LAB_CHUNKS=0`)
- **Output Directory:** `dist`
- **SPA Fallback & API Proxy:** Cấu hình trong `vercel.json` (`/api/v1/*` proxy tới backend HTTPS, fallback `/*` → `/index.html`).

## 2. Danh mục URL trực tiếp
- Đăng nhập: `https://fe-drone-web.vercel.app/login`
- PM Dashboard: `https://fe-drone-web.vercel.app/pm/dashboard`
- Supervisor Dashboard: `https://fe-drone-web.vercel.app/sup/dashboard`
- Danh mục dự án: `https://fe-drone-web.vercel.app/pm/projects`
- Đợt bay Drone & Kế hoạch khảo sát: `https://fe-drone-web.vercel.app/pm/surveys`
- Hộp thư tiếp nhận lỗi: `https://fe-drone-web.vercel.app/pm/ai-inbox`
- Đo đạc hiện trường: `https://fe-drone-web.vercel.app/pm/field-tasks`
- Điều phối khẩn cấp: `https://fe-drone-web.vercel.app/pm/fast-track`
- Gói sửa chữa: `https://fe-drone-web.vercel.app/pm/proposals`
- Nghiệm thu: `https://fe-drone-web.vercel.app/sup/acceptance`
- Nhật ký hoạt động: `https://fe-drone-web.vercel.app/sup/audit-trail`
- Nhân sự & Phân quyền: `https://fe-drone-web.vercel.app/sup/personnel`
- Kiểm định nghiên cứu: `https://fe-drone-web.vercel.app/sup/rpt-09`

## 3. Vấn đề còn tồn tại & Giới hạn (Ghi nhận trung thực)
1. **File `Droadboard bỏ nút xin gia hạn (2).md` & ảnh chụp Nhân sự đính kèm:** Không xuất hiện trong workspace `F:\FE_web` ở phiên này; mọi yêu cầu UI-01..UI-06 và Phase 5 đã được thực hiện dựa trên mô tả chi tiết trong prompt và source code thực tế. Nếu còn điểm nhỏ cụ thể trong ảnh gốc khác với suy luận, gửi lại file `.md` để tinh chỉnh bổ sung.
2. **Pre-existing Dev Test Timeout:** `tests/viteProxyAbortCleanup.test.mjs:116` bị timeout `2500ms` trên Windows + Node v24.13.0 ngay từ baseline `2072b9a` (chỉ ảnh hưởng test proxy dev, không ảnh hưởng production).
3. **Live Authenticated Verification:** Không có tài khoản đăng nhập live trong phiên, nên phần xác minh sau deploy trên các route cần đăng nhập được ghi nhận là **chưa kiểm chứng live** (`NOT VERIFIED LIVE`).

## 4. Hướng dẫn Rollback
- Backup checkpoints trên Git local:
  - `backup/pre-final-polish-7dc911f` (trước đợt Radial Ripple + Personnel Redesign + UI-01..06)
  - `backup/pre-global-ui-refinement-8b6df10` (trước đợt Proposals + AuditTrail + DispatchTable)
  - `backup/pre-ui-polish-2072b9a` (đúng baseline `origin/main` trước toàn bộ đợt UI polish)
- Lệnh rollback an toàn không phá lịch sử: `git revert <commit-sha> && git push origin main`.
