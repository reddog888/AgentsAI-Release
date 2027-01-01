---
id: peak-verification
title: "Quy trình Thẩm định Khép kín & Ngưỡng 99% — On-Demand Core"
version: "1.2.0"
kind: guidance
---

# Quy trình Thẩm định Khép kín & Ngưỡng 99% — On-Demand Core

Tài liệu này thiết lập vòng lặp thẩm định khép kín và bộ tiêu chí ra quyết định dựa trên mã thực tế để xác định dứt khoát **khi nào phải làm tiếp** và **khi nào đã đạt `>= 99%` (`9.9/10`) để chốt dừng**, chống cả hai thái cực: báo PASS hời hợt hoặc sửa đi sửa lại không hồi kết.

---

## 1. Vòng lặp Thẩm định Khép kín Trên Cụm Mã Thực Tế

Sau khi viết mới hoặc chỉnh sửa mã nguồn, AI phải hoàn tất chu trình trước khi kết luận:

`Sửa mã -> Đối chiếu SLS trên tệp đích & mã liên quan trực tiếp -> Chạy Harness/Checker/Test phù hợp -> Vá triệt để lỗi thật -> Kiểm chứng lại -> Phán quyết Tiếp tục hoặc Chốt dừng`

- **Không chấm điểm cô lập một tệp rời rạc:** Mọi đánh giá `>= 99%` bắt buộc đối chiếu tệp vừa sửa với **các tệp liên quan trực tiếp trên đường chạy sống** (caller/callee, component/modal cha–con, hook state/cache/realtime dùng chung, hằng số/validation SSOT và hợp đồng API/DB).

---

## 2. Bộ 5 Tiêu Chí Đủ Để Chốt Đóng Băng (`>= 99%` / `9.9/10`)

Một hạng mục chỉ được chốt `>= 99%` (và **bắt buộc dừng ngay** khi đã thỏa mãn đủ cả 5 mục):

1. **Khép kín nghiệp vụ & đồng bộ mã liên quan:** Đúng phạm vi yêu cầu, zero syntax/parse errors, zero silent catch mới, xử lý rõ trạng thái rỗng/lỗi/biên; không còn kịch bản sai lệch dữ liệu, stale cache, race condition/double-submit, gọi API/truy vấn thừa khi dữ liệu không đổi, hoặc lệch trạng thái hiển thị giữa các màn hình/modal dùng chung luồng.
2. **Tái sử dụng SSOT, Tinh gọn thực chất, `JSDoc` & `@note`:**
   - Đã tận dụng constants, helpers, hooks, UI primitives, tokens và pattern sẵn có ở dự án/module anh em thay vì tự viết mới trùng lặp.
   - Không còn mirror state dẫn xuất thừa, nhánh chết, hoặc khối logic/mapping lặp thô (`>= 3` chỗ cùng cấu trúc) có thể gom gọn tự nhiên.
   - **Chuẩn `JSDoc` & `@note` (đầy đủ & khớp thực tế):** Hàm/hook/component/helper dùng chung hoặc xử lý nghiệp vụ mới tạo phải có `JSDoc` (`mục đích`, `@param`, `@returns`) và `@note` giải thích ngắn gọn **vì sao (*Why*)** cho các ràng buộc đặc biệt (concurrency, cache, múi giờ, tương thích ngược, mã khóa tạm); khi đổi hành vi phải cập nhật `JSDoc`/`@note` khớp mã mới.
   - **Phân biệt "Mã thừa" với "Độ dài hợp lệ":** Tệp dài do gom SSOT dùng chung cho nhiều nơi, phục vụ nhiều mục UI/nghiệp vụ thật trong cùng một luồng, hoặc bảo toàn `JSDoc` / `@note` / khối mã khóa tạm có chủ đích là **độ dài hợp lệ** — cấm cắt ngắn `JSDoc`/`@note`, cấm ép dòng giảm khả năng đọc, và cấm tách tệp con vụn vặt chỉ dùng 1 nơi để lấy số dòng đẹp hình thức.
