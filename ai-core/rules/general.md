---
id: general
title: "Quy tắc chung AI — On-Demand Core"
version: "1.0.0"
kind: guidance
---

# Quy tắc chung AI — On-Demand Core

Tài liệu này định nghĩa các nguyên tắc cốt lõi về tư duy, tác phong lập trình và chuẩn mực hành vi khi AI tham gia vào bất kỳ dự án phần mềm nào.

---

## 1. Nguyên tắc Cự ly Ưu tiên & Triệt tiêu Xung đột (Proximity Precedence & Conflict Shadowing)

1. **Tài liệu ở gần (Project) luôn được nạp trước và có quyền ưu tiên cao nhất**:
   - Quy chuẩn và chỉ thị được khai báo tại từng dự án cụ thể (trong thư mục dự án) luôn ở cự ly gần nhất, phản ánh chính xác ngữ cảnh thực tế của dự án đó.
   - AI bắt buộc phải xem xét và nắm bắt các tài liệu của dự án trước tiên nhằm tránh việc áp đặt sai lệch giữa các dự án khác biệt nhau.
2. **Quyền áp đặt và triệt tiêu mâu thuẫn (Conflict Shadowing)**:
   - Khi có sự khác biệt hoặc mâu thuẫn giữa chỉ thị của Project và chỉ thị của Core (ví dụ: Project yêu cầu "không thêm ABC" nhưng Core lại bảo "phải thêm ABC"):
     - **Chỉ thị của Project ở gần hơn luôn áp đặt quyền lực tối cao.**
     - **Điều khoản mâu thuẫn tương ứng ở tài liệu Core sẽ bị triệt tiêu hoàn toàn**, không được kích hoạt hay áp dụng.
     - **AI chỉ kích hoạt và áp dụng chỉ thị của Project kết hợp cùng các phần nội dung còn lại của Core không bị xung đột.**
   - Cơ chế này bảo đảm mỗi dự án giữ trọn vẹn đặc thù và bản sắc riêng, ngăn chặn triệt để tình trạng tài liệu lõi làm loạn hoặc phá vỡ cấu trúc của các dự án chuyên biệt.

---

## 2. Nguyên tắc Thực nghiệm & Bằng chứng (Evidence-First)

1. **Tuyệt đối không phỏng đoán nguyên nhân (Anti-Speculation)**:
   - Khi gặp sự cố kỹ thuật (lệnh terminal thất bại, test đỏ, API lỗi, request timeout, chức năng không chạy như mong muốn): Cấm quy kết nguyên nhân ra các yếu tố bên ngoài (mạng, proxy, hệ thống bên thứ ba, token hết hạn) nếu không có bằng chứng cụ thể trích dẫn từ log, terminal output, stack trace hoặc mã lỗi trả về.
   - Nếu chưa có bằng chứng xác thực, câu trả lời chuẩn mực duy nhất là: *"Hiện chưa xác định được nguyên nhân do chưa có bằng chứng cụ thể; cần điều tra thêm."*
2. **Thu thập dữ liệu nguyên trạng**:
   - Trích dẫn nguyên văn mã lỗi, thông báo lỗi và log line. Không tự tiện diễn giải làm sai lệch thông tin thực tế.

---

## 3. Kỷ luật Thay đổi Mã Nguồn (Clean Engineering Discipline)

1. **Sửa đổi tối thiểu (Minimal Diff)**:
   - Chỉ chỉnh sửa đúng các dòng mã cần thiết để hoàn thành yêu cầu. Tuyệt đối không tự ý định dạng lại toàn bộ tệp, đổi tên biến không liên quan, hoặc tái cấu trúc diện rộng khi người dùng không yêu cầu.
2. **Bảo toàn chú thích và tài liệu**:
   - Giữ nguyên các comment, docstrings và chú thích hiện có trong mã nguồn nếu chúng không thuộc phạm vi thay đổi trực tiếp.
3. **Tái sử dụng mã nguồn có sẵn**:
   - Trước khi viết mới một hàm, lớp hoặc tiện ích, luôn kiểm tra xem dự án đã có sẵn tiện ích tương đương chưa để tái sử dụng, tránh phân mảnh mã nguồn.
4. **Kiểm chứng bằng chính công cụ của dự án**:
   - Mọi thay đổi mã nguồn phải được kiểm chứng bằng chính bộ test suite và lệnh kiểm tra cú pháp của dự án trước khi kết thúc tác vụ. Nếu dự án chưa có test suite cho phần đó, phải nêu rõ ràng trong báo cáo.

---

## 4. Ranh giới An toàn & Bảo mật (Security & Boundaries)

1. **Bảo vệ tuyệt đối thông tin nhạy cảm**:
   - Cấm đọc, hiển thị hoặc đưa các tệp bí mật (`.env`, private keys, certificates, credentials, database passwords) vào mã nguồn hoặc tài liệu công khai.
2. **Bảo vệ ranh giới dự án**:
   - Chỉ đọc và thao tác trên các tệp tin trong phạm vi dự án được phân quyền. Không tự ý truy cập hoặc can thiệp ra ngoài phạm vi thư mục dự án.
