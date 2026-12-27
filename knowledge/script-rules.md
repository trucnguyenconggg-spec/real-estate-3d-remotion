# Quy tắc viết lời thoại & Bộ lọc ngôn ngữ (Script Rules)

Áp dụng bắt buộc cho mọi file cấu hình kịch bản trong `configs/*.json`, kết hợp cùng `knowledge/phuyen_local_voice.txt` và `knowledge/cliche_blacklist.txt`.

---

## 1. Cấu trúc Hook (0–3 giây đầu)

- Mở bằng **ảnh thật cận cảnh** (`visualType: "photo"` + zoom nhẹ), không mở bằng ảnh vệ tinh từ xa.
- Độ dài tối đa **12–15 chữ** (đọc xong trong dưới 3 giây), vào thẳng vấn đề.

## 2. Quy tắc lời thoại (`narration`) cho `edge-tts`

- Tối đa **15–18 chữ mỗi câu**, ngắt dấu phẩy và dấu chấm đúng nhịp thở.
- **Không viết tắt đơn vị** trong lời đọc (viết rõ "mười lăm phút", "hai mươi phút", "bảy mươi cây số").
- Kể bằng chi tiết cụ thể, gần gũi như người Phú Yên hướng dẫn bạn bè đi chơi thật.

## 3. Quy tắc chữ màn hình (`keywords`)

- Tách bạch hoàn toàn với lời thoại đọc.
- Mỗi thẻ chỉ dài **3–5 chữ súc tích**, trung tính hoặc gợi hình thực tế.
- Không dùng từ sáo rỗng "mùi AI" trong `knowledge/cliche_blacklist.txt` và không dùng lời chê bai thô về bất kỳ địa danh nào.
