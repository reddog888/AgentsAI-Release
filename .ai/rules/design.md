---
id: design
title: "Quy chuẩn Thiết kế Giao diện Web Dashboard — Dự án AgentsFullAI"
extends: core:.ai/rules/design.md
---

# Quy chuẩn Thiết kế Giao diện Web Dashboard — Dự án AgentsFullAI

Tài liệu này định nghĩa quy chuẩn thiết kế giao diện cho Web Local Dashboard của dự án **AgentsFullAI**, kế thừa các nguyên tắc tiếp cận từ Core và áp đặt triệt tiêu các hiệu ứng hoạt họa theo yêu cầu hiệu năng cực hạn.

---

## 1. Giao diện Phẳng Tối Giản Đạt Đỉnh (Flat Minimalist — 0ms Latency)

1. **Triệt tiêu hoàn toàn hiệu ứng chuyển động trên Control Bar**:
   - Loại bỏ toàn bộ `transition`, `animation`, hiệu ứng phát sáng neon `box-shadow` và `transform: scale()` trên thanh điều khiển để đạt tốc độ phản hồi tức thì ($0\text{ms}$).
   - *Nguyên tắc Triệt tiêu Xung đột*: Yêu cầu này triệt tiêu hoàn toàn mọi hướng dẫn bổ sung animation chuyển cảnh từ Core.
2. **Thanh trượt Mức suy luận (Reasoning Effort Slider)**:
   - Có đúng 6 mốc phân chia (Ticks 1..6), phản hồi click/hover mượt mà và tự khóa (`cursor: not-allowed`) khi ở chế độ Auto.

---

## 2. Kiến trúc CSS Modular Hub

1. **Hub tập hợp duy nhất**:
   - File `public/dashboard/index.css` chỉ đóng vai trò Import Hub siêu nhẹ (~15 dòng), nạp các module CSS qua `@import './styles/...';`.
   - Cấm viết CSS inline hoặc dồn cục vào một file lớn.
2. **10 Module CSS chuyên biệt**:
   - Phân tách theo đúng danh mục: `variables.css`, `base.css`, `sidebar.css`, `header.css`, `stats.css`, `accounts.css`, `badges.css`, `modal.css`, `ide-quota.css`, `sync-panel.css`.

---

## 3. Kiến trúc Frontend 3 Tầng (Vanilla JS)

1. **Utils (`public/dashboard/utils/`)**: Hàm thuần tiện ích, định dạng chuỗi, tính toán quota, hoàn toàn không phụ thuộc DOM hoặc state.
2. **Containers (`public/dashboard/containers/`)**: Renderer giao diện thẻ tài khoản, thống kê quota, sử dụng `DocumentFragment` batch insertion tối ưu hóa render.
3. **Controllers (`public/dashboard/controllers/`)**: Xử lý tương tác qua Event Delegation (`data-action`), debounce và gọi API Fastify.
