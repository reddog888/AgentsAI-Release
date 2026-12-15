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
   - Khi đóng gói hoặc bọc lỗi (wrap error), luôn giữ lại thông tin lỗi gốc thông qua thuộc tính `cause` hoặc `details` để phục vụ truy vết nguồn gốc sự cố nội bộ.
4. **Bảo mật phản hồi lỗi Server (`500` / khối `catch` vs `try`)**:
   - **Lỗi lường trước xử lý trong `try`:** Mọi lỗi có thể kiểm tra trước (thiếu dữ liệu, sai quyền, trùng lặp, quy tắc nghiệp vụ — dù trả `201 warning` hay `400/422`) **và** các gián đoạn hạ tầng lường trước (như `!req.session` khi Redis mất kết nối tạm thời → trả `503` an toàn qua helper tập trung như `serviceUnavailable` hoặc nhánh `if` trong `try`) đều phải xử lý ngay trong `try` (hoặc bọc exception thư viện/DB trong helper/service trả về `null` / `{ warning }`). Không gò bó Harness để chặn nhầm nhánh `503` hợp lệ trong `try` (miễn không nằm trong `catch` và không rò rỉ `error.message`/`stack`).
   - **Sự cố không xác định rõ nguyên nhân xử lý trong `catch`:** Khối `catch` của HTTP Controller/Route/Middleware **chỉ** xử lý sự cố hệ thống/runtime ngoài ý muốn (HTTP `500`), **chỉ được phép** phản hồi duy nhất qua error handler tập trung (`defaultError({ res, error, service })` hoặc `next(error)`), tuyệt đối không tự gọi `res.status(400|422|201|500|503)` trực tiếp trong `catch`.
   - **Chống rò rỉ chi tiết kỹ thuật:** Thông tin kỹ thuật của lỗi server (`error.message`, `stack`, lỗi DB/query) chỉ được ghi log nội bộ phía server (`console.error` / `console.warn` kèm timestamp và tên chức năng), **tuyệt đối không** trả ra HTTP `500`/`503` JSON cho client bên ngoài.

---

## 4. Bảo mật và Quản lý Dữ liệu Nhạy Cảm

1. **Tuyệt đối không hardcode bí mật**:
   - Cấm đưa token, API key, mật khẩu, private key hoặc cookie vào mã nguồn hoặc file cấu hình được commit lên Git.
2. **Kiểm tra đầu vào phòng thủ (Defensive Validation)**:
   - Mọi dữ liệu nhận từ người dùng, mạng hoặc file hệ thống phải được kiểm tra kiểu dữ liệu, giới hạn độ dài và định dạng an toàn trước khi xử lý.
   - Mọi mảng ID đầu vào (như `ObjectId`/`UUID`) phải được lọc/xác thực định dạng hợp lệ trước khi đưa vào truy vấn hàng loạt (`$in`/`updateMany`) để tránh lỗi ép kiểu `500` hoặc truy vấn lọc rỗng ngoài ý muốn.
3. **Chống leo thang đặc quyền & cô lập vai trò trên bảng dùng chung**:
   - Không ghi thẳng các trường đặc quyền (`role`, `isAdmin`, `permissions`) lấy thô từ `req.body` vào DB nếu chưa quy đổi qua biến đã kiểm tra quyền người gọi (`req.user` / `req.session`); tuyến đăng ký công khai luôn ép cứng vai trò thấp nhất.
   - Khi nhiều vai trò dùng chung một model người dùng, các module vai trò con (như giảng viên/nhân sự) bắt buộc lọc cứng `role` mục tiêu trong mọi truy vấn đọc chi tiết, cập nhật và xóa (tránh `findByIdAndUpdate` / `findByIdAndDelete` không lọc `role`).
   - Trên bảng có trường `unique` kết hợp cờ xóa mềm (`isDeleted`), truy vấn kiểm tra tồn tại không lọc `isDeleted: false` (tránh lỗi trùng khóa `500 E11000`), còn bước đăng nhập/OAuth/middleware phân quyền phải chặn tài khoản `isDeleted: true`.

---

## 5. Quản lý Tài nguyên, Múi giờ & Tính Toàn Vẹn

1. **Giải phóng tài nguyên**:
   - Các kết nối stream, socket, database client hoặc file descriptor phải được giải phóng đúng hạn (`stream.destroy()`, `res.resume()`).
   - Hạn chế các bộ hẹn giờ nền chạy ngầm vô hạn (`setInterval`); ưu tiên cơ chế dọn dẹp theo nhu cầu truy cập (On-Access) hoặc có điều kiện dừng sớm.
2. **An toàn múi giờ trên Server / Container (UTC-Safe)**:
   - Mọi thao tác định dạng ngày/giờ trên Backend hoặc SSR (`toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat`) bắt buộc truyền tường minh `{ timeZone }` thay vì phụ thuộc múi giờ hệ điều hành (container Linux/Docker mặc định là `UTC`).
   - Không truyền trực tiếp chuỗi ngày trần `new Date('YYYY-MM-DD')` (ECMA-262 parse thành `00:00 UTC` gây lệch `07:00 GMT+7` hoặc lùi `-1 ngày` — phải tách `new Date(y, m - 1, d, 0, 0, 0, 0)` hoặc qua helper SSOT như `ParseDateInput`) và không cắt ngày từ mốc ISO bằng `.toISOString().slice(0, 10)` / `.split('T')[0]` (gây lùi 1 ngày ở khung `00:00–06:59 GMT+7`; chỉ miễn trừ khi có chủ đích kèm `// @date-utc-ok: <lý do>`).
   - Trên giao diện client, khi dự án đã có helper định dạng ngày/giờ dùng chung (SSOT), luôn dùng helper đó thay cho `toLocaleDateString`/`toLocaleTimeString` rời rạc.
3. **Cập nhật trạng thái nguyên tử & Contract số lượng thay đổi (Atomic Mutations)**:
   - Các thao tác ghi đĩa hoặc cập nhật trạng thái quan trọng phải thực hiện nguyên tử (ví dụ Atomic Write qua file tạm, Database Transaction hoặc cập nhật có điều kiện trạng thái như `findOneAndUpdate({ _id, status })` thay cho vòng lặp đọc-rồi-lưu gây race condition).
   - Các endpoint thao tác hàng loạt phải trả về số bản ghi thực sự thay đổi để phía giao diện phân biệt `0` bản ghi (`warning`) với thao tác thành công (`success`).
