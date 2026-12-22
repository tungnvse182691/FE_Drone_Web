# Tổng hợp công việc RoadGuard Web PM/Supervisor

- **Ngày cập nhật** 05/12/2026, giờ Việt Nam
- **Nhánh Web** `feature/roadguard-ui-performance`
- **HEAD local** `0a8638a09f32b75be2c4b72dddd03601f20b5a93`
- **Mốc origin trên máy** `f2e2a69c564956596f32fd4e22b8b46a127a2eb4`

Báo cáo gom các thay đổi từ hồ sơ kết quả sửa chữa và tích hợp Backend đến N01–N44, đợt Final UI/UX và kiểm toán cache cho Report 5. Nhánh local có 59 commit sau mốc origin trên máy. Các ca đọc đã lấy mẫu dùng dữ liệu Backend thật trên localhost với hai vai trò.

## 1. Các thay đổi trước N01

| Nhóm | Đã thực hiện | Commit hoặc mốc gốc |
|---|---|---|
| Hồ sơ kết quả sửa chữa | Xác định taskId và attemptId của từng bản nộp bằng quan hệ trong intakeSubmissions, taskBindings và attempts. Kiểm tra khớp nhiệm vụ/hạng mục. Hiển thị người thực hiện theo lượt hoặc bản nộp, ghi rõ nếu chỉ có người đang được giao. Đọc quyết định nghiệm thu theo lịch sử của bản đang xem. | 5418d79, 1ce1368, d137561 |
| Số đo và minh chứng sửa chữa | Tách đang tải, lỗi đọc và không có số đo sau GET thành công. Việt hóa trạng thái, bỏ contentHash khỏi giao diện chính. Giữ ba nhóm ảnh trước sửa, đo đạc, sau sửa cùng đổi ảnh, phóng to, GPS và lazy loading. Với nghĩa vụ nhận chuyển, đọc theo source-tasks trong phạm vi được cấp. | 5418d79, 1ce1368, d137561 |
| Bố cục gói sửa chữa | Bỏ render hai panel an toàn thi công và xuất hồ sơ theo hạng mục trong modal. Mở rộng hồ sơ và bảng số đo, tăng vùng ảnh, đặt phần ngoại lệ ở cuối và thu gọn mặc định. Ẩn panel kết thúc biện pháp an toàn tạm thời. Gộp chuyển giao và hồ sơ nhận chuyển thành khối hai tab chỉ đọc dữ liệu khi truy cập. Form duyệt Normal theo các hạng mục còn AwaitingApproval, giữ đường đối soát lệnh đang chờ. | 5ee3a44, 4f9c4ae |
| Danh sách nhiệm vụ và layout dùng chung | Bỏ bốn cột ảnh, khiếm khuyết/vị trí, loại đo và số đo khỏi bảng ngoài. Chi tiết vẫn có các dữ liệu này. Thêm nút mở/đóng sidebar, lưu trạng thái qua điều hướng và F5. Header tự ẩn/hiện theo hướng cuộn, sidebar hoạt động độc lập. | 5d96b1a |
| Thiết lập tim tuyến và hình học | Bố cục GIS hai cột, panel cấu hình cuộn riêng, tương thích màn hẹp và map.resize. Rút gọn header, giữ điều kiện khóa và mô tả trợ năng. Thu gọn các nhóm cấu hình. Ẩn thông số khe trên UI, bỏ qua trường optional cho cấu hình mới và bảo toàn dữ liệu khe đã lưu. Khôi phục luồng camera Fly To với hỗ trợ giảm chuyển động. | 12101ca, ab40ba0, 481acbc |
| Lịch Đợt bay Drone | Đánh dấu ngày có hồ sơ theo tháng hiển thị. Đưa hồ sơ xác định được ngày nhưng thiếu giờ vào nhóm Chưa đủ khung giờ. Dùng quan hệ dự án–kế hoạch–lượt thật để gắn nhiệm vụ vào sự kiện kế hoạch, hiện số nhiệm vụ và mở từng chi tiết. Tách lịch bay và hạn nhiệm vụ, hiển thị theo UTC+07:00. | e2de7f8, fdf68b8 |
| Hộp thư tiếp nhận và bản đồ | Đưa thông tin hồ sơ lên đầu, đặt ảnh và bản đồ cạnh nhau ở desktop, giữ từng nguồn ảnh/GPS độc lập. Phục hồi bản đồ khi khung đổi kích thước hoặc basemap lỗi, có trạng thái tải/lỗi và thao tác tải lại. Chấp nhận ETag yếu khớp version khi đọc Case, giữ If-Match mạnh cho lệnh ghi. | 4aedc84, 8ed8f5a, 4a28745 |
| Thiết bị Drone Supervisor | Tích hợp màn quản lý và thông báo tiếng Việt cho lỗi danh sách, danh sách rỗng, serial trùng, lỗi lưu và dữ liệu đã thay đổi. Chi tiết kỹ thuật dùng cho debug trong log. | 72da953, 1191761 |
| Video khảo sát | Tích hợp GET preview, GET preview/content và POST preview/retry theo contract. Player dùng contentPath cùng origin cho bản READY, có trạng thái chuẩn bị và đường mở video gốc. Giữ khả năng tải video nguồn và tua bằng HTTP Range. | e3f381e |
| Tích hợp A–C | Đọc quyết định hiện hành theo sourceKind/sourceId. Khi tiếp tục liên kết nhóm, kiểm đúng sourceId và Defect đích ở Backend, hiển thị xung đột nếu quyết định đã đổi. Tạo FIELD từ nguồn Defect có KEEP_NEW hợp lệ. Với AI, đọc candidate theo detectionId và dataset để lấy SurveyId thật. Tái sử dụng ảnh REPORT hợp lệ từ nguồn đang liên kết và chi tiết phản ánh, giữ checksum/version và đối soát. | c67d580, 00b9b96, 6e1e8c6, 7500aa2, 2e60673 |
| Bảo trì, bảo hành và handoff | Khôi phục đối soát upload bảo trì. Với Warranty, Sup có thể chủ động replay lệnh đang chờ bằng body, operationId, tài khoản và dự án ban đầu. Nếu đã có receipt thì đọc đối chiếu. Dùng hồ sơ HANDOVER được chấp nhận và có fileId theo nghiệp vụ phù hợp. Áp dụng các bản vá WebSession và ETag cho các luồng liên quan. | 3b5528e, 429ab35, d34c9ef, 543c33f |
| Git và Vercel | Đã cấu hình Vercel ở giai đoạn trước. Ghi nhận bản vá Case 447c7e0 từng được đưa lên production. Sau đó 9 commit local được squash thành f2e2a69. Nhánh backup trước squash còn đủ 9 commit và cả hai cây Git có cùng hash f6171e50c40473822e24a140e2bb2b3faa37a5d9. Các commit sau f2e2a69 được nghiệm thu trên source local. | 423e96b, 447c7e0 theo báo cáo triển khai, f2e2a69 |

