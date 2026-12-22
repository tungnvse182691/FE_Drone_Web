# Điều hướng nghiệm thu & UI phạm vi / số đo — 11/12/2026

Baseline `d95edba021445fbe44bac5d66955098a196f78d5`, branch `main`, repository phát hành `khoa025ne/FE_Drone_Web`. Worktree `C:/Users/Admin/.codex/worktrees/roadguard-hoang-khoa-release/FE_Drone_Web`. Đã fetch URL Khoa và xác minh main cập nhật trước sửa; không dùng origin/main của Tùng.

## 1. Bốn nhóm thay đổi

### Điều hướng nhiệm vụ → gói / nghiệm thu

- Dùng repair binding đã đối chiếu hiện hành. Assigned/InProgress hiển thị chờ Crew nộp và **Xem gói sửa chữa**. Submitted/Reviewed/CorrectionRequired/Confirmed hiển thị **Mở hồ sơ nghiệm thu**. Trạng thái khác, role khác hoặc binding thiếu/sai project/task không tạo link.
- Link giữ projectId/packageId/itemId/taskId; dùng route work-packages/acceptance của từng role. Không chọn một item khác để thay binding bị thiếu.
- GET detail gói có thật nhưng chưa có hạng mục đủ điều kiện trả lỗi chưa đủ điều kiện; danh sách nghiệm thu tiếp tục bỏ qua gói này. Gói nhiều trạng thái giữ item collection gốc, chỉ ánh xạ item đủ điều kiện như trước.
- Detail phân biệt không tìm thấy, dự án không khớp, item không có/chưa đủ điều kiện, task không khớp và lỗi request. Bỏ thông báo mang ngữ cảnh notification. Item/task cùng xuất hiện phải khớp trên cùng một item.
- Retry qua reload effect có catch, loading và session/abort/sequence guard; không gọi promise thả nổi. Không đổi command, quyền hay điều kiện nghiệm thu.

### Phạm vi sửa chữa được giao

- Hiển thị phạm vi dọc và độ lệch ngang từ coverage thật đã kiểm frame hash; không dùng số ví dụ trong production.
- Bỏ cảnh báo kỹ thuật discriminator/API khi đã có phạm vi hợp lệ. Giữ lỗi thiếu nguồn, sai phiên bản/binding, đọc thất bại. UNKNOWN vẫn nguyên trong serializer/parser và payload Mobile.
- Khoảng cách Crew quan sát hiển thị riêng; không kết luận trong/ngoài phạm vi, không chuyển observed distance thành station.

### Chỉ dẫn và giới hạn 1000 ký tự

- Bỏ bộ đếm tổng machine block + human text tại Normal, Fast Track và MEASURE_ONLY.
- Chỉ dẫn v1 parse hợp lệ chỉ hiển thị human text. Binding bản sao sai vẫn hiện cảnh báo nghiệp vụ, không đưa UUID/machine block trở lại textarea/UI.
- Fast Track khôi phục v1 journal thành human text để đọc; giữ journal body/key/snapshot nguyên vẹn. Các nhánh legacy vẫn được kiểm thử.
- Giữ serializer v1 và validation tổng payload <=1000. Không cắt nội dung textarea; vượt giới hạn hiển thị **Chỉ dẫn quá dài, vui lòng rút gọn nội dung** gần ô nhập.

### Số đo Crew

- Nhãn **Khoảng cách quan sát từ đầu tuyến** dùng ở task, hồ sơ nguồn gói và nghiệm thu; giá trị observedChainageMeters không đổi.
- Bảng số đo task và nghiệm thu chỉ thêm cột Vị trí đo khi có ít nhất một GPS mẫu hợp lệ theo helper WGS84 hiện hành. Khi cột hiện, hàng thiếu/sai GPS là dấu gạch ngang.
- Giữ locationReason có ý nghĩa dưới bảng kèm loại đo. Không dùng GPS ảnh/Drone/Reporter hoặc observedChainageMeters làm GPS mẫu.
- Giữ phase đo trước/sau, số liệu, phương pháp, dụng cụ, ghi chú và trạng thái bản nộp.

