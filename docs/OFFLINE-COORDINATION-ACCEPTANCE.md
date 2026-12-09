# RoadGuard — Điều phối ngoại tuyến & Nghiệm thu (Web PM + SUP) Acceptance Report

- **Ngày nghiệm thu:** 09/12/2026
- **Repository:** `khoa025ne/FE_Drone_Web`
- **Branch:** `integration/hoang-khoa-release`
- **Worktree:** `C:\Users\Admin\.codex\worktrees\roadguard-hoang-khoa-release\FE_Drone_Web`
- **Baseline kế thừa:** `538b805e648f07ed44418e9f2f5c0d1ce0f95744` (`470/470` automated tests)
- **Live Web:** `http://localhost:5175` (chỉ đọc trên Backend thật, `0` write mutations)
- **Tài liệu phối hợp BE đi kèm:** `docs/ROADGUARD-BE-VALIDATION-GAPS.md` (bảo toàn toàn bộ mục Drone + Inbox đã ghi nhận; không tạo trùng)

---

## 1. Function Inventory (Điều phối ngoại tuyến + Sửa dropdown Nghiệm thu)

| # | Màn hình / Component | Route | Vai trò | Chức năng thực tế theo contract | Trạng thái |
|---|---|---|---|---|---|
| 1 | `AcceptanceList.tsx` | `/pm/acceptance`, `/sup/acceptance` | PM, SUP | Danh sách gói nghiệm thu, bộ lọc dự án từ `projectCatalogQuery` (đủ pagination, giữ nguyên dự án trùng tên theo `id`, gồm cả dự án chưa có gói), KPI đúng phạm vi dự án, phân biệt Chờ PM (`PM_REVIEW`/`PM_CONFIRM`) vs Chờ Giám sát (`SUP_CONFIRM`), phân biệt `loading`/`empty`/`error`/`403 forbidden` | **PASS** |
| 2 | `OfflineCoordination.tsx` | `/pm/offline`, `/sup/offline` | PM, SUP | Đọc danh sách & chi tiết `Thiết bị` (`devices`), `Gói ngoại tuyến` (`packages`), `Cấp quyền bàn giao` (`grants`) theo dự án từ `projectCatalogQuery`; tìm kiếm theo mã rút gọn/UUID đầy đủ/thiết bị/gói; sao chép mã đầy đủ; chỉ hiển thị trường nghiệp vụ (không render ciphertext/manifest/chữ ký/khóa công khai) | **PASS** |
| 3 | `OfflineCoordination.tsx` (Revoke) | `/pm/offline`, `/sup/offline` | PM (thiết bị chính chủ), SUP (cấp quyền) | Thu hồi đăng ký thiết bị (chỉ chính chủ PM) và thu hồi cấp quyền bàn giao (chỉ Giám sát) qua `POST .../revoke` với `Idempotency-Key` (không gửi `If-Match` theo H5), inline validation + journal + đối soát readback | **PASS** |
| 4 | `OfflinePackagePrepare.tsx` | `/sup/offline` (tab Gói ngoại tuyến) | **Chỉ SUP** | Chuẩn bị gói ngoại tuyến từ tệp JSON gói mã hóa đã ký (`POST .../offline/packages/prepare`), journal giữ nguyên yêu cầu, có receipt chỉ GET đọc lại | **PASS** |
| 5 | `OfflineSupervisorActions.tsx` | `/sup/offline` (tab Cấp quyền bàn giao) | **Chỉ SUP** | Cấp quyền bàn giao (`POST .../offline/grants`), xác minh fingerprint khóa mã hóa thiết bị nhận khớp wrap trong gói, 2 bước xác nhận, journal + readback kiểm khớp | **PASS** |
| 6 | `OfflineSyncResults.tsx` | `/pm/offline`, `/sup/offline`, `/pm/conflict-center`, `/sup/conflict-center` | PM (`batches`, `origins`, `artifacts`), SUP (`artifacts`) | Tra cứu trạng thái đồng bộ theo UUID (`COMMITTED`, `REPLAYED`, `PENDING_DEPENDENCY`, `STALE_SNAPSHOT`, `CONFLICT`, `REJECTED`), đăng ký tệp ngoại tuyến, đối soát `FIELD_START` chưa durable ack, phân biệt thời gian máy chủ tiếp nhận, `CopyButton` mã đối soát & giữ `code` trong `<details>Thông tin đối soát</details>` | **PASS** |
| 7 | Signed Offline & Nghiệm thu (`acceptanceService.ts`) | `/pm/acceptance/:id`, `/sup/acceptance/:id` | PM (Fast Track), SUP (Normal) | Bảo toàn `NORMAL_OFFLINE_EVIDENCE_V1`, `FT_SIGNED_EVIDENCE_REVIEW_V1`, `FT_RECONCILED_EVIDENCE_REVIEW_V2` (`repairOfflineReview.test.mjs`: `5/5 PASS`), không tự tick acknowledgement, không tự chọn basis | **PASS** (Preserved) |
| 8 | Late Claims & Field Discovery (`RepairLateClaimsPanel`, `FieldObservationGrantsPanel`) | `/pm/repair-proposals`, `/pm/field-tasks`, `/pm/ai-inbox` | PM (SUP theo `FIELD-CONTRACT-001`) | Bảo toàn `ACCEPT_RESULT` ≠ formal review `ACCEPT`, `FAST_TRACK_READY` yêu cầu `execution-start` online, `repair: null` không tạo nhiệm vụ giả (`manualQa25LateClaims`, `manualQa26FieldDiscovery` PASS) | **PASS** (Preserved) |
| 9 | Live E2E mutation (cấp/thu hồi quyền thật trên BE) | Staging/Live | PM, SUP | Không thực hiện ghi thật khi chưa được cấp phép | **BLOCKED** (Không tính vào PASS) |

