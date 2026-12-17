# Quy trình RoadGuard · Từ HTML mẫu đến giao diện triển khai

**Gửi file này cho team hoặc chat Codex mới.** Cách làm bắt đầu từ Mobile Crew 390 px, sau đó dùng khung đã duyệt để triển khai các cụm còn lại và chuyển sang Web. Trong repo Web, đọc kèm [AGENTS.md](../../AGENTS.md), [skill RoadGuard Web](../../skills/roadguard-web/SKILL.md), [DESIGN.md](../../skills/roadguard-web/DESIGN.md), [rule layout](../../.agents/rules/web-layout.md) và [phiếu thiết kế màn hình](WEB-MOBILE-LAYOUT-GUIDE.md).

## Quy trình đã áp dụng trên Mobile

1. **Bắt đầu với Crew Home và Công việc.** Ưu tiên việc hôm nay, lịch tuần theo hạn, tiến độ, danh sách và mã nhiệm vụ. Chốt đầu trang gọn và thanh dưới có bốn mục theo thiết kế đã duyệt. Kính mờ dùng ở thanh dưới của mẫu Crew.
2. **Đi trọn một luồng mẫu.** Từ Trang chủ hoặc Công việc vào nhiệm vụ, xem lỗi, thử nhận việc và mở màn bằng chứng. Làm rõ thời gian giao, hạn cần hoàn thành, đường quay lại và cách nhìn được ảnh hoặc vị trí trước khi bấm nút.
3. **Duyệt các màn con qua thao tác thật trên HTML.** Thử sheet ngắn, xem ảnh, bản đồ nhỏ, chụp mẫu, tiến độ sửa, Fast Track, Đồng bộ và Hồ sơ. Góp ý trực tiếp vào chỗ bấm, khoảng cách, chữ, dropdown, thông báo và cách quay về. Chạy Chrome ở `390 × 844` cho mốc duyệt Mobile. Dùng Playwright theo hành trình người dùng và DevTools để đọc kích thước, font, vùng bấm và console.
4. **Rút chuẩn dùng chung rồi mở rộng.** Tách khung, token, nút, thẻ, trạng thái và overlay thành phần tái sử dụng. Vòng R4 chia theo Crew, Reporter và Drone Operator. Hai nhóm sau dùng cùng ngôn ngữ thiết kế, với màn và tác vụ theo vai trò của mình. Codex chính đối chiếu ảnh HTML với từng màn ứng dụng. Kết quả duyệt HTML và kết quả duyệt app được ghi riêng.

Nguồn lịch sử ở repo Mobile gồm `docs/design/crew-390/reference/README.md`, mẫu Crew duyệt tại `1b35a5a`, và `docs/design/shared-390/LAYOUT-GUIDE.md`. Bộ bàn giao `BAN-GIAO-UI-MOBILE-R4-20261215` lưu ba HTML gốc trong `01-MAU-GOC/`, bộ ảnh ở `02-DOI-CHIEU.html`, danh mục màn ở `03-BAN-DO-MAN-HINH.md` và cách giao ba nhóm ở `05-QUY-TRINH-SUB-AGENT.md`. Đối chiếu token Web với HTML B trước khi tái sử dụng. Đối chiếu hướng bố trí và thao tác với Mobile, xác minh quyền và dữ liệu bằng hợp đồng Web.

## Từ yêu cầu đến Task 1

| Bước | Việc cần chốt |
| --- | --- |
| Constitution | Đọc AGENTS, skill, rule và DESIGN. Chốt vai trò, màu và font, nền tảng kiểm, phạm vi, nhánh/HEAD, file đang sửa và chủ file dùng chung. |
| Specify | Lập bản đồ điều hướng theo vai trò. Mỗi mục có điểm vào, màn chính, màn con, popup, hành động, quyền và đường về. |
| Clarify | Xác nhận các điểm đổi thứ tự thao tác, quyền, dữ liệu, hoặc mục điều hướng còn tranh luận. Giữ phần độc lập tiếp tục khi còn điểm chờ. |
| Plan | Chọn một cụm đại diện, nguồn HTML/mẫu nhìn, cách chạy trong Chrome và điều kiện duyệt. |
| Tasks | Đặt **Task 1 là HTML tương tác của một cụm**. Các việc nhân rộng, chuyển sang framework, nối API và kiểm tích hợp là các task sau. |
| Analyze | Rà bản đồ màn, trùng việc, phụ thuộc file chung, hợp đồng dữ liệu, khối khó co và trạng thái lỗi. |
| Implement | Thực hiện Task 1 trước. Gửi HTML chạy được để trải nghiệm. Dùng phản hồi sửa mẫu rồi chốt phiên bản duyệt trước khi nhân rộng. |

