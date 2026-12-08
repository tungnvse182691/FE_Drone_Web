# Nghiệm thu mã hiển thị RoadGuard Web

Nhánh integration/hoang-khoa-release, baseline dfbba111. Audit BE ngày 09/12/2026 đối chiếu với source integration vì tài liệu gốc rà commit 39f8ec87 của một repository khác.

| Phạm vi | Kết quả rà soát |
|---|---|
| fieldTaskService, MeasurementsTab, FieldTaskReadDetails | Ưu tiên taskCode. Danh sách và chi tiết dùng cùng nhãn khi có danh sách trong scope. Nút sao chép chi tiết lấy taskCode đầy đủ. Thiếu taskCode vẫn có trạng thái riêng. |
| ProposalSourcePanel, RepairSubmissionDetails, RepairLateClaimDetail, RepairLateClaimsPanel | Thu gọn nhãn nhiệm vụ và tham chiếu có dạng đã xác định. Giữ ID, dữ liệu ký và checksum trong đối soát. |
| Fast Track DispatchTable, AssignCrew | Thu gọn nhãn trên bảng và biên nhận. AssignCrew sao chép ID nhiệm vụ đầy đủ. |
| FieldObservationDetail, AiRunDetailPanel | Thu gọn tham chiếu dài, giữ khóa và liên kết gốc. |
| NotificationBell, NotificationsFeed, NotificationsHandoffHub | Phân biệt mã tham chiếu với nội dung người dùng. Tìm kiếm bàn giao từ giá trị đầy đủ hoặc nhãn trong dữ liệu đã tải. |
| OfflineSyncResults | Thu gọn mã tham chiếu trình bày. Giữ dữ liệu đối soát. |
| Survey | Giữ helper nhận diện collision đã có. |

Helper dùng chung xử lý UUID hợp lệ, FIELD/REPAIR có 32 chữ số hex, số 0 đầu và collision không phân biệt hoa thường trong tập đã tải. Mã nghiệp vụ thường, chuỗi rỗng, null và undefined có hành vi riêng. Quy tắc đã bổ sung vào AGENTS.md.

## Bằng chứng

- Regression gồm UUID, collision, taskCode khác ID, mã đầy đủ trong nút Copy và tìm kiếm thông báo.
- LIVE_READ_VERIFIED cho PM và Supervisor ở luồng Đo đạc. Mở lại URL có taskId đầy đủ và đối chiếu giá trị clipboard với mã hồ sơ đầy đủ. GET theo mã đầy đủ và nhãn REPAIR rút gọn trả đúng hồ sơ ở cả hai vai trò.
- Browser smoke bằng session thật cho Đo đạc, Điều phối nhanh, Gói sửa chữa, Ngoại tuyến và Nghiên cứu. Đối chiếu Network ổn định cho Đo đạc và Điều phối nhanh ở bảng cuối.
- Các màn ngoài Đo đạc còn thiếu tổ hợp browser sáu viewport, tìm kiếm, clipboard và deep link.

## Ảnh và log

- [Trước](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/display-codes-before)
- [Sau](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/display-codes-after)
- [Deep link và clipboard thật](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-measurements-final/results.json)
- [GET tìm kiếm bằng mã đầy đủ và tiền tố](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-measurements-search/results.json)

## Kiểm tra bổ sung ngày 09/12/2026

- AUTOMATED_TEST_PASSED cho UUID có số 0 đầu, collision không phân biệt hoa thường, nhãn FIELD/REPAIR trùng với mã thực và việc giữ dữ liệu đầy đủ khi sao chép tại các điểm có test. Cách phân biệt collision dựa trên tập bản ghi đã tải của màn. [Regression](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-all.log)
- Fixture Đo đạc ghi lại URL chứa project/task đầy đủ, ID bản nộp, Crew, tác động vị trí, CSRF, If-Match mạnh và idempotency. Kiểm tra hành vi gửi request sau thay đổi. [Network và Playwright](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fixture/results.json)

- FIXTURE_VERIFIED cho collision trong danh sách Đo đạc. Hai mã FIELD cùng tiền tố khác hoa/thường hiển thị đầy đủ. Bấm dòng thứ hai mở URL và GET của ID thứ hai, clipboard trả nguyên mã nguồn. [Playwright](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fixture/results.json)

## Bổ sung fixture trên bản build mới nhất

- FIXTURE_VERIFIED cho chuyển từ thông báo PM sang hồ sơ Đo đạc. Tìm bằng mã đầy đủ hoặc nhãn rút gọn trong tập đã tải đều tìm đúng thông báo. Link dùng projectId và highlightCode chứa UUID đầy đủ. GET chi tiết trỏ đúng task, tổng số thao tác ghi bằng 0.
- FIXTURE_VERIFIED cho PM và Supervisor tra cứu tệp ngoại tuyến. Dạng rút gọn khóa nút tra cứu. UUID đầy đủ nhập hoa được chuẩn hóa thành chữ thường ở request. Kết quả hiển thị nhãn rút gọn và giữ các ID đầy đủ trong title.

