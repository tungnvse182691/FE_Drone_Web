# Chainage snap & survey scope — Acceptance (2026-12-10)

Baseline: `711dba767428c722bb06e34f5a244cab3aad770a`, branch `main`, repository phát hành `khoa025ne/FE_Drone_Web`. Nguồn yêu cầu: ROADGUARD WEB — SNAP LÝ TRÌNH NGUYÊN MÉT VÀ TÍCH HỢP PHẠM VI KHẢO SÁT 3 KM; bàn giao BE ngày 10/12/2026, SHA `420e434ea41e7726e688b43c8a82e10c31b9376f`.

## 1. Snap station dùng chung

- MapLibre click → projection metric hiện hành → station → mốc nguyên gần nhất trong giao bounds/tuyến → nội suy ngược bằng calibration → marker và highlight dùng điểm mới. Không chỉ làm tròn payload.
- MEASURE_ONLY dùng một điểm; Normal/Fast Track dùng hai điểm tăng dần. Segment được tìm lại từ geometric offset sau snap. Crew measurements không bị làm tròn.
- Origin khác 0 và calibration phi tuyến được giữ đúng. Geometric offset có thể vẫn là số lẻ. Không ngoại suy, không fallback khi calibration tồn tại nhưng sai.
- Bốn trường phạm vi nhập tay kiểm tra decimal(18,3), không tự sửa số. Fresh admission GET và package POST dùng cùng giá trị. Pending command và instructions v1 giữ nguyên.
- Footer xác nhận sticky trong dialog, không thay đổi AppDialog hay hệ bản đồ chung.

## 2. Khảo sát 3 km và các scope song song

- Tổng chiều dài bằng tổng `toOffsetMeters - fromOffsetMeters` của segment chính thức duy nhất qua mọi targetBand; không cộng khoảng trống, không suy từ station. Thiếu dữ liệu không coi là 0.
- So sánh số gốc với 3000: 2999/3000 hợp lệ; 3001 và 3000.00001 bị chặn dù số hiển thị của ca cuối là 3.000. Cả form và fresh command đều kiểm tra; không chặn replay/hồ sơ lịch sử bằng quy tắc fresh mới.
- Bỏ phép suy xung đột toàn tuyến/loại từ các plan đang mở. Backend quyết định overlap vật lý, kể cả khác targetBand; không thêm thuật toán giao cắt giả ở FE.
- Đọc năm code scope tại top-level ProblemDetails. Hiện station nếu có, nếu không dùng offset với nhãn khoảng dọc hình học. Link đúng PLAN/TASK, không dùng UUID làm tên nghiệp vụ.
- Schedule giữ planId, occurrenceId, full pinned scope theo từng plan; test A pending/B giao được. Các guard từng lượt và guard PLANNED không được hoàn thành giữ nguyên.
- 503 giữ nguyên body/key cho retry. Lỗi scope xác định ở lần gửi mới giải phóng lệnh để PM chỉnh; lỗi trên replay bất định vẫn giữ lệnh cũ để không mất receipt có thể đã ghi.
- UI chọn segment hiện hữu vẫn là khoảng liên tục. Helper và command hỗ trợ tập segment rời theo contract hiện hành; không bổ sung UI chọn nhiều khoảng hay tự chia đợt.

## 3. Bằng chứng và phân loại

| Phần | Kết quả / giới hạn |
|---|---|
| Snap 13.8123→14, 13.2→13; origin, calibration phi tuyến, biên lẻ, bounds rỗng, điểm trùng, segment sau snap | AUTOMATED_VERIFIED — proposalMapChainage tests |
| Decimal 4 trường, không rounding; GET/POST cùng scope Normal/Fast Track | AUTOMATED_VERIFIED — chainageScopeValidation + repairScopePayload; chạy production services với transport fixture, không ghi live |
| instructions v1, UNKNOWN, journal/recovery, Offline/Late Claim/Field Discovery | Full regression PASS, không đổi contract/guard |
| Length raw, dedup band, đoạn rời, missing metadata; 5 code và source links | AUTOMATED_VERIFIED — helper/command tests |
| 503 plan/task/supplement; A pending không chặn B | AUTOMATED_VERIFIED — command fixtures |
| Hai scope rời/chạm/chồng và khác band trên API thật | NOT_LIVE_E2E — FE không kiểm tra thay BE; kết quả HTTP BE local chỉ là thông tin bàn giao, không tính là FE live PASS |
| Hồ sơ lịch sử >3 km nộp/duyệt; tạo supplement/occurrence bị BE từ chối | Giữ luồng/guard hiện hữu; scope error fixture verified. Chưa chạy vòng đời live/hồ sơ >3 km |
| Supervisor | Không thêm command/quyền; không có phiên Supervisor nghiệm thu riêng trong task này |

