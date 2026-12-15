---
id: general
title: "Quy tắc Điều phối & Vận hành — Dự án AgentsFullAI"
extends: core:.ai/rules/general.md
---

# Quy tắc Điều phối & Vận hành — Dự án AgentsFullAI

Tài liệu này định nghĩa các quy chuẩn vận hành, điều phối và kiến trúc đặc thù của repository **AgentsFullAI**, kế thừa và triệt tiêu các quy định chung tương ứng từ tài liệu lõi.

---

## 1. Bất biến Hệ thống & Điều phối Quota

1. **Kiến Trúc Ghim Độc Tôn 1:1 Theo Hãng (Global Active Sticky + Per-Provider Sticky 1:1 = 3)**:
   - Hệ thống duy trì DUY NHẤT một tài khoản đang hoạt động (`ĐANG DÙNG`, khóa `global_sticky`) tại một thời điểm và cho phép ghim dự phòng tối đa `1:1` cho mỗi hãng AI (`sticky_gemini`, `sticky_openai`, `sticky_claude` — tối đa `1 ĐANG DÙNG` + `2 ĐÃ GHIM`).
   - Chỉ Người dùng được ghim/đổi tài khoản thủ công trên Web Local hoặc chuyển nhanh hãng đang hoạt động (giữa các tài khoản đã ghim) qua `Select Model → Orchestrator [Mod]` trong Antigravity IDE. Tuyệt đối không auto-rotation, round-robin hoặc MCP tool tự đổi tài khoản.
2. **Khóa Miệng Phỏng Đoán & Điều Tra Có Bằng Chứng (ADR-009)**:
   - Antigravity IDE Native (Gemini) đóng vai trò Tool Executor, không tự phỏng đoán nguyên nhân lỗi nếu không có log/DB row chứng minh.
   - Khi `preflight_check` hoặc `delegate_ai` lỗi/timeout: Phanh khẩn cấp ngay lập tức (Emergency Halt), không retry, không đọc/sửa file trong cùng lượt lỗi.
3. **Phanh Nhanh & Không Gửi Trùng (Bounded Wait & Single Send)**:
   - Timeout chỉ chứng minh kết quả chưa đến caller. Trong lượt lỗi/timeout: cấm gọi lại `delegate_ai`, dừng sau khi báo trạng thái cùng `jobId`. Lượt sau chỉ khôi phục bằng `get_bridge_job`.
