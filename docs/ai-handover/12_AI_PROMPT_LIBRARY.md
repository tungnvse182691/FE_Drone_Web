# 12 — AI PROMPT LIBRARY: Bộ 12 Prompt Chuẩn Cho AI Coding Agent

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`
> Sao chép trực tiếp các prompt dưới đây cho Antigravity, Cursor, Claude Code, Codex hoặc GitHub Copilot. Không yêu cầu plugin trả phí.

---

### Prompt 1 — Onboard AI vào dự án RoadGuard V2
```text
Hãy onboard vào dự án RoadGuard V2 (FE_Drone_Web).
1. Đọc AGENTS.md tại thư mục gốc và docs/ai-handover/00_START_HERE.md.
2. Đọc docs/ai-handover/01_MASTER_HANDOVER.md để nắm toàn bộ kiến trúc, Design System, quy tắc cache/hiệu năng, bảo mật và nghiệp vụ.
3. Kiểm tra `git status` và `git log -n 5 --oneline`.
4. Tóm tắt ngắn gọn bằng tiếng Việt: branch/HEAD hiện tại, 5 bất biến quan trọng nhất không được phá, và xác nhận bạn đã sẵn sàng nhận task. Không sửa code ở bước này.
```

### Prompt 2 — Thêm màn hình mới nhưng giữ nguyên RoadGuard V2 Design System
```text
Đọc AGENTS.md, docs/ai-handover/02_DESIGN_SYSTEM.md, 03_COMPONENT_CATALOG.md, 04_UI_PATTERNS.md và 09_FEATURE_DEVELOPMENT.md.
Yêu cầu: Xây dựng màn hình mới [MÔ TẢ MÀN HÌNH & ROUTE] cho vai trò [PROJECT_MANAGER / SUPERVISOR].
Ràng buộc bắt buộc:
- Chỉ dùng semantic CSS tokens trong src/components/arc/foundation.css (hỗ trợ cả Light & Dark, không hardcode màu).
- Tái sử dụng component sẵn có (PageHeader, FormControls, OverlayKit, StateBlocks, StatusBadge, Arc Button).
- Dùng TanStack Query với query key cô lập [resource, authEpoch, user?.id, user?.role, ...] và truyền AbortSignal.
- Giữ khung chiều cao ổn định khi loading (CLS <= 0.1).
- Chạy `tsc -b`, `node --test tests/*.test.mjs` và clean `npm run build` (unset VITE_ENABLE_SYSTEM_LAB, LAB_CHUNKS=0) rồi báo cáo kết quả.
```

### Prompt 3 — Tích hợp API mới / Chức năng nghiệp vụ mới
```text
Đọc AGENTS.md, docs/ai-handover/05_ARCHITECTURE.md, 06_DATA_AND_PERFORMANCE.md và 08_BUSINESS_CONTRACTS.md.
Yêu cầu: Tích hợp nghiệp vụ [MÔ TẢ NGHIỆP VỤ] sử dụng endpoint [ENDPOINT] trong docs/contracts/openapi.json.
Ràng buộc:
- Đối chiếu chính xác đường dẫn, method, query params và schema DTO trong docs/contracts/openapi.json (không suy đoán).
- Gọi qua src/api/client.ts, truyền AbortSignal, dùng mapConcurrent(3..6) nếu có fan-out.
- Với mutation: bắt buộc X-CSRF-TOKEN, Idempotency-Key, If-Match (nếu có ETag), useSubmitGuard và server readback confirmation.
- Cấm fallback mock data; lỗi hiện rõ bằng tiếng Việt qua errorNormalizer.ts; chỉ invalidate đúng queryKey liên quan.
- Viết unit test trong tests/ và xác minh `tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build`.
```

### Prompt 4 — Thêm Form hoặc Dialog Nghiệp vụ
```text
Đọc AGENTS.md, docs/ai-handover/03_COMPONENT_CATALOG.md, 04_UI_PATTERNS.md và 08_BUSINESS_CONTRACTS.md.
Kiểm tra mẫu chuẩn tại src/pages/(pm)/projects/EditProjectModal.tsx.
Yêu cầu: Tạo Form/Dialog [TÊN & CHỨC NĂNG].
Ràng buộc:
- Dùng RgDialog/RgDrawer từ OverlayKit.tsx và controls từ FormControls.tsx (nếu thuộc Auth thì CHỈ dùng BasicFormControls.tsx).
- ONE ERROR — ONE OWNER: lỗi validation hiển thị dưới input, lỗi server hiển thị duy nhất 1 ArcAlert trong form (không bắn thêm Toast trùng).
- Giữ nguyên draft khi gặp lỗi 400/422/network; khóa nút submit bằng useSubmitGuard.
- Kiểm tra Light/Dark, phím Escape, và chạy `tsc -b` + `node --test tests/*.test.mjs` + clean build.
```

### Prompt 5 — Sửa giao diện hiện tại mà không gây regression
```text
Đọc AGENTS.md, docs/ai-handover/02_DESIGN_SYSTEM.md và 13_VISUAL_BASELINE.md.
Yêu cầu: Điều chỉnh giao diện [FILE / THÀNH PHẦN] theo mô tả: [MÔ TẢ].
Ràng buộc:
- Can thiệp tối thiểu (surgical changes), không sửa global CSS cho lỗi cục bộ.
- Không thêm filter: blur() lớn hoặc backdrop-filter lặp trên danh sách thẻ.
- Không đẩy Header hoặc làm tăng CLS > 0.1.
- Xác minh cả Light Mode và Dark Mode, mobile 390px và desktop 1440px, kèm `tsc -b` + clean build.
```

### Prompt 6 — Thêm KPI hoặc Widget trên Dashboard
```text
Đọc AGENTS.md, docs/ai-handover/06_DATA_AND_PERFORMANCE.md và src/pages/(pm)/PMDashboard.tsx (hoặc SupDashboard.tsx).
Yêu cầu: Thêm KPI / Widget [MÔ TẢ] lên Dashboard.
Ràng buộc:
- Tách thành 1 useQuery độc lập dưới prefix dashboard hiện có, tái sử dụng projectCatalogQuery (không gọi lại GET /api/v1/projects).
- Không chặn toàn bộ Dashboard khi widget mới đang tải hoặc lỗi; có skeleton và nút Thử lại cục bộ.
- Không hiển thị số 0 giả khi API lỗi hoặc đang loading (hiển thị '—' hoặc skeleton).
- Tuyệt đối tuân thủ Zero Money (không hiển thị giá tiền/ngân sách).
- Kiểm chứng Network tab có 0 duplicate request và pass full test + build.
```

### Prompt 7 — Thêm hoặc sửa chức năng GIS (MapLibre) / AI / Video
```text
Đọc AGENTS.md, docs/ai-handover/06_DATA_AND_PERFORMANCE.md (mục GIS/AI/Media) và 05_ARCHITECTURE.md.
Yêu cầu: Triển khai [MÔ TẢ TÍNH NĂNG GIS / AI / VIDEO].
Ràng buộc:
- Lazy-load module bản đồ/video; KHÔNG thêm vào appPreloader.ts hay bundle khởi đầu.
- MapLibre: 1 instance/mount, không gọi setStyle lặp, cập nhật qua source.setData, dọn ResizeObserver + map.remove() khi unmount.
- Video/Ảnh: giữ native Range 206 streaming (probeRangeZeroWithAuthRecovery cho 401), thu hồi ObjectURL qua useBlobUrl.
- Không làm sai tọa độ EPSG:4326 / UTM 32648, timestamp hay bounding box.
- Xác minh không rò rỉ bộ nhớ và pass `tsc -b` + full tests + clean build.
```

### Prompt 8 — Sửa Bug hoặc Regression
```text
Đọc AGENTS.md, docs/ai-handover/11_KNOWN_ISSUES.md và các file liên quan trực tiếp đến lỗi.
Lỗi cần xử lý: [MÔ TẢ LỖI & CÁCH TÁI HIỆN].
Quy trình:
1. Tái hiện và xác định nguyên nhân gốc trong source code thực tế (không đoán mò).
2. Sửa đúng nguyên nhân gốc với thay đổi tối thiểu, giữ nguyên kiến trúc và Design System.
3. Viết thêm unit test hồi quy trong tests/ (tuyệt đối không làm yếu test cũ).
4. Chạy `tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build` (`LAB_CHUNKS=0`) và báo cáo nguyên nhân gốc + bằng chứng sửa.
```

### Prompt 9 — Tối ưu Hiệu năng (Interaction-First & Cache-First)
```text
Đọc AGENTS.md, docs/ai-handover/06_DATA_AND_PERFORMANCE.md và 14_PERFORMANCE_BASELINE.md.
Mục tiêu tối ưu: [ROUTE / TƯƠNG TÁC CẦN TỐI ƯU].
Quy trình bắt buộc:
1. Đo baseline TRƯỚC khi sửa bằng scripts/bench_p0_cache_nav.py hoặc browser trace (ghi rõ 0 duplicate theo full URL+params, INP, CLS, thời gian hiển thị dữ liệu thật đầu tiên).
2. Xác định bottleneck thực sự (FE vs BE vs GPU vs Cache).
3. Triển khai tối ưu mà không phá bảo mật, nghiệp vụ hay tạo dữ liệu giả.
4. Đo lại SAU khi sửa trên cùng điều kiện và trình bày bảng so sánh Before/After.
```

### Prompt 10 — Review Code Trước khi Merge PR
```text
Đọc AGENTS.md và docs/ai-handover/10_QUALITY_GATE.md.
Hãy kiểm tra toàn bộ `git diff main...HEAD` theo đủ 5 cổng: Visual Gate, Data & Cache Gate, Performance Gate, Business/Security Gate và Verification Gate.
Báo cáo bằng tiếng Việt theo Mẫu PR Review Report: liệt kê rõ mọi vi phạm (kèm đường dẫn file & dòng code), rủi ro hồi quy, và các điểm cần sửa trước khi merge.
```

### Prompt 11 — Đồng bộ Thay đổi từ Backend / Upstream
```text
Đọc AGENTS.md, docs/ai-handover/10_QUALITY_GATE.md (mục Git & Upstream Workflow) và 08_BUSINESS_CONTRACTS.md.
Yêu cầu: Đồng bộ thay đổi từ [upstream branch / openapi.json mới].
Ràng buộc:
- Tạo nhánh backup trước khi merge; không dùng `-X ours`/`-X theirs` hàng loạt.
- Bảo toàn RoadGuard V2 Design System, tối ưu cache/hiệu năng và Unified Notification System; tiếp nhận đúng hợp đồng API/DTO/RBAC mới.
- Chạy full regression (`tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build` với `LAB_CHUNKS=0`) và cập nhật docs/ai-handover/ nếu contract thay đổi.
```

### Prompt 12 — Kiểm toán Toàn diện UI Consistency & Performance Sau Feature
```text
Đọc docs/ai-handover/02_DESIGN_SYSTEM.md, 10_QUALITY_GATE.md, 13_VISUAL_BASELINE.md và 14_PERFORMANCE_BASELINE.md.
Hãy kiểm toán toàn diện ứng dụng sau đợt phát triển tính năng mới:
1. Kiểm tra `tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build` (`LAB_CHUNKS=0`).
2. Chạy `python scripts/bench_p0_cache_nav.py` và đối chiếu với ngân sách hiệu năng trong 14_PERFORMANCE_BASELINE.md.
3. Kiểm tra Light/Dark, không có logo vỡ, không có duplicate toast/banner, và không có duplicate API request.
4. Xuất báo cáo ngắn gọn tiếng Việt gồm các điểm đạt, các điểm thoái lui (nếu có) và đề xuất khắc phục.
```
