# Acceptance

T34 có mẫu trước/sau Sup cho KPI nghiệm thu trên Dashboard và nhân sự chi tiết dự án. Kết quả là một phần của nghiệm thu. Chưa đo Full Data Ready, Functional Ready, các ca đổi quyền và điều hướng PM. Xem [Benchmark](BENCHMARK.md).

| ID | Ca kiểm | Observable failure | V3 runtime |
| --- | --- | --- | --- |
| T01 | Cold login PM/Sup, click menu ngay sau Dashboard T3, không sleep | Login bị kéo dài do prefetch; route hiện mock/blank; dữ liệu thiếu nhưng báo ready; không ghi số request trước click. | NOT_VERIFIED |
| T02 | Wrong role/force password/unauthenticated | Protected reader chạy trước auth, route sai quyền, cache protected lộ. | NOT_VERIFIED |
| T03 | Nhiều consumer cùng query key | >1 request đồng thời cho cùng signature mà không có lý do revalidation; kết quả sai scope. | NOT_VERIFIED |
| T04 | Hover/focus → click khi prefetch còn in-flight | Khởi tạo GET trùng, abort prefetch đang được route đích cần hoặc reset dữ liệu vô lý. | TEST_PASS cho dùng chung query nhiệm vụ/bản nộp. Click browser PM chưa có fixture. |
| T05 | Logout/đổi account khi request đang pending | Response cũ xuất hiện ở phiên mới hoặc cache được đọc trước xác minh role/quyền. | NOT_VERIFIED |
| T06 | Chuyển project A→B liên tiếp, response A về muộn | Dữ liệu/GIS/decision A hiển thị ở B. | NOT_VERIFIED |
| T07 | 401 renew, 403 revoked, 404, timeout/429/5xx | Loop retry, dùng cache sai quyền, fake 0/empty, nuốt lỗi hoặc retry mutation không an toàn. | NOT_VERIFIED |
| T08 | AI detection list 0/1/10/50/51/252 mục | Thiếu/trùng ID, sai thứ tự, offset sai, hasMore sai, đánh dấu listComplete khi chưa đủ. | NOT_VERIFIED |
| T09 | AI page response attempt/job mismatch, retry attempt mới | Cache cũ được tái sử dụng sai, nhận late response của attempt cũ. | NOT_VERIFIED |
| T10 | AI video waiting kéo dài, paused, failed | JSON metadata bị dừng vô hạn/chờ cứng 2s; queue không tiến hoặc lỗi media làm mất list. | NOT_VERIFIED |
| T11 | AI queue concurrency benchmark 2/4/6/8/12 | Vượt cap, starvation auth/mutation/selected, không đo lỗi/latency, nhiều pool nhân concurrency. | NOT_VERIFIED |
| T12 | AI deep link chọn ID ngoài trang đầu khi queue đang chạy | GET candidate trùng, chọn sai ID, mất selection hoặc seek sai. | NOT_VERIFIED |
| T13 | AI full 252 facts/state, kiểm ID đầu/giữa/cuối và ngẫu nhiên | Chỉ 10/50 item sẵn sàng, metadata thiếu mà báo complete, chi tiết đã hydrate vẫn GET facts vô lý. | NOT_VERIFIED |
| T14 | Candidate request lỗi rồi retry đúng item | Lỗi bị coi pending/ready, progress count verified sai, reload toàn job không cần. | NOT_VERIFIED |
| T15 | PM current decision + linked defect; Sup disposition/403 | PM mất reason/state/defect; Sup thấy dữ liệu bị hạn chế; tự gán PENDING khi không đọc được. | NOT_VERIFIED |
| T16 | KEEP_NEW/LINK_EXISTING/REJECT, matching, reflight/lock theo spec | Bỏ guards/If-Match/CSRF/idempotency, update status giả, lặp mutation, reload toàn list không lý do. | NOT_VERIFIED |
| T17 | Mutation conflict/late read-back, PM khác cập nhật | Cache ghi đè state mới, cho thao tác trên version sai, không reconcile pending. | NOT_VERIFIED |
| T18 | Preview READY/absent/pending/FAILED/403/wrong source | Phát sai nguồn, tự POST retry không được phép, lỗi video làm mất metadata, không báo trạng thái thật. | NOT_VERIFIED |
| T19 | Video seek/overlay/frame GPS và auto-pause, source vs preview | Tua sai timestamp, bbox lệch, ảnh tĩnh bị đo như real video frame, GPS sai nguồn. | PARTIAL. Hai nguồn cùng mediaTime ở ba mốc Sup, chưa kiểm overlay/GPS/auto-pause. |
| T20 | Ảnh chứng cứ nguyên bản, đổi candidate nhanh, đóng/mở modal | Ảnh sai ID/version, request trùng, Blob URLs hoặc heap tăng không giới hạn. | NOT_VERIFIED |
| T21 | Project list tất cả thẻ, KPI/map theo đúng scope | Bỏ project để giảm GET, đếm subset như full, render sai quyền. | NOT_VERIFIED |
| T22 | Geometry import/save/confirm/publish, version đổi | Draft thay dữ liệu chính thức, route/segment sai version hoặc CRS, mất validate. | NOT_VERIFIED |
| T23 | Survey calendar, form, task/dataset/assessment, AI handoff | Mất occurrence, filter, điều kiện khảo sát, PASS/FAIL/UNKNOWN bị thay đổi, prefetch sai work. | NOT_VERIFIED |
| T24 | Intake Case/AI inbox/drawer/matching/report media | Mất report/ảnh/permission, triage sai, count giả, link nhầm nguồn. | NOT_VERIFIED |
| T25 | FIELD/Normal/FastTrack eligibility, create/assign/review | Đổi điều kiện nghiệp vụ, cho giao lỗi sai scope/trạng thái, thiếu checklist, duplicate command. | NOT_VERIFIED |
| T26 | Supervisor approve/reject, PM submit, acceptance/sign-off | PM có quyền duyệt, hồ sơ đã khóa vẫn sửa, sign-off khi chưa đủ, read-back thiếu. | NOT_VERIFIED |
| T27 | Offline/conflict-center/reconnect | Tự resolve/replay không có quyền, trạng thái partial bị coi thành công. | NOT_VERIFIED |
| T28 | Personnel/profile/invitation, đổi role/revoke | Cache quyền/dữ liệu nhạy cảm còn hiển thị sau revoke, mutation sai. | NOT_VERIFIED |
| T29 | Notification/duty/handoff/audit/retention/legal hold | Badge/list sai, audit mất dòng, mutation policy đổi, read-only bị ghi. | NOT_VERIFIED |
| T30 | Reports/risk/research/training/export | Báo cáo thiếu nguồn/records, đổi thống kê, file sai nội dung/quyền. | NOT_VERIFIED |
| T31 | Upload/download small/large/cancel/timeout/resume | Checksum/byte sai, báo tiến độ giả, tải lặp, RAM tăng lớn không giới hạn. | NOT_VERIFIED |
| T32 | Route alias/direct URL/back/forward/F5 và filter | Alias mất behavior, chọn nhầm dự án, remount/reset không cần, dữ liệu stale không an toàn. | NOT_VERIFIED |
| T33 | Visual regression 1920x1080 + responsive/modal/map | Mất component, đổi màu/bố cục/label, scroll/focus/keyboard bị hỏng. | NOT_VERIFIED |
| T34 | Full benchmark trước/sau cùng fixture | Chỉ đo skeleton/first 10, chọn lượt đẹp, dùng warm thay cold, compare 50 với 252, không ghi fail. | NOT_VERIFIED |
| T35 | Login→mở từng route core ngay, prefetch budget | Chậm login, hidden waits, bulk preload mọi project, route miss bị tính hit, request nền chặn foreground. | NOT_VERIFIED |
| T36 | Mở/đóng route nhiều lần, memory/listener/worker | Leak, duplicate polling, late state update, player/map instance lặp vô lý. | NOT_VERIFIED |

