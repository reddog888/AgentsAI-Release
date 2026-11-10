---
id: docker
title: Docker on-demand
---

# Docker

Chỉ áp dụng khi tác vụ liên quan container/compose/deploy. Đọc Dockerfile,
compose, proxy và biến môi trường hiện có trước khi đề xuất.

- Phân biệt build-time public configuration với runtime server secret. Không
  đưa credential vào image, frontend bundle, log hay tài liệu.
- Phân biệt URL backend nội bộ container và public URL browser; kiểm tra proxy,
  port exposure, CSP và media origin theo cấu hình thật.
- Thay đổi `.env`, recreate/restart, build image, deploy hoặc xóa volume là
  thao tác vận hành: chỉ chạy khi người dùng yêu cầu rõ và nêu target cụ thể.
- Không dùng cache/ISR/fallback để che một lỗi 404 hoặc permission. Xác nhận
  status code và hành vi cache thực tế bằng test phù hợp.
- Luôn báo lệnh chỉ là đề xuất nếu chưa chạy; không nói container đã khỏe chỉ
  dựa trên file compose hợp lệ.

## Bài học triển khai có điều kiện

- Với Next.js, `NEXT_PUBLIC_*` thường được đóng vào bundle lúc build; thay
  env lúc runtime không tự cập nhật bundle cũ. Biến server còn phụ thuộc vị
  trí đọc và static rendering; không mặc định mọi biến server đều runtime.
- Restart container không cập nhật cấu hình env đã tạo container. Khi thay
  compose/env cần đánh giá recreate; khi thay build-time env cần rebuild.
  Caddyfile bind mount và cấu hình nạp vào image có cách cập nhật khác nhau;
  không bắt buộc force-recreate một cách máy móc cho mọi thay đổi.
- Phân biệt internal service URL với browser origin; kiểm tra CSP frame/media,
  blob và proxy theo tính năng. Không mở rộng CSP hoặc expose port vô điều kiện.
- ISR/negative cache phải có TTL, status/error semantics và test phục hồi.
  Workaround từng dự án không phải lý do che authorization hay lỗi upstream.
