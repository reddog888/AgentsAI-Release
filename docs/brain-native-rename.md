# Đổi tên native từ Antigravity Brain

## Sử dụng

1. Mở Anti IDE, khởi động lại Local Server sau khi cập nhật mã và tải lại `/dashboard`.
2. Vào **Antigravity Brain Sync & Storage**, chọn **Đổi tên**, nhập tên mới rồi **Lưu tên**.
3. Đóng rồi mở lại **Past conversations / Search all convos** nếu popup đang giữ danh sách cũ.

Web đọc tên từ native summary, không tạo nhãn giả riêng. Phiên không khớp ID native,
IDE chưa kết nối hoặc phiên đang xử lý thì nút đổi tên bị khóa. Không tự chọn phiên gần nhất.

## Phạm vi

- Dùng Language Server cục bộ của Anti IDE, không dùng CDP, React fiber hoặc extension lịch sử.
- Chỉ gọi `UpdateConversationAnnotations` với một `cascadeIds`, `annotations: { title }`
  và `mergeAnnotations: true`; giữ metadata khác. Không sửa ID, transcript, artifact hoặc bundle IDE.
- Mỗi thao tác dùng một kết nối cố định, một request ID và tối đa một lần gửi lệnh ghi.
- Chỉ báo thành công khi đọc lại native summary thấy đúng tên mới. Không khẳng định popup
  đã cập nhật tức thì: popup đang mở có thể giữ dữ liệu cũ.
- RPC này là giao thức nội bộ đã đối chiếu schema phiên bản cài đặt, không phải API extension
  công khai. Nếu giao thức thay đổi hoặc không xác minh được, tính năng dừng và báo lỗi.
- Không gửi prompt AI, không đổi ghim, tài khoản, model hoặc quota.

## Sao lưu và kết quả chưa xác định

Nhật ký nằm tại `<thư mục chứa DB_PATH>/brain-title-backups/<request_id>.json`,
không nằm trong Brain. Với cấu hình mặc định là `agents-ai-local/data/brain-title-backups/`;
`data/` được Git bỏ qua. Nhật ký chỉ lưu ID, tên trước/sau và trạng thái, không lưu nội dung chat.

Ghi tên cũ xuống đĩa trước khi gọi native. Sau mất kết nối hoặc read-back chưa khớp,
trạng thái là `unconfirmed`; không tự gửi lại, đổi phiên hay tự hoàn tác. Hãy làm mới danh sách
để đối chiếu trước khi quyết định thao tác mới. Cùng request ID không được thực thi lần hai.

Tên cũ có thể được lấy từ `before_title` để người dùng đặt lại. Đây là sao lưu tiêu đề,
không phải sao lưu toàn bộ lịch sử. Phiên đã đổi tên không tự phục hồi khi gỡ tính năng.

## Hiệu năng danh sách

Giao diện dùng `include_quota=false&include_details=false`: không tính lại quota,
không đọc/đếm toàn bộ transcript. Chỉ stat các thư mục để sắp xếp, đọc tối đa
64 KiB đầu transcript của các phiên đang hiển thị, với tối đa 4 tác vụ I/O cùng lúc.
Metadata fallback có LRU tối đa 128 mục, kiểm tra size/mtime/ctime/inode trước khi
tái sử dụng và dọn trên truy cập; không watcher, polling hay timer chạy nền.
Tên và trạng thái native chỉ gộp request đang chạy, không giữ snapshot sau khi hoàn tất.

Nút **Làm mới danh sách** chỉ tải metadata Brain, không kích hoạt đồng bộ tài khoản/tab AI.
Danh sách không đổi thì không dựng lại DOM. Sau đổi tên, force refresh hủy read cũ
và bỏ phản hồi đến muộn, tránh ghi đè tên mới bằng dữ liệu trước thao tác.
API mặc định vẫn trả chi tiết/quota cho caller cũ; chỉ giao diện này chủ động bỏ hai phần.

## Kiểm tra cô lập

```sh
node --test src/test/brain-native-titles.test.mjs src/test/brain-title-ui.test.mjs src/test/brain-performance.test.mjs
```

Chạy từ `agents-ai-local/`. Các bài kiểm tra dùng state/HTTP giả và thư mục tạm,
không đổi tên phiên thật, không gọi AI hay đọc DB tài khoản thật.