```mermaid
flowchart TD
    A["Bản đồ điều hướng theo vai trò"] --> B["HTML: tab bar, header và khung chung"]
    B --> C["HTML: màn chính của một cụm"]
    C --> D["HTML: màn con và popup theo hành trình"]
    D --> E["Mở Chrome, bấm thử và góp ý"]
    E --> F{"Chủ dự án duyệt HTML?"}
    F -->|Cần chỉnh| C
    F -->|Đã duyệt| G["Chốt mẫu, token và component dùng chung"]
    G --> H["Chia cụm độc lập để nhân rộng"]
    H --> I["Duyệt preview từng cụm và chuyển sang app"]
    I --> J["Nối API, kiểm tích hợp và bàn giao"]
```

## Thứ tự dựng HTML

| Lớp | Cách dựng | Dấu hiệu đã xong |
| --- | --- | --- |
| 1. Khung điều hướng | Dựng tab bar hoặc sidebar, header, vùng nội dung, vùng cuộn, trạng thái mục đang chọn, nút Back và điểm vào từ header. Giữ tên mục theo vai trò đã xác nhận. | Bấm từng mục trong phạm vi mẫu, thấy trạng thái active và tiêu đề đúng. Mục để làm sau có ghi phạm vi trong ghi chú preview. Tab bar/header không che vùng bấm hay dòng cuối. |
| 2. Màn chính | Với mục đại diện, dựng thứ tự **nhận diện trang → ưu tiên/trạng thái → công cụ → nội dung → hành động**. Công việc dùng mã, trạng thái, thời gian giao và hạn khi có. Hồ sơ duyệt dùng mã, danh sách/bản đồ nếu cần và phần bằng chứng. | Từ màn chính biết việc nào cần làm trước, mở được đúng đối tượng, thao tác chính dễ thấy và không bị lặp ở nhiều nơi. |
| 3. Màn con | Đi từng bước từ màn chính đến màn chi tiết, biểu mẫu dài, camera hoặc bản đồ làm việc. Giữ cùng header, kiểu chữ và cấu trúc điều hướng. Đặt thông tin nhận diện cạnh nội dung quyết định. | Mở đúng ID, hoàn thành được hành trình, giữ dữ liệu nhập và bộ lọc/vị trí cuộn khi quay về nếu phù hợp. |
| 4. Popup, sheet, drawer | Dùng cho lọc, xác nhận, xem nhanh hoặc một quyết định ngắn. Tiêu đề cho biết việc đang làm, nội dung đủ để quyết định và hành động chính rõ. Xem nhiều ảnh, form dài hoặc nhiều bước dùng màn riêng khi cần không gian. | Có đường đóng rõ, focus trở về nút mở, Escape/Back hoạt động đúng, form không bị lớp nổi che. Một quyết định dùng một lớp nổi. |
| 5. Trạng thái và dữ liệu mẫu | Dựng trạng thái thông thường cùng các ca rỗng, đang tải, lỗi, thiếu quyền, chữ dài hoặc mất mạng liên quan. Dùng fixture có nhãn trong preview. | Người thử phân biệt được đang gửi, đã lưu cục bộ, chờ BE và thành công theo nghiệp vụ thực. Không có trạng thái tự chuyển chỉ để trông như API chạy. |