## 2. N01–N30 · Vận hành, phản ánh, FIELD và sửa chữa

| Mục | Đã thực hiện | Commit |
|---|---|---|
| N01 | Sửa đóng vận hành ở danh sách và chi tiết dự án. Đọc lifecycle/version trước xác nhận, gửi If-Match và Idempotency-Key. Lý do chỉ cần có nội dung và tối đa 2.000 ký tự. Cho xác nhận lần đầu với UNKNOWN khi có version hợp lệ để Backend kiểm tra. BLOCKED và nghĩa vụ còn tồn được giải thích. Giữ journal, replay và readback. Đồng bộ badge, bộ lọc, header và timeline từ cache lifecycle. Supervisor đã đọc Kênh Đông đóng vận hành trên dữ liệu thật. | aaac6e3, 294b05a, 3cdd9a3, dd1108c, 9ceb0bd |
| N02 | Gom xác nhận GPS và ghi nhận khiếm khuyết cho nhóm phản ánh phù hợp. Tạo một Defect và đối soát từng nguồn trước mỗi bước liên kết, giữ journal và chống ghi lặp. | 2418aae, 69379fd |
| N03 | Tự chọn phản ánh hợp lệ khi mở Case nhiều nguồn, ưu tiên lựa chọn trước hoặc URL. Đồng bộ ảnh, đọc quyết định hiện hành, chờ kết quả rồi mới hiện form nếu chưa có quyết định. PM đã kiểm Case hai phản ánh có kết quả riêng, đổi nguồn và F5. | 2418aae, 37922bb, 69379fd |
| N04–N05 | Giữ ứng viên, ảnh và ngữ cảnh thẩm định khi áp kết quả Chấp nhận hoặc Báo sai đã readback đúng nguồn. | a051914 |
| N06 | Phân biệt GPS khiếm khuyết, GPS ảnh và GPS Drone. Giữ trạng thái chưa xác định khi thiếu tọa độ hoặc CRS phù hợp. Mốc AI dùng timestampMs trong video. | 00b9b96, 2e60673 |
| N07–N10 | Bỏ ghi chú kỹ thuật tĩnh về ảnh, chỉ hiện GPS của ảnh đang chọn, làm rõ căn cứ lý trình/tọa độ và diễn đạt lý do chưa đủ điều kiện bằng tiếng Việt. | 038c077 |
| N11–N14 | Hiện thao tác bổ sung FIELD theo trạng thái, bỏ nhóm ảnh hưởng hình học khi GET thành công và rỗng, tái sử dụng ảnh REPORT đúng nguồn, chỉ hiện ghi chú/kết quả thẩm định có dữ liệu. | e27e5b2 |
| N15–N17 | Giới hạn khối hiệu chỉnh Sup vào Normal đủ điều kiện, dùng tên dự án/mã hạng mục trong màn giao việc và bỏ nhãn kỹ thuật hoặc dòng quyết định rỗng. | 9a1f46f |
| N18–N20 | Lưu journal giao việc Normal theo tài khoản/dự án/gói/hạng mục trước POST, gồm key, body và version. Đối soát đúng hạng mục, nhiệm vụ và người được giao trước khi báo thành công. Sau khi ban lệnh được xác nhận, PM quay về danh sách Gói sửa chữa của đúng dự án. Gọn các dòng GPS/ghi chú/đánh giá rỗng trong hồ sơ. | 3d7e42a, ed7226e, d6e6c80 |
| N21–N24 | Gọn phần đối chứng và kích thước ban đầu, giữ số 0. Bỏ cảnh báo kỹ thuật khỏi modal xác nhận. Chỉ PM thấy nút tạo nhiệm vụ FIELD. Dọn ghi chú lặp ở khối bản nộp dùng chung. | 775ed8e, 038c077 |
| N25–N27 | Dọn mô tả kỹ thuật trong modal nghiệm thu, ẩn dòng vị trí/đội thi công rỗng trên card và chỉ hiện kết luận khi Case đã kết luận. | 08d37ae |
| N28–N30 | Đọc phạm vi Normal đã liên kết khi chuẩn bị Fast Track, đối chiếu đúng obligation và eligibility. Sửa lớp phủ modal khiếm khuyết lệch và ẩn thông tin nguồn tùy chọn khi thiếu dữ liệu. | 4230abe, 39d56cb, fddb991 |

