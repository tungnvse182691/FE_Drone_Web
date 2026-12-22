# KNOWN LIMITATIONS & VERIFICATION BOUNDARIES — V3.0

1. **Authenticated Live Browser Screenshots:** Môi trường dev server chạy tại `http://localhost:5173/` kết nối Backend thật (`http://localhost:18081`), yêu cầu phiên đăng nhập PM/SUP thực tế (401 khi chưa đăng nhập). Do không được phép bypass auth hay dựng mock fallback, các screenshot live sau đăng nhập cần owner đăng nhập trực tiếp trên trình duyệt để đối chiếu trực quan các trang có dữ liệu thực.
2. **RC4.1 Proposed Endpoints:** Toàn bộ 30 endpoint đề xuất mới trong `RoadGuard-RC4.1-FULL` (`GET-RC4.1.md`) chưa được bật vì Backend chưa triển khai. Giao diện hiện hoạt động 100% trên API hiện hành của nhánh `main` (`2b018ee`).
3. **Parallel Codex Branch:** Nhánh `feat/hoang-hai-ui-v3` của Codex đang hoạt động độc lập tại `F:\FE_web\FE_Drone_Web_ui_v3`. Hai nhánh chưa được auto-merge vào `main` theo đúng quy tắc phối hợp (Section 02).