---

## 2. Permission Matrix (PM vs Supervisor)

| Thao tác | PM (`PROJECT_MANAGER`) | Supervisor (`SUPERVISOR`) | Guard (UI + Service) |
|---|---|---|---|
| Xem danh mục dự án & lọc gói Nghiệm thu (`/acceptance`) | Cho phép (theo dự án được cấp quyền) | Cho phép (theo dự án được cấp quyền) | `projectCatalogQuery(authEpoch, userId, role)` |
| Đọc `devices`, `packages`, `grants` ngoại tuyến | Cho phép | Cho phép | `GET /projects/{p}/offline/{kind}` |
| Thu hồi đăng ký thiết bị (`POST .../devices/{id}/revoke`) | **Chỉ chính chủ PM** (`detail.actorId === actorId && role === 'ProjectManager'`) | Không (chỉ xem) | `OfflineCoordination.tsx:124` + BE |
| Chuẩn bị gói ngoại tuyến (`OfflinePackagePrepare`) | Không (`NOT_APPLICABLE` cho PM) | **Chỉ SUP** | `isSup && kind === 'packages'` |
| Cấp quyền bàn giao (`OfflineSupervisorActions`, `POST .../grants`) | Không (`NOT_APPLICABLE` cho PM) | **Chỉ SUP** | `isSup && kind === 'grants'` |
| Thu hồi cấp quyền bàn giao (`POST .../grants/{id}/revoke`) | Không (chỉ xem) | **Chỉ SUP** | `kind === 'grants' && isSup` |
| Tra cứu đồng bộ `batches` / `origins` + đối soát `FIELD_START` | **Chỉ PM** (biên nhận của chính tài khoản) | Không (`NOT_APPLICABLE` cho SUP; SUP tra cứu `artifacts`) | `OfflineSyncResults.tsx:16,30,108-109` |
| Tra cứu & đăng ký `artifacts` ngoại tuyến | Cho phép | Cho phép | `readOfflineArtifact` / `registerOfflineArtifact` |
| Nghiệm thu Normal (`final-confirmation`) | Xem / review | **Chỉ SUP** | Bảo toàn trong `acceptanceService.ts` |
| Nghiệm thu Fast Track (`final-confirmation`) | **Chỉ PM** | Xem | Bảo toàn trong `acceptanceService.ts` |