### Runtime read-only Kênh Đông

PM Kênh Đông, project Kênh Đông Report / PRJ-KENHDONG, projectId `6c7a841c-c57d-4270-90f2-42ab7b25d74e`, routeVersion `da027d31-cd0b-4aec-9bf6-f6751f7d7d68`.

GET geometry thực: EPSG:32648, 296 điểm, canonical length `1270.2123655391706` m, stationOriginMeters `1`, calibration không có, 7 segment đã công bố. Đăng nhập WebSession thật, không bypass CSRF. Có một lần cần khôi phục session; GET session trả 200 và khôi phục thành công.

Picker MEASURE_ONLY mở trên geometry và basemap thật. Điểm WGS84 `[106.5030046, 10.9461954]` project về station `90.58300337957802`; runtime sau snap hiện station `91`, offset `90`, marker “Vị trí cần đo · Km 0+091”. Sự kiện chọn được gọi qua handler MapLibre trong browser, không phải thao tác con trỏ vật lý E2E. Nút xác nhận nhìn thấy trong dialog. Không submit phiếu hay thay đổi dữ liệu nghiệp vụ.

### Browser fixture form 3 km

Runner ngoài production render CreateSurveyForm thật và helper thật, props fixture có nhãn rõ. 2999/3000 enabled, 3001/3000.00001 disabled, pageerror 0. Viewport 1440×1000 và 390×844. Có ảnh Light/Dark nhưng fixture không đầy đủ App Shell, font/icon có lỗi tài nguyên; chỉ dùng làm bằng chứng length/submit gate, không đánh dấu visual acceptance toàn màn PASS. Không gọi mutation thật, không giả lập thành nghiệm thu live.

## 4. Quality gates

- Targeted: 50/50, sau đó 2/2 GET/POST behavioral payload tests.
- Full chuẩn: `node --test --test-reporter=tap tests/*.test.mjs` — **587/587 PASS**, fail/cancel/skip/todo đều 0 (outer TAP 585 vì nested tests). Baseline 559, tăng 28, không bỏ/xóa test.
- `npm run build` gồm `tsc -b && vite build`: PASS, build 34.55 s. Chỉ có cảnh báo chunk size hiện hữu.
- LAB_CHUNKS=0; `git diff --check` PASS.
- Không sửa Backend/Mobile/API schema, không thực hiện mutation dữ liệu nghiệp vụ live.

## 5. UI/UX Information Simplification & Data Quality

Bỏ dòng GPS cảnh báo lặp, giữ nhãn provenance bên marker và một hướng dẫn ngắn. Giữ station/offset đúng nghĩa; không tạo số 0 khi thiếu chiều dài. Thêm tổng mét thực và lỗi ngắn có link nguồn; không hiển thị UUID thành mã giả. Giữ mã hồ sơ/route hiện hữu. Không thay đổi tìm kiếm. Không có ảnh BEFORE được chụp cùng trạng thái trước sửa; không suy diễn ảnh AFTER thành so sánh BEFORE/AFTER.

## 6. File và artifact

Source: formalRepairScope, surveyActions, surveyCreateCommands, surveyWarrantySchedule; CreateSurvey, CreateSurveyForm, FlightCorridorMap; DefectDetailModal; CreateProposalModal, ProposalChainageMap, useRepairProposalsState; SurveyOccurrenceSchedule, SurveyRecordActions, SurveyScopeLinks; proposalMapChainage, repairScopeDecimal, surveyScope.

Tests: proposalMapChainage, chainageScopeValidation, repairScopePayload, surveyScopeCommands, surveyGpsSupplement, surveyAccessPoint, droneValidationHardening. Các adapter fixture cũ được bổ sung route pins/offsets thực, không giảm assertion nghiệp vụ.

Artifact ngoài source tại `C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/`:

- `chainage-snap-live-light.png`: ảnh picker thật sau snap.
- `survey-scope-fixture-3000-light.png`, `survey-scope-fixture-3001-light.png`, `survey-scope-fixture-3000-dark.png`, `survey-scope-fixture-390-dark.png`: fixture, giới hạn như trên.
- `snap-survey-browser.json`, `snap-survey-full.tap`, `snap-survey-build.log`.
- `snap-survey-visual.mjs`: runner ngoài production; không commit script/ảnh vào source.

## 7. Phát hành

Commit/push main chỉ sau quality gates. Kiểm tra SHA remote và trạng thái GitHub/Vercel sau push; báo kết quả thực tế riêng, không mặc định deployment thành công từ build local.
