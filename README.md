# Lộ Trình Du Lịch Phú Yên 3D (Nam → Bắc) — V2

Project Remotion **9:16 (`1080×1920`, `30fps`, `42 giây` = `1.260 frames`)** kết hợp **MapLibre GL JS (vệ tinh Esri World Imagery + địa hình 3D thật AWS Terrain Tiles `terrarium`, `exaggeration: 1.5`)** và 5 ảnh chụp thực tế tải tự động qua **Wikimedia Commons API**.

## Cốt truyện 5 chặng liên tiếp (không chạy ngược đường)
1. **Hook (`0–5s`)**: Toàn cảnh núi non & bờ biển Phú Yên 3D — *"PHÚ YÊN 2N1Đ - ĐI 1 LÈO KHÔNG NGƯỢC ĐƯỜNG"*.
2. **Chặng 1 (`5–13s`)**: **Mũi Điện (Đại Lãnh)** `[12.8967, 109.4517]` — *"05:00 · Đón bình minh sớm nhất đất liền"*.
3. **Chặng 2 (`13–20s`)**: **Tháp Nghinh Phong** `[13.1047, 109.3175]` — *"08:30 · Check-in biểu tượng Tuy Hòa"*.
4. **Chặng 3 (`20–29s`)**: **Bãi Xép** `[13.1950, 109.2950]` & **Đầm Ô Loan** `[13.2786, 109.2700]` — *"10:00 Bãi Xép · 12:00 Ăn hải sản Đầm Ô Loan"*.
5. **Chặng 4 (`29–37s`)**: **Gành Đá Đĩa** `[13.3542, 109.2936]` — *"15:00 · Kỳ quan đá bazan lục giác"*.
6. **Outro (`37–42s`)**: Zoom rộng toàn cảnh 5 điểm nối liền từ Nam ra Bắc — *"LƯU LẠI cho chuyến đi sắp tới!"* & *"Bạn thích tuyến Nam hay tuyến Bắc hơn?"*.

## Lệnh sử dụng

```bash
# Tải 5 ảnh chụp thật từ Wikimedia Commons API vào public/images/
npm run fetch-images

# Tái tạo bộ âm thanh SFX trầm sạch (whoosh trầm, pop nhẹ, chime ấm)
npm run generate-sfx

# Xem trước trong Remotion Studio
npm run dev

# Render bản Full HD 1080x1920 @ 30fps
npm run render
```
