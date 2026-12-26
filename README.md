# Real Estate 3D Location Review — Remotion + MapLibre GL JS

Project video review vị trí Bất động sản 3D chuẩn **9:16 (1080×1920, 30fps, 35 giây)** kết hợp **MapLibre GL JS (vệ tinh Esri World Imagery)** và motion graphics chất lượng tương đương After Effects.

## Cấu trúc 4 Cảnh (35 giây = 1050 frames)

1. **Cảnh 1 — Cinematic Fly-in (`0s – 7s`, frames `0 – 210`)**: Camera lao mượt từ độ cao toàn cảnh xuống tọa độ `[13.2145, 109.2885]` (Hòn Yến, Phú Yên) với `pitch = 62°`, dựng khối ranh giới 3D phát sáng (`fill-extrusion`), vòng sóng radar 3D lan tỏa và tiêu đề lớn có đổ bóng + ánh sáng quét ngang.
2. **Cảnh 2 — Glowing Connectivity (`7s – 18s`, frames `210 – 540`)**: Camera xoay quỹ đạo 3D liên tục (`orbit bearing`). Lần lượt bắn 3 tia sáng 3D phát sáng từ khu đất tới 3 tiện ích; đầu tia chạm tới đâu thì thẻ Pin kính mờ (tên + số phút + khoảng cách) nảy lò xo bật lên kèm hiệu ứng `pop`.
3. **Cảnh 3 — 3D Photo Showcase (`18s – 27s`, frames `540 – 810`)**: Nền bản đồ làm mờ (`backdrop-filter: blur`) & tối nhẹ. 3 ảnh thực tế từ `public/images/` trượt vào dạng thẻ kính nghiêng 3D (`CSS perspective`), có ánh sáng quét qua viền thẻ & chú thích ngắn gọn.
4. **Cảnh 4 — Pro Spec & CTA (`27s – 35s`, frames `810 – 1050`)**: Bảng thông số tối giản cao cấp (Diện tích, Pháp lý, Giá đầu tư) với hiệu ứng số đếm nhảy (`counter animation`) và nút CTA vàng champagne phát sáng + hotline.

## Tái sử dụng nhanh chỉ với 1 file `config.json`

Mọi dữ liệu đều gom tại `config.json`:
- `location.coordinates`: Tọa độ tâm `[lat, lng]` (tự động chuyển sang `[lng, lat]` cho MapLibre).
- `location.parcelPolygon`: Mảng tọa độ `[lat, lng]` vẽ khối ranh giới 3D `fill-extrusion`.
- `connectivity.amenities`: Danh sách 3 tiện ích xung quanh (tên, số phút, khoảng cách, tọa độ, icon, màu tia sáng).
- `showcase.photos`: Danh sách ảnh trong `public/images/` kèm tag & chú thích.
- `specs`: Diện tích, Pháp lý, Giá (tự động chạy counter) + nút CTA & hotline.
- `audio`: Bật/tắt SFX, chỉnh âm lượng và đường dẫn file trong `public/sfx/`.

## Chạy & Render

```bash
# 1. Cài đặt dependencies
npm install

# 2. Mở Remotion Studio để xem trực tiếp và tinh chỉnh
npm run dev

# 3. Render video Full HD 9:16 (MP4, 30fps)
npm run render

# Hoặc render tăng tốc GPU (trên máy có GPU/macOS/Windows)
npm run render:gpu

# Tái tạo bộ SFX WAV mẫu (tuỳ chọn)
npm run generate-sfx
```
