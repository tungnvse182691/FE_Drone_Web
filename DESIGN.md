# RoadGuard · PM.html và SUP.html

Hai HTML theo vai trò quyết định toàn bộ diện mạo. Chỉ light 1280×720. Dùng Be Vietnam Pro, tabular-nums. Không đưa dữ liệu, logic hoặc chức năng mẫu vào ứng dụng.

Nền #efece6, mặt #ffffff, nền phụ #f7f4ef, chữ #171310, phụ #635a51, viền #e6e0d8, viền ô #85796b. Brand #b53808, accent #f97316, tint #fff0df. Good #146c35, warn #9a4106, bad #b41538, info #075985. Panel 16px bóng 0 1px 2px #34221005, 0 4px 12px #39230a04. Nút 9px, input 10px. Select và checkbox có kiểu riêng, focus rõ.

#sidebar 244px ↔ 68px và #flyout dùng linear-gradient(180deg,#181411 0%,#201814 100%), viền #605e5b, chữ #BDB3A8, brand #F5F1EB, hover #302820, active #46301f, active hover #533921. Topbar 68px với #toggle, #picker, #choices và #bell theo quyền và API.

Dùng .office-metrics hoặc .sg-metrics chia bốn bằng vạch 1px khi có đủ dữ liệu thật. Hàng .work-row hoặc .sg-list-row có .pm-stt. Bộ lọc .ux-toolbar, dialog.ux-filter, .ux-chips. Dùng .road-widths, .road-parts, .ai-grid, .proof-pair và .audit-view theo màn. Giữ năm thẻ vị trí bay. Không cắt lý do BE. Luôn có trạng thái tải, rỗng, lỗi.

.map-shell mở rộng 70/30, MapLibre scrollZoom, resize khi đổi panel, toàn màn hình và Thu gọn (Esc). buildRoadCorridorOutline dựng hai mép mở no-fill cách tim widthM/2 theo mét. Làm mượt chỉ khi render. Không đổi lý trình nghiệp vụ.
