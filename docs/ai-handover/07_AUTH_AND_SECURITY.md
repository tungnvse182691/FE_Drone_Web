# 07 — AUTH & SECURITY: Kiến Trúc Xác Thực, Phân Quyền & Bảo Mật

> **Document Version:** `2.0.0` | **Verified Commit:** `66d82607fbe271bd77ad7a557332fd6677f8887f` | **Branch:** `main` | **Last Verified:** `2026-12-07` | **Status:** `VERIFIED`

---

## 1. Cơ chế Xác thực Web (Spec `17_10` — VERIFIED)

Web Dashboard sử dụng **HttpOnly WebSession Cookie (`withCredentials: true`) + CSRF Token (`X-CSRF-TOKEN`)**, **KHÔNG** lưu JWT hay mật khẩu vào `localStorage`/`sessionStorage`.

| Thành phần | Source Path | Trách nhiệm chính |
|---|---|---|
| **Auth API** | `src/api/auth.ts` | `fetchCsrfToken` (`GET /auth/web/csrf`), `loginApi` (`POST /auth/web/login`), `logoutApi` (`POST /auth/web/logout` + `Idempotency-Key`), `renewSessionApi` (`POST /auth/web/renew`), `getSessionApi` (`GET /auth/web/session`), bộ chuẩn hóa lỗi tiếng Việt `webLoginErrorMessage` / `webSessionErrorMessage`. |
| **Auth Store** | `src/store/authStore.ts` | Nguồn sự thật duy nhất (`user`, `isAuthenticated`, `status`, `mustChangePassword`, `authEpoch`, `authError`). Điều phối `serializeAuth` (`navigator.locks`), single-flight `bootstrap`/`recovery`/`csrf`, đồng bộ đa tab qua `BroadcastChannel('roadguard-web-session')`. |
| **Auth Service** | `src/api/services/authService.ts` | Facade cho `login`, `logout`, `changePassword`, `getCurrentRole()` (đọc trực tiếp từ `useAuthStore`, **không** giữ biến module `currentSessionUser` và **không** fallback `RoleCode.PROJECT_MANAGER`). |
| **HTTP Client** | `src/api/client.ts` | Tự gắn `X-CSRF-TOKEN` cho mọi mutation, gắn `webEpoch` fencing hủy request của phiên cũ, tự gọi single-flight `recoverSession()` 1 lần khi read request gặp `401` (không tự replay mutation). |
| **Route Guards** | `src/components/layout/ProtectedRoute.tsx` | `ProtectedRoute` (chặn chưa login / sai vai trò / `must_change_password`), `PublicAuthRoute` (render `/login` ngay khi `checking`, redirect nếu đã login), `ForcePasswordRoute`. |
| **Native Video 401** | `src/api/services/sourceVideoService.ts` | `probeRangeZeroWithAuthRecovery` đồng bộ `recoverSession()` cho native `fetch` Range `bytes=0-0` (vốn không đi qua Axios interceptor). |
| **Dev File Bearer** | `src/api/devFileBearer.ts` | Tương thích dev-only theo allowlist cho endpoint file; tự xóa sạch khi đổi `authEpoch`/`user`/`role`. Không lưu bền vững. |

---

## 2. Quy tắc Bảo mật Bắt buộc (Tuyệt đối không vi phạm)

1. **Single Source of Truth:** Chỉ đọc danh tính và quyền từ `useAuthStore`. Tuyệt đối không suy đoán vai trò PM/SUP từ email, tên, hay fallback mặc định.
2. **Bảo toàn `authEpoch` Fencing:** Mọi tác vụ async dài hơi (dashboard, survey, triage, proposal, video probe) phải kiểm tra `useAuthStore.getState().authEpoch === epoch` trước khi ghi state hoặc trả kết quả, chống rò rỉ dữ liệu giữa 2 tài khoản.
3. **Thoát `status === 'error'` an toàn:** Trên `SessionRecoveryPanel`, nút đăng nhập lại (`onRelogin`) bắt buộc gọi `useAuthStore.getState().expireSession(null)` trước khi `navigate('/login', { replace: true })`.
4. **Không lưu dữ liệu nhạy cảm ở trình duyệt (`src/api/queryPersistence.ts`):**
   - **CẤM TUYỆT ĐỐI:** token, cookie, CSRF, mật khẩu, danh sách dự án, hồ sơ công trình, ảnh chứng cứ, phản ánh người dân, PII nhân sự, legal hold, audit trail, gói sửa chữa, AI detection.
   - **CHỈ ALLOWLIST:** `ai-defect-type-catalog` (danh mục tĩnh phi nhạy cảm, TTL 10 phút, tối đa 256 KB, chỉ hydrate sau khi server xác nhận `status === 'authenticated'`).
5. **ONE ERROR — ONE OWNER trên Login:** Lỗi đăng nhập chỉ hiển thị duy nhất 1 inline alert bên trong thẻ `LoginForm` (`authStore.loginWithCredentials` không ghi vào global `authError`, `Login.tsx` không gọi `toast.error`, không render banner trên `<LoginHeader />`).
6. **Không tuyên bố đã kiểm chứng Live Auth bằng Mock:** Mọi kiểm thử bằng fixture Playwright phải ghi rõ `fixture/mock`, không đánh đồng với nghiệm thu cookie session trên backend thật.

---

## 3. Cách thêm Màn hình hoặc API mới đúng Phân quyền

- **Thêm route PM:** Khai báo bên trong `<Route element={<ProtectedRoute allowedRole={RoleCode.PROJECT_MANAGER} />}>` tại `src/App.tsx`.
- **Thêm route Supervisor:** Khai báo bên trong `<Route element={<ProtectedRoute allowedRole={RoleCode.SUPERVISOR} />}>` tại `src/App.tsx`.
- **Thêm nút hành động nhạy cảm (duyệt/từ chối/đóng dự án):** Kiểm tra `user?.role === RoleCode.SUPERVISOR` ở UI **và** luôn dựa vào server authority (nếu server trả `403`, hiển thị thông báo không đủ quyền theo `errorNormalizer.ts` và xóa cache liên quan).
- **Thêm API mới:** Luôn đi qua `apiClient` (tự có `withCredentials: true`, `X-CSRF-TOKEN`, `authEpoch` fencing) và thêm `queryKey` chứa `(authEpoch, user?.id, user?.role)`.
