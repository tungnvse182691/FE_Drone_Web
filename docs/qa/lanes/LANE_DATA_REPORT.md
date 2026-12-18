# LANE DATA REPORT

## Scope

- Lane DATA, inventory followed by live execution from the integration workspace.
- Source: D:/RoadGuard-Bo-Test/Bản chính.
- Contracts: D:/Project FE/FE_Drone_Web_ui_v2/docs/fe-handoff, especially 02_API_SPEC_SUPERVISOR_PM.md, 2026-12-16-route-setup-R4-B6.md, and 2026-12-17-b61-B6.1.md.
- Artifacts are this report and temporary executable $env:TEMP/rg6data.cjs. No FE source was changed. The following live checks used public application APIs only.

## Inventory, CURRENT_VERIFIED

| Source | Finding |
|---|---|
| Bien-ban-ban-giao-RoadGuard-DEMO.pdf | One-page handover template, 84,092 bytes. Contract number, dates, parties, site, warranty end, comments, and signatures are blank. It covers Kênh Đông and Đường số 2 and instructs checking MP4 GPS tracks against GeoJSON. |
| 03-Duong-so-2/GeoJSON-tham-chieu/Duong_so_2_11234.centerline.geojson | 14,587 bytes, SHA-256 92834bab…1e955a. LineString with 187 vertices, roadWidthMeters 3, owner-approved demo reference, approximate reference length 551.3 m, no surveyed-accuracy claim. Offline UTM calculation is approximately 548.918 m. |
| 03-Duong-so-2/02-Luot-bay-11234/11234-1080p-GPS.mp4 | 175,627,100 bytes, SHA-256 550e5cc0…7c1327. FFprobe observed H.264 1920x1080, 30 fps, 147.967 s, mov_text subtitle stream. Initial subtitle cues contain DJI GPS. |
| Whole source tree | 188 files observed, including 96 MP4, 47 GeoJSON, 1 PDF, 2 CSV, 1 MD, 40 JPG, and 1 RAR. This lane uses only the PDF, 11234 reference GeoJSON, and full 11234 GPS MP4. |

The script selects the full MP4 and never uploads 100 m clips, the RAR, or other routes.



## Kiểm chứng API thật ngày 18/12/2026

| Đối tượng | Mã hoặc ID | Kết quả đọc lại |
|---|---|---|
| [QA-THUC-TE] Đường số 2 · 11234 | QA-DS2-11234-95CC5E8A · 974900e3-925c-4bde-89ed-e724666345e5 | SUP và PM thấy dự án |
| PDF bàn giao | 2639526e-f09a-4c66-8fa5-2ee792475ed9 | VERIFIED và liên kết thành công. Biểu mẫu trống, ngày QA lấy từ metadata GeoJSON |
| Nháp hình học | 635986bf-9a36-4f2b-ac3a-38647ee9292c | 187 đỉnh UTM 48N |
| Đường và phiên bản | 198bc342-8dbc-4f25-819d-59bbd2e58a94 · 087deca2-0fb2-49f0-9b72-b0e8f452336a | SUP đã duyệt |
| Bộ phân đoạn | 0e919fdb-1868-4432-af19-64061e7ccbcc | PUBLISHED, một đoạn 0–548,918 m. Không chia 100 m |
| Tuyến W39 | 4eb71543-17af-4c1f-8941-9fccfadd1b02 | Một khoảng rộng 3 m, chưa thể xác minh chuyển tiếp đa bề rộng |
| Chuyến W32/W33 | Y63KM · 3a8dd525-3172-4631-91fb-cc859893c1ed | Operator nguyenvanop1 nhận trên thiết bị QA EST-01 |
| Chặng | 0b46265b-25a0-5fee-8c5d-66bd89788b18 | CENTER, toàn tuyến |
| MP4 và clip M18 | 463cb0da-3fc4-443b-84b5-8c4bd130c810 · d7018de7-9b7c-4a26-a5d6-61e996479615 | Nộp lúc 17:25 ngày 18/12/2026, PASSED, GPS PASSED, MEDIA_VALIDATED |
| W13 | CKVG4 · 809ebc60-97b1-4d54-bfcd-72c6b861c682 | VERIFIED. Ứng viên 5f97c9b6-433e-5f5e-a9c3-fbcfd2e49f41 ở giây 100. Quan sát nứt dọc, mức LOW chỉ phục vụ QA |

## Giới hạn

- Tạo upload lần đầu trả 422 vì tên tệp kèm thư mục. Đã sửa và nộp đúng một clip. Preview READY và yêu cầu Range bytes=0-1023 trả 206, video/mp4, tổng 85586392 byte. W12 có 20 ứng viên trước W13.
- W25 trả 422 plan_invalid khi trình gói chỉ có CKVG4. GET operations/defects trả đúng tuyến, đoạn e197121e-de0d-4847-ad97-f221c4408325 nhưng coordinates=null. BE yêu cầu điểm hợp lệ trong ReadNormalPlanAnchorsAsync. Nguồn AI trả location.status UNKNOWN. KeepNew truyền null vào CreateFromAi tại 54bf8afa. Xem [hồ sơ W13 → W25](../BE_W13_W25_CKVG4.md). Không tạo tọa độ thay thế. Chưa có gói, bằng chứng Crew, phản ánh người dân hoặc xác nhận dải.
- Trước và sau nạp, cả hai vai trò thấy 8 dự án [TEST-TAY] với SHA-256 danh sách đã sắp xếp b2d155bd48945eb70e8a95a445dac4078d7e0512ac746125627a3d49390c7d9e. Không gửi lệnh ghi vào các dự án này. Đối chiếu không bao phủ mọi bản ghi con.