## 2. Kiểm chứng

| Bằng chứng | Kết quả | Giới hạn |
|---|---|---|
| Automated navigation | PASS: PM/Sup × Normal/FT × Assigned/InProgress và bốn trạng thái nghiệm thu; null/sai binding, project/task, role chưa xác thực | Helper production, không giả session live |
| Service detail/queue | PASS: chưa đủ điều kiện, không tồn tại, transport, gói nhiều trạng thái; giữ một item collection phân trang mỗi reload | Transport fixture |
| Browser component runtime | FIXTURE_VERIFIED: 16 ca PM/Sup: GPS có/không; missing/ineligible/project/task/transport/retry. Page errors 0, business mutations 0 | Runner ngoài production, không coi là E2E Backend |
| UI metadata / chỉ dẫn | PASS: scope thật từ service fixture, không hiện UNKNOWN/count/UUID; 1000-limit; human-only v1; legacy/v1 journal không đổi | Không gửi assignment thật |
| PM Normal Assigned | LIVE_READ_VERIFIED: REPAIR-248154F9 → đúng gói, project, item | Không chuyển trạng thái hoặc gửi mutation |
| PM Fast Track Submitted | LIVE_READ_VERIFIED: REPAIR-BE28C19F → đúng hồ sơ; observed 100 m, mẫu đo 1 m / 3 mm / 2 m², không có cột GPS rỗng | Không chấp nhận hồ sơ thật |
| Supervisor Fast Track Submitted | LIVE_READ_VERIFIED: login riêng WebSession, đúng dossier, đọc số đo; không có command xác nhận Fast Track dành PM | Không gửi quyết định; chưa click nhiệm vụ Assigned Normal trong session Sup |
| Notification deep link | Query project/item/task giữ nguyên; guards runtime fixture và full regression PASS | Không tạo notification mới hoặc đi trọn vòng notification live |

### Dữ liệu live Kênh Đông

Project `6c7a841c-c57d-4270-90f2-42ab7b25d74e`.

- Normal Assigned task `70f6f660-e20d-47a9-bde9-2c5e17427c7c`, package `fd8f6e67-81ee-4213-92d9-c5f93adfb11d`, item `948f21fe-a00e-4e8c-87a0-55f0f41144dd`.
- Fast Track Submitted task `7c5e4c47-4914-4cbe-bdf5-59be6cba457f`, package `8ac28023-b966-4e4d-914c-d6641d9f1233`, item `482b312a-b478-4543-91a1-d326ba71dfa2`.
- Local HTTPS:3000 phục vụ đúng C: worktree; browser kiểm code dev hiện hành. Các request nghiệp vụ live chỉ GET; login thật qua auth flow có CSRF, không bypass. Hai runner riêng ghi nhận mutations nghiệp vụ 0 và page errors 0.

## 3. Quality gates

- Full chuẩn `node --test --test-reporter=tap tests/*.test.mjs`: **595/595 PASS**, fail/cancel/skip/todo 0, 5.87 s; 593 outer TAP + 2 nested tests. Baseline 587, thêm 8 tests, không xóa/skip test.
- Lần full đầu 589/593: bốn assertion/harness cũ phụ thuộc copy/maxLength và biến parse mới. Đã cập nhật harness/assertion giữ kiểm tra hành vi, legacy và no-truncation; full cuối như trên.
- Targeted mới 6/6 PASS; các test service và FT/journal đều nằm trong full suite. Bao gồm regression Snap to Meter, khảo sát 3 km, proxy, Offline/Late Claim/Field Discovery hiện hành.
- `npm run build` = `tsc -b && vite build`: PASS, Vite 21.03 s; cảnh báo chunk >500 kB có sẵn. Không thêm dependency.
- LAB_CHUNKS=0: không có SystemExperienceLab/FormsControlsLab hay lab JS chunk trong dist/assets. Lần kiểm đầu đếm nhầm file HTML tĩnh có sẵn public/roadguard-v2-preview/component-lab.html; đã phân biệt static HTML với JS chunk, không xóa tài sản ngoài phạm vi.
- `git diff --check`: PASS. Review source/test diff: chỉ 4 nhóm trên; không đổi DTO, API schema, serializer, journal, guards hoặc source BE/Mobile.

