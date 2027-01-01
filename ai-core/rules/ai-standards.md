---
id: ai-standards
title: "Chuẩn mực Tư duy Kỹ thuật AI — On-Demand Core"
version: "1.1.0"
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
   - Khi Native cần lần theo ảnh hưởng liên tệp, dùng `get_context` với `include_related: true` nếu có MCP. Đọc các tệp liên quan trực tiếp trước khi sửa. Đồ thị chỉ gợi ý từ import tĩnh; kiểm tra riêng các hợp đồng HTTP hoặc phụ thuộc động cần thiết.
   - Tôn trọng các hook/module lõi đang đánh dấu `LOCKED` / `ĐÃ ĐẠT ĐỈNH` hoặc phục vụ nhiều màn hình/SSR/Docker: tuyệt đối không tự ý refactor vi mô 1% khi hành vi runtime đang ổn định; bảo toàn tham chiếu nguyên thủy (ví dụ khi trường dữ liệu thực sự là mảng thì truyền phần tử nguyên thủy `items?.[0]` thay cho truyền cả mảng `items` đổi tham chiếu sau fetch/SWR) khi truyền props vào component con bọc `memo`.
4. **Sửa tối thiểu & Bảo toàn mã có sẵn (Minimal Diff):**
   - Giữ nguyên comment kỹ thuật, log có chủ đích và hợp đồng công khai không thuộc phạm vi thay đổi.
   - Khi thực hiện **tinh gọn / rút gọn / tối ưu**, chỉ tối giản logic/code dư thừa; **không** cắt ngắn hay lược bỏ chi tiết của **`JSDoc`** và **`@note` / comment nghiệp vụ** (khi đổi logic phải cập nhật `JSDoc`/`@note` khớp hành vi mới, không để chú thích lỗi thời; không đánh đồng tệp dài hợp lệ do gom SSOT / nhiều mục nghiệp vụ / giữ `JSDoc`-`@note` với mã thừa).
5. **Xác minh Điểm Gọi Sống trước khi Xếp hạng Lỗi (`Live-Reachability Audit`):**
   - Khi rà soát lỗi đa tầng (FullStack FE–BE, SSR/Docker, Router/Menu), bắt buộc truy từ điểm vào thực tế (Root `layout` → nested `layout` → `page`/Sidebar/nơi gọi API thực tế & cấu hình deploy thực tế) trước khi gắn nhãn `P0`/`P1`.
   - Các API dự phòng chưa có caller phía UI, trang/menu đã chủ động comment ẩn, hoặc placeholder đã ghi nhận trong tài liệu phải tách riêng khỏi bug đang chạy sống — không đẩy thành lỗi khẩn gây refactor lan tràn (YAGNI).

---

## 4. Phân định Nghiệm thu (`>= 99%` Quality Gate & Kỷ luật `"Hỏi ≠ Sửa"`)

- Mọi quyết định **tiếp tục sửa** hay **chốt dừng `>= 99%` (`9.9/10`)** tuân thủ SSOT tại `peak-verification.md` (`5/5 tiêu chí`, `Net-Value Gate` và chốt chặn Harness/Test an toàn trên cụm tệp liên quan trực tiếp).
- **Kỷ luật `"Hỏi / Phản biện / Đánh giá ≠ Tự ý sửa mã"`:** Khi người dùng hỏi kiểm tra chốt hoặc gửi phản biện chéo, chỉ sửa tiếp khi có bằng chứng `file:line` mới vi phạm tiêu chí hoặc vượt qua `Net-Value Gate`; nếu đã đạt đủ `5/5`, phải kết luận dứt khoát **`ĐẠT >= 99% — CHỐT DỪNG`**, tuyệt đối không tự ý chỉnh sửa để chứng tỏ có làm việc.