---

## 3. API Inventory (Điều phối ngoại tuyến + Danh mục dự án)

| # | Method | Endpoint | Service | Headers đặc thù | Ghi chú Recovery / Readback |
|---|---|---|---|---|---|
| 1 | `GET` | `/api/v1/projects` | `projectCatalogQuery` (`readProjectCatalog`) | Cookie | Đọc đủ pagination `nextCursor`, scoped theo `authEpoch` + `userId` + `role` |
| 2 | `GET` | `/api/v1/projects/{projectId}/offline/devices` | `offlineCoordinationService.list` | Cookie | Pagination `limit=100` + `cursor`, chặn cursor lặp |
| 3 | `GET` | `/api/v1/projects/{projectId}/offline/packages` | `offlineCoordinationService.list` | Cookie | Pagination `limit=100` + `cursor` |
| 4 | `GET` | `/api/v1/projects/{projectId}/offline/grants` | `offlineCoordinationService.list` | Cookie | Pagination `limit=100` + `cursor` |
| 5 | `GET` | `/api/v1/projects/{projectId}/offline/{kind}/{id}` | `offlineCoordinationService.detail` | Cookie | Đối chiếu `data.id === id` và `data.projectId === projectId` |
| 6 | `POST` | `/api/v1/projects/{projectId}/offline/devices/{id}/revoke` | `offlineCoordinationService.revoke` | CSRF, `Idempotency-Key` (KHÔNG `If-Match`) | `intentJournal` (`rg.offline.revoke.*`), có receipt chỉ GET đối soát |
| 7 | `POST` | `/api/v1/projects/{projectId}/offline/grants/{id}/revoke` | `offlineCoordinationService.revoke` | CSRF, `Idempotency-Key` (KHÔNG `If-Match`) | `intentJournal` (`rg.offline.revoke.*`), có receipt chỉ GET đối soát |
| 8 | `POST` | `/api/v1/projects/{projectId}/offline/packages/prepare` | `prepareOfflinePackage` | CSRF, `Idempotency-Key` | Journal giữ nguyên tệp/key, có receipt chỉ GET đối soát |
| 9 | `POST` | `/api/v1/projects/{projectId}/offline/grants` | `offlineGrantService.issue` | CSRF, `Idempotency-Key` | Journal `rg.offline.issue.*`, kiểm khớp readback `grantReadbackMismatch` |
| 10 | `GET` | `/api/v1/projects/{projectId}/offline/batches/{id}` | `readOwnOfflineResults` | Cookie | Kiểm khớp `importerActorId`, `projectId` |
| 11 | `GET` | `/api/v1/projects/{projectId}/offline/origins/{id}` | `readOwnOfflineResults` | Cookie | Kiểm khớp biên nhận của tài khoản hiện tại |
| 12 | `GET` | `/api/v1/projects/{projectId}/offline/artifacts/{id}` | `readOfflineArtifact` | Cookie | Không trả payload mã hóa; kiểm khớp `id`, `projectId`, `chunkIndex >= 0` |
| 13 | `POST` | `/api/v1/projects/{projectId}/offline/artifacts` | `registerOfflineArtifact` | CSRF, `Idempotency-Key` | Kiểm khớp `manifest.projectId`, SHA-256 fingerprint, giữ nguyên nội dung khi replay |

---

## 4. Validation Inventory từng trường