Ca kiểm theo từng mục và ảnh đóng vận hành. [Bàn giao N01–N30](artifacts/roadguard-n01-n30-20261204/bao-cao-nghiem-thu.md) · [Ảnh Kênh Đông](artifacts/operational-closure-20261204/kenh-dong-detail.png).

## 3. N31–N41 · Ngoại tuyến, quản trị, nhật ký và AI

| Mục | Đã thực hiện | Commit |
|---|---|---|
| N31–N35 | Thu gọn cấp quyền bàn giao khi chưa đủ điều kiện. Căn lại bản đồ/bảng phân đoạn, nhóm KPI, bộ chọn nguồn phát hiện AI và bộ lọc nhật ký. | 47d49c5 |
| N36–N37 | Đọc lại từng lệnh phong tỏa đã biết ID từ Backend, giữ kết quả đã xác minh khi một lượt đọc khác lỗi. Đối chiếu phạm vi và version trước giải tỏa. Đồng bộ badge phong tỏa trên card, bảng và header dự án. Trạng thái đóng vận hành vẫn đọc từ lifecycle riêng. | f6cfde6, 7b99e67, 1922b41, dd60a3d |
| N38 | Sup chuẩn bị gói ngoại tuyến từ JSON đã ký của thiết bị nguồn và đối soát đúng tệp khi kết quả chưa rõ. PM tra cứu lô hoặc lệnh của chính tài khoản theo mã biên nhận. Giữ các guard thiết bị, quyền dự án và trạng thái bàn giao theo contract. | 1106bce, 1922b41, dd60a3d |
| N39 | Nhật ký ba cột, mở chi tiết ngay tại dòng, lọc theo dự án/thời gian/sự kiện, phân trang theo cursor và giữ bảng khi tải lại. Supervisor đọc 26 dòng và kiểm lọc 26 → 1 → 26. | 93f5424 |
| N40 | Chuông thông báo có dropdown, bộ đếm chưa đọc và polling chung với inbox theo phiên. Gom thông báo mới, tránh báo lặp, bổ sung đánh dấu tất cả đã đọc dùng read-batch và đối soát lô. | 8a00a38, 484e9f0 |
| N41 | Workspace thẩm định AI ba cột, dùng chung bộ lọc và điều hướng Trước/Sau. Giữ player và ngữ cảnh khi đổi phát hiện, hiển thị đúng ảnh AI khi chưa xác minh khung video, để quyết định cạnh bằng chứng. Bảo vệ bản nháp và giữ đối soát quyết định hiện hành. PM đã đọc 156 phát hiện, kiểm chuyển A/B/A, F5, bản nháp và tua. | 31c5fa6 |

Nguồn đối chiếu và bằng chứng theo mục. [N31–N38](artifacts/roadguard-n31-n38-20261204/BAO-CAO.md) · [N39–N41](artifacts/roadguard-n39-n41-20261204/BAO-CAO.md).

## 4. N42–N44 · UI/UX, trang chi tiết và hiệu năng

