---
id: experience
title: Kinh nghiệm tích lũy dùng theo yêu cầu
---

# Experience

Chỉ áp dụng khi người dùng gọi `experience`. Đây là lớp kinh nghiệm bổ sung,
không thay thế `general`, `coding` hay `design`, và không được tự nạp toàn bộ
vào mọi yêu cầu.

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

- Tách fact đã quan sát khỏi phán đoán. Lint không chứng minh build/E2E.
- Chạy kiểm tra nhỏ nhất phù hợp thay đổi; báo rõ phần chưa chạy.
- Giữ comment/log có mục đích và các contract công khai trừ khi yêu cầu thay
  đổi chúng được nêu rõ.

## Kinh nghiệm theo stack — chỉ áp dụng khi project có React/Bootstrap

Các mục sau không áp đặt Bootstrap, Next.js hoặc kiến trúc Voxen lên project
không dùng chúng. Project override tường minh luôn ưu tiên phần kỹ thuật.

- Đối chiếu đồng thời JSX, SCSS và Bootstrap trước khi xóa wrapper/class.
  Gộp wrapper chỉ khi không mất padding, overflow, breakpoint, accessibility
  hoặc ownership của event/ref. Col là ô lưới; card có padding/giao diện riêng
  thường cần phần tử con, không được flatten máy móc.
- Gutter `g-*` thay cả X/Y; `gy-*` chỉ Y. Chỉ đổi khi trục X hiện tại đã đúng.
  Giữ `g-0` của bố cục chia sidebar hoặc CTA cần triệt gutter. Không biến
  `px-4`, giá trị margin âm hay một breakpoint thành hằng số phổ quát.
- Button điều hướng dùng `as={Link}` nếu component hỗ trợ hoặc dùng Link có
  style nút; button thao tác không có href. Không lồng hai control tương tác.
  Với React-Bootstrap Navbar.Toggle, kiểm tra prop `label` của phiên bản đang
  cài để cung cấp tên truy cập; không suy đoán từ tên prop ở thư viện khác.
- Action bar có thể dùng flex/wrap/gap trên cha; icon+text dùng gap phù hợp.
  Text-only không tự cần gap. Icon trong flex cần cân nhắc shrink; không thêm
  wrapper, width/height hoặc CSS mới khi utility có sẵn đáp ứng đúng yêu cầu.
- Reboot/theme có thể bị override. `strong`, `em`, margin của p, display của
  div không đủ để kết luận một utility là dư nếu chưa đọc cascade thực tế.
- Giữ scoped typography của CMS/rich HTML: nội dung sinh động không nhất thiết
  mang class Bootstrap. Không xóa selector h2/p/code chỉ vì JSX không có class.
- Tôn trọng token/theme, cấu trúc components/containers/contexts/hooks và
  nhóm class đang dùng của project; không tự chuyển taxonomy giữa các repo.
- Form: giữ cơ chế controlled/uncontrolled hiện hành, defaultValue không tự
  đồng bộ sau thay đổi nguồn; kiểm tra blur/submit và Enter/Shift+Enter theo UX.
- Media/clipboard cần user gesture phải gọi API đồng bộ trong handler trước
  await khi nền tảng yêu cầu; kết quả vẫn có thể bị trình duyệt từ chối.
  Hook phản hồi/debounce/throttle phải cleanup timer/listener khi unmount;
  blob URL chỉ revoke khi mọi consumer đã nhả, không khi UI còn sử dụng.
- date-fns: literal trong format cần quote, ví dụ `dd 'Thg' MM, yyyy`.
  Ngày địa phương không được biến thành ngày UTC bằng `toISOString().slice`
  nếu có nguy cơ lệch ngày; giữ precision giây khi nghiệp vụ cần.
- Class động: template literal phù hợp nhánh ngắn, array/filter/join phù hợp
  tổ hợp nhiều điều kiện. Không áp một ví dụ lịch sử thành lệnh refactor toàn repo.
- Ưu tiên CSS, JSX và hàm thuần trước thêm state/effect; hooks/memo chỉ thêm
  khi có nhu cầu vòng đời hoặc bằng chứng render. Không memo hóa theo khẩu hiệu.
- Command palette: kiểm tra focus, bàn phím và tránh giành shortcut khi đang
  nhập text. Debounce/throttle theo hành vi, không coi chúng là thay thế cleanup.

## Ngoại lệ phải giữ ở project

- Các workaround React 19/Next 16 cho notFound, hydration, script hoặc negative
  caching chỉ áp khi có repro và test status/cache. Không mặc định trả 200 cho
  mọi lỗi hay thay notFound trên mọi project.
- Màu thương hiệu, hover, PHN/SLS, thứ tự Box Model cụ thể và quy ước trình bày
  lấy từ tài liệu project được chọn; không suy diễn tên viết tắt hay sao chép
  quyết định của ToolAutoUpContent sang MimiMusic.
- Đây là phần hướng dẫn được bổ sung, không phải chứng nhận đã chuyển đủ mọi
  section nguồn. Giữ nguồn cũ đến khi inventory và delivery đã kiểm chứng.