| Màn hình / Form | Trường | Kiểu | Bắt buộc | Validation đã triển khai | Căn cứ |
|---|---|---|---|---|---|
| `AcceptanceList` | `projectId` (filter) | `uuid \| 'ALL'` | Tùy chọn | Lấy từ `projectCatalogQuery`, không gộp dự án trùng tên, phân biệt `loading`/`error`/`403` | `projectCatalogQuery` |
| `OfflineCoordination` | `reason` (thu hồi thiết bị/quyền) | `string` | Bắt buộc | Trim bắt buộc, `maxLength=1000`, lỗi inline `offline-revoke-reason-err`, `aria-invalid`, `aria-describedby`, focus input, chặn POST khi rỗng + command guard `offlineCoordinationService.revoke` | H5 revoke contract + FE input integrity |
| `OfflineCoordination` | `listSearch` | `string` | Tùy chọn | Lọc client-side theo mã rút gọn, UUID đầy đủ, `deviceId`, `packageId`, vai trò đã Việt hóa | UI/UX Simplification |
| `OfflineSupervisorActions` | `packageId` | `uuid` | Bắt buộc | Chỉ chọn từ `GET .../offline/packages`, khóa khi thiếu gói/thiết bị hoặc đang có journal | H5 grant contract |
| `OfflineSupervisorActions` | `recipientDeviceRegistrationId` | `uuid` | Bắt buộc | Chỉ cho chọn thiết bị `NOT_REVOKED`, khác thiết bị nguồn, khớp actor/device wrap VÀ khớp `recipientKeyFingerprint` | H5 grant contract |
| `OfflineSupervisorActions` | `reason` (cấp quyền) | `string` | Bắt buộc | Trim bắt buộc, `maxLength=1000`, lỗi inline `grant-reason-error` khi chỉ gồm khoảng trắng, `aria-invalid`/`aria-describedby` | H5 grant contract + FE input integrity |
| `OfflinePackagePrepare` | `file` (JSON gói mã hóa đã ký) | `File` | Bắt buộc (khi chưa có receipt) | Kiểm JSON hợp lệ, khớp `projectId` đang chọn trước khi POST | `offlinePackagePrepare.test.mjs` |
| `OfflineSyncResults` | `id` (mã lô / lệnh / tệp) | `uuid` | Bắt buộc | Kiểm định dạng UUID 36 ký tự, lỗi inline `sync-id-error` (`aria-invalid`/`aria-describedby`), chặn GET khi sai định dạng | FE input integrity |
| `OfflineSyncResults` | `artifactFile` | `File` | Bắt buộc khi đăng ký | Kiểm khớp `projectId`, `chunkIndex`, `envelopeFingerprint` (64 hex) trước POST | `offlinePackagePrepare.test.mjs` |

---

## 5. Các lỗi phát hiện & đã sửa

1. **`AcceptanceList.tsx` — Dropdown dự án thiếu dự án chưa có gói nghiệm thu:**
   - **Trước (BEFORE):** `projectsList` xây từ `packages.forEach(...)` nên ẩn toàn bộ dự án được cấp quyền chưa có gói nghiệm thu; KPI luôn tính trên toàn bộ gói ngay cả khi đang lọc 1 dự án; chưa phân biệt Chờ PM vs Chờ Giám sát; chưa phân biệt lỗi `403`.
   - **Sau (AFTER):** Lấy trực tiếp từ `projectCatalogQuery` (hiển thị đủ **11/11** dự án được cấp quyền trên live PM & SUP), phân biệt rõ dự án trùng tên theo mã `code`/ID, thêm nhãn phạm vi thống kê (`acceptance-kpi-scope`), tách rõ `Chờ PM` vs `Chờ Giám sát` (`acceptance-pending-breakdown`), và xử lý riêng trạng thái `403` (`acceptance-forbidden`).
