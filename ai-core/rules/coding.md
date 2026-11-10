---
id: coding
title: "Chuẩn mực lập trình — On-Demand Core"
version: "1.0.0"
kind: guidance
---

# Chuẩn mực Lập trình — On-Demand Core

Tài liệu này định nghĩa các tiêu chuẩn kỹ thuật khi viết, chỉnh sửa và bảo trì mã nguồn trong hệ thống dự án.

---

## 1. Nguyên tắc Cự ly Ưu tiên & Triệt tiêu Xung đột (Proximity Precedence & Conflict Shadowing)

1. **Quy định của Project luôn có quyền lực tối cao**:
   - Quy chuẩn phong cách viết mã (linter, formatting, naming conventions, ngôn ngữ, framework, kiến trúc thư mục) được khai báo tại từng Project cụ thể luôn ở cự ly gần nhất và được AI xem xét trước tiên.
2. **Triệt tiêu mâu thuẫn**:
   - Khi có sự khác biệt hoặc mâu thuẫn giữa quy tắc của Project và Core (ví dụ: Core đề xuất mô hình X nhưng Project yêu cầu cấm dùng X và chỉ dùng Y):
     - Chỉ thị của Project ở gần hơn sẽ áp đặt và triệt tiêu hoàn toàn điều khoản tương ứng ở Core.
     - AI chỉ kích hoạt chỉ thị của Project cùng các nguyên lý phổ quát còn lại của Core không bị xung đột.

---

## 2. Chuẩn mực Kỹ thuật & Môi trường Dự án

- **Tôn trọng stack công nghệ của dự án**: Sử dụng đúng ngôn ngữ, phiên bản runtime và tiêu chuẩn module (ESM, TypeScript, Go, Python, Rust, v.v.) mà dự án đã quy định.
- **Tính nhất quán cú pháp**: Giữ đồng nhất phong cách viết mã xuyên suốt codebase của dự án, không trộn lẫn các quy ước mâu thuẫn trong cùng một module mới.
- **Kiểm tra cú pháp và kiểu dữ liệu**: Mọi thay đổi mã nguồn trước khi hoàn tất phải được kiểm tra cú pháp và kiểu dữ liệu bằng chính công cụ của dự án (ví dụ `node --check`, `tsc --noEmit`, linter hoặc test runner có sẵn).

---

## 3. Quản lý Lỗi và Ngoại lệ (Typed Errors)

1. **Lỗi có cấu trúc và mã định danh**:
   - Sử dụng các lớp lỗi có kiểu, luôn gắn kèm mã định danh kỹ thuật dạng chuỗi in hoa (ví dụ `INVALID_PAYLOAD`, `FILE_NOT_FOUND`, `UNAUTHORIZED`).
2. **Tuyệt đối không silent catch**:
   - Cấm sử dụng các khối `catch (e) {}` rỗng hoặc bỏ qua lỗi ngoài ý muốn. Nếu bắt lỗi để fallback, bắt buộc phải log rõ ràng lý do hoặc kiểm tra đúng loại lỗi dự kiến.
3. **Bảo tồn chuỗi nguyên nhân (Error Cause Preservation)**:
   - Khi đóng gói hoặc bọc lỗi (wrap error), luôn giữ lại thông tin lỗi gốc thông qua thuộc tính `cause` hoặc `details` để phục vụ truy vết nguồn gốc sự cố.

---

## 4. Bảo mật và Quản lý Dữ liệu Nhạy Cảm

1. **Tuyệt đối không hardcode bí mật**:
   - Cấm đưa token, API key, mật khẩu, private key hoặc cookie vào mã nguồn hoặc file cấu hình được commit lên Git.
2. **Kiểm tra đầu vào phòng thủ (Defensive Validation)**:
   - Mọi dữ liệu nhận từ người dùng, mạng hoặc file hệ thống phải được kiểm tra kiểu dữ liệu, giới hạn độ dài và định dạng an toàn trước khi xử lý.

---

## 5. Quản lý Tài nguyên & Tính Toàn Vẹn

1. **Giải phóng tài nguyên**:
   - Các kết nối stream, socket, database client hoặc file descriptor phải được giải phóng đúng hạn (`stream.destroy()`, `res.resume()`).
   - Hạn chế các bộ hẹn giờ nền chạy ngầm vô hạn (`setInterval`); ưu tiên cơ chế dọn dẹp theo nhu cầu truy cập (On-Access) hoặc có điều kiện dừng sớm.
2. **Cập nhật trạng thái nguyên tử (Atomic Mutations)**:
   - Các thao tác ghi đĩa hoặc cập nhật trạng thái quan trọng phải thực hiện nguyên tử (ví dụ cơ chế Atomic Write qua file tạm hoặc Database Transaction) để chống hỏng dữ liệu khi có sự cố bất ngờ.
