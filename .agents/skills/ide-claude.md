---
name: ide-claude
description: Kích hoạt chế độ Antigravity IDE lập trình phong cách Claude Sonnet 5.0 trực tiếp trong workspace. Tiêu thụ Quota IDE, không dùng MCP.
---

# IDE Claude Skill (Lập Trình Trực Tiếp Phong Cách Claude)

Kỹ năng này yêu cầu Antigravity IDE áp dụng tư duy kiến trúc chặt chẽ, sạch sẽ và chuẩn mực cao cấp của Claude Sonnet 5.0 nhưng thực thi trực tiếp bằng mô hình nội bộ của IDE.

## 🛠️ Cách Thức Hoạt Động:
1. Phân tích, refactor và viết code trực tiếp trong workspace mà **KHÔNG GỌI** bất kỳ công cụ MCP bên ngoài nào.
2. Tiêu thụ Quota tích hợp của Antigravity IDE.
3. Giữ nguyên 100% Quota Claude bên ngoài (Web/Cloud session).
4. Phù hợp khi muốn code nhanh, kiểm thử cục bộ mà không lo tốn lượt dùng Claude ngoài.
5. **Lệnh Phanh Khẩn Cấp & Bảo Toàn Hiện Trạng**:
   - Nếu gặp xung đột code phức tạp, lỗi build/test bất thường hoặc rủi ro hỏng logic hiện hữu:
     - 👉 **DỪNG LẠI NGAY LẬP TỨC!**
     - 👉 **BẢO TOÀN THÀNH QUẢ**: Giữ nguyên trạng thái các file/module đã hoàn thành tốt, không tự ý rollback hoặc tự ý sửa bừa mà không có kế hoạch.
     - 👉 **BÁO CÁO & XIN Ý KIẾN**: Liệt kê rõ những gì đã làm được, nguyên nhân lỗi và hỏi ý kiến Người dùng trước khi tiếp tục.
