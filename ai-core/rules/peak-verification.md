---
id: peak-verification
title: "Quy trình Thẩm định Khép kín & Ngưỡng 99% — On-Demand Core"
version: "1.0.0"
kind: guidance
---

# Quy trình Thẩm định Khép kín & Ngưỡng 99% — On-Demand Core

Tài liệu này thiết lập vòng lặp tự kiểm tra khép kín trước khi AI báo cáo hoàn thành công việc, phối hợp với bộ kiểm tra tự động (Harness CPU Checkers / test suite của dự án) để tránh lỗi lặp lại hoặc báo PASS hời hợt.

---

## 1. Vòng lặp Tự Hiệu chỉnh Khép kín (Closed-Loop Verification)

Sau khi viết mới hoặc chỉnh sửa mã nguồn, AI **không dừng lại báo cáo ngay** mà phải hoàn tất chu trình:

`Thao tác sửa mã -> Rà soát SLS trên diff -> Chạy Harness/Test phù hợp -> Tự sửa triệt để lỗi & edge cases -> Chạy lại kiểm chứng -> Báo cáo trung thực`

---

## 2. Ngưỡng Chất Lượng Thực Tế (`>= 99%` / `9.9/10`)

Mọi tác vụ chỉnh sửa mã nguồn chỉ được coi là hoàn tất khi đáp ứng ngưỡng **tối thiểu 99% (`9.9/10`)**:
1. **Đúng phạm vi & Không lỗi cú pháp/logic:** Zero syntax/parse errors, zero silent catch mới, xử lý rõ trạng thái rỗng/lỗi/biên.
2. **Tuân thủ checker bắt buộc của dự án:** Không bỏ qua nhóm check được cấu hình cho dự án (`syntax` PASS đơn thuần không thay thế các checker chuyên sâu hay test suite thực tế). Chỉ dùng **Harness (`run_project_checks`) + linter + script/test cục bộ** — **không** tự kích hoạt full production build (`npm run build`, `next build`) trừ khi người dùng yêu cầu rõ.
3. **Không gây vỡ chéo:** Các module/màn hình dùng chung thành phần vừa sửa vẫn hoạt động bình thường.
4. **Dừng đúng lúc ở 99%:** Khi đã sạch lỗi thật và đạt >= 99% (`9.9/10`), chốt kết quả ngay; không đuổi theo 1% vi mô lý thuyết gây rườm rà mã nguồn.
5. **Trung thực về giới hạn:** Nếu chưa thể chạy một lớp kiểm tra (vd: cần server/môi trường thật hoặc build production), bắt buộc nêu rõ phạm vi chưa kiểm chứng thay vì suy đoán PASS.

