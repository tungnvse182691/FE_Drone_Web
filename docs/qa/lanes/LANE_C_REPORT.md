# Lane C — báo cáo tích hợp giao diện quản trị

## Phạm vi và trạng thái

- Nhánh: `feat/ui-v2-lane-c`
- Base trước thay đổi: `4839d33` (`Document Lane C QA report`)
- HEAD trước thay đổi: `4839d33`
- Phạm vi thực hiện: đồng bộ màn SUP Thiết bị Drone với mẫu SUP.html và DESIGN.md trong Espresso light 1280×720.
- Tệp thay đổi: `src/pages/(sup)/DroneRegistry.tsx`, `src/pages/(sup)/droneRegistry.css`, báo cáo này.
- Không sửa `App.tsx`/router, `PersonnelManagement`, CSS chung, API, package, BE, dữ liệu, deploy hoặc browser.

## Bảy màn chính PM/SUP

| Màn hình | Thành phần | Dữ liệu và thao tác |
| --- | --- | --- |
| PM lưu trữ hồ sơ | `ArchiveList` trong `SystemControl` | Đọc danh sách project và legal hold theo retention state, mở chi tiết và thao tác hold theo API hiện có. |
| SUP lưu trữ hồ sơ | `ArchiveList` trong `SystemControl` | Đọc danh sách và đánh giá retention trong phạm vi Supervisor, giữ project scope và trạng thái lỗi. |
| PM hồ sơ cá nhân | `ProfilePage` | Đọc/cập nhật hồ sơ và đổi mật khẩu qua profile service và API hiện có. |
| SUP hồ sơ cá nhân | `ProfilePage` | Dùng cùng luồng hồ sơ theo role, không thêm quyền hay thao tác ngoài contract. |
| SUP tài khoản | `AdminAccountsPage` | Đọc tài khoản, mời, cập nhật, số điện thoại và reset mật khẩu theo service có ETag và idempotency. |
| SUP danh mục lỗi | `DefectCatalog` | Đọc `GET /catalog/defect-types/admin`, lọc và xem chi tiết. Không mở control ghi vì BE baseline trả `403` cho POST/PUT. |
| SUP Thiết bị Drone | `DroneRegistry` | Đọc, đăng ký và cập nhật qua `droneRegistryService`, strong ETag, CSRF, idempotency và If-Match. |

## Đồng bộ màn Drone

- Header dùng nhãn quản trị, tiêu đề và mô tả `Danh mục thiết bị toàn công ty` theo mẫu SUP.
- Toolbar giữ lọc trong dialog gồm serial, trạng thái và sắp xếp. Chip lọc chỉ xuất hiện khi có giá trị đã áp dụng. Nút reset và tải lại dùng query hiện có.
- Bảng có cột STT, serial, model, trạng thái, phiên bản checklist và thao tác xem/sửa. STT tăng theo các trang đã tải, không hiển thị UUID thô.
- Empty state phân biệt danh sách chưa có thiết bị với kết quả không khớp bộ lọc. Loading, lỗi đọc, lỗi tải thêm và trạng thái đồng bộ vẫn giữ nguyên.
- Modal đăng ký/cập nhật có phần mô tả ngắn, serial chỉ đọc khi cập nhật, trường giới hạn theo contract, lý do bắt buộc và footer hành động cố định.
- Mọi chỉ số hiển thị lấy từ số dòng API đã tải. Không thêm dữ liệu mẫu hoặc KPI suy diễn.

## Route SUP

Luồng chính sẽ tự đấu nối route `/sup/personnel`. Patch route SUP `/sup/personnel` được ghi nhận ở lịch sử Lane C, không chỉnh lại trong package này và không sửa `App.tsx`/router.

## Quyết định contract

BE `DefectTypeAdministrationController` cho phép Supervisor đọc danh mục lỗi. POST và PUT trả `403` trong baseline BE `54bf8afa`, vì vậy giao diện chỉ mở đọc. Profile edit, đổi mật khẩu, account admin và Drone dùng các service hiện có, giữ session check, CSRF, idempotency và ETag.

## Tự rà soát

- Pass 1 — rà phạm vi: chỉ thay hai tệp Drone và báo cáo, không chạm router, API, package hoặc dữ liệu.
- Pass 2 — rà giao diện/contract: đối chiếu header, toolbar, trạng thái rỗng, STT, modal và thao tác Drone với SUP.html, DESIGN.md và `droneRegistryService`.

## Verification log

### BE verified

- Đối chiếu service FE và baseline controller cho các thao tác Drone, account, profile và defect catalog. Chưa chạy server/deployment.

### Local/mock verified

- `npx tsc --noEmit` — PASS.
- `npm run build` — PASS. Vite chỉ còn cảnh báo chunk lớn vốn có.
- `node --test tests/droneRegistry.test.mjs tests/droneRegistryCache.test.mjs` — PASS, 13/13.
- `git diff --check` — PASS.

### Chưa xác minh ngoài môi trường local

- Chưa chạy browser QA, deploy, server integration hoặc dữ liệu production.

## Dirty paths trước package

Không có dirty path ngoài package tại thời điểm bắt đầu. Sau chỉnh sửa, dirty paths chỉ gồm ba tệp Lane C nêu ở trên.