**Chia layout theo việc cần nhìn cùng lúc.** Mobile ưu tiên một cột, vùng chạm đủ lớn và một luồng cuộn chính. Web có thể đặt danh sách cạnh bản đồ hoặc ảnh trước/sau cạnh nhau; ở cửa sổ hẹp ưu tiên đọc theo thứ tự và giữ đường mở mọi nội dung cần duyệt. Xếp thông tin liên quan vào cùng nhóm. Rút câu lặp trước khi cắt chữ. Giữ mã, lý do khóa, cảnh báo và nhãn hành động dễ đọc.

### Chọn cụm đại diện

- **Mobile đã làm** · Crew Home → Công việc → chi tiết nhiệm vụ → sheet nhận hoặc xem ảnh bằng chứng. Sau khi chốt mẫu chung, mới mở rộng các cụm Đồng bộ, Hồ sơ và hành trình khác theo phạm vi.
- **Web có thể áp dụng** · Sidebar/Header → danh sách công việc được giao → chi tiết một bản ghi → viewer ảnh hoặc xác nhận. Chọn route cụ thể từ Web và quyền PM/Supervisor trước khi dựng. Bản đồ thêm khi cần đối soát vị trí. Ví dụ bố cục này không tự tạo tab, API hoặc quyền mới.

## Kiểm Task 1 và chốt mẫu

- Gửi link hoặc đường dẫn HTML, lệnh mở nếu cần chạy qua local HTTP, dữ liệu mẫu, thao tác thử và ảnh đối chiếu. Nội dung mẫu tự giải thích được cách mở, điều hướng và thử lại. Nếu có asset cục bộ, mở từ đúng vị trí sẽ bàn giao và kiểm asset thực tế.
- Thử như người dùng từ khung chung đến màn chính, màn con, popup và đường quay lại. Thử hai bản ghi trùng tên, chữ tiếng Việt dài, cuộn tới cuối, đổi theme, đóng xem ảnh và trường thiếu dữ liệu. Với bản đồ, thử cả phương án xem danh sách khi bản đồ không tải.
- Kiểm Chrome **390 × 844** cho preview Mobile. Với Web, kiểm **1440 × 900**, **1024 × 768** và **390 × 844** theo rule Web. Dùng Playwright cho thao tác và ảnh, Chrome DevTools cho kích thước, responsive, focus, console và network.
- **Chủ dự án duyệt HTML trước khi nhân rộng.** Ghi rõ bản HTML, phiên bản, ảnh mốc, phạm vi được duyệt và nhận xét đã xử lý. Trong lúc chờ, các nhóm có thể khảo sát, lập danh sách màn, chụp hiện trạng và chuẩn bị fixture riêng.
- Sau duyệt, trích khung chung và component. Nhân rộng từng cụm tab/header theo cùng thứ tự **màn chính → màn con → popup → kiểm cả luồng**. Cụm có luồng mới hoặc khác mẫu cần preview của cụm trước khi gắn API. Nếu đổi khung đã duyệt, người phụ trách khung cập nhật mẫu và thông báo các nhóm bị ảnh hưởng.

## Chia sub-agent theo cụm chức năng

Dùng Superpowers `dispatching-parallel-agents` cho các cụm độc lập. Codex chính giữ điều phối và review. Giao một tác vụ khép kín cho mỗi agent, có danh sách file cụ thể và quyền đọc phần liên quan. Giao một người ghi mỗi file tại một thời điểm.

| Người | Mobile R4 từng áp dụng | Cách áp dụng cho Web |
| --- | --- | --- |
| Codex chính | Chuẩn Crew, token, header, tab bar, layout, component dùng chung, phiên preview/Expo và QA tổng. | Giữ sidebar/header, shell, token, component chung, lớp overlay, điều hướng và kiểm tích hợp. Chốt cụm demo đầu với người phụ trách. |
| Agent 1 | Crew Home, Công việc, nhận, đo/sửa, ảnh, đồng bộ và hồ sơ. | Cụm đại diện đã chọn, ví dụ PM danh sách công việc → chi tiết → bằng chứng. Giữ các file của cụm từ trang chính đến popup. |
| Agent 2 | Reporter tạo phản ánh, theo dõi, bổ sung, nháp và hồ sơ. | Cụm Web độc lập, ví dụ hàng đợi/duyệt của Supervisor nếu quyền và route đã có. |
| Agent 3 | Drone chuyến/chặng, bản đồ, video, tải lên và bổ sung. | Cụm Web độc lập khác theo bản đồ điều hướng thực tế. Chỉ mở agent khi có phần việc đủ tách biệt. |

