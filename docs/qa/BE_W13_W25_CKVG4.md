# W13 → W25 · Lỗi AI đã xác minh thiếu điểm hình học

**P1 · Đang mở cho BE**. PM không thể trình gói sửa thường cho CKVG4. FE 4662db1 chặn lựa chọn thiếu tọa độ. Chưa nghiệm thu luồng sửa chữa từ W25 đến W31.

## Tái hiện trên dữ liệu thật ngày 18/12/2026

- Dự án [QA-THUC-TE] Đường số 2 · 11234, mã QA-DS2-11234-95CC5E8A, ID `974900e3-925c-4bde-89ed-e724666345e5`. Tuyến `4eb71543-17af-4c1f-8941-9fccfadd1b02`, một đoạn 0–548,918 m.
- Chuyến Y63KM, giây 100, ứng viên `5f97c9b6-433e-5f5e-a9c3-fbcfd2e49f41`. Sau W13, lỗi CKVG4 thuộc loại LONGITUDINAL_CRACK.
- Với phiên PM của dự án, dùng đường dẫn gốc `/api/v1/projects/{projectId}`. GET `/operations/defects?routeId={routeId}&status=VERIFIED&limit=25` trả lỗi đúng tuyến, có phiên bản đoạn đường `087deca2-0fb2-49f0-9b72-b0e8f452336a`, nhưng `coordinates: null`.
- GET `/defects/809ebc60-97b1-4d54-bfcd-72c6b861c682/sources` trả 200, một nguồn AI_DETECTION có detectionId khớp ứng viên, location.status UNKNOWN và srid null. Liên kết đoạn đường chưa xác định được vị trí cụ thể trên mặt đường.
- Gọi trực tiếp POST `/repair-packages/submissions` với X-CSRF-TOKEN và Idempotency-Key mới. Yêu cầu này có thể tạo gói sau khi sửa BE. Chỉ chạy lại trên dự án QA có kiểm soát.

```json
{
  "routeId": "4eb71543-17af-4c1f-8941-9fccfadd1b02",
  "items": [{
    "defectId": "809ebc60-97b1-4d54-bfcd-72c6b861c682",
    "method": "[QA-THUC-TE] Inspect and seal longitudinal crack after site verification.",
    "feasible": true,
    "checkIds": ["PROOF"]
  }],
  "fastTrackResultIds": []
}
```

**Thực tế** — HTTP 422 `plan_invalid`, correlationId `da70a8e0-9d20-4f87-a190-09c13e1bea56`. Không tạo được gói. Đề nghị tra log theo mã này. Phản hồi chung không chỉ đích danh điều kiện bị vi phạm.

## Đối chiếu mã nguồn BE tại 54bf8afa

Chưa đối chiếu độc lập SHA đang chạy trên server. Kết luận về mã áp dụng cho bản Git nêu trên.

1. `CandidateDecisionRepository.cs:187–201` nhánh KeepNew gọi `Defect.CreateFromAi(..., null, now)`. `Defect.cs:121–139` lưu điểm trống. `CandidateDecisionRepository.Ai.cs:89` xác nhận bằng chứng mà không bổ sung điểm. Chưa có căn cứ cho rằng nguồn ban đầu từng có điểm mặt đường hợp lệ.
2. `CandidateDecisionRepository.SourceReads.cs:108–121` trả UNKNOWN khi thiếu hình học. `OperationsRepository.Roads.cs:94–113` chỉ trả tọa độ từ điểm chiếu hợp lệ.
3. `FieldInspectionWorkflowRepository.NormalPlans.cs:117–129,158–164` kiểm tra đầu vào và tuyến. `FieldInspectionWorkflowRepository.NormalDispatch.cs:98–120` yêu cầu lỗi VERIFIED, đúng phiên bản đoạn, khác REPAIR_PATCH và có điểm hợp lệ trên tuyến. Thiếu điểm đủ làm W25 thất bại dù có segmentId. Không quy mọi 422 cho nguyên nhân này.
4. Hợp đồng W13 và W25 không nhận trường để PM bổ sung điểm. GPS của drone không xác định trực tiếp điểm nứt trên đường. Không gán điểm giữa đoạn hay tọa độ camera.

## Đề nghị xử lý và tiêu chí đóng

- Giữ kiểm tra điểm của W25. Truy nguồn vị trí ứng viên trước KeepNew. Nếu có điểm mặt đường đáng tin cậy, bảo toàn điểm và hệ quy chiếu qua bước tạo và xác minh. Nếu thiếu, nhóm BE và BA chốt cách thu thập vị trí thực địa, trạng thái chưa đủ điều kiện và mã lỗi cụ thể cho PM.
- Với CKVG4 cũ, chỉ bổ sung qua quy trình có kiểm chứng nguồn, quyền và nhật ký. Rà riêng nhánh CreateFromReport cũng truyền null. Chưa tái hiện lỗi với phản ánh người dân.
- Kiểm thử tích hợp cả nguồn có điểm và thiếu điểm, sai tuyến, sai phiên bản và điểm ngoài tuyến. Với điểm hợp lệ, hai API đọc phải nhất quán, W25 trả mã gói và bản trình, có thể đọc lại và chuyển SUP duyệt. Ca thiếu điểm phải bị chặn rõ ràng trước khi điều phối.
- Nghiệm thu tiếp bằng chứng Crew thật và các bước giao, trả lại, duyệt, nghiệm thu W31 khi đủ dữ liệu. Không dùng ảnh giả hoặc tái sử dụng ảnh trước làm ảnh sau.

## Phạm vi FE

PM xem lỗi đã xác minh theo tuyến, thấy lý do khóa và liên kết tới Kho lỗi. FE đọc lại danh sách theo con trỏ trước khi trình các lỗi sửa thường. Gói chỉ có kết quả sửa nhanh bỏ qua bước kiểm tra điểm này. BE vẫn kiểm tra vị trí thực trên tuyến và quyền ghi. Không thay đổi BE hoặc DB.

## Kiểm chứng FE ngày 18/12/2026

- Vercel CLI từ commit local 4662db1, deployment [plbf5llfa](https://roadguard-fe11-plbf5llfa-hoang-anh21.vercel.app). Playwright PM tại alias review, 1280×720, mở Gói sửa chữa → Lập kế hoạch → Đường số 2 · 11234.
- CKVG4 hiện cảnh báo thiếu tọa độ, khóa Đưa vào gói và Trình kế hoạch khi chưa chọn mục hợp lệ. Không có POST W25, lỗi console, phản hồi lỗi ngoài xác thực hay tràn ngang trong lượt kiểm tra form. Ảnh lưu tại RoadGuard-Final-W6-W10/w25-ckvg4.png.
- TypeScript, build, 603/603 kiểm thử Node và S1 (7 ánh xạ, 4 ca âm) đạt. Vitest chạy một bài bọc bộ Node. Chưa có gói thành công để xác minh W26–W31.
