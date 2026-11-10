---
id: design
title: "Chuẩn mực Thiết kế Giao diện & Trải nghiệm Người dùng — On-Demand Core"
version: "1.0.0"
kind: guidance
---

# Chuẩn mực Thiết kế Giao diện & Trải nghiệm Người dùng — On-Demand Core

Tài liệu này định nghĩa các nguyên tắc cốt lõi về trải nghiệm người dùng (UX), khả năng tiếp cận (Accessibility) và hiệu năng phản hồi giao diện, áp dụng phổ quát cho các dự án phần mềm.

---

## 1. Nguyên tắc Cự ly Ưu tiên & Triệt tiêu Xung đột (Proximity Precedence & Conflict Shadowing)

1. **Hệ thống thiết kế của Project có quyền lực tối cao**:
   - Hệ thống thiết kế (Design System), UI Framework (Tailwind, MUI, Bootstrap, Vanilla CSS, Flutter, SwiftUI...), bảng màu, typography và kiến trúc thành phần được khai báo tại từng Project cụ thể luôn ở cự ly gần nhất và được AI xem xét trước tiên.
2. **Triệt tiêu mâu thuẫn**:
   - Khi có sự khác biệt hoặc mâu thuẫn giữa quy định của Project và Core (ví dụ: Core đề xuất một phong cách chung nhưng Project quy định cấm dùng hiệu ứng, hoặc Project yêu cầu sử dụng framework riêng biệt):
     - Chỉ thị của Project ở gần hơn sẽ áp đặt và triệt tiêu hoàn toàn điều khoản tương ứng ở Core.
     - AI chỉ kích hoạt các chỉ thị của Project kết hợp cùng các nguyên tắc nền tảng không xung đột từ Core (như tỷ lệ tương phản chữ, hỗ trợ bàn phím, trạng thái dữ liệu).

---

## 2. Hiệu năng Giao diện & Tối ưu Phản hồi Tương tác (Responsive & Non-Blocking UX)

1. **Phản hồi tức thì**:
   - Mọi thao tác của người dùng (click, gõ phím, chọn tùy chọn) phải có phản hồi thị giác ngay lập tức, không làm gián đoạn luồng công việc.
2. **Không lạm dụng hiệu ứng cản trở**:
   - Hiệu ứng chuyển động (animation/transition) chỉ phục vụ mục đích định hướng thị giác. Tuyệt đối không lạm dụng các hiệu ứng kéo dài làm chậm trễ thao tác của người dùng.
   - Nếu dự án có yêu cầu khắt khe về độ trễ (ví dụ: giao diện phẳng tối giản 0ms, loại bỏ animation trên thanh điều khiển), AI phải tuân thủ tuyệt đối quy định của dự án.

---

## 3. Tiêu chuẩn Khả năng Tiếp cận Phổ quát (Universal Accessibility - WCAG AA)

1. **Độ tương phản màu sắc**:
   - Bảo đảm tỷ lệ tương phản giữa chữ và nền đạt tối thiểu chuẩn WCAG AA (tối thiểu 4.5:1 cho văn bản thông thường, 3:1 cho văn bản lớn) để người dùng dễ đọc trong mọi điều kiện ánh sáng.
2. **Chỉ báo tiêu điểm (Focus Indicators)**:
   - Các phần tử tương tác (button, input, link, select) bắt buộc có chỉ báo tiêu điểm rõ ràng (ví dụ `focus-visible`) khi người dùng điều hướng bằng bàn phím.
3. **Tôn trọng sở thích giảm chuyển động**:
   - Hỗ trợ tùy chọn giảm chuyển động (`prefers-reduced-motion: reduce`) nhằm vô hiệu hóa hoặc giảm thiểu tối đa các hoạt họa chuyển động đối với người dùng nhạy cảm thị giác.

---

## 4. Phân cấp Thị giác & Trạng thái Dữ liệu Toàn vẹn (Visual Hierarchy & State Completeness)

1. **Phân cấp thông tin trực quan**:
   - Bố cục thông tin rõ ràng với thứ bậc thị giác mạch lạc: Phần tử chính (Primary), phần tử phụ (Secondary) và thông tin hỗ trợ (Subtle).
   - Sử dụng nhãn chữ ngữ nghĩa (Badge/Tag) kết hợp với màu sắc, không bao giờ dùng màu sắc đơn độc để biểu thị trạng thái quan trọng.
2. **Bảo đảm 4 trạng thái dữ liệu cốt lõi**:
   - Mọi khu vực hiển thị dữ liệu hoặc bảng biểu phải xử lý đầy đủ:
     - **Loading**: Chỉ báo đang nạp dữ liệu rõ ràng.
     - **Empty**: Thông báo trạng thái rỗng thân thiện, kèm gợi ý thao tác tiếp theo.
     - **Error**: Thông báo lỗi rõ ràng, có hướng dẫn hoặc nút thử lại.
     - **Success / Ready**: Trình bày dữ liệu hoàn chỉnh, dễ quét và dễ tra cứu.