3. **Xanh toàn bộ chốt chặn Harness & Kiểm thử bắt buộc của dự án:**
   - Gọi `run_project_checks({ workspace_id, files: [...] })` với danh sách `files` tường minh (mọi tệp vừa sửa + tệp liên quan bị ảnh hưởng) và **bỏ trống `checks`** để tự nạp đủ `checks` / `required_checks` / `disabled_rules` từ `.agentsfullai/project.json`.
   - Đọc `verification_summary` và chi tiết từng tệp: đạt `0` lỗi thật và **không** được chốt nếu bất kỳ mục nào thuộc `required_checks` bị `skipped` mà chưa xử lý/giải trình (`syntax` PASS đơn thuần không thay thế checker chuyên sâu).
   - Kết hợp chạy đủ linter, script kiểm tra hợp đồng (`check:*`, `harness:*`) và unit/isolated test cho các nhánh trạng thái phức tạp; báo riêng kết quả test đã thực sự chạy.
   - **Rào an toàn môi trường:** Ưu tiên checker tĩnh và unit test cô lập (mock / in-memory); **tuyệt đối không** chạy bộ test/`verify:*` có ghi, xóa, reset dữ liệu hoặc kích hoạt kill-switch lên DB/Redis/môi trường thật, và **không** tự chạy full production build (`npm run build`, `next build`, Docker build) trừ khi người dùng yêu cầu rõ.
4. **Không mở rộng giả định (Zero Speculative Work):** Mọi điểm nghi vấn còn lại chỉ là giả thuyết không có đường gọi sống (`Live-Reachability`) hoặc đòi hỏi thêm thư viện/kiến trúc ngoài phạm vi yêu cầu.
5. **Trung thực về giới hạn kiểm chứng:** Nêu rõ các lớp chưa kiểm chứng trực tiếp (ví dụ production build, trình duyệt/thiết bị thật, DB/môi trường thật) thay vì suy đoán PASS.

---

## 3. Luật Phán Quyết "Tiếp Tục" vs "Chốt Dừng" (Chống Lặp Vô Tận)

1. **Điều kiện BẮT BUỘC TIẾP TỤC SỬA:** Chỉ tiếp tục chỉnh sửa khi chỉ ra được **bằng chứng cụ thể (`file:line` + kịch bản lỗi/xung đột tái hiện được trên mã thực tế hoặc vị trí bỏ sót SSOT / lặp logic thô / lệch `JSDoc`-`@note`)** làm vi phạm mục `2.1`, `2.2` hoặc `2.3`.
2. **Phép thử Đáng Đánh Đổi (`Net-Value Gate`) trước mọi chỉnh sửa tinh gọn/tối ưu thêm:**
   - Chỉ thực hiện khi thay đổi đó **(a)** triệt tiêu lỗi/xung đột thực tế, **(b)** thay mã tự viết bằng SSOT sẵn có của dự án, hoặc **(c)** gom gọn khối lặp thật sự giúp dễ bảo trì hơn mà không làm rối luồng đọc.
   - Nếu chỉnh sửa chỉ giảm vài phần trăm số dòng hình thức, phát sinh prop-drilling/abstraction dùng 1 lần, hoặc tạo rủi ro hồi quy trên mã đã pass kiểm thử -> **BẮT BUỘC BỎ QUA & CHỐT DỪNG**.
3. **Kỷ luật khi Người dùng Hỏi hoặc Phản biện ("Hỏi ≠ Tự ý sửa mã"):**
   - Khi người dùng hỏi *"Chốt được chưa?"*, *"Còn tối ưu/tinh gọn được không?"* hoặc chuyển báo cáo phản biện chéo: AI phải đối chiếu SLS lại trên mã thực tế và mã liên quan trước.
   - Nếu mã hiện tại đã đạt đủ `5/5` tiêu chí ở Mục 2 và các phương án thay đổi khác không vượt qua `Net-Value Gate`: **phải trả lời dứt khoát `ĐẠT >= 99% — CHỐT DỪNG` kèm căn cứ trên mã thực tế, tuyệt đối không tự ý sửa lại mã chỉ để chứng tỏ có điều chỉnh**.
4. **Khung tự chốt ngắn (3 căn cứ trước khi đóng băng):** Khi kết luận `ĐẠT >= 99% — CHỐT DỪNG`, trình bày rõ: **(1)** cụm tệp đích & mã liên quan đã đối chiếu (gồm đồng bộ `JSDoc`/`@note`), **(2)** kết quả `run_project_checks` + scripts/tests đã thực sự chạy, và **(3)** lý do chốt theo `5/5` tiêu chí + `Net-Value Gate` cùng giới hạn chưa kiểm chứng.

