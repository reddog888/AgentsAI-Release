---
id: seo
title: SEO on-demand
---

# SEO

Chỉ áp dụng cho nội dung công khai khi được chọn. Không suy luận rằng trang
nội bộ phải public hoặc việc `noindex` tự tạo ra một cơ chế bảo mật.

- Dùng cấu trúc semantic, một H1 có ý nghĩa, heading tuần tự và tương tác có
  keyboard/accessibility hợp lệ.
- Metadata, canonical, Open Graph, structured data, alt text và URL phải lấy
  từ dữ liệu thật của project. Không chép placeholder, URL, ngày tháng hay
  schema ví dụ vào production.
- Chọn cơ chế render (SSR/static/client) và API metadata đúng theo stack/phiên bản đang dùng của project; không sao chép cấu hình từ framework hoặc phiên bản khác.
- Bảo vệ CLS qua kích thước/ratio media rõ ràng khi phù hợp. Kiểm chứng asset
  tồn tại trước khi đưa vào metadata hoặc JSON-LD.
- Xác nhận route public/protected/error bằng code hiện có; không dùng SEO để
  thay thế authorization, privacy hoặc security headers.

## Ma trận review

- Public: xác minh canonical tuyệt đối, locale/hreflang nếu thực dùng, OG và
  structured data đúng loại nội dung; BlogPosting không thay VideoObject.
- Protected / Internal (admin, dashboard, trang quản trị/thống kê nội bộ, `/auth/*`):
  auth là hàng rào truy cập; `noindex` chỉ là chỉ thị crawler. **Không nhồi nhét**
  SEO boilerplate công khai (JSON-LD Schema, `<h1>` ẩn nhồi từ khóa, FAQ/OG
  marketing thừa) vào các màn hình quản trị/nội bộ; chỉ giữ HTML gọn gàng,
  UX rõ ràng và semantic cơ bản hợp lệ.
- Error/404: giữ đúng HTTP status và chính sách index, không che lỗi bằng 200
  chỉ để vượt kiểm tra hoặc tận dụng cơ chế cache.
- Kiểm tra nested interactive, điều hướng không href, tên control rỗng,
  phần tử khối trong p, con trực tiếp của list và DOM id trùng. Checker hiện
  chưa bao phủ trọn bộ; cần render/accessibility test cho DOM thực tế.
- URL image/logo trong JSON-LD phải có asset hoặc endpoint thật; kiểm tra
  public path, dimensions/ratio và dữ liệu rỗng. Không tuyên bố điểm SEO 100
  chỉ dựa trên checklist hoặc lint.
