# 10 — QUALITY GATE, AUTOMATED GOVERNANCE & GIT WORKFLOW

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Checklist Bắt buộc Trước khi Merge PR

### A. Visual Gate
- [ ] Đồng bộ cả **Light Mode** (`Solar Orange Light`) và **Dark Mode** (`Obsidian Dark`).
- [ ] Không hardcode màu phá theme (`bg-white`, `text-black`, màu cầu vồng tùy tiện); dùng semantic CSS tokens từ `src/components/arc/foundation.css`.
- [ ] Không thêm `filter: blur(95px)` hay `backdrop-filter: blur(18px)` lặp trên card trong danh sách.
- [ ] Không tràn ngang trên mobile (`390px`) và desktop (`1280px` / `1440px`).
- [ ] Dialog / Popover / DatePicker / Select đúng z-index, không bị clipping, phím `Escape` & focus ring hoạt động đúng.
- [ ] `CLS <= 0.1` (giữ khung chiều cao ổn định khi đang tải, không đẩy Header).

### B. Data & Cache Gate
- [ ] `0` duplicate requests (kiểm tra theo **full URL + sorted query params**).
- [ ] Không dùng `Promise.all(items.map(...))` không giới hạn và không dùng nested `for ... await` cho request độc lập.
- [ ] Query key cô lập đầy đủ `(authEpoch, user?.id, user?.role, ...)`.
- [ ] Truyền `AbortSignal` xuyên suốt xuống `apiClient` / `mapConcurrent`.
- [ ] Targeted `invalidateQueries` đúng resource/project sau mutation đã readback xác nhận; không xóa toàn bộ cache ứng dụng vô cớ.
- [ ] Không gán `0` cho dữ liệu lỗi/đang tải và không fallback mock data.

### C. Performance & Security Gate
- [ ] `src/pages/(auth)/` chỉ import `BasicFormControls.tsx` (không import `FormControls.tsx`).
- [ ] Không eager-load `maplibre-gl` hay video vào bundle khởi đầu hoặc `appPreloader.ts`.
- [ ] Bảo toàn WebSession Cookie, `X-CSRF-TOKEN`, `If-Match` ETag, `Idempotency-Key`, RBAC `PROJECT_MANAGER`/`SUPERVISOR`, và **Zero Money**.
- [ ] **ONE ERROR — ONE OWNER — ONE NOTIFICATION:** Không hiển thị đồng thời 2 thông báo (banner + inline + toast) cho cùng 1 lỗi.

### D. Verification Gate (Các lệnh thực sự tồn tại trong repo)
```bash
# 1. TypeScript strict check
node ./node_modules/typescript/bin/tsc -b

# 2. Full unit & regression test suite (52 files)
node --test tests/*.test.mjs

# 3. Clean production build (bắt buộc unset VITE_ENABLE_SYSTEM_LAB)
# PowerShell: $env:VITE_ENABLE_SYSTEM_LAB = $null; npm run build
# Bash:       VITE_ENABLE_SYSTEM_LAB= npm run build
```
- Xác nhận **`LAB_CHUNKS=0`** (không có file `SystemExperienceLab*` hay `FormsControlsLab*` trong `dist/assets/`).
- Chạy `python scripts/bench_p0_cache_nav.py` nếu thay đổi ảnh hưởng đến routing, cache, dashboard, hoặc tương tác chung.
- Phân biệt rõ trong báo cáo PR: kết quả nào là **fixture/mock**, kết quả nào là **live backend**.

---

## 2. Automated Governance (Hiện có & Đề xuất)

### Đã triển khai trong repository (`VERIFIED`)
- **TypeScript (`tsc -b`):** Kiểm tra toàn bộ type, props, DTO mapping trước khi build.
- **52 Node Native Regression Tests (`tests/*.test.mjs`):**
  - `tests/authSessionLifecycle.test.mjs`: Bảo vệ single-flight `recoverSession`, chống fallback role `PROJECT_MANAGER`, chống kẹt `SessionRecoveryPanel`, đồng bộ 401 Range probe.
  - `tests/notificationLifecycle.test.mjs`: Bảo vệ single error owner trên Login, không alert trên Header, deduplication `toastStore`, `clearAll`/`clearRouteScoped`, bundled WebP assets.
  - `tests/pmDashboardProgressive.test.mjs`: Bảo vệ section isolation, bounded concurrency `<= 4`, `authEpoch` fencing, `AbortSignal` end-to-end.
  - `tests/v5ArchitectureRecovery.test.mjs`: Bảo vệ allowlist IndexedDB persistence, `appPreloader`, navigation intent.
  - `tests/caseVersionEtag.test.mjs`, `tests/acceptance*.test.mjs`, v.v.: Bảo vệ ETag, `If-Match`, `Idempotency-Key`, readback confirmation.
