# Lộ Trình Du Lịch Phú Yên 3D (Nam → Bắc) — Bản V2.5

Project Remotion **9:16 (`1080×1920`, `30fps`, `44 giây` = `1.320 frames`)** kết hợp **MapLibre GL JS (Esri World Imagery + AWS 3D Terrain Tiles `terrarium`, `exaggeration: 1.5`)**, bố cục **4 Vùng An Toàn (Anti-Overlap Safe Zone)** cho TikTok/Reels/Shorts, tuyến vector 2 lớp + icon xe máy GPS tự xoay, bộ đếm Km, phụ đề từ khóa biến thiên và hỗ trợ giọng đọc ngoài **ElevenLabs**.

## 1. Bố cục 4 Vùng An Toàn (1080×1920)
- **Vùng 1 (`top: 160px`)**: Thẻ `"LỘ TRÌNH PHÚ YÊN"` (trái), `"Bản đồ vệ tinh 3D"` (phải) + **Bộ đếm Km (`00.0 km` → `72.5 km`)** ngay dưới thẻ trái.
- **Vùng 2 (`top: 320px → 980px`)**: Cửa sổ bản đồ 3D trống thoáng thấy trọn núi non AWS Terrain, tuyến vector 2 lớp (lõi trắng 6px + glow neon 20px, xen kẽ nét đứt phát sáng) và icon xe máy GPS bám chặt đầu đường.
- **Vùng 3 (`bottom: 520px`, căn trái, `width ≤ 760px`, chừa lề phải `272px ≥ 140px`)**: Thẻ ảnh thật kính mờ (Ken Burns zoom chậm 5%) + tên điểm + giờ + mẹo địa phương.
- **Vùng 4 (`bottom: 400px`)**: `KeywordSubtitle` hiển thị 2–4 từ khóa đắt giá luân phiên màu nhấn (vàng hổ phách, xanh cyan, trắng viền đậm, đỏ nổi bật) và hiệu ứng `pop`/`slide`.

## 2. Lộ trình 6 chặng Nam → Bắc (44 giây)
- **Hook (`0–4s`)**: Toàn cảnh bờ biển Phú Yên — *"PHÚ YÊN 1 TRỤC NAM - BẮC (LỊCH TRÌNH THỰC TẾ)"*.
- **Chặng 1 (`4–10s`)**: Mũi Điện `[12.8967, 109.4517]` — `05:00` (`0.0 km`).
- **Chặng 2 (`10–16s`)**: Tháp Nghinh Phong `[13.1047, 109.3175]` — `08:00` (`35.0 km`).
- **Chặng 3 (`16–21s`)**: Bãi Xép `[13.1950, 109.2950]` — `09:30` (`48.0 km`).
- **Chặng 4 (`21–26s`)**: Hòn Yến `[13.2269, 109.2866]` — `10:30` (`55.0 km`).
- **Chặng 5 (`26–32s`)**: Cầu An Hải `[13.2878, 109.2665]` — `13:00` (`64.0 km`) + Tip Đầm Ô Loan.
- **Chặng 6 (`32–38s`)**: Gành Đá Đĩa `[13.3542, 109.2936]` — `15:30` (`72.5 km`).
- **Outro (`38–44s`)**: Zoom rộng toàn tuyến + ghim đỏ phát sáng dấu `"?"` ngoài khơi `[13.2856, 109.3358]` + câu hỏi tương tác.

## 3. Thêm giọng đọc ElevenLabs (tùy chọn)
Chỉ cần chép file giọng đọc vào:
```text
public/audio/voiceover.mp3
```
Video tự động phát giọng đọc ở mức `1.0` và hạ nhạc nền xuống `0.15`. Nếu chưa có file, video tự chạy nhạc nền + SFX bình thường, không lỗi.

## 4. Render siêu tốc bằng GPU trên Google Colab

```bash
# 1. Clone repo & cài dependencies
git clone https://github.com/trucnguyenconggg-spec/real-estate-3d-remotion.git
cd real-estate-3d-remotion
npm install

# 2. (Tùy chọn) Chép file giọng đọc ElevenLabs vào public/audio/voiceover.mp3

# 3. Render Full HD 1080x1920 @ 30fps bằng GPU T4/L4 trên Colab
npm run render:colab
# (Hoặc nếu máy Colab không hỗ trợ angle-egl thì dùng: npm run render)
```

Video đầu ra: `out/lo-trinh-phu-yen-v25.mp4`
