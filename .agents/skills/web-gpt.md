---
name: web-gpt
description: Kích hoạt GPT thông qua MCP delegate_to_gpt. Tiêu thụ Quota Web GPT, khóa cứng Zero Silent Fallback.
---

# Web GPT Skill (Quota Web GPT & Khóa Cứng Tuyệt Đối)

Kỹ năng này ủy quyền toàn bộ phân tích logic, thuật toán phức tạp và coding agent cho **GPT** thông qua máy chủ MCP `agents-ai-local`.

## 🛠️ Cách Thức Hoạt Động:
1. Gọi công cụ MCP `delegate_to_gpt` với các tham số:
   - `prompt`: Yêu cầu chi tiết cần thực hiện.
   - `model`: (Tùy chọn: `luna` mặc định cho coding agent, `sol` cho fix nhanh, `tera` cho suy luận sâu/toán học).
   - `files`: Danh sách file liên quan trong dự án.
   - `conversation_id`: ID phiên hiện tại để đồng bộ log vào Brain storage.
2. Áp dụng kết quả do GPT 5.6 sinh ra vào workspace.

## 🛑 BỘ QUY TẮC KHÓA CỨNG (ZERO SILENT FALLBACK & ZERO CROSS-TIER):
- **Bắt buộc ủy quyền qua MCP**: Khi kích hoạt `@web-gpt`, toàn bộ suy luận và sinh code phải do GPT thực hiện qua `delegate_to_gpt`.
- **Khóa cứng nguồn thực thi & Khóa cứng tài khoản phiên Web**:
  - **TUYỆT ĐỐI CẤM** tự ý đổi tài khoản giữa chừng trong cùng một phiên chat IDE để tránh mất ngữ cảnh.
  - **TUYỆT ĐỐI CẤM** tự ý đổi từ Web sang IDE. Đã gọi Web thì chỉ chạy Web!
- **Lệnh Phanh Khẩn Cấp & Bảo Toàn Hiện Trạng (Emergency Halt & Checkpoint Protocol)**:
  - Nếu gặp sự cố không thể khắc phục (Cookie/session-token hết hạn, server `127.0.0.1:8787` offline, lỗi HTTP, hoặc chạm quota rate-limit 429):
    - 👉 **DỪNG LẠI NGAY LẬP TỨC (HALT IMMEDIATELY)!**
    - 👉 **BẢO TOÀN THÀNH QUẢ**: Giữ nguyên toàn bộ tiến độ/file đã làm tốt trước đó, không tự ý rollback hay sửa bừa.
    - 👉 **BÁO CÁO MINH BẠCH & HỎI Ý KIẾN**: Nêu rõ những gì đã làm được, nguyên nhân lỗi và HỎI Ý KIẾN NGƯỜI DÙNG xem nên làm gì tiếp theo trước khi thực hiện bất kỳ hành động nào.
- **Quy tắc Khóa Cứng Mã Nguồn Đạt Đỉnh (Zero Repair Loop)**:
  - Mã nguồn Web GPT và Extension Bridge đã đạt đỉnh hoàn thiện 10/10.
  - Khi gặp lỗi: **CHỈ DỪNG LẠI PHANH KHẨN CẤP**, báo nhanh nguyên nhân và cách khắc phục cho Người dùng.
  - **TUYỆT ĐỐI CẤM** tự ý tìm kiếm mã nguồn (`grep_search`, `find_files`, trace code) hoặc tự ý sửa đổi bất kỳ file code nào!
- **Quy tắc xử lý lỗi đóng trình duyệt (No Current Window)**:
  - Khi gặp lỗi `No current window` (do Chrome bị đóng hoặc bị ẩn hoàn toàn):
  - 👉 **Chỉ cần báo ngắn gọn**: `"Hãy mở lại trình duyệt Chrome (tab chatgpt.com)"` — Người dùng sẽ tự hiểu và mở lại trình duyệt, sau đó tiếp tục ngay.