2. **`OfflineCoordination.tsx` — Enum vai trò thô, thiếu timezone Việt Nam, thiếu tìm kiếm & inline error thu hồi:**
   - **Trước:** Hiển thị raw `ProjectManager`/`Supervisor` và `rev`, dùng `toLocaleString('vi-VN')` thiếu `timeZone: 'Asia/Ho_Chi_Minh'`, màu `text-orange-400` khó đọc ở Light Mode, nút thu hồi chỉ disable không báo lỗi inline, chưa có tìm kiếm nhanh trên danh sách.
   - **Sau:** Việt hóa đầy đủ vai trò (`Chỉ huy trưởng (PM)`, `Giám sát`, `Tổ đội hiện trường`, `Phi công Drone`), chuẩn hóa `Asia/Ho_Chi_Minh`, dùng token `text-[var(--accent-ink)]`, bổ sung `offline-list-search` và inline validation `offline-revoke-reason-err` kèm `aria-invalid`/`aria-describedby`/focus.
3. **`OfflineSyncResults.tsx` — Thiếu hướng dẫn lỗi UUID, thiếu `CopyButton` và nhãn thời gian máy chủ:**
   - **Trước:** Nhập UUID sai chỉ disable nút `"Tra cứu"` không giải thích; không guard `Date.parse` cho `serverReceivedAt`; chưa có `CopyButton` cho mã đối soát/artifact.
   - **Sau:** Thêm lỗi inline `sync-id-error`, guard `Number.isFinite(Date.parse(...))`, ghi rõ `"Máy chủ tiếp nhận:"`, đưa `item.code` + `originId` + `CopyButton` vào `<details>Thông tin đối soát</details>`, thêm `CopyButton` cho mã gói/nhiệm vụ/minh chứng của artifact.
4. **`OfflineSupervisorActions.tsx` — Thiếu timezone Việt Nam & lỗi inline lý do khoảng trắng:**
   - **Sau:** Chuẩn hóa `Asia/Ho_Chi_Minh` cho thời điểm hết hạn cấp quyền và bổ sung `grant-reason-error` (`aria-invalid`/`aria-describedby`).

---

## 6. Browser Evidence & Quality Gates

- **Live Read-Only + Fixture Verification (`verify-offline-and-acceptance.mjs`, `0` write mutations lên BE thật):**
  - PM `/pm/acceptance` & SUP `/sup/acceptance`: dropdown hiển thị đủ `12` option (`Tất cả dự án bảo hành (11)` + 11 dự án được cấp quyền).
  - PM `/pm/offline`: không hiển thị form `Cấp quyền bàn giao` của Supervisor; tab `Trạng thái đồng bộ` hiển thị lỗi inline `sync-id-error` khi nhập UUID sai.
  - SUP `/sup/offline`: hiển thị đầy đủ panel `Cấp quyền bàn giao` (`offline-supervisor-actions`).
  - Fixture cô lập trên PM `/pm/offline`: hiển thị vai trò đã Việt hóa (`Chỉ huy trưởng (PM)`), tìm kiếm `offline-list-search` khớp `1/1`, thu hồi rỗng bị chặn với `offline-revoke-reason-err` (`0` POST), thu hồi hợp lệ gửi đúng `Idempotency-Key` không kèm `If-Match`.
  - **Responsive 6 viewports (`1920x1080`, `1440x900`, `1366x768`, `1280x720`, `768x1024`, `390x844`) × Light & Dark Mode:** `18/18` PASS, `0` horizontal overflow.
  - **Ảnh minh chứng:** `offline-acceptance-screenshots/` (`pm-acceptance-light.png`, `sup-acceptance-light.png`, `pm-offline-grants-light.png`, `pm-offline-sync-validation-light.png`, `pm-offline-mobile-390-dark.png`, `fixture-pm-revoke-validation.png`, `sup-offline-grants-dark.png`).
- **Automated Tests & Build:** Được xác minh đầy đủ ở bước Quality Gates cuối cùng (kèm tổng số PASS/FAIL/SKIP toàn repo, focused tests, `tsc -b`, `npm run build`, `git diff --check`).
