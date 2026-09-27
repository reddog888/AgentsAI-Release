---
name: web-claude
description: Kích hoạt Claude thông qua MCP delegate_to_claude. Tiêu thụ Quota Web Claude, khóa cứng Zero Silent Fallback.
---

# Web Claude Skill (Quota Web Claude & Khóa Cứng Tuyệt Đối)

Kỹ năng này ủy quyền toàn bộ phân tích lập trình sâu, tái cấu trúc mã nguồn (refactoring) và thiết kế hệ thống cho **Claude** thông qua máy chủ MCP `agents-ai-local`.

## 🛠️ Cách Thức Hoạt Động:
1. Gọi công cụ MCP `delegate_to_claude` với các tham số:
   - `prompt`: Yêu cầu chi tiết cần thực hiện.
   - `model`: (Tùy chọn: `sonnet` mặc định, `opus` cho kiến trúc cao cấp, `haiku` quét nhanh).
   - `files`: Danh sách file liên quan trong dự án.
   - `conversation_id`: ID phiên hiện tại để đồng bộ log vào Brain storage.
2. Áp dụng kết quả do Claude 5.0 sinh ra vào workspace.

## 🛑 BỘ QUY TẮC KHÓA CỨNG (ZERO SILENT FALLBACK & ZERO CROSS-TIER):
- **Bắt buộc ủy quyền qua MCP**: Khi kích hoạt `@web-claude`, toàn bộ code phải do Claude sinh ra qua `delegate_to_claude`.
- **Khóa cứng nguồn thực thi & Khóa cứng tài khoản phiên Web**:
  - **TUYỆT ĐỐI CẤM** tự ý đổi tài khoản giữa chừng trong cùng một phiên chat IDE để tránh mất ngữ cảnh.
  - **TUYỆT ĐỐI CẤM** tự ý đổi từ Web sang IDE. Đã gọi Web thì chỉ chạy Web!
- **Lệnh Phanh Khẩn Cấp & Bảo Toàn Hiện Trạng (Emergency Halt & Checkpoint Protocol)**:
  - Nếu gặp sự cố không thể khắc phục (Cookie/sessionKey hết hạn, server `127.0.0.1:8787` offline, lỗi HTTP, hoặc chạm quota rate-limit 429):
    - 👉 **DỪNG LẠI NGAY LẬP TỨC (HALT IMMEDIATELY)!**
    - 👉 **BẢO TOÀN THÀNH QUẢ**: Giữ nguyên toàn bộ tiến độ/file đã làm tốt trước đó, không tự ý rollback hay sửa bừa.
    - 👉 **BÁO CÁO MINH BẠCH & HỎI Ý KIẾN**: Nêu rõ những gì đã làm được, nguyên nhân lỗi kèm thời gian cooldown (nếu có) và HỎI Ý KIẾN NGƯỜI DÙNG xem nên làm gì tiếp theo trước khi thực hiện bất kỳ hành động nào.
- **Quy tắc Khóa Cứng Mã Nguồn Đạt Đỉnh (Zero Repair Loop)**:
  - Mã nguồn Web Claude và Extension Bridge đã đạt đỉnh hoàn thiện 10/10.
  - Khi gặp lỗi: **CHỈ DỪNG LẠI PHANH KHẨN CẤP**, báo nhanh nguyên nhân và cách khắc phục cho Người dùng.
  - **TUYỆT ĐỐI CẤM** tự ý tìm kiếm mã nguồn (`grep_search`, `find_files`, trace code) hoặc tự ý sửa đổi bất kỳ file code nào!
