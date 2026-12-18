# Lane A · Wave 6 — Gói sửa chữa và nghiệm thu

## 1. Commit và phạm vi

- Worktree: D:/Project FE/FE_Lane_A · nhánh **feat/ui-v2-lane-a**.
- Nền: **8d7aad5c80b0b125bd56486a78f28886b0157231**. Worktree sạch trước khi sửa.
- Commit triển khai: **4683b5390a9bd009b7d1666c203d0d100baa7c48**. Commit liền sau ghi báo cáo này. Chưa push.
- Cổng màn hình: `src/pages/(pm)/RepairProposals.tsx`, `src/pages/(sup)/AcceptanceList.tsx`, `src/pages/(sup)/EvidenceCloseoutDetail.tsx`, `src/pages/(sup)/ProposalApprovalDetail.tsx`.
- CSS: `src/pages/(pm)/repair-proposals/repairPackageLayout.css`, `src/pages/(sup)/proposal-approval/supervisorPlanList.css`.
- Thành phần: `src/features/repairs-v2/{RepairQueue,AcceptanceProofPair,PmAcceptanceDetail}.tsx`, `src/features/repairs-v2/display.ts`.
- Kiểm thử: `tests/acceptanceDisplay.test.mjs`. Báo cáo: `docs/qa/lanes/LANE_A_REPORT.md`.

## 2. Bảng BA năm màn

Ký hiệu `P` là `/api/v1/projects/{projectId}`, `G` là `P/repair-packages/{packageId}`. Đối chiếu tài liệu FE handoff 01–03, `operations.json` và hợp đồng PM29 về hàng chờ.

| Vai trò và màn | Đường dẫn FE | Đọc và ghi theo hợp đồng |
| --- | --- | --- |
| PM · Gói sửa chữa | `/pm/proposals` | `GET P/operations/packages` theo dự án, lọc và cursor. W24 nguồn lập gói, W26 chi tiết, W25 trình/trình lại, W43 rút và W28 giao thi công dùng luồng PM hiện hành. Xem nhanh gọi W29 cho gói có thi công và chỉ dùng số đạt/tổng của đúng phiên bản. |
| SUP · Duyệt kế hoạch | `/sup/proposals`, `/sup/proposals/:id?source=r4&projectId=…` | `GET P/operations/packages` với `pendingApproval`, `newPlans`, `resubmittedPlans` hoặc trạng thái hợp lệ. W26 đọc bản trình, W27 gửi một quyết định đủ các lỗi sửa thường. RETURN cần lý do từ 1–2.000 ký tự. Gói chỉ sửa nhanh mở tại nghiệm thu. |
| PM · Nghiệm thu sửa chữa | `/pm/acceptance`, `/pm/acceptance/:id?source=r4&projectId=…` | Danh sách NORMAL DISPATCHED, W26 và W29 khi mở Thi công. PM hậu kiểm hoặc yêu cầu làm lại qua W30 trên lần nộp đủ điều kiện. |
| SUP · Nghiệm thu sửa chữa và bằng chứng | `/sup/acceptance`, `/sup/acceptance/:id?source=r4&projectId=…` | `pendingAcceptance` cho thi công đủ điều kiện và bộ lọc riêng cho gói chỉ sửa nhanh đã trình. W31 dùng W29 đúng vòng/phiên bản với NORMAL hoặc W26 với Fast Track; ảnh qua nguồn xác thực W35. SUP gửi yêu cầu chỉnh phương án tại W27. |
| SUP · Lịch sử sửa chữa | `/sup/closed`, chi tiết nghiệm thu có `tab=history` | Danh sách CLOSED theo dự án, tìm kiếm, loại và thứ tự. Timeline dùng mốc trình từ kết quả; chi tiết đọc thời điểm đóng từ W26, các vòng W29 và ảnh W35 khi hồ sơ có bằng chứng. |

## 3. Checklist BA

