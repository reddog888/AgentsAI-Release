---
name: web-gemini
description: Kích hoạt Gemini Web Pro thông qua MCP delegate_to_gemini. Tiêu thụ Quota Web ngoài, khóa cứng Zero Silent Fallback.
---

# Web Gemini Skill (Quota Web Pro & Khóa Cứng Tuyệt Đối)

Kỹ năng này ủy quyền toàn bộ phân tích logic và sinh code cho **Gemini Web Pro** (`gemini.google.com`) thông qua máy chủ MCP `agents-ai-local`.

## 🛠️ Cách Thức Hoạt Động:
1. Antigravity IDE đóng gói ngữ cảnh workspace và các file cần sửa.
2. Gọi công cụ MCP `delegate_to_gemini` với các tham số:
   - `prompt`: Yêu cầu chi tiết từ người dùng.
   - `files`: Danh sách đường dẫn file liên quan.
   - `conversation_id`: ID phiên chat hiện tại để đồng bộ log.
3. Nhận phản hồi và code hoàn chỉnh từ Gemini Web Pro để áp dụng vào workspace.

## 🛑 NGUYÊN TẮC ƯU TIÊN QUOTA WEB & KHÓA CỨNG PHIÊN (TIẾT KIỆM QUOTA IDE NATIVE):
- **Ưu tiên ủy quyền qua MCP**: Ưu tiên tối đa việc ủy quyền cho Gemini Web Pro thực hiện qua `delegate_to_gemini` nhằm bảo toàn hạn mức Quota IDE Native.
- **Khóa cứng tài khoản phiên Web**:
  - **TUYỆT ĐỐI CẤM** tự ý đổi tài khoản giữa chừng trong cùng một phiên chat IDE. Mỗi tài khoản Google tương ứng với 1 cookie/email riêng. Đổi tài khoản = Mất session = Google tạo đoạn chat mới làm lãng phí token và mất toàn bộ lịch sử ngữ cảnh.
  - Ưu tiên chạy Web qua MCP khi đã gọi `@web-gemini`, không tự ý đổi nguồn trừ khi có chỉ đạo từ Người dùng. Antigravity IDE native luôn là nền tảng nền sẵn sàng khi cần thiết.
- **Kiểm tra Hạn Mức Chủ Động (Proactive Quota Guard — Free >= 84% hoặc Tuần >= 80%, Pro >= 90% hoặc Tuần >= 90%)**:
  - Khi bắt đầu phiên, hệ thống kiểm tra quota. Nếu tài khoản chạm ngưỡng an toàn (Free 5h $\ge 84\%$ / Tuần $\ge 80\%$, Pro 5h $\ge 90\%$ / Tuần $\ge 90\%$), hệ thống chủ động chuyển sang tài khoản kế tiếp còn hạn mức an toàn trước khi thực hiện để tránh lỗi giữa chừng.
- **Lệnh Phanh Khẩn Cấp & Bảo Toàn Hiện Trạng (Emergency Halt & Checkpoint Protocol)**:
  - Nếu gặp sự cố không thể khắc phục (Cookie `__Secure-1PSID` hết hạn, máy chủ `127.0.0.1:8787` offline, lỗi HTTP 400/401/403/429/500, SNlM0e missing, hoặc chạm quota rate-limit 429):
    - 👉 **DỪNG LẠI NGAY LẬP TỨC (HALT IMMEDIATELY)!** Tuyệt đối KHÔNG tự ý failover sang tài khoản Web khác để tránh tạo thread chat mới.
    - 👉 **BẢO TOÀN THÀNH QUẢ**: Giữ nguyên toàn bộ tiến độ/file đã làm tốt trước đó, không tự ý rollback hay sửa bừa.
    - 👉 **BÁO CÁO MINH BẠCH & HỎI Ý KIẾN**: Nêu rõ những gì đã làm được, nguyên nhân lỗi kỹ thuật (kèm thời gian cooldown nếu là 429) và HỎI Ý KIẾN NGƯỜI DÙNG xem nên làm gì tiếp theo trước khi thực hiện bất kỳ hành động nào.
- **Quy tắc Khóa Cứng Mã Nguồn Đạt Đỉnh (Zero Repair Loop)**:
  - Mã nguồn Web Gemini và toàn bộ hệ thống đã đạt đỉnh hoàn thiện 10/10.
  - Khi gặp sự cố kết nối: **CHỈ DỪNG LẠI PHANH KHẨN CẤP**, báo nhanh nguyên nhân và cách khắc phục cho Người dùng.
  - **TUYỆT ĐỐI CẤM** tự ý tìm kiếm mã nguồn (`grep_search`, `find_files`, trace code) hoặc tự ý sửa đổi bất kỳ file code nào!

## 🧩 BỘ QUY CHUẨN KIẾN TRÚC & TỐI ƯU TOÀN DIỆN (SYSTEM STANDARDS):
1. **Phân Tách Module Frontend Toàn Diện (Components, Styles & Logics Separation)**:
   - **Components (HTML)**: Tách thành `public/dashboard/components/*.html`.
   - **Styles (CSS)**: Tách thành các module chuyên biệt tại `public/dashboard/styles/*.css` (`variables.css`, `base.css`, `sidebar.css`, `header.css`, `stats.css`, `accounts.css`, `badges-quota.css`, `test-console.css`, `modal.css`, `responsive.css`) với [index.css](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/public/dashboard/index.css) làm Import Hub siêu nhẹ (~15 dòng).
   - **Logics (JavaScript)**: Bắt buộc phân tách module tương ứng tại `public/dashboard/logics/*.js` (`utils.js`, `stats.js`, `accounts.js`, `test-console.js`, `sync-bridge.js`, `modal.js`).
   - `app.js` chỉ là Main Orchestrator siêu nhẹ (~30-50 dòng).
   - Tuyệt đối không gom code thành file đơn khối lớn (>300 dòng) làm cạn kiệt Token/Quota của AI và gây lỗi chéo.
2. **Bộ Quy Chuẩn Tối Ưu Code An Toàn Tuyệt Đối (Zero Regression Standards)**:
   - **Database**: Luôn dùng Composite Index cho các truy vấn lọc kép (`account_id`, `created_at`) để SQLite đạt tốc độ $O(\log N)$.
   - **In-Memory Cache**: Dọn dẹp On-Access (`pruneExpiredSnlm0eTokens`) để tự động thu gom rác, không tạo `setInterval` làm treo tiến trình Node.js.
   - **DRY Stream Consumer**: Gom logic stream lặp lại thành helper nội bộ, bảo đảm 100% hợp đồng API và cơ chế failover.
   - **Kiểm thử bắt buộc**: Luôn chạy kiểm tra cú pháp và toàn bộ test suites trước khi bàn giao.