Fixture lịch sử trả 404 trước AI review. Xem BLOCKERS. Mỗi ca cần expected/actual, vai trò, fixture, SHA và bằng chứng khi chạy.

T15 có regression test cho hai current decision PM trỏ vào cùng Defect. Cả hai decision ID được giữ và GET Defect in-flight giảm từ 2 xuống 1. Lần đọc tiếp theo gọi lại GET. Kiểm thực tế PM/Sup vẫn mở.

T11 có 20 mẫu GET facts toàn job Sup theo cap 4/6/8/12. Cần thêm mẫu cap 2 và kiểm khi phát video/đọc state song song để đóng ca. Cache Back giảm GET page trong lượt đo danh sách. Chưa nghiệm thu Full Data Ready cho toàn bộ facts/state hay Functional Ready PM.

P02 kiểm ca Dashboard Sup → Báo cáo KPI. Summary cùng project/filter dùng lại qua RAM và nút “Tải lại tổng hợp” đọc mới. Regression test kiểm cùng phạm vi, project khác, filter khác, đổi phiên và force refresh. Các ca T34/T35 toàn Web vẫn mở.
Checkpoint `4d9e12c` qua build gồm typecheck, 229 regression test và `git diff --check`. T03 xác minh gộp query thành viên PM và tách scope Sup, project, account, epoch. T10 xác minh tua không hủy GET đang chạy và hoãn lượt mới. T23 có ba mẫu mỗi bản ở chi tiết TASK Sup, giữ pin lịch sử trong regression test. Các ca trên vẫn cần phần nghiệm thu runtime còn mở trong bảng.

`5072c6f` qua build gồm typecheck, 231 regression test và `git diff --check`. T24 xác minh một GET Case cho cả drawer và phân loại ở fixture Sup chưa có Defect. Service test giữ kết quả đọc thành công khi Defect khác lỗi và xác minh lại Case khi đổi phiên với HTTP 403. T25 xác minh GET bản nộp bắt đầu trước khi GET lịch sử kết thúc sau khi kiểm ETag nhiệm vụ. Đo HTTP FIELD 6/6, còn thiếu đủ thao tác PM/Sup và các bước ghi trên fixture được phép.

`5250204` qua build gồm typecheck và 232 regression test. T25 xác minh FIELD bắt đầu khi Defect còn đang đọc và đóng modal sẽ dừng chuỗi đọc. Mốc UI P07-B chờ fixture đọc được Defect và FIELD cùng phạm vi.
