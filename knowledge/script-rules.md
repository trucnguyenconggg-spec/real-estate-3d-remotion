# Quy tắc viết lời thoại & Bộ lọc chống "mùi AI" (Script Rules)

Áp dụng bắt buộc cho mọi file cấu hình kịch bản trong `configs/*.json` (bao gồm `narration`, `hook`, `caption`, `keywords`, `outro`).

---

## 1. Quy tắc cấu trúc Hook (0–3 giây đầu)

- **Độ dài tối đa**: **12–15 chữ** (đọc xong trong **dưới 3 giây**).
- **Vào thẳng vấn đề**: Mở bằng hình ảnh cận cảnh thật (`visualType: "photo"`) + 1 câu đánh trúng trải nghiệm thực tế ngay lập tức. Không chào hỏi, không dẫn nhập dài dòng.
- **Ví dụ đạt chuẩn**:
  - *"Ra đảo 15 phút, nước trong cỡ này thì ở lại luôn chứ về chi."* (14 chữ)

## 2. Giọng điệu kể chuyện

- Ngắn gọn, tự nhiên như người địa phương kể lại cho bạn bè nghe.
- Mỗi đoạn tối đa 1–2 câu ngắn, ngắt nhịp rõ để khớp thời điểm máy bay/cano/xe di chuyển trên bản đồ 3D và phù hợp giọng đọc TTS (`vi-VN-NamMinhNeural` / `vi-VN-HoaiMyNeural`).
- **Ưu tiên chi tiết cụ thể** thay vì tính từ hoa mỹ:
  - Tốt: *"đi cano 15–20 phút"*, *"nước trong thấy cát dưới chân"*, *"gần như chưa có quán xá"*, *"mang theo nước ngọt, sạc dự phòng"*.
  - Tránh: miêu tả chung chung sáo rỗng, ca ngợi quá đà.

## 3. Danh sách từ cấm (Banned Clichés)

**TUYỆT ĐỐI KHÔNG dùng** các cụm từ sau trong lời thoại, phụ đề từ khóa, hoặc thẻ mô tả:

- `hoang sơ`
- `thiên đường`
- `đẹp đến nao lòng`
- `nhất định phải thử`
- `bình yên khó tả`
- `trốn phố`
- `cực đã`
- `hứa hẹn`
- `trải nghiệm khó quên`
- `ngay hôm nay`
- `hãy lưu lại`

## 4. Quy tắc kiểm tra trước khi render

1. Đối chiếu tên địa danh & bến xuất phát với `knowledge/local-facts.md`.
2. Quét toàn bộ trường `narration`, `hook`, `keywords`, `outro` đảm bảo không dính bất kỳ cụm nào trong mục 3.
3. Đảm bảo `keywords` ngắn 2–4 từ khóa đắt giá cho từng nhịp thoại (không lặp lại nguyên câu dài).
