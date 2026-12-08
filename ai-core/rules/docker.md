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
- **Healthcheck & `depends_on` (`condition: service_healthy`):** Mọi service được tham chiếu qua `condition: service_healthy` bắt buộc phải khai báo khối `healthcheck:` tương ứng (Harness **`docker/depends-healthy-missing-healthcheck`**); trên image nền `alpine`, ưu tiên `wget --spider -q` (có sẵn qua BusyBox) thay vì `curl` trừ khi cài thêm `curl`.
- **Chuyển tách volume & Dọn dẹp Disk VPS an toàn:** Khi gộp dữ liệu sang thư mục đích đã tồn tại trên host, dùng `cp -af src/. dst/` (dấu `/.`, tránh `mv src dst` gây lồng `dst/src` và tránh `src/*` lỗi khi thư mục rỗng), đối chiếu số lượng file và kiểm tra service `healthy` trước khi xóa bản cũ, đồng bộ lại đường dẫn trong script backup. Khi giải phóng đĩa VPS, luôn soi trước bằng `df -h`, `docker system df`, `du -xh -d 1 /` (`-x` tránh quét vòng `overlayfs`); tuyệt đối **không** dùng `docker volume prune` hay `docker system prune --volumes` trên production (tránh xóa nhầm DB/SSL khi stack đang dừng), giữ lại vài image `<none>` gần nhất để rollback và khóa trần log hệ thống (`systemd-journald` `SystemMaxUse=200M`).
- **Tối ưu dung lượng Image & Tách ranh giới Volume Media ngay từ đầu (`public/be` vs `public/fe`):**
  - *Phân tách 3 tầng tài nguyên ngay từ thiết kế:*
    1. **Core App Assets nhẹ gắn chặt phiên bản code** (`favicon.ico`, font, âm báo hệ thống nhỏ `audios/`, logo/icon nền tảng và mọi asset được `import` tĩnh trong source code): giữ bên trong Docker image để container tự chạy trọn vẹn, không bao giờ lỗi `Module not found` lúc build và không mất công up tay lặt vặt.
    2. **Media tĩnh dung lượng lớn chỉ gọi qua đường dẫn chuỗi runtime** (`videos/` nặng, album ảnh gallery/đánh giá lớn ít đổi): loại trừ khỏi image ngay từ đầu qua `.dockerignore`, đặt trên host VPS tại nhánh riêng **`public/fe/`** và mount `volumes:` **đúng từng thư mục con ở chế độ `:ro`** (vd `./public/fe/videos:/app/public/videos:ro`, `./public/fe/imgs/<gallery>:/app/public/imgs/<gallery>:ro`) — **không** mount đè cả `/app/public` hoặc `/app/public/imgs` nếu trong image vẫn giữ `audios/` hoặc ảnh lõi (`logo`, `banner`, `slider`).
    3. **Dữ liệu & Media động do Backend lưu/upload:** tách riêng trên host VPS tại **`public/be/`** (`./public/be/imgs:/app/public/imgs`, `./public/be/videos:/app/public/videos`); `.dockerignore` của BE loại trừ `public/imgs/*` & `public/videos/*` (tạo sẵn khung thư mục rỗng bằng `mkdir -p` trong `Dockerfile` BE) để image sạch rác dev và backup dữ liệu sống chỉ nén đúng `public/be/`. *(Nếu nâng cấp dự án cũ đang chạy `./public/{imgs,videos}` cho BE lên `public/be/`, phải cập nhật đồng bộ `docker-compose.yml` trước khi khởi động lại tránh tạo thư mục rỗng.)*
  - *Rào chắn trước khi loại `public/...` khỏi `.dockerignore` FE:* Bắt buộc quét toàn source code chắc chắn **không có `import` tĩnh** trỏ vào thư mục sắp loại trừ; đảm bảo `Dockerfile` Stage runner không lỗi khi `COPY .../public` (chỉ loại thư mục con trong `.dockerignore` hoặc tạo rỗng bằng `mkdir -p`); đối chiếu đồng thời `docker-compose.yml` và reverse proxy (`/api*` vs `/*`) để tránh trỏ nhầm đường dẫn host giữa FE và BE. Kiểm chứng cấu hình qua Harness **`docker`**.
- Negative/stale cache phải có TTL, status/error semantics và test phục hồi.
  Workaround từng dự án không phải lý do che authorization hay lỗi upstream.
