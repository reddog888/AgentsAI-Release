---
id: experience
title: Kinh nghiệm tích lũy dùng theo yêu cầu
---

# Experience

Ưu tiên áp dụng khi người dùng gọi `experience`, chuẩn `.ai` hoặc khi rà soát hoàn thiện mã nguồn/UI. Đây là lớp kinh nghiệm bổ sung,
không thay thế `general`, `coding` hay `design`, và chỉ lấy các nguyên tắc phù hợp với ngữ cảnh hiện tại.

## Cách dùng

- Đọc yêu cầu, mã hiện có và quy tắc project trước khi đề xuất thay đổi.
- Áp dụng các phần của `general`, `coding`, `design` có liên quan. Nếu chúng
  không cùng được chọn trong payload, nêu rõ giới hạn thay vì giả vờ đã nhận
  toàn văn ba tài liệu đó.
- Project gần hơn luôn ưu tiên khi xung đột; chỉ bỏ điều khoản core xung đột,
  không bỏ các điều khoản core độc lập và không nới ranh giới an toàn.
- Không biến một audit thành refactor, không dọn mã ngoài phạm vi chỉ để đẹp.

## Bài học có tính khái quát

- Kiểm tra theo chuỗi: markup/component, CSS/biến kế thừa, dữ liệu/trạng thái,
  rồi mới đánh giá kết quả trực quan. Không kết luận một class là dư thừa khi
  chưa kiểm tra nơi nó được kế thừa hoặc override.
- Ưu tiên primitive, token, component và pattern sẵn có của project trước khi
  thêm dependency hoặc tạo abstraction mới.
- Tối ưu chỉ sau khi có bằng chứng đo được hoặc một đường nóng đã xác định.
  Không dùng các cam kết tuyệt đối như “0 ms”, “O(1)” hay “không còn bug” thay
  cho test/measurement.
- Khi xử lý biểu mẫu, media, clipboard, timer hay URL blob: xác định vòng đời,
  ownership và cleanup; không giải phóng tài nguyên còn đang được UI dùng.
- Với CSS/layout, giữ semantic HTML và accessibility trước tối ưu thẩm mỹ.
  Mọi ngoại lệ inline/static phải phù hợp quy ước project, không suy diễn từ
  một ví dụ đơn lẻ.

## Kiểm chứng

- Tách fact đã quan sát khỏi phán đoán. Lint/Harness không chứng minh runtime E2E trên trình duyệt hoặc production build.
- Chạy kiểm tra nhỏ nhất phù hợp thay đổi (Harness, lint, check:*, unit test — không tự chạy full build nặng như `npm run build` / `next build` khi không được yêu cầu); báo rõ phần chưa chạy.
- Giữ comment/log có mục đích và các contract công khai trừ khi yêu cầu thay
  đổi chúng được nêu rõ.