| Nhóm | Đã thực hiện | Bằng chứng hoặc commit |
|---|---|---|
| Định dạng và KPI | Dùng định dạng số vi-VN tối đa hai chữ số thập phân ở lớp hiển thị có áp dụng. Giữ precision nghiệp vụ và số 0. Dùng mã hồ sơ thật. KPI cải tổ bố cục, tách các mục nâng cao và hiển thị thiếu dữ liệu theo contract. Đã chạy 56 tổ hợp với 0, 1, 3, 7, 20, 50 và 100 phân đoạn, nhiều viewport và hai trạng thái sidebar. | 4605eaa, b83545b |
| Dashboard và dự án | Dashboard đếm kế hoạch trực tiếp. Card dự án gọn hơn, form tạo chỉ đọc danh mục PM khi mở. Chi tiết dự án hiện dữ liệu chính trước khi hoàn tất đọc nhân sự và bắt đầu đọc gói song song với hình học. | 4ac9752, 1d6d646, 4d1ede4 |
| Hình học tuyến | Thu gọn bộ điều khiển, định dạng kích thước, giữ lời giải thích cho nút khóa và cho tab xuống hàng. Đã kiểm PM chọn phân đoạn 1 và 7 và canvas giữ đúng kích thước qua tám tổ hợp. | 6856a7a |
| Khảo sát Drone | Dùng chung cache và lượt đọc danh sách, hủy lượt cũ khi đổi phạm vi. Kế hoạch và nhiệm vụ có workspace rộng theo URL. Giữ bộ lọc, tìm kiếm, focus, cuộn và cảnh báo bản nháp khi Back/Forward/F5. PM và Sup đã mở nhiệm vụ CHECKVIDEO thật và phát được Preview khoảng 191,566 giây. | ce2b560, 3d88025, f00e0df |
| Case và FIELD | Chi tiết chuyển sang workspace theo URL, giữ khóa bản nháp và nguồn đang xem. Cache giới hạn theo phiên/hồ sơ/tệp, ưu tiên ảnh được chọn. FIELD dùng bảng số đo toàn chiều ngang, đọc danh mục và minh chứng theo nhu cầu. PM đã kiểm Case hai nguồn và phiếu FIELD có số đo, ảnh trước/sau. | b3e581c, 1582127, 9e972e3 |
| Gói sửa chữa | Tách loading/lỗi/rỗng, đưa chi tiết lên workspace, giữ bộ lọc và draft guard. Đọc ngữ cảnh dự án và gói theo nhóm song song, tái sử dụng dữ liệu hạng mục khi mở chi tiết. PM/Sup đọc 5 gói thật. Sup mở cả Normal và Fast Track. Hạng mục đã nghiệm thu hiện đúng số đo 5 cm, lượt thi công, quyết định và ảnh trước/sau. Tám tổ hợp viewport/sidebar vừa chiều ngang. | cb773bb, b645395, 4c56855 |
| Điều phối nhanh và nghiệm thu | Giảm lần đọc trùng khi chuyển dự án, hủy request cũ và đọc nguồn độc lập song song. Nghiệm thu tách trạng thái tải/lỗi/rỗng, tải ảnh đại diện khi mở và giữ bộ lọc khi quay lại. Sup mở gói Fast Track chờ PM đánh giá, F5 giữ đúng gói, Back giữ bộ lọc, hai nút ghi bị khóa đúng quyền. | 4493ea5, 77c42e1 |
| Video AI | Giữ player khi đổi phát hiện, cho tải lại khi tua treo và dùng chung các lượt đọc dataset. Kiểm tra từ 54,012 đến 187,862 giây hoàn tất sau 2,587 giây, các lượt ở 2%, 50%, 98% và 99% đều có seeked. Browser nhận HTTP 206 trên video gốc. | b3e581c, b417de6 |
| Nhân sự | Gom liên hệ, cho bảng vừa viewport hẹp và bỏ lượt đọc đã cleanup trong StrictMode. Kiểm Supervisor có đủ 15 tài khoản. | dd48491, 8267c5e |

Các ma trận viewport có bằng chứng dùng 1920×1080, 1366×768, 1280×720 và 1024×768 ở zoom 100% cho các màn đã đo. Các route còn lại có mức kiểm kê hoặc kiểm tra riêng ghi trong [báo cáo N42–N44](artifacts/roadguard-n42-n44-20261204/REPORT.md).

## 5. Kết quả đo và kiểm tra

