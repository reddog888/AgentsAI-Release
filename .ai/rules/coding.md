---
id: coding
title: "Chuẩn mực Kỹ thuật Mã Nguồn — Dự án AgentsFullAI"
extends: core:.ai/rules/coding.md
---

# Chuẩn mực Kỹ thuật Mã Nguồn — Dự án AgentsFullAI

Tài liệu này định nghĩa quy chuẩn viết mã kỹ thuật đặc thù cho dự án **AgentsFullAI**, kế thừa chuẩn lập trình phòng thủ từ Core và áp đặt các quy tắc riêng của dự án.

---

## 1. Môi trường & Quy chuẩn Ngôn ngữ

- **Backend runtime**: Node.js v24+ thuần ESM (`import` / `export`). Không trộn CommonJS vào backend; Extension Anti IDE vẫn giữ các module `.cjs` theo môi trường extension host hiện có.
- **Framework**: Fastify (port 8787).
- **Database**: SQLite thuần thông qua `node:sqlite` (`DatabaseSync`), chế độ WAL mode, tệp `data/bridge.db`.
- **Kiểm tra cú pháp**: Mọi file JS/MJS trước khi hoàn tất bắt buộc phải vượt qua `node --check <file_path>`.

---

## 2. Ràng buộc Kiến trúc & Tối ưu Cơ sở Dữ liệu

1. **Composite Indexing**:
   - Khai báo index phức hợp trên SQLite cho các truy vấn lọc kép (ví dụ: `account_id` + `created_at`) để duy trì độ phức tạp O(log N).
2. **In-Memory Cache Auto-Pruning**:
   - Bộ nhớ đệm (như `snlm0eCache`) phải dọn dẹp theo cơ chế On-Access nhằm giải phóng RAM, tuyệt đối không dùng `setInterval` ngầm làm treo tiến trình Node.js.
3. **Bảo toàn Trạng thái Nguồn (Source-Aware Status Preservation)**:
   - Sử dụng cú pháp SQL nguyên tử `CASE WHEN source = 'user' THEN status ELSE ... END` trong `upsertGuarded` để bảo đảm hành động của người dùng không bao giờ bị worker ngầm ghi đè.
