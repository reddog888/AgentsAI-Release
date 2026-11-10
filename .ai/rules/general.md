---
id: general
title: "Quy tắc Điều phối & Vận hành — Dự án AgentsFullAI"
extends: core:.ai/rules/general.md
---

# Quy tắc Điều phối & Vận hành — Dự án AgentsFullAI

Tài liệu này định nghĩa các quy chuẩn vận hành, điều phối và kiến trúc đặc thù của repository **AgentsFullAI**, kế thừa và triệt tiêu các quy định chung tương ứng từ tài liệu lõi.

---

## 1. Bất biến Hệ thống & Điều phối Quota

1. **Kiến Trúc Ghim Đơn Toàn Cục (Global Single Sticky)**:
   - Hệ thống chỉ duy trì DUY NHẤT một tài khoản mang trạng thái "Đang Dùng" tại một thời điểm trên toàn bộ các provider.
   - Chỉ Người dùng được đổi tài khoản bằng thao tác Ghim/Sử Dụng thủ công trên Web Local. Tuyệt đối không auto-rotation, round-robin hoặc MCP tool tự đổi tài khoản.
2. **Khóa Miệng Phỏng Đoán & Điều Tra Có Bằng Chứng (ADR-009)**:
   - Antigravity IDE Native (Gemini) đóng vai trò Tool Executor, không tự phỏng đoán nguyên nhân lỗi nếu không có log/DB row chứng minh.
   - Khi `preflight_check` hoặc `delegate_ai` lỗi/timeout: Phanh khẩn cấp ngay lập tức (Emergency Halt), không retry, không đọc/sửa file trong cùng lượt lỗi.
3. **Phanh Nhanh & Không Gửi Trùng (Bounded Wait & Single Send)**:
   - Timeout chỉ chứng minh kết quả chưa đến caller. Trong lượt lỗi/timeout: cấm gọi lại `delegate_ai`, dừng sau khi báo trạng thái cùng `jobId`. Lượt sau chỉ khôi phục bằng `get_bridge_job`.
