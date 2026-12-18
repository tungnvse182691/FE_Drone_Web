# Lane C — báo cáo tích hợp giao diện quản trị

## Phạm vi và trạng thái

- Nhánh: `feat/ui-v2-lane-c`
- Base trước thay đổi: `8d7aad5c80b0b125bd56486a78f28886b0157231`
- Commit Lane C: `a277a68ae471570e2233258dc126ae338e9b4e6d`
- BE tham chiếu: `54bf8afa`
- Phạm vi: System Control, hồ sơ PM, tài khoản Supervisor, danh mục loại lỗi, lưu trữ hồ sơ và các màn hình Drone Registry đã có trong lane.
- Không sửa `PersonnelManagement`, BE, deploy, browser data hoặc cấu hình package.
- Dữ liệu màn hình đi qua API và query hiện có. Không tạo UUID để hiển thị cho người dùng.

## Bảy màn hình và API

| Màn hình | Thành phần | API / hành vi |
| --- | --- | --- |
| Lưu trữ hồ sơ | `ArchiveList` trong `SystemControl` | Đọc danh sách project và legal hold qua retention state. Có chi tiết, summary, tìm kiếm, trạng thái, hạn bảo hành và thao tác hold cho Supervisor. |
| Chi tiết lưu trữ | `ProjectRetentionDetailModal` hiện có | Đọc retention detail/evaluation theo project, giữ ETag và trạng thái lỗi của luồng hiện có. |
| Danh mục loại lỗi | `DefectCatalog` | Supervisor đọc `GET /catalog/defect-types/admin`. PM đọc `GET /catalog/defect-types`. Bảng, lọc và modal chi tiết. |
| Tài khoản Supervisor | `AdminAccountsPage` | `ReadUsers`, snapshot nhân sự, mời qua `POST /users/invitations`, cập nhật `PATCH /users/{userId}`, điện thoại `PATCH /users/{userId}/phone-number`, reset `POST /users/{userId}/password-reset`. Gửi Idempotency-Key và If-Match khi contract yêu cầu. |
| Drone Registry | `DroneRegistry` hiện có | Đọc/tạo/cập nhật qua `droneRegistryService`, strong ETag, CSRF, idempotency và If-Match. |
| Hồ sơ cá nhân PM | `ProfilePage` | `profileService.getProfile`, `PUT` profile, đổi mật khẩu qua `/auth/change-password`, danh sách project và logout. |
| Danh mục trong System Control | `SystemControl` | Điều hướng tab retention/catalog, giữ `projectId`, trạng thái tải lỗi và empty state theo dữ liệu lọc. |

## Quyết định contract

BE `DefectTypeAdministrationController` cho phép Supervisor đọc danh mục. POST và PUT trả `403` trong baseline BE `54bf8afa`. Vì vậy Lane C chỉ hiển thị đọc và không mở nút tạo/sửa, tránh tạo thao tác UI không được contract chấp nhận. Đây là quyết định có chủ đích, không phải thiếu nút.

Profile edit và đổi mật khẩu được giữ vì `ProfileController` và API tương ứng tồn tại trong baseline. Account admin dùng snapshot, ETag, idempotency và journal trong memory để tránh lặp mutation khi response bị mất.

## Router patch tích hợp

Trong `src/App.tsx`, lazy import mới là `AdminAccountsPage`. Route Supervisor được thay đúng một dòng:

```tsx
<Route path="personnel" element={<AdminAccountsPage />} />
```

Route PM `/pm/personnel` vẫn trỏ `PersonnelManagement`. Route `/sup/team` cũng giữ nguyên màn hình cũ.

## Checklist QA

- [x] Espresso light, bố cục mục tiêu 1280×720 trong CSS lane.
- [x] Hiển thị giờ theo `HH:mm dd/MM/yyyy` ở các dữ liệu có timestamp.
- [x] Phân biệt empty thật và empty do bộ lọc.
- [x] Tìm kiếm, trạng thái, ngày bảo hành, project scope và reset filter.
- [x] Có loading, retry và thông báo lỗi thân thiện cho lỗi API.
- [x] Không hiển thị UUID nội bộ trong bảng hoặc tiêu đề.
- [x] Luồng ghi giữ CSRF/Idempotency-Key/ETag theo service hiện có.
- [x] Không hiển thị control ghi danh mục loại lỗi vì BE trả `403` cho POST/PUT.
- [x] Account admin có review trước mutation và kiểm tra phiên đăng nhập.
- [x] Xóa import `records.css` và `officeSupport.css` khỏi các màn hình Lane C.

## Verification log

### BE verified

- Đã đối chiếu controller và service ở commit `54bf8afa` cho defect catalog, profile, password change và Supervisor account APIs.

### Local/mock verified

- `npx tsc --noEmit` — PASS.
- `npm run build` — PASS. Chỉ còn cảnh báo chunk lớn vốn có của build.
- `node --test tests/droneRegistry.test.mjs tests/droneRegistryCache.test.mjs tests/retentionHold.test.mjs tests/personnelDetailRead.test.mjs` — PASS, 21/21.
- `git diff --check` — PASS.

### Chưa xác minh ngoài môi trường local

- Chưa chạy browser QA, deploy, server integration hoặc dữ liệu production.

## Tệp Lane C

- `src/App.tsx`
- `src/pages/(sup)/SystemControl.tsx`
- `src/pages/(pm)/ProfilePage.tsx`
- `src/features/admin-v2/*`
- `docs/qa/lanes/LANE_C_REPORT.md`

Commit local được ghi sau khi hoàn thành self-review và focused verification.