[Playwright và Network](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-extension/results-selected.json)

## Đối chiếu cuối ngày 09/12/2026

| Luồng | Bằng chứng |
|---|---|
| Đo đạc PM và Supervisor | LIVE_READ_VERIFIED danh sách, chi tiết, clipboard mã đầy đủ và deep link. Trong fixture collision, hai mã cùng tiền tố khác hoa/thường hiện đầy đủ và mở đúng hồ sơ thứ hai. |
| Đo đạc và Điều phối nhanh | LIVE_READ_VERIFIED trước/sau trên build cố định. Tập method, path, query, body, header nghiệp vụ và status khớp toàn bộ trong mẫu PM 6/16/15 và Supervisor 5/17/7 theo thứ tự danh sách, chi tiết, Điều phối nhanh. |
| Xem nhiệm vụ từ Điều phối nhanh | FIXTURE_VERIFIED trước/sau với 32/32 request tương đương và cùng đích chứa ID đầy đủ. Mẫu live hiện có thiếu trạng thái cho phép mở hành động này. |
| Tham chiếu nguồn đã ký | FIXTURE_VERIFIED trên Normal và Fast Track. Giữ ID và hash đầy đủ trong vùng đối soát. Backlink Field Discovery của PM dùng đầy đủ ID và Supervisor giữ quyền đọc. |
| Notification và Ngoại tuyến | FIXTURE_VERIFIED cho notification handoff và lookup theo UUID đầy đủ. Bằng chứng browser theo từng màn còn giới hạn ở các luồng đã liệt kê. Survey giữ helper có sẵn ở mức SOURCE_VERIFIED và regression. |

Tìm kiếm mã tiền tố trả đúng hồ sơ trong một mẫu live đã thử bằng cả hai vai trò. Regression 453/453, production build và TypeScript đạt.

- [Network live](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/display-code-network-live.json) · [Fast Track baseline](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fast-handoff-baseline/results-selected.json) · [Fast Track hiện tại](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-fast-handoff-current/results-selected.json)
- [Tham chiếu đã ký](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-late/results-selected.json) · [Notification và offline](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-final-extension/results-selected.json)

## Chốt bằng chứng browser bổ sung

| Bề mặt | Trạng thái |
|---|---|
| Thông báo PM | FIXTURE_VERIFIED cho tìm bằng mã đầy đủ và mã ngắn trong tập thông báo đã tải, nhãn trong danh sách và điều hướng tới nhiệm vụ bằng ID đầy đủ. Nút mở nhiệm vụ được kiểm tra ở sáu viewport chuẩn, Light/Dark. |
| Ngoại tuyến PM/Supervisor | FIXTURE_VERIFIED cho mã đầy đủ, chuẩn hóa UUID hoa khi gửi GET, nhãn gói và ID nhiệm vụ/tệp đầy đủ trong title. Khu vực mã được kiểm tra ở sáu viewport chuẩn, Light/Dark. |
| Fast Track và bản nộp | Dùng bằng chứng trước/sau của hành động Xem nhiệm vụ và các fixture đọc bản nộp, khai báo muộn, tham chiếu đã ký. Chưa đủ ma trận browser riêng cho mọi bề mặt. |
| Gói sửa chữa, Giao đội, Nghiên cứu AI và FieldObservationDetail | FIXTURE_VERIFIED cho 7 tổ hợp bề mặt/vai trò. Dùng component và CSS thực tế, sáu viewport chuẩn, hai theme. Kiểm tra collision, clipboard khi có hành động sao chép, GET và liên kết dùng ID đầy đủ. |

Cohort Inbox 25/25, Drone/Survey/AI 127/127 và toàn repo 454/454 đạt. CSRF trả lại HTTP 200 ở lần probe mới nhất. Bằng chứng component và điều hướng hiện có bao phủ các ca liệt kê, ma trận route toàn bộ cho Fast Track và bản nộp vẫn chưa đủ.

- [Ảnh và kết quả fixture](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/field-closeout-browser)

- Proposal Source ở Normal và Fast Track và Giao đội thi công chạy với PM. Chi tiết lần chạy AI và ghi nhận hiện trường chạy với PM và Supervisor. Mỗi tổ hợp có 12 ảnh cho bộ sáu viewport và hai theme. [Kết quả browser và ảnh](C:/Users/Admin/.codex/visualizations/2026/12/03/01a23b7b-072a-7001-8bd5-ebfb29f747f6/short-code-components)

## Bổ sung nghiệm thu Fast Track

Fixture Fast Track → Field Tasks chạy lại trên bản sửa và xác minh điều hướng bằng project ID và task ID đầy đủ. Hai role đã mở danh sách và chi tiết live. Collision, clipboard và tìm kiếm trên toàn bộ bề mặt Fast Track vẫn cần ma trận riêng. [Nghiệm thu Fast Track](FAST-TRACK-ACCEPTANCE.md)