- **Trước duyệt mẫu:** Agent chính và Agent 1 dựng cụm chuẩn. Các agent khác có thể đọc, đi luồng, lập danh mục, chụp ảnh hiện trạng và chuẩn bị ca test riêng.
- **Sau duyệt mẫu:** Codex chính giao phiên bản mẫu và danh sách file được ghi. Nhóm xử lý phần của mình song song. Nếu cần sửa Header, token, route chung hoặc component dùng chung, gửi file, lý do, ảnh và tác động cho chủ file. Dùng thư mục ảnh/log riêng; Codex chính điều phối cổng server.
- **Khi gián đoạn:** Soát Git diff và file mới, đọc log ca đã chạy, xác nhận agent cũ đã ngừng ghi rồi mới chuyển tiếp phần dở. Nếu môi trường thiếu slot, xếp hàng theo cùng ranh giới file.
- **Khi tích hợp:** Codex chính review lượt một theo ảnh mẫu và hành trình. Lượt hai kiểm vai trò, hợp đồng, trạng thái, cập nhật lỗi và hồi quy. Chạy lại các luồng qua nhiều cụm sau khi ghép. Tách kết quả HTML, app chạy Chrome và API/BE thật. Chuyển sang framework và nối API theo task được giao. Việc merge/push theo phạm vi được chủ dự án giao cho đợt đó.

### Prompt giao sub-agent

> Bạn phụ trách **[vai trò / cụm]**, theo mẫu HTML **[đường dẫn và phiên bản đã duyệt]**. Đọc AGENTS, DESIGN, rule layout và hợp đồng liên quan. Đầu vào gồm **[route / tab / điểm vào từ header]**. Dựng theo thứ tự **[màn chính → màn con → popup]**. Chỉ ghi **[danh sách file]**. Chủ file dùng chung là **[người phụ trách]**. Khi cần đổi file chung hoặc thiếu trường API, gửi bằng chứng và phần bị ảnh hưởng, rồi tiếp tục phần độc lập. Trả **[màn đã chạy, ảnh trước/sau hoặc ảnh HTML/app, lệnh kiểm, kết quả, điều chưa kiểm]**. Ghi rõ trạng thái preview, tích hợp hoặc BE thật.

### Prompt mở chat mới

> Đọc file quy trình này, AGENTS và bộ DESIGN của repo. Dùng Superpowers theo thứ tự Constitution → Specify → Clarify → Plan → Tasks → Analyze → Implement. Task 1 chỉ dựng HTML tương tác cho một cụm đại diện. Bố trí tab bar/sidebar và header trước, rồi làm màn chính, màn con và popup. Mở Chrome, cho tôi link và các thao tác để duyệt. Sau khi tôi chốt HTML, giữ bộ khung dùng chung và giao các cụm độc lập cho từng sub-agent, một người ghi mỗi file. Nhân rộng theo tab/header, kiểm từng hành trình. Chuyển sang app và nối API theo phạm vi đã duyệt. Bàn giao ảnh đối chiếu, kết quả kiểm và danh sách API còn thiếu.

**PM và Giám sát · ưu tiên giao diện** — [HTML B đã duyệt và quy trình đối chiếu](../design/pm-rebuild/README.md) quyết định bố cục, màu, chữ, khoảng cách và tương tác khi có khác biệt với V2, Stitch hoặc Mobile. Với màn riêng của Giám sát, dựng HTML cùng khung B và đúng quyền trước. Chỉ chuyển từng màn sang React sau khi kiểm ảnh sáng/tối, phạm vi dự án và responsive. Dữ liệu mẫu chỉ dùng trong HTML và kiểm thử.
