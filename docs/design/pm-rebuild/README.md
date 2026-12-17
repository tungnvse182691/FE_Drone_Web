# Dựng và kiểm giao diện PM, Giám sát theo HTML B

## Phạm vi

Bản chuẩn là B-Unslop.html do [builder B](../pm-unslop/build.cjs) tạo. Giữ bản đã duyệt cùng ảnh đối chiếu ngoài repo. Không cập nhật cả chuẩn và ứng viên chỉ để làm kiểm thử đạt. Khung [shell.html](shell.html) và [Tổng quan](overview.js) được dựng lại. CSS, thương hiệu, MapLibre, dữ liệu mẫu, tương tác và các màn khác dùng lại từ [preview](../pm-task-1/preview.css) và [biến thể B](../pm-unslop/office.js). Bản HTML này không kiểm chứng API.

## Dựng cục bộ

Chạy tại thư mục gốc FE, cần Node, Chrome và Playwright trong đường dẫn module. Dùng thư mục đầu ra riêng.

~~~powershell
$ref = "$env:TEMP/pm-reference"
$out = "$env:TEMP/pm-comparison"
node docs/design/pm-unslop/build.cjs $ref
node docs/design/pm-rebuild/build.cjs $out
node docs/design/pm-rebuild/build.cjs $out --portable
Copy-Item "$ref/B-Unslop.html" $out
Copy-Item docs/design/pm-rebuild/compare.html "$out/So-sanh.html"
~~~

## Tích hợp

Dùng [skill HTML](../../../skills/roadguard-web/SKILL.md) và [kịch bản trên API thật](QA-LIVE-PM-SUP.md).
