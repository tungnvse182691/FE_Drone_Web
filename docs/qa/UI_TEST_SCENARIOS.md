+# UI_TEST_SCENARIOS — FE11 QA

Chuẩn duy nhất 1280×720, Light-only Cam–Đen. Hai slot TEST-TAY không được tự động tiêu thụ.

## Dữ liệu giữ riêng

| Mã | Dự án | Mục đích |
|---|---|---|
| TEST-TAY 01 | 4a1ff465-5152-441a-a0b9-83d51a821059 | Dự án trống, tự nhập hình học |
| TEST-TAY 02 | 83daed5f-bb38-4c2e-818a-9c97d38d6dbf | Dự án trống, tự nhập hình học |
| TEST-TAY 01 R2 | 4e6a338c-b69b-4831-84fb-cedf304e961b | Bản trình SUBMITTED |
| TEST-TAY 02 R2 | eb373b50-9a77-4b40-9d93-c9652fe3a244 | Bản trình SUBMITTED |
| TEST-TAY 01 R3 | 653ac651-9c3b-43b7-994c-70eb7b551c82 | Đã duyệt, chưa phân đoạn |
| TEST-TAY 02 R3 | e6807168-148b-4fe4-a387-991d4461f684 | Đã duyệt, chưa phân đoạn |
| TEST-TAY 01 R4 | f9214ba3-9a6a-406c-8a50-de84d8113597 | R4 đa bề rộng, chưa giao bay |
| TEST-TAY 02 R4 | 28d73c5c-d3fb-43cf-bfb5-6c8461925095 | R4 đa bề rộng, chưa giao bay |
| S1 TEST-TAY 01 | ad9c5420-26f7-4e61-9eca-23701be56eec | Chờ điều phối, đủ điều kiện |
| S1 TEST-TAY 02 | 72d184eb-2f5e-41ea-a8b9-83d51a821059 | Chờ điều phối, ngoài tuyến |

UUID chỉ là dữ liệu kiểm thử. FE ưu tiên mã do BE cấp khi có routeCode, missionCode, legCode.

## Kịch bản SUP

| Mã | Màn hình | Bước | Kết quả |
|---|---|---|---|
| SUP-S1-01 | Điều phối | Mở TEST-TAY 01, chọn hàng, mở tuyến | Hai mép no-fill, lý do đủ điều kiện, không tự route |
| SUP-S1-02 | Điều phối | Mở TEST-TAY 02, kiểm tra ngoài tuyến | Không cho thao tác sai, giữ lý do BE |
| SUP-GEO-01 | Bản đồ tuyến | Mở R2 01, xác nhận | SUBMITTED → CONFIRMED, cập nhật sau F5 |
| SUP-GEO-02 | Bản đồ tuyến | Mở R2 02, trả lại lý do dài | Lý do không cắt, ETag đổi |
| SUP-MAP-01 | Bản đồ tuyến | Đổi hai tab, mở bộ lọc | Đúng tab, W39 chỉ gọi khi chọn tuyến |
| SUP-MAP-02 | Bản đồ tuyến | Thu panel/sidebar, mở rộng map, Esc | resize sạch, có tooltip Thu gọn (Esc) |
| SUP-PERM-01 | Màn PM | Thử thao tác SUP | 403 rõ ràng hoặc nút bị ẩn |

## Kịch bản PM

| Mã | Màn hình | Bước | Kết quả |
|---|---|---|---|
| PM-GEO-01 | Hình học | Mở R3 01, lập 0–3000, 3000–6000, 6000–9000 | Bề rộng 3→4→10 mượt, giữ nguyên lý trình |
| PM-FLIGHT-01 | Tạo chuyến | Mở R4 01, chọn 5 thẻ vị trí | Thẻ cam, bản đồ đầu màn, không UUID thô |
| PM-FLIGHT-02 | Tạo chuyến | Giao hai lần hoặc mất mạng | Giữ Idempotency-Key/legId, không tạo trùng |
| PM-FLIGHT-03 | Tạo chuyến | Đổi tuyến lúc đang gửi | Giữ nháp, xác nhận hoặc khóa chuyển |
| PM-FLIGHT-04 | Danh sách chuyến | Lọc mã, mở chi tiết | Hiện missionCode, routeCode, legCode |
| PM-VERIFY-01 | Verification inbox | Mở hai mục auto đã route | Đúng project/route sau F5 |
| PM-PERM-01 | Điều phối SUP | Mở S1/W08 | 403 hoặc ẩn thao tác |

## Chéo vai trò và biên

- SUP xác nhận R2 rồi PM mở R3. PM lập R4 rồi SUP kiểm tra centerline, sections và hai mép theo mét.
- PM giao W32, Operator nhận, PM mở M16. Snapshot và mã hiển thị phải nhất quán.
- Gọi lại bằng ETag cũ phải trả 412/409 và giữ nháp.
- Thử thiếu dueAt, quá 200 clip, người ngoài dự án, không có kết quả, hàng chờ rỗng và cursor hết hạn.
- Scroll MapLibre chỉ zoom bản đồ. Kiểm tra mở rộng/Esc, sidebar/panel resize và lightbox.
- Lý do dài có dấu không bị cắt. Dữ liệu cũ thiếu mã không được cắt UUID.

