# Đối chứng

- FE baseline `0d5dc235e253157854b8262f80d8de9c705d89d9`. Master tham chiếu FE `0080d1f`.
- Repo Sup pin `916e6659fefff76415f408d332d78979400e36a4`. HEAD clone ngoài workspace `9e9bf44fd32a7a8585bcb076cbae19a4b4d91f24`. Diff Analysis/Core/Workspace có thay đổi player, session, navigation và layout shell. Runtime đối chứng chưa đo.
- Analysis bản pin dùng trang 50, cache candidate theo ID trong màn và tối đa 12 worker cho trang hiện hành. Workspace tách route bằng lazy import. Agenda khởi tạo độc lập kế hoạch, khảo sát, FIELD, sửa chữa và tuyến theo dự án.
- FE hiện đọc danh sách đủ job, có current decision cho PM và kiểm source video, với pagination 10 và khoảng nghỉ 2 giây khi video đang đệm. Đối chiếu 50/50 và 252/252 phải chạy riêng. Cần pin cùng role Sup, cùng upstream, cùng job/attempt và cùng tệp trước khi kết luận tốc độ.
