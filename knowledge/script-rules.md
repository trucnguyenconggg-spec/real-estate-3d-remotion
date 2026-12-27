# Quy tắc viết kịch bản điện ảnh & Bộ lọc ngôn ngữ (Script Rules v1.0)

Áp dụng bắt buộc cho mọi file cấu hình kịch bản trong `configs/*.json` và prompt AI trong `scripts/generate-config.mjs`, kết hợp cùng `knowledge/audience_soul.md`, `knowledge/phuyen_local_voice.txt` và `knowledge/cliche_blacklist.txt`.

---

## 1. Quy tắc Hook 3 giây đầu (BẮT BUỘC)

- **CẤM mở đầu bằng lời than vãn chung chung** (ví dụ: *"Đầu óc căng thẳng giữa phố ồn..."*, *"Mệt mỏi với công việc ở thành phố..."*, *"Nếu bạn đang stress..."*).
- **Hook 3 giây đầu BẮT BUỘC mở bằng 1 trong 3 dạng:**
  1. **Một truyền thuyết / giai thoại dân gian** (*"Người xưa ở Phú Yên hay truyền tai nhau: có một kho bát đĩa khổng lồ bị lửa thiêu, rồi hóa đá ngay bên bờ biển."*)
  2. **Một nghịch lý hoặc chi tiết bất ngờ** (*"Hòn đảo cách đất liền có mười lăm phút đi ghe, vậy mà gần như chẳng có một hàng quán nào."*)
  3. **Một hình ảnh cụ thể sống động** (*"Năm giờ sáng ở bến cá, tiếng máy ghe nổ giòn lẫn mùi biển mặn ập thẳng vào mặt."*)
- Mở hình bằng **ảnh thật toàn màn hình 9:16** (`type: "photo"`, Ken Burns mượt), tuyệt đối không nhốt ảnh vào khung nhỏ.

---

## 2. Chống đọc Wikipedia — Nối chi tiết đắt nhất sang cảm xúc con người

- **CẤM đọc thông số Wikipedia khô khan trong lời thoại** (không đọc kiểu *"rộng 50 mét, dài hơn 200 mét, diện tích 2 héc-ta, độ cao..."*).
- Chỉ chọn **đúng 1 chi tiết lịch sử / địa chất / đời sống đắt giá nhất** (ví dụ: cú sốc nhiệt dung nham gặp nước biển lạnh 200 triệu năm trước khiến đá nứt thành cột xếp chồng) rồi **chuyển mạch tự nhiên sang cảm xúc con người** (những vết nứt ngoài đời cũng có thể xếp thành hình hài vững chãi nhất).
- Giữ tỷ lệ **70% cảm xúc & trải nghiệm tinh thần — 30% chi tiết địa lý / câu chuyện vùng đất**.

---

## 3. Tách sạch mẹo đi lại ra `out/caption.txt`

- **Tuyệt đối KHÔNG nhét lưu ý thực tế, giờ giấc hay hướng dẫn đi lại vào đoạn kết lời thoại** (không nói *"nhớ đi sáng sớm cho mát, mang giày bám tốt kẻo trơn"* trong audio).
- Đoạn kết lời thoại phải **lắng đọng, chạm cảm xúc**, rồi chừa **1.5–2 giây khoảng thở** cuối video (chỉ còn cảnh biển, tiếng sóng nhẹ và nhạc nền nhỏ dần).
- Đẩy **toàn bộ mẹo đi lại, giờ đẹp, lưu ý an toàn, tọa độ tham khảo và hashtag địa phương** vào `captionPost` để tự động xuất ra `out/caption.txt` (copy đăng TikTok/Reels & gửi kèm Telegram).

---

## 4. Nhịp dựng, Phụ đề & Giọng đọc

- Thời lượng mục tiêu: **25–30 giây** (+ 1.5–2s khoảng lắng cuối), chia thành **8–9 shot** (`2.5–3.5s/shot`) xen kẽ liên tục **Ảnh thật full-screen ↔ Bản đồ 3D bay/xoay**.
- Phụ đề tối giản kiểu phim ngắn ở vùng an toàn 1/3 dưới màn hình: mỗi nhịp **4–6 chữ** khớp đúng lời thoại, chữ trắng mềm mại + tô vàng ấm `#FACC15` cho từ khóa chính.
- Tránh hoàn toàn mọi từ sáo rỗng "mùi AI" trong `knowledge/cliche_blacklist.txt`.
