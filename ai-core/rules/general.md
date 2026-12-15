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
2. **Bảo toàn chú thích và tài liệu (`JSDoc` & `@note`):**
   - Giữ nguyên các comment, docstrings (`JSDoc`) và chú thích hiện có trong mã nguồn nếu chúng không thuộc phạm vi thay đổi trực tiếp.
   - **Ngoại lệ bắt buộc khi "Tinh gọn" / "Rút gọn" / "Tối ưu":** Nguyên tắc tinh gọn chỉ áp dụng cho logic/code dư thừa hoặc mô tả trùng lặp ở tài liệu tổng quan; **TUYỆT ĐỐI KHÔNG** áp dụng cắt ngắn hay tối giản hóa đối với **`JSDoc`** (`/** ... */`, `@param`, `@returns`) và **ghi chú kỹ thuật (`@note`, comment nghiệp vụ / bất biến)** — hai phần này bắt buộc giữ đầy đủ, chi tiết, rõ nguyên nhân (*Why*) và ngữ cảnh để tránh sai sót hoặc thiếu thông tin.
3. **Tái sử dụng mã nguồn có sẵn**:
   - Trước khi viết mới một hàm, lớp hoặc tiện ích, luôn kiểm tra xem dự án đã có sẵn tiện ích tương đương chưa để tái sử dụng, tránh phân mảnh mã nguồn.
4. **Kiểm chứng bằng chính công cụ của dự án (Không tự chạy Production Build nặng)**:
   - Mọi thay đổi mã nguồn phải được kiểm chứng bằng chính Harness (`run_project_checks`), bộ check script (`npm run lint`, `check:*`, `harness:*`), syntax/typecheck và test suite phù hợp của dự án trước khi kết thúc tác vụ. Nếu dự án chưa có test suite cho phần đó, phải nêu rõ ràng trong báo cáo.
   - **TUYỆT ĐỐI KHÔNG tự chạy các lệnh full production build nặng** (như `npm run build`, `next build`, Docker build) trong nghiệm thu thông thường để tránh mất nhiều thời gian hoặc làm gián đoạn dev server, trừ khi người dùng yêu cầu tường minh; dùng Harness + checker/test của dự án là đủ.
   - Khi dự án kích hoạt thêm bộ kiểm tra chuyên sâu (ngoài `syntax`/`lint`), kết quả PASS của `syntax` đơn thuần không đủ thay thế; nghiệm thu chỉ hoàn tất khi giải pháp pass đủ checker bắt buộc và đạt ngưỡng chất lượng thực tế **>= 99% (`9.9/10`)**.
5. **Kích hoạt trọn bộ tiêu chuẩn ngay từ đầu & Kiểm tra chéo cụm liên quan:**
   - Khi người dùng yêu cầu chuẩn `.ai` hoặc thực hiện tác vụ hoàn thiện mã/UI, tự động áp dụng đồng bộ các nguyên lý cốt lõi (`general`, `ai-standards`, `peak-verification`, `coding`, `design` và bài học thực chiến `experience` phù hợp ngữ cảnh) ngay từ lượt đầu tiên; chỉ bỏ qua phần SEO công khai trên các tuyến nội bộ/quản trị (nhưng vẫn giữ W3C Accessibility).
   - Khi sửa hoặc rà soát một màn hình/luồng dữ liệu, chủ động kiểm tra nhanh các tệp gọi chéo hoặc modal/component anh em dùng chung luồng đó (bao gồm đưa vào Harness nếu phát hiện lệch chuẩn) trong đúng ranh giới phạm vi, không refactor lan man ngoài luồng.

---

## 4. Ranh giới An toàn & Bảo mật (Security & Boundaries)

1. **Bảo vệ tuyệt đối thông tin nhạy cảm (AI Native & Model Router):**
   - **NGHIÊM CẤM** cả **AI Native lẫn Model Router (`delegate_ai` / subagent)** tự ý truy cập, mở đọc trực tiếp (`read_file`, `Get-Content`, `cat`...) hoặc đính kèm tệp nhạy cảm (`.env`, `.env.*`, `docker/.env`, private keys, certificates, credentials, database passwords) vào ngữ cảnh, payload Router, mã nguồn hay tài liệu.
   - **Chỉ được xem & đọc hiểu `Key` — mọi `Value` phải là `xxx`:** Khi tác vụ cần đối chiếu biến cấu hình (ví dụ thư mục `Docker/` / `.env`), chỉ sử dụng tệp mẫu `.env.example`, bản `KEY=xxx` do Người dùng cung cấp, hoặc (khi được Người dùng cho phép) lệnh lọc chỉ trích xuất `KEY=xxx` sao cho **giá trị (`Value`) thật không bao giờ đi vào ngữ cảnh AI Native hay payload `model-router`**.
2. **Bảo vệ ranh giới dự án:**
   - Chỉ đọc và thao tác trên các tệp tin trong phạm vi dự án được phân quyền. Không tự ý truy cập hoặc can thiệp ra ngoài phạm vi thư mục dự án.
