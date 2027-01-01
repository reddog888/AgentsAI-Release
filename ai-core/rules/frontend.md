---
id: frontend
title: "Chuẩn .ai Frontend — On-Demand Core"
version: "1.1.0"
kind: guidance
---

# Chuẩn `.ai` Frontend

> Bộ điều phối chuẩn `.ai` chuyên biệt cho **Frontend**. Chỉ nạp ngữ cảnh và bộ kiểm chứng Frontend, tuyệt đối không kéo luật Database/Server vào làm nhiễu phiên làm việc.

## 1. Định Vị & Chuỗi Nạp Frontend (`[Dự án trước] -> [Lõi sau]`)

1. **Xác định đúng nhánh Frontend** qua `<workspace>/AGENTS.md`: `.ai/` tại gốc (kho độc lập / `main-setup`) hoặc nhánh con cấp 1–3 (`Frontend*/.ai/`, `FE/**/.ai/`, `projects/**/<subproject>/.ai/`). Chỉ làm việc trong nhánh Frontend; không tự sửa chéo sang Backend hay chạy `git`.
2. **Tầng Dự án** *(đọc các tệp thực sự tồn tại tại nhánh Frontend)*:
   - `<frontend>/AGENTS.md` (nếu có) và **`<frontend>/.ai/SKILL.md`** (bắt buộc tra trước để tái sử dụng component, DataTable/FormTable, modal, toast, API wrapper, hooks, formatters và biến CSS/SCSS sẵn có).
   - `<frontend>/.ai/rules/{design,coding,general,table}.md` (kèm `seo.md` khi chạm trang công khai, `ui-generator.md` khi dựng UI mới; **không** tự đọc `<frontend>/.ai/rules/experience.md` dung lượng lớn trừ khi được chọn riêng `experience` hoặc gỡ lỗi ca khó).
   - `<frontend>/.agentsfullai/project.json` và mục `scripts` trong `<frontend>/package.json`.
3. **Tầng Lõi (`~/.gemini/config/.ai/rules/`)** *(trừ khi tệp dự án ghi `extends: none` hoặc `core: false`; điều khoản Dự án luôn thắng Lõi khi mâu thuẫn)*:
   - `ai-standards.md`, `peak-verification.md`, `experience.md`, `general.md`, `design.md`, `coding.md`.
4. **Khi ủy quyền qua `@model-router`**:
   - Transport hỗ trợ `selected_documents` (Claude API/Web, OpenAI API/Web/IDE, Gemini API): truyền `selected_documents: ["frontend"]`, kèm `"skill"` (khi nhánh có `.ai/SKILL.md`) và `"table"`, `"seo"`, `"ui-generator"` khi chạm tới.
   - Nếu `preflight_check` là `gemini` (`web` hoặc `ide`): **không** truyền `selected_documents` (tránh `DOCUMENT_DELIVERY_UNSUPPORTED`), tóm tắt ràng buộc Frontend vào `constraints` / `native_summary`.

## 2. Trọng Tâm Thực Thi Bổ Khuyết (Ngoài Tầng Lõi)

- Không tạo mirror state dư thừa từ props/danh sách gốc; chỉ `useMemo`/`useCallback` tại điểm nóng hoặc khi truyền vào component `memo`.
- Với DOM thuần (Vanilla JS): gom cập nhật qua `DocumentFragment`, Event Delegation (`data-action`) và vá đúng node mục tiêu thay vì dựng lại toàn cây DOM.
- Dọn sạch `addEventListener`, `setTimeout`/`setInterval`, `AbortController`, `ResizeObserver`/`MutationObserver` và `URL.createObjectURL` khi đóng/unmount.
- Giữ W3C HTML ngữ nghĩa (không lồng thẻ tương tác, không gắn `onClick` trần lên `div`/`span` thiếu keyboard/role, không `<a href="#">` giả nút, không trùng `id`) và tuân thủ thứ tự `className`/biến CSS của dự án.

## 3. Chốt Chặn Kiểm Chứng Frontend (`>= 99%`, Harness FE & `JSDoc`/`@note`)

1. Kiểm tra cú pháp & kiểu (`node --check`, `tsc --noEmit` hoặc ESLint cục bộ) và bảo đảm `JSDoc`/`@note`/log có chủ đích được bảo toàn, cập nhật khớp mã mới.
2. Nếu MCP `run_project_checks` khả dụng: gọi `run_project_checks({ workspace_id: "<workspace đang mở hoặc gốc nhánh Frontend>", files: ["<đường dẫn tương đối tệp vừa sửa>"] })` (**truyền rõ `files`, bỏ trống `checks`** để tự ghép `checks`/`required_checks`/`disabled_rules` từ `.agentsfullai/project.json` của nhánh Frontend; kiểm `verification_summary.skipped` không lọt `required_checks`; khi có `task_id`/`fencing_token` từ `@model-router` thì giữ đúng `workspace_id` của lease). Kết hợp chạy các script trong `<frontend>/package.json` (`check:*`, `harness:fe*`, `harness:api*`, `lint`, unit test cô lập) tới **0 lỗi thật** (không tự chạy `next build`/`npm run build`).
3. Đối chiếu đủ `5/5 tiêu chí` và `Net-Value Gate` của `peak-verification.md` (gồm kỷ luật `"Hỏi ≠ Sửa"`): đạt chuẩn thì kết luận dứt khoát **`ĐẠT >= 99% — CHỐT DỪNG`** kèm 3 căn cứ & giới hạn chưa kiểm chứng trên trình duyệt thật hoặc production build.
