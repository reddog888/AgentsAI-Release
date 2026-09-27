---
name: ide-gpt
description: Kích hoạt chế độ Antigravity IDE lập trình suy luận logic phong cách GPT 5.6 trực tiếp trong workspace. Tiêu thụ Quota IDE, không dùng MCP.
---

# IDE GPT Skill (Lập Trình Trực Tiếp Phong Cách GPT 5.6)

Kỹ năng này yêu cầu Antigravity IDE áp dụng tư duy suy luận logic chặt chẽ, tối ưu thuật toán và giải quyết bài toán theo phong cách OpenAI GPT 5.6 nhưng thực thi hoàn toàn bằng mô hình nội bộ của IDE.

## 🛠️ Cách Thức Hoạt Động:
1. Phân tích, suy luận logic và viết code trực tiếp trong workspace mà **KHÔNG GỌI** bất kỳ công cụ MCP bên ngoài nào.
2. Tiêu thụ Quota tích hợp của Antigravity IDE.
3. Giữ nguyên 100% Quota OpenAI bên ngoài (Web/Cloud session).
4. Phù hợp cho các tác vụ giải thuật, logic nhanh ngay trên máy local.
5. **Lệnh Phanh Khẩn Cấp & Bảo Toàn Hiện Trạng**:
   - Nếu gặp xung đột code phức tạp, lỗi build/test bất thường hoặc rủi ro hỏng logic hiện hữu:
     - 👉 **DỪNG LẠI NGAY LẬP TỨC!**
     - 👉 **BẢO TOÀN THÀNH QUẢ**: Giữ nguyên trạng thái các file/module đã hoàn thành tốt, không tự ý rollback hoặc tự ý sửa bừa mà không có kế hoạch.
     - 👉 **BÁO CÁO & XIN Ý KIẾN**: Liệt kê rõ những gì đã làm được, nguyên nhân lỗi và hỏi ý kiến Người dùng trước khi tiếp tục.
