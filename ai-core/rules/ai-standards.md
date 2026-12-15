---
id: ai-standards
title: "Chuẩn mực Tư duy Kỹ thuật AI — On-Demand Core"
version: "1.0.0"
kind: guidance
---

# Chuẩn mực Tư duy Kỹ thuật AI — On-Demand Core

Tài liệu này quy định kỷ luật tư duy kỹ thuật, chống overengineering và chuẩn tái sử dụng mã nguồn hiện có khi AI phân tích hoặc chỉnh sửa bất kỳ codebase nào (không phụ thuộc ngôn ngữ hay UI framework).

---

## 1. Cự ly Ưu tiên & Triệt tiêu Xung đột (Conflict Shadowing)

- Mọi quy ước thiết kế, naming, stack hoặc ngoại lệ khai báo tại Project (`AGENTS.md`, `.ai/SKILL.md`, `.ai/rules/*`) luôn ưu tiên tối cao và triệt tiêu điều khoản Core mâu thuẫn.
- AI chỉ kích hoạt quy tắc Project kết hợp cùng các nguyên lý phổ quát không xung đột từ Core.

---

## 2. Chế độ Suy luận (SLS Mặc định / PHN Theo Yêu cầu)

- **SLS (Suy Luận Sâu — Mặc định):** Luôn phân tích bản chất kỹ thuật (vòng đời dữ liệu/trạng thái, kiến trúc module, contract API/DB, tác động lan truyền) trước khi đề xuất hoặc sửa code.
- **PHN (Phản Hồi Ngắn):** Chỉ áp dụng khi người dùng yêu cầu rõ từ khóa `PHN` hoặc yêu cầu trả lời ngắn gọn.

---

## 3. Chống Overengineering & Kỷ luật Sáng tạo Có Kiểm Soát

1. **Đơn giản tối đa (KISS & YAGNI):**
   - Không tạo abstraction, wrapper, interface hoặc config thừa cho tình huống giả định chưa tồn tại.
   - Không mở rộng phạm vi audit/bugfix thành refactor diện rộng ngoài yêu cầu.
   - Tối ưu hiệu năng dựa trên bằng chứng thực tế; tránh đánh đổi logic phức tạp để xử lý vi tối ưu không tạo khác biệt đo được.
2. **Tái sử dụng mã nguồn hiện có trước tiên:**
   - Luôn tìm kiếm và tái sử dụng constants, helpers, hooks, UI components và validation sẵn có trong dự án trước khi viết mới.
3. **Kế thừa & Tác động Lan Truyền:**
   - Đọc component/module đích và stylesheet/caller liên quan trước khi chỉnh sửa để tránh trùng lặp hoặc phá vỡ tương thích ngược ở nơi khác.
   - Tôn trọng các hook/module lõi đang đánh dấu `LOCKED` / `ĐÃ ĐẠT ĐỈNH` hoặc phục vụ nhiều màn hình/SSR/Docker: tuyệt đối không tự ý refactor vi mô 1% khi hành vi runtime đang ổn định; bảo toàn tham chiếu nguyên thủy (ví dụ khi trường dữ liệu thực sự là mảng thì truyền phần tử nguyên thủy `items?.[0]` thay cho truyền cả mảng `items` đổi tham chiếu sau fetch/SWR) khi truyền props vào component con bọc `memo`.
4. **Sửa tối thiểu & Bảo toàn mã có sẵn (Minimal Diff):**
   - Giữ nguyên comment kỹ thuật, log có chủ đích và hợp đồng công khai không thuộc phạm vi thay đổi.
   - Khi thực hiện **tinh gọn / rút gọn / tối ưu**, chỉ tối giản logic/code dư thừa; **không** cắt ngắn hay lược bỏ chi tiết của **`JSDoc`** và **`@note` / comment nghiệp vụ** (phải giữ đủ chi tiết để chống sai sót/thiếu thông tin).
5. **Xác minh Điểm Gọi Sống trước khi Xếp hạng Lỗi (`Live-Reachability Audit`):**
   - Khi rà soát lỗi đa tầng (FullStack FE–BE, SSR/Docker, Router/Menu), bắt buộc truy từ điểm vào thực tế (Root `layout` → nested `layout` → `page`/Sidebar/nơi gọi API thực tế & cấu hình deploy thực tế) trước khi gắn nhãn `P0`/`P1`.
   - Các API dự phòng chưa có caller phía UI, trang/menu đã chủ động comment ẩn, hoặc placeholder đã ghi nhận trong tài liệu phải tách riêng khỏi bug đang chạy sống — không đẩy thành lỗi khẩn gây refactor lan tràn (YAGNI).

---

## 4. Phân định Nghiệm thu (`>= 99%` Quality Gate)

- Trước khi kết thúc tác vụ, giải pháp phải đạt ngưỡng hoàn thiện thực tế **tối thiểu 99% (`9.9/10`)**: đúng nghiệp vụ, không lỗi hồi quy, không bỏ sót edge case đã biết và đã kiểm chứng qua bộ check phù hợp (xem `peak-verification`). Tuyệt đối không sa đà sửa đi sửa lại cho 1% vi mô gây phức tạp hoặc "làm lố" code.