- **Playwright Benchmark Harnesses (`scripts/bench_p0_cache_nav.py`, `scripts/bench_interaction_v4.py`, `scripts/bench_v5_master.py`):** Đo định lượng P50/P95 INP, pure load CLS, warm revisit và scaling 6/20/50 dự án.

### Đề xuất mở rộng thêm cho CI (`RECOMMENDED` — chưa tự ý thêm CI workflow)
- Thêm bước CI kiểm tra `LAB_CHUNKS=0` và phát hiện import `FormControls.tsx` bên trong `src/pages/(auth)/`.
- Thêm cảnh báo (warning threshold) nếu entry bundle JS tăng đột biến `> 15%`.

---

## 3. Quy trình Git & Đồng bộ Upstream (`tungnv` ↔ `origin`)

**Remotes thực tế:**
- `origin`: `https://github.com/khoa025ne/FE_Drone_Web.git`
- `tungnv` (upstream): `https://github.com/tungnvse182691/FE_Drone_Web.git`

### Quy trình chuẩn khi đồng bộ từ Upstream
1. **Fetch & Backup:** `git fetch tungnv` → tạo nhánh backup (`git branch backup/pre-sync-YYYYMMDD`) bảo toàn toàn bộ WIP.
2. **Compare:** `git log --oneline HEAD..tungnv/<branch>` để đọc kỹ mọi thay đổi nghiệp vụ/API mới.
3. **Semantic Merge (CẤM chọn `-X ours` / `-X theirs` hàng loạt):**
   - Giữ toàn bộ bản sắc **RoadGuard V2 Design System**, tối ưu hiệu năng (`PMDashboard`, `ProjectList`, `SupDashboard`, `routePrefetch`, `appPreloader`, `queryPersistence`), và **Unified Notification System**.
   - Tiếp nhận đầy đủ thay đổi hợp đồng API, DTO, RBAC, ETag và nghiệp vụ mới từ upstream.
4. **UI Reconciliation:** Điều chỉnh các màn hình mới từ upstream dùng đúng `FormControls`, `OverlayKit`, `StateBlocks` và semantic tokens.
5. **Regression & Documentation:** Chạy đủ Verification Gate (`tsc -b`, `node --test tests/*.test.mjs`, clean `npm run build` với `LAB_CHUNKS=0`) và cập nhật `docs/ai-handover/` nếu kiến trúc/component thay đổi.

---

## 4. Mẫu PR Review Report (Copy-Paste)
```markdown
## Tóm tắt thay đổi
- Phạm vi / Route:
- Ảnh hưởng API / Query Key:

## Kết quả Verification Gate
- [ ] `tsc -b`: PASS
- [ ] `node --test tests/*.test.mjs`: PASS (52/52)
- [ ] Clean `npm run build` (`LAB_CHUNKS=0`): PASS
- [ ] Light/Dark & Responsive (390px / 1440px): PASS
- [ ] Network check (0 duplicate full URL+params): PASS
- [ ] Phạm vi kiểm chứng: [Fixture / Live Backend]
```

## Nghiệm thu module theo vai trò PM và Supervisor

- Đăng nhập bằng từng vai trò và kiểm tra menu, submenu, route, deep link, chi tiết, drawer, modal và hành động được cung cấp trong phạm vi dự án.
- Với từng vai trò, ghi bằng chứng riêng về quyền, phạm vi dự án, API, validation, UI/UX, responsive và hành vi trình duyệt. Kết quả của component dùng chung phải được kiểm tra trong phiên của mỗi vai trò.
- Với chức năng chỉ đọc, xác minh quyền đọc và chặn thao tác ghi trái quyền theo contract Backend. Ghi `NOT_APPLICABLE` kèm căn cứ cho ca ngoài phạm vi của vai trò.
