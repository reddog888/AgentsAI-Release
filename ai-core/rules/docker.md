---
id: docker
title: Docker on-demand
---

# Docker

Chỉ áp dụng khi tác vụ liên quan container/compose/deploy. Đọc Dockerfile,
compose, proxy và danh sách `Key` cấu hình (dạng `KEY=xxx`) trước khi đề xuất.

- Phân biệt build-time public configuration với runtime server secret. Không
  đưa credential vào image, frontend bundle, log hay tài liệu. **Nghiêm cấm**
  AI Native và Model Router mở đọc trực tiếp tệp nhạy cảm (`.env*`, credentials);
  khi cần đối chiếu cấu hình `.env*`, **chỉ được xem/đọc hiểu `Key` và mọi
  `Value` bắt buộc phải che thành `xxx`** (từ tệp mẫu hoặc bộ lọc chỉ xuất
  `KEY=xxx` để `Value` thật không đi vào ngữ cảnh AI).
- Phân biệt URL backend nội bộ container và public URL browser; kiểm tra proxy,
  port exposure, CSP và media origin theo cấu hình thật.
- Thay đổi `.env`, recreate/restart, build image, deploy hoặc xóa volume là
  thao tác vận hành: chỉ chạy khi người dùng yêu cầu rõ và nêu target cụ thể.
- Không dùng cache/fallback tạm thời để che lỗi 404 hoặc permission. Xác nhận
  status code và hành vi cache thực tế bằng test phù hợp.
- Luôn báo lệnh chỉ là đề xuất nếu chưa chạy; không nói container đã khỏe chỉ
  dựa trên file compose hợp lệ.

## Bài học triển khai có điều kiện

- Với ứng dụng frontend build tĩnh/bundle, các biến public env được đóng gói
  lúc build sẽ không tự cập nhật khi chỉ thay env lúc runtime. Nếu mã dùng
  fallback mặc định (như `|| 'dev'`), bước build image bắt buộc truyền rõ
  build-arg môi trường đích (vd `vps`/`prod`) để tránh đóng gói nhầm chế độ dev.
  Biến server còn phụ thuộc vị trí đọc và ngữ cảnh render; không mặc định mọi
  biến đều đọc ở runtime.
- Luôn đối chiếu đúng thư mục compose/proxy triển khai thực tế (thay vì thư
  mục template minh họa), kiểm tra runner stage được nạp `env_file` hoặc
  biến runtime động, và kiểm tra cơ chế cache `fetch`/ISR ở chính lớp loader
  (như `next: { revalidate }`) trước khi kết luận trang thiếu ISR hoặc build bị 404.
- Restart container không cập nhật cấu hình env đã tạo container. Khi thay
  compose/env cần đánh giá recreate; khi thay build-time env cần rebuild.
  File cấu hình bind mount và cấu hình nạp vào image có cách cập nhật khác nhau;
  không bắt buộc force-recreate một cách máy móc cho mọi thay đổi.
- Phân biệt internal service URL với browser origin; kiểm tra CSP frame/media,
  blob và proxy theo tính năng. Không mở rộng CSP hoặc expose port vô điều kiện.
  Khi backend bật `trust proxy`, reverse proxy phải chuyển tiếp đủ `Host`,
  `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto` trên cả `/api*` lẫn `/ws*`.
- Cấu hình giới hạn log container (`json-file` `max-size`/`max-file`) tránh đầy ổ
  đĩa, giữ `HOSTNAME=0.0.0.0` cho runtime server trong container khi cần bind mọi
  interface, và không đưa vào `.dockerignore` các thư mục config mà `prebuild`
  trong Stage build cần đọc.
- Negative/stale cache phải có TTL, status/error semantics và test phục hồi.
  Workaround từng dự án không phải lý do che authorization hay lỗi upstream.