| Ca | Kết quả quan sát |
|---|---|
| Đợt bay Drone PM | GET kế hoạch/nhiệm vụ từ 24 xuống 12. F5 đến đủ 11 hồ sơ trung vị 4,861 giây. Quay lại trong cửa sổ cache trung vị 251 ms. |
| Gói sửa chữa PM | Đến bảng 5 gói từ 8,711 giây ở một mẫu trước xuống trung vị 6,068 giây ở ba mẫu sau. Cả hai giữ 23 GET, tách poll thông báo nền. |
| Điều phối nhanh PM | Đổi sang dự án có 5 hồ sơ từ 30 GET khởi chạy xuống 14–15. Thời gian từ 9,145 giây ở một mẫu xuống trung vị 7,222 giây ở ba mẫu. |
| Nhân sự Sup | Lượt chuyển từ Quản lý Drone giảm từ 12 xuống 9 GET. Dòng đầu hiện sau 1,290 giây, đủ 15 tài khoản sau 2,596 giây ở mẫu sau. |
| Case PM | Quay lại ảnh A sau A → B → A khoảng 170 ms, 0 GET cho lần quay lại. Lượt tải đầu ảnh Case và FIELD vẫn có mẫu chạm timeout 30 giây. |
| Thẩm định AI PM | F5 đến phát hiện đầu trung vị 5,279 giây. F5 tới video sẵn sàng trung vị 15,959 giây trong ba mẫu trước lượt tua bổ sung. |
| Kiểm tra HEAD 4c56855 | npm run build đạt cả tsc -b và Vite. node --test tests/*.test.mjs đạt 180/180. git diff --check 31c5fa6..HEAD đạt. Build còn cảnh báo chunk entry và MapLibre lớn hơn 500 kB. |

[Trace Gói sửa chữa PM](artifacts/roadguard-n42-n44-20261204/proposal-package-runtime.json) · [Trace Sup và video AI](artifacts/roadguard-n42-n44-20261204/sup-packages-ai-recheck.json) · [Nghiệm thu và thông báo Sup](artifacts/roadguard-n42-n44-20261204/sup-acceptance-notifications-recheck.json) · [Log 180 test](artifacts/roadguard-n42-n44-20261204/checkpoint-tests.log).

## 6. Ca còn mở và giới hạn bằng chứng

| Việc | Trạng thái |
|---|---|
| Mutation trên Backend thật | Nhiều ca đã có fixture cho journal, lỗi Backend, readback, stale version, POST mất phản hồi và gửi lặp. Các ca ghi thật như giao việc, nghiệm thu, thẩm định AI, chuẩn bị gói ngoại tuyến và phong tỏa cần hồ sơ được phép thao tác. |
| Dữ liệu đặc thù | Thiếu mẫu Case lẫn phản ánh đã/chưa xử lý, FIELD chờ bổ sung, Normal/Fast Track sẵn sàng giao, GPS khiếm khuyết đã được xác định và một số biến thể Sup đủ điều kiện. |
| KPI, timeline và pháp lý | Hai metric KPI còn thiếu dữ liệu đủ căn cứ. Timeline cấp dự án báo PARTIAL cho nguồn lịch sử Case/Candidate và sự kiện AI chưa kết thúc. Phong tỏa xác minh từng ID đã biết vì contract chưa có discovery theo dự án. |
| Warranty độc lập và điều phối ngoại tuyến | Nguồn Warranty độc lập cần xác nhận contract phân loại tài liệu. N38 cần tệp đã ký và biên nhận thật đúng actor để nghiệm thu. Chưa xác nhận contract cho Sup xử lý xung đột toàn dự án. |
| Media và bản đồ | Timeout ảnh vẫn xuất hiện ở một số lượt. Lỗi tua cuối video AI từng xảy ra, lượt gần nhất chưa tái hiện. Chưa xác định ảnh hưởng riêng của Backend, proxy và storage. Chưa có đủ bằng chứng trong báo cáo để chốt nguyên nhân tệp MP4 gốc theo SHA-256 đã nêu, ma trận Fly To đầy đủ hoặc thống kê chi tiết 16 hồ sơ lịch ban đầu. |
| Thông báo, responsive và hồi quy | Sup đã kiểm GET 200 với inbox rỗng và nút đọc tất cả bị khóa. Thông báo mới, đánh dấu đã đọc thật, đổi tài khoản, heap dài hạn, responsive của các route còn lại và hồi quy nghiệp vụ toàn web còn mở. |
| Mobile, Drive và bàn giao video | Repo Mobile hiện có trên máy, nhánh hoang tại 6f3af87 khớp origin/hoang đã lưu. Reflog còn ghi lượt fast-forward develop đến 8469422. Chưa có đủ bằng chứng để chốt khả năng chạy Mobile, lịch quét Drive, upload báo cáo, bộ video theo từng luồng hoặc thông tin bàn giao tài khoản server trong tổng hợp này. |

## 7. Final UI/UX Simplification & Performance

Mốc bắt đầu `4c56855`. Đã kiểm kê route, alias và trang chi tiết trong `src/App.tsx`. Kiểm tra nhanh 34 điểm vào gồm 17 PM và 17 Sup tại 1366×768. Các điểm đã lấy mẫu có nội dung khung chính và vừa chiều ngang cấp trang. Một số lượt kiểm DOM diễn ra khi dữ liệu còn tải.

| Màn hình | Thay đổi | Commit local |
|---|---|---|
| Gói sửa chữa PM/Sup | Thu gọn KPI, bảng và bộ lọc. Đưa khiếm khuyết, phạm vi và các thông tin chính lên trước. Chỉ đọc nguồn minh chứng và dữ liệu hỗ trợ khi mở phần tương ứng. | `6d36627` |
| Đợt bay Drone PM/Sup | Đưa video và kết quả lên đầu chi tiết, bỏ UUID kế hoạch khỏi nội dung chính. Form hành động mặc định đóng, giữ lý do đã nhập khi thu gọn rồi mở lại. Dùng chung query người điều khiển theo phiên và dự án. Chỉ đọc bản nộp bổ sung khi cần mở form. | `39fcff8` |
| FIELD PM/Sup | Ưu tiên nhiệm vụ, số đo và ảnh minh chứng. Thu gọn các form thẩm định, giao/hủy và cập nhật ảnh hưởng hình học. Dùng chung query đội thi công theo phiên và dự án. Giữ khả năng đối chiếu lệnh đang chờ và nhánh mở lại form thẩm định khi Backend trả xung đột. | `d4acb96` |
| Nghiệm thu Sup | Giữ danh sách và KPI khi tải lại ở nền. Báo lỗi tải lại riêng. Cập nhật bản ghi trong cache sau lượt đọc đối soát. Chạy song song các GET chi tiết độc lập. | `6553d9c` |
| Hộp thư tiếp nhận PM/Sup | Ẩn dòng liên hệ và mô tả trống, giữ trạng thái chưa xác minh nếu có số liên hệ. Hiển thị thời điểm phản ánh bổ sung theo giờ Việt Nam, Việt hóa nhãn khiếm khuyết và dùng tên hồ sơ tiếp nhận trong tổng số. | `14fe167` |

### Kết quả đo trên localhost

| Ca đo | Trước | Sau | Phạm vi mẫu |
|---|---:|---:|---|
| PM chọn khiếm khuyết Kênh Đông trong Gói sửa chữa | 5.056 ms, 12 GET | 3.280 ms, 3 GET | Đo từ lúc chọn đến khi hiện phạm vi, tách khỏi lượt đọc danh sách khiếm khuyết. |
| Bảng Gói sửa chữa PM tại 1366×768 | Bảng 1.240 px, khung 1.030 px | Bảng và khung cùng 1.038 px | Bảng Sup tại 1920×1080 rộng 1.596 px trong khung 1.597 px, có 5 gói thật. |
| PM mở chi tiết kế hoạch Drone | 1.220 ms, 5 GET | 1.084 ms, 3 GET | Cùng kế hoạch, từ lúc mở đến khi nội dung chính hiện. |
| FIELD PM mở nhiệm vụ Normal đã hoàn thành | 3 GET `/members` | 2 GET `/members` | Hai lượt quan sát. Chưa có cặp số đo thời gian hiện nội dung trong cùng điều kiện. |
| Sup mở chi tiết nghiệm thu gói `44d3bda4` | 12.498 ms, 13 GET | 10.110 ms, 26 GET | Hai mẫu đến khi hiện hạng mục. Lượt sau trùng tải nền danh sách, nên số GET của riêng chi tiết chưa xác định từ cặp mẫu này. |

### Nghiệm thu và phần còn mở

- PM mở Case `CAS-D071DF5A` có hai phản ánh, thấy ảnh gốc, GPS, chuyển nguồn và kết quả đã lưu. Mở khiếm khuyết qua liên kết trong Case thấy nội dung thẩm định, nguồn và GPS. Back trở về đúng Case và kết quả. Sup mở cùng Case từ danh sách, thấy cả hai phản ánh, GPS và khung MapLibre ở chế độ chỉ đọc. Back về danh sách, Forward mở lại đúng Case. [Chrome localhost](https://localhost:3000).
- Trên cùng Case của Sup, mô phỏng lỗi mạng cho riêng lượt đọc ảnh bằng công cụ trình duyệt. Giao diện hiện lỗi ảnh và nút Thử lại, hai phản ánh vẫn hiển thị. Khi nhấn Thử lại, giữ lượt GET ảnh 30.002 ms trước khi gửi tới Backend. Chi tiết và GPS vẫn hiển thị trong lúc chờ. Backend sau đó trả HTTP 200 và ảnh hiển thị lại. Đã gỡ can thiệp trên tab kiểm thử.
- PM mở rồi thu gọn form hành động Drone và xác nhận lý do vẫn còn khi mở lại. Lượt thao tác này không ghi nhận request ghi. Sup mở nhiệm vụ từ kế hoạch và F5 vẫn thấy video, lịch bay và hạn hoàn thành. Phiếu FIELD Normal đã hoàn thành hiển thị ảnh và số đo 5 cm.
- PM mở dự án Kênh Đông `PRJ-KD-2026-001` từ danh sách, rồi chọn Xem hồ sơ tuyến. Màn Hình học tuyến và phân đoạn render canvas MapLibre 703×522 px ở 1366×768, vừa chiều ngang cấp trang.
- `npm run build` chạy `tsc -b` và Vite thành công. `node --test tests/*.test.mjs` đạt 180/180. `git diff --check` đạt cả trước commit cuối và trên `4c56855..14fe167`. Vite cảnh báo một số chunk lớn hơn 500 kB. Script cũ `tools/check-repair-workflow.cjs` dừng vì VM thiếu `./formalRepairScope`.
- Còn thiếu bằng chứng cho ca đổi tài khoản trong cùng phiên trình duyệt và các tổ hợp hành động hợp lệ chưa có dữ liệu. Hồi quy ghi với Backend thật cần hồ sơ được phép thao tác. Phạm vi kiểm tra nhanh các route chưa đủ để chốt nghiệm thu nghiệp vụ toàn Web.

## 8. Đối chiếu Git

- 9 commit được gom trong f2e2a69, truy vết qua nhánh local codex/backup-roadguard-ui-performance-before-squash-e3f381e. Hash tree trước và sau squash trùng nhau.
- 59 commit sau `f2e2a69` gồm 50 commit đến `4c56855`, 5 commit Final UI/UX đến `14fe167` và 4 commit cache/Case đến `0a8638a`. Phép so sánh dùng remote-tracking ref lưu trên máy.
- Báo cáo tổng hợp này được tạo dưới dạng tài liệu local từ Git, báo cáo theo cụm và trace đã lưu. Kết quả build, test và runtime ở trên là bằng chứng của các lượt đã chạy tại những mốc được ghi.

## 9. Report 5 · Kiểm tra cache và lỗi phân loại Case

Phiên bản `0a8638a` sẵn sàng cho các ca nghiệm thu Report 5 trên `https://localhost:3000`. Mốc kiến trúc cache đã chấp nhận là `5a6774c`. Commit cuối chỉ sửa xử lý lỗi đọc phân loại Case và thêm test hồi quy. Các luồng ghi nghiệp vụ trong đợt này được kiểm bằng fixture.

### GET phân loại Case

- Trace Chrome ghi nhận lượt `GET /api/v1/cases/{caseId}` thứ hai do `readCaseClassifications` thực hiện. Kestrel trả `500` với `application/problem+json` lúc 03:56:38 ngày 05/12/2026, giờ Việt Nam. Case ID `d071df5a-f584-4970-bf38-9fa3fb4c4080`. Correlation ID dùng để đối chiếu log Backend `492d040d-ffa9-44c8-8120-519d76cd4095`. GET bản đồ tuyến công ty và lịch sử điều phối Case cũng trả `500` gần thời điểm đó.
- OpenAPI khai báo phản hồi `InternalCaseDto`. Source Backend `c7f5c72191075b90b11712d1c3649c79ba816dcb` cho thấy `CasesController.Read` gọi service rồi đến repository để kiểm quyền, đọc projection và điều phối. Controller trả ETag. Lần thử lại trên localhost trả `200` bằng cả PM và Sup. Cùng phiên Sup, gửi lại `If-None-Match` theo validator cũ hoặc bỏ header này đều trả `200`. Trace hết hạn lưu body lỗi. Cần log server theo correlation ID để xác định exception gốc, trạng thái `BLOCKED_BACKEND`.
- [triageService.ts](src/api/services/triageService.ts#L485) giữ kết quả đọc thành công khi một GET khiếm khuyết đi kèm thất bại. [CaseClassification.tsx](src/pages/(pm)/ai-review/CaseClassification.tsx#L37) giữ dữ liệu hợp lệ đã đọc khi có lỗi tạm thời, hiển thị một cảnh báo tiếng Việt ngắn và ghi chi tiết kỹ thuật vào console. Dữ liệu bị từ chối hoặc đã mất được loại khỏi phần hiển thị. [Test Case/ETag](tests/caseVersionEtag.test.mjs#L49).
- Fixture trên tab Sup chỉ ép lượt GET Case thứ hai trả `500`. Có một cảnh báo ngắn, ảnh minh chứng thực vẫn hiển thị, UI không lộ mã lỗi hoặc correlation ID. Sau khi gỡ fixture và tải lại, phân loại hiển thị bình thường.

### Kết quả kiểm toán cache

| Chức năng | Rủi ro | Vị trí và xử lý | Bằng chứng | Trạng thái |
|---|---|---|---|---|
| Cache nghiệp vụ | Dữ liệu quá hạn hoặc danh sách trùng sau refetch | Query client giữ cache 10 phút sau khi hết observer, có `staleTime` theo tài nguyên và dùng Structural Sharing. Danh sách lấy dữ liệu mới bằng refetch đầy đủ ở các luồng đã rà, sau đó tái sử dụng phần không đổi. | [QueryClient](src/api/queryClient.ts#L36), [test fresh/stale và danh sách](tests/webQueryCache.test.mjs#L20) | `PASS_FIXTURE` cho cấu hình GC và fresh/stale. `UNVERIFIED` cho chờ đủ 10 phút trên browser và dữ liệu Mobile mới. |
| Phân quyền và ảnh | Cache nhầm phiên, lộ hồ sơ mất quyền hoặc ảnh sai phiên bản | Cache theo phạm vi tài khoản và tài nguyên. Dọn dữ liệu khi GET bị từ chối hoặc mất tài nguyên. Cache ảnh giới hạn 24 mục và 48 MiB, ưu tiên loại ảnh cũ đang không được dùng. Key ảnh phân biệt file và version. | [QueryClient](src/api/queryClient.ts#L6), [test ảnh và logout](tests/webQueryCache.test.mjs#L104), [test Hộp thư](tests/caseInboxCache.test.mjs#L24) | `PASS_FIXTURE`. Logout có bằng chứng runtime riêng bên dưới. |
| Đồng bộ sau mutation | Request cũ ghi đè readback, danh sách khác chi tiết | Mốc `5a6774c` cập nhật invalidation theo tài khoản và dự án cho các màn liên quan, đồng thời hủy lượt đọc cũ ở các luồng đã sửa. | [Test đọc cũ và invalidation sau repair write](tests/webQueryCache.test.mjs#L157), [test Hộp thư](tests/caseInboxCache.test.mjs#L57) | `PASS_FIXTURE` cho các luồng có test. |
| Danh sách Gói sửa chữa | GET bổ sung chậm chặn bảng hoặc làm sai tổng số | Query dữ liệu chính chạy riêng với query kế hoạch và hồ sơ liên quan. | Ở `5a6774c`, 5 dòng thật xuất hiện sau 6,820 giây khi GET kế hoạch bị giữ 30 giây qua fixture trình duyệt. GET phụ đầu tiên hoàn thành lúc 37,664 giây. Mẫu trước sửa cần 68,189 giây để thấy bảng. Back khi cache còn fresh phát sinh 0 GET danh sách gói. [Query danh sách](src/pages/(pm)/repair-proposals/useRepairProposalsState.ts#L30). | `PASS_FIXTURE` cho độ trễ được mô phỏng. `PASS_RUNTIME` cho lượt Back đã đo. |
| Số điện thoại phản ánh | Ẩn số điện thoại hợp lệ | Hiển thị số liên hệ được Backend trả về kể cả khi cờ xác minh chưa bật. | [Test Hộp thư](tests/caseInboxCache.test.mjs#L16) | `PASS_FIXTURE`. Mẫu có số thật còn `UNVERIFIED`. |

### Test Cases cần nghiệm thu thật

| Nhóm | Thao tác và kết quả cần xác nhận trên localhost | Trạng thái |
|---|---|---|
| Logout PM | Thoát trên tab cách ly, Back về route khảo sát cũ. Logout trả `204`, Web chuyển về trang đăng nhập, nội dung khảo sát cũ biến mất và GET phiên trả `401`. | `PASS_RUNTIME` |
| Phạm vi PM/Sup | Mở route riêng của PM và Sup. Hai phiên thật còn hợp lệ trên hai ngữ cảnh độc lập. Kiểm tra chuyển PM → Sup rồi mở lại route PM trong cùng ngữ cảnh và sau F5. | `PASS_RUNTIME` cho hai phiên riêng. `UNVERIFIED` cho đổi tài khoản cùng ngữ cảnh. |
| Project và đóng vận hành | Đối chiếu GET lifecycle của dự án đã đóng trên card, bảng, header, timeline và sau F5. Với hồ sơ được phép ghi, kiểm lần đóng đầu, stale version và replay. | `UNVERIFIED` trên phiên bản Report 5. |
| Survey, Drone và AI | Mở kế hoạch, nhiệm vụ, dataset và màn AI bằng PM/Sup. Kiểm tra cập nhật giữa danh sách và chi tiết sau thay đổi lịch, thiết bị, nộp Mobile hoặc thẩm định đã được phép ghi. | `PASS_FIXTURE` cho đồng bộ query Survey/Drone. `UNVERIFIED` cho các thay đổi thật. |
| Case và Defect | Mở Case nhiều phản ánh, chuyển ảnh A–B–A, Back/Forward/F5. Xác nhận đúng số điện thoại có quyền đọc, ảnh đúng bản nộp và quyền vừa bị thu hồi loại bỏ dữ liệu cũ. | `PASS_RUNTIME` cho Case thật trả `200` bằng PM/Sup. `PASS_FIXTURE` cho lỗi `500`, key ảnh và số liên hệ. Các biến thể runtime còn lại `UNVERIFIED`. |
| Exception của GET phân loại | Đối chiếu log server theo thời điểm và correlation ID. Nếu tái diễn, giữ body lỗi và đối chiếu với request Case và các GET lỗi cùng lúc. | `BLOCKED_BACKEND` |
| FIELD | Sau giao việc, yêu cầu bổ sung hoặc thẩm định được phép, đối chiếu hồ sơ và danh sách. Kiểm tra hạng mục hoàn thành không hiện thao tác giao lại. | `PASS_FIXTURE` cho refresh FIELD. `UNVERIFIED` cho thao tác thật. |
| Normal và Fast Track | Kiểm tra PM/Sup chỉ thấy thao tác đúng quyền. Với lần ghi được phép, đối chiếu danh sách, filter, tổng số và chi tiết sau readback. | `PASS_FIXTURE` cho refresh liên quan. `UNVERIFIED` cho thao tác thật. |
| Giao việc và yêu cầu bổ sung | Sau ghi được phép, kiểm nhiệm vụ, người được giao và trạng thái ở các màn liên quan. Với mất phản hồi hoặc F5, xác nhận journal và đối soát dùng lại lệnh cũ. | `PASS_FIXTURE` cho journal giao việc và đồng bộ sau ghi. `UNVERIFIED` cho thao tác thật. |
| Nghiệm thu | Kiểm Sup đọc hạng mục và minh chứng đúng bản nộp. Sau quyết định được phép, đối chiếu trạng thái giữa danh sách và chi tiết rồi F5. | `UNVERIFIED` cho thao tác thật. |
| Phong tỏa và ngoại tuyến | Đọc trạng thái hồ sơ đúng dự án và đúng tài khoản. Kiểm tra replay và đối soát trên hồ sơ đủ điều kiện và được phép thao tác. | `PASS_FIXTURE` cho chuẩn bị gói ngoại tuyến. `UNVERIFIED` cho thao tác thật. |
| Thông báo | Phát sinh thông báo từ luồng được phép, kiểm tra Web nhận mới, đúng tổng chưa đọc và giữ trạng thái sau chuyển màn/F5. | `PASS_FIXTURE` cho nhận thông báo. `UNVERIFIED` cho luồng thật. |
| Dữ liệu mới, sửa, xóa và GC | Quan sát thay đổi hợp lệ từ Mobile/Backend sau refetch. Kiểm tra Back/Forward/F5, phiên bị thu hồi quyền, ảnh A–B–A và việc tải lại khi vượt 10 phút sau khi hết observer. | `PASS_FIXTURE` cho thay thế phần tử danh sách, cache ảnh và dữ liệu bị từ chối. `UNVERIFIED` cho các biến thể runtime này. |

Kiểm tra cuối trên `0a8638a` gồm `node --test tests/*.test.mjs` đạt 202/202, `npm run build` gồm `tsc -b` và Vite, cùng `git diff --check` trên working tree và `5a6774c..HEAD`. Vite còn cảnh báo chunk vượt 500 kB. Báo cáo lưu local và working tree tracked sạch.
