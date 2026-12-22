# 08 — BUSINESS CONTRACTS: Bất Biến Nghiệp Vụ & Hợp Đồng API

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`
> **Thẩm quyền tối thượng:** `docs/specs/17_10/` và `docs/contracts/openapi.json` (263 endpoints). Nếu bất kỳ tài liệu handover nào mâu thuẫn với OpenAPI/Spec `17_10`, luôn ưu tiên OpenAPI/Spec `17_10`.

---

## 1. Các Bất biến Nghiệp vụ (Business Invariants — `AGENTS.md`)

1. **Zero Money (Cấm tuyệt đối hiển thị tiền tệ):** Hệ thống chỉ quản lý chỉ số kỹ thuật công trình đường bộ (diện tích $m^2$, chiều dài $m$/$km$, chiều sâu $cm$, định mức vật tư theo TCVN 8819:2011). Tuyệt đối không thêm trường giá tiền, đơn giá, ngân sách hay bảng BOQ tài chính.
2. **Dữ liệu thật 100% — Cấm fallback Mock Data:** Khi API lỗi phải hiển thị rõ trạng thái lỗi (`ErrorState` / `PartialFailureBanner` / inline alert); khi CSDL rỗng hiển thị `EmptyState`; tuyệt đối không tự bịa số `0` hoặc dữ liệu mẫu.
3. **Phân quyền PM vs Supervisor (RBAC):**
   - Chỉ `SUPERVISOR` được khởi tạo/sửa/đóng dự án, thẩm duyệt tim tuyến, phê duyệt/từ chối gói sửa chữa, và ký xác nhận nghiệm thu đóng đợt.
   - `PROJECT_MANAGER` chỉ đọc/thao tác trên các dự án được phân công (`GET /api/v1/projects` đã được server cô lập phạm vi).
4. **Đóng băng hồ sơ đã duyệt (`APPROVED`):** Khi gói sửa chữa ở trạng thái `APPROVED`, toàn bộ danh sách khiếm khuyết và phương án kỹ thuật chuyển sang read-only.
5. **Ký đóng đợt (`Sign-off`):** Chỉ hợp lệ khi 100% hạng mục trong đợt đạt nghiệm thu (`PASSED`).
6. **Hệ tọa độ & Múi giờ:**
   - GIS chuẩn GeoJSON `EPSG:4326` và UTM Zone 32648 (`EPSG:32648`). Không tự làm tròn hay biến đổi phá vỡ canonical geometry.
   - Múi giờ nghiệp vụ: `Asia/Ho_Chi_Minh` (`UTC+7`, xử lý lịch bay qua nửa đêm độc lập múi giờ máy client).
7. **Tính toàn vẹn bằng chứng & AI Review:** Không thay đổi timestamp, không gán mốc `0` cho timestamp rỗng, không kết luận hoàn tất thẩm định khi mới hydrate một phần danh sách.
8. **Legal Hold & Retention:** Tôn trọng cờ Legal Hold trên dự án/hồ sơ (`ProjectLegalHoldBadge`, `SystemControl`), không cho phép xóa/lược bỏ chứng cứ đang bị giữ pháp lý.

---

## 2. Cơ chế An toàn Mutation (Write Safety Protocol)

Mọi lệnh ghi quan trọng (tạo dự án, thẩm định case/AI, tạo/trình/duyệt gói sửa chữa, nghiệm thu, đổi mật khẩu, đóng dự án) phải tuân thủ đủ 5 lớp:

| Lớp bảo vệ | Cơ chế thực tế trong repo | Vị trí tham chiếu |
|---|---|---|
| **1. CSRF** | Header `X-CSRF-TOKEN` tự gắn bởi `apiClient` từ `GET /api/v1/auth/web/csrf` | `src/api/client.ts` |
| **2. Idempotency** | Header `Idempotency-Key: crypto.randomUUID()` giữ nguyên khi retry lỗi mạng bất định | `src/api/auth.ts`, `repairWorkflowService.ts` |
| **3. Optimistic Concurrency** | Header `If-Match` dùng strong ETag `"<base64>="` trích từ response GET trước đó | `src/api/versionEtag.ts`, `triageService.ts` |
| **4. Chống Double-Submit** | Hook `useSubmitGuard` khóa gửi trùng trong lúc mutation đang in-flight | `src/hooks/useSubmitGuard.ts` |
| **5. Readback & Journal** | Ghi nhận receipt/journal trước khi gửi; sau khi POST/PUT luôn **GET readback** từ server để xác nhận trạng thái thực rồi mới chuyển trang hoặc báo thành công | `fastTrackJournal.ts`, `projectService.ts`, `tests/caseVersionEtag.test.mjs` |

---

## 3. Ma trận Xử lý Lỗi HTTP (Error Handling Matrix — `src/utils/errorNormalizer.ts`)

| Mã HTTP / Loại lỗi | Hành vi chuẩn bắt buộc | Thông điệp tiếng Việt chuẩn (không lộ stack trace/HTTP thô) |
|---|---|---|
| **`400` / `422`** | Hiển thị lỗi inline cạnh trường/form, **giữ nguyên draft** người dùng đã nhập. | `"Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại."` |
| **`401`** | Read request: `apiClient` gọi single-flight `recoverSession()` tối đa 1 lần. Nếu vẫn `401` → `expireSession` và đưa về `/login` (không spam Toast). | `"Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."` |
| **`403`** | Hiển thị thông báo từ chối quyền đúng ngữ cảnh; `queryClient` xóa data bị cấm; nếu `code === 'csrf_failed'` hướng dẫn thử lại sau khi làm mới CSRF. | `"Bạn không có quyền thực hiện thao tác này."` |
| **`404`** | Hiển thị trạng thái không tìm thấy (`NotFound` / `ErrorState`), **tuyệt đối không giả làm danh sách rỗng**. | `"Dữ liệu yêu cầu không tồn tại hoặc đã bị gỡ bỏ."` |
| **`409`** | Mở luồng đối soát (reconcile) theo journal/server readback; không tự động replay mù. | `"Dữ liệu đã được cập nhật bởi thao tác khác. Vui lòng tải lại trước khi thử lại."` |
| **`412` / `428`** | ETag/If-Match đã cũ hoặc thiếu precondition: refetch phiên bản mới, đối chiếu thay đổi rồi mới cho người dùng xác nhận lại. | `"Dữ liệu đã thay đổi. Vui lòng tải lại trước khi thử lại."` |
| **`429`** | Dừng gửi lặp, thông báo chờ trước khi thử lại. | `"Bạn đã gửi quá nhiều yêu cầu. Vui lòng đợi một lát rồi thử lại."` |
| **`5xx` / Timeout / Mất mạng** | Kết quả ghi **không xác định** (unknown outcome): giữ `Idempotency-Key`, yêu cầu đối soát/readback trước khi gửi lại; mất mạng hiển thị duy nhất `<NetworkStatusBanner />`. | `"Không thể kết nối máy chủ. Vui lòng kiểm tra kết nối và thử lại."` / `"Hệ thống máy chủ đang tạm gián đoạn. Vui lòng thử lại sau."` |

## 4. Bổ sung đã tích hợp 2026-12-10 — station snap và survey scope

Nguồn: yêu cầu Snap lý trình nguyên mét và bàn giao BE khảo sát ngày 10/12/2026 (`420e434e`). Chi tiết bằng chứng: `docs/CHAINAGE-SNAP-SURVEY-SCOPE-ACCEPTANCE.md`.

- Picker chung MEASURE_ONLY/Normal/Fast Track: project metric → snap station nguyên hợp lệ → inverse calibration → marker/highlight/payload cùng điểm. Không làm tròn geometric offset hoặc số đo Crew. Null calibration chỉ dùng stationOrigin có nguồn; calibration sai không fallback. Contract instructions v1, UNKNOWN và journal pending giữ nguyên.
- Phạm vi sửa chữa mới: bốn số decimal(18,3), nhập tay sai thì báo lỗi, không tự rounding; GET admission và POST cùng scope.
- Khảo sát mới tối đa 3000 m theo tổng offset length của segment chính thức duy nhất trên mọi band; bỏ khoảng trống, so sánh raw, thiếu dữ liệu không coi là 0. Không áp dụng snap station vào tổng chiều dài.
- Nhiều plan cùng tuyến/loại được BE xét theo overlap vật lý; FE không chặn toàn tuyến. Lịch và pending command cô lập theo plan/occurrence, giao full pinned scope.
- Top-level ProblemDetails: survey_scope_overlap/comparison_required/length_exceeded/source_scope_invalid/busy. Link tới đúng PLAN/TASK; station nếu có, nếu không nhãn offset đúng nghĩa. 503 retry giữ body/key; không thay đổi lệnh replay bất định. Hồ sơ lịch sử vẫn đọc/nộp/duyệt theo guard hiện hành; tạo occurrence/supplement mới tuân lỗi BE.