- [x] Danh sách dùng mã hiển thị của BE, tên tuyến và STT theo cursor. Mã rỗng dùng nhãn gói chung.
- [x] Tách đang tải, lỗi đọc, dự án rỗng và lọc không khớp. Định dạng thời gian mới trong danh sách là **HH:mm dd/MM/yyyy**, giờ Việt Nam.
- [x] Giao diện dùng token Espresso sáng. Khối xem nhanh sticky, toolbar và timeline dùng cấu trúc mẫu. Tiến độ hạng mục hiển thị cho gói đang xem nhanh khi W29 cung cấp số hợp lệ; bỏ khối tổng hợp tự đếm từ trang.
- [x] Ảnh theo file và nguồn thuộc hồ sơ. Xem ảnh thật qua lightbox, có nút mở bằng bàn phím trong chi tiết item cũ. Các gallery đợt R4 tái sử dụng trình tải và lightbox hiện hành.
- [x] Client hiện hành tiếp tục gửi CSRF, If-Match theo thao tác và khóa chống gửi lại. Dùng đúng phiên bản và cùng phạm vi vai trò; giữ xử lý 403/409/412/428 tại luồng ghi dự án và trạng thái đối soát.
- [x] Xóa `LegacyAcceptanceList`, CSS thẻ và KPI của danh sách đó, gỡ liên kết quay về `source=legacy`. Chi tiết item cũ vẫn phục vụ liên kết trực tiếp còn hợp lệ.
- [ ] Kiểm tra chồng ảnh so với HTML ở 1280×720, luồng xác thực hai vai trò, tải ảnh thật và ghi W25/W27/W28/W30/W31/W43 trên BE runtime. Lane A chưa chạy trình duyệt hoặc giao dịch.

## 4. Tích hợp và điểm còn xác minh

- Giữ các export của bốn cổng màn hình và dùng router hiện có. Đường dẫn trực tiếp cần projectId, danh sách dùng dự án đang chọn tại AppShell. Bộ lọc và cursor được giữ khi quay lại theo hành trình chính.
- PM mở tab **Thi công** trong chi tiết để đối chiếu hai nhóm ảnh và hậu kiểm. W31 là quyền của SUP. W30 là quyền PM. Bản trình Fast Track hiển thị bằng chứng BE cung cấp, không tự suy luận loại ảnh nếu nguồn thiếu nhãn.
- Một số mốc trong thành phần chia sẻ có sẵn, gồm trình bày ngày trong các vòng SUP, vẫn dùng formatter cũ. Thành phần chia sẻ nằm ngoài tập file khóa của Lane A.
- Hai lượt tự rà: (1) đối chiếu dự án, hàng chờ, quyền ghi, nguồn ảnh, ETag và liên kết chi tiết; (2) rà CSS/import, dữ kiện hiển thị, loại rỗng và diff theo write lock.
- Review độc lập, đối chiếu pixel và BE đã triển khai đang chờ giai đoạn tích hợp. Không dùng dữ liệu QA, không mở trình duyệt, không deploy.

## 5. Log build và test

| Lệnh | Kết quả |
| --- | --- |
| `npx --no-install tsc --noEmit` | PASS. |
| `npm run build` | PASS. Vite phát cảnh báo kích thước chunk lớn, gồm MapLibre. |
| `node --test` với 10 tệp repair, acceptance, package list và cache | **42/42 PASS**. Có ca loading/lỗi/rỗng lọc, ràng buộc vai trò, W25/W27/W28/W30/W31/W43, cập nhật cache và W35. |
| `node --test tests/*.test.mjs` | **571/571 PASS** trên commit triển khai. |
| `node docs/fe-handoff/check-s1.mjs` | PASS: 7 ánh xạ, 4 ca âm. |
| Vitest | Repo dùng `node:test`; Vitest không có trong package hoặc worktree. |
| `git diff --cached --check` | PASS trước commit. |