## 4. UI/UX Information Simplification & Data Quality

Bỏ counter payload, cảnh báo discriminator không giúp quyết định và cột GPS rỗng. Giữ phạm vi, số đo, lý do vị trí, chỉ dẫn người dùng, mã nghiệp vụ và thông báo lỗi có thể xử lý. Không thêm dữ liệu giả vào production, không đổi tìm kiếm/mã, không che lỗi thật. Dùng component, tokens, icon/font và App Shell hiện hành; không redesign.

Ảnh AFTER live PM/Sup Light/Dark tại 1440×900, chụp riêng phần đầu và phần số đo bằng cuộn main thật, đợi ảnh minh chứng decode xong. Fixture có nhãn rõ. Đã quan sát screenshot, không dùng fixture thay ảnh live. Không có ảnh BEFORE cùng trạng thái trước sửa; không tạo ảnh BEFORE giả. Không tuyên bố nghiệm thu toàn ứng dụng/sáu viewport hoặc mutation E2E.

## 5. File thay đổi

Source:

- src/api/services/acceptanceService.ts
- src/pages/(pm)/AssignCrew.tsx
- src/pages/(pm)/fast-track/FastTrackDispatchModal.tsx
- src/pages/(pm)/field-tasks/FieldSubmissionBlock.tsx
- src/pages/(pm)/field-tasks/FieldTaskReadDetails.tsx
- src/pages/(pm)/field-tasks/MeasurementsTab.tsx
- src/pages/(pm)/field-tasks/TaskLocationSummary.tsx
- src/pages/(pm)/repair-proposals/RepairLocationPanel.tsx
- src/pages/(pm)/repair-proposals/SourceDefectPanel.tsx
- src/pages/(sup)/EvidenceCloseoutDetail.tsx
- src/pages/(sup)/evidence-closeout/ComparisonViewer.tsx
- src/pages/(sup)/evidence-closeout/TechnicalCriteriaCard.tsx

Tests: acceptanceNavigationPresentation.test.mjs (mới), acceptanceCrewRead.test.mjs, fastTrackDispatchDisplay.test.mjs, targetedRepairPresentation.test.mjs. Report này là tài liệu duy nhất thêm vào source; script và ảnh kiểm thử ở ngoài production.

## 6. Artifact và phát hành

Artifact root `C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/`:

- acceptance-navigation-live-pm.jpg: Normal Assigned → Xem gói sửa chữa.
- acceptance-live-pm-light.jpg / dark.jpg và acceptance-live-pm-light-measurements.jpg / dark-measurements.jpg.
- acceptance-live-sup-light.jpg / dark.jpg và acceptance-live-sup-light-measurements.jpg / dark-measurements.jpg.
- acceptance-ui-fixture-PROJECT_MANAGER-light.png / dark.png; acceptance-ui-fixture-SUPERVISOR-light.png / dark.png.
- acceptance-ui-browser.json; acceptance-live-pm.json; acceptance-live-sup.json; acceptance-ui-full-final.tap; acceptance-ui-build-final.log.

Chỉ commit/push URL khoa025ne main sau gates. SHA commit và kết quả remote/GitHub/Vercel được bàn giao sau push, không suy diễn deploy từ build local. Không force-push hoặc bypass protection. Không có live business mutation.
