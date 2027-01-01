---
id: fullstack
title: "Chuẩn .ai Fullstack (Frontend + Backend) — On-Demand Core"
version: "1.1.0"
kind: guidance
---

# Chuẩn `.ai` Fullstack (Frontend + Backend)

> Bộ điều phối chuẩn `.ai` cho cả **Frontend** và **Backend** trên mọi mô hình kho. Chỉ chạm 1 phía hãy chọn riêng `frontend` hoặc `backend` để tiết kiệm token; mọi nguyên lý chi tiết nằm ở Tầng Dự án và Tầng Lõi bên dưới (không lặp lại ở đây).

## 1. Định Vị Nhánh & Chuỗi Nạp Bắt Buộc (`[Dự án trước] -> [Lõi sau]`)

1. **Xác định đúng nhánh chạm tới** qua `<workspace>/AGENTS.md`:
   - Kho đơn (`.ai/` ở gốc, cấu hình Harness có thể nằm ở gói con như `<subpackage>/.agentsfullai/project.json`) hoặc tách kho / monorepo cấp 1–3 (`Frontend*/`, `FE/**/`, `projects/**/<subproject>/`, `Backend*/`, `BE/**/`).
   - Tác vụ chỉ chạm 1 phía thì chỉ nạp tài liệu của phía đó; tác vụ chéo Frontend–Backend đọc thêm `docs/ARCHITECTURE.md` và `docs/FEATURES.md` (nếu có). Không tự chạy `git`.
2. **Tầng Dự án** *(đọc các tệp thực sự tồn tại tại nhánh chạm tới)*:
   - `<branch>/AGENTS.md` (nếu tách riêng) và **`<branch>/.ai/SKILL.md`** (bắt buộc tra trước để tái sử dụng component, DataTable, API wrapper, hooks, middleware và biến CSS/SCSS sẵn có).
   - `<branch>/.ai/rules/{coding,general}.md` (+ `design.md`, `table.md`, `seo.md`, `ui-generator.md` khi chạm UI; + `docker.md` khi chạm file Docker; **không** tự đọc `<branch>/.ai/rules/experience.md` dung lượng lớn trừ khi được chọn riêng `experience` hoặc gỡ lỗi ca khó).
   - `<branch>/.agentsfullai/project.json` và mục `scripts` trong `<branch>/package.json`.
3. **Tầng Lõi (`~/.gemini/config/.ai/rules/`)** *(trừ khi tệp dự án ghi `extends: none` hoặc `core: false`; điều khoản Dự án luôn thắng Lõi khi mâu thuẫn)*:
   - `ai-standards.md`, `peak-verification.md`, `experience.md`, `general.md`, `coding.md` (kèm `design.md` khi chạm giao diện).
4. **Khi ủy quyền qua `@model-router`**:
   - Nếu `preflight_check` là transport hỗ trợ `selected_documents` (Claude API/Web, OpenAI API/Web/IDE, Gemini API): truyền `selected_documents: ["fullstack"]` (hoặc `["frontend"]` / `["backend"]` nếu chỉ chạm 1 phía), kèm `"skill"` (khi nhánh có `.ai/SKILL.md`) và ID rule chuyên biệt liên quan (`"table"`, `"seo"`, `"ui-generator"`, `"docker"`).
   - Nếu `preflight_check` là `gemini` (`web` hoặc `ide`): **không** truyền `selected_documents` (tránh `DOCUMENT_DELIVERY_UNSUPPORTED`), tóm tắt ràng buộc dự án vào `constraints` / `native_summary`.

## 2. Trọng Tâm Thực Thi Bổ Khuyết (Ngoài Tầng Lõi)

- **Frontend**: Không tạo mirror state dư thừa từ props/danh sách gốc; chỉ dùng `useMemo`/`useCallback` tại điểm nóng hoặc khi truyền vào component `memo`; với Vanilla JS gom cập nhật qua `DocumentFragment`, Event Delegation (`data-action`) và vá đúng node mục tiêu; dọn sạch listener/timer/`AbortController`/observer/blob URL khi đóng/unmount; giữ W3C HTML ngữ nghĩa (không lồng thẻ tương tác, không gắn `onClick` trần lên `div`/`span`, không `<a href="#">` giả nút) và đúng thứ tự `className`/biến CSS của dự án.
- **Backend**: Mutation cạnh tranh dùng SQLite `BEGIN IMMEDIATE` + CAS / DB transaction; bảo đảm composite index cho truy vấn lọc kép và tránh N+1; dùng `async/await` nhất quán thay cho chuỗi `.then().catch()` rải rác.

## 3. Chốt Chặn Kiểm Chứng (`>= 99%`, Harness & `JSDoc`/`@note`)

1. Kiểm tra cú pháp (`node --check` hoặc `tsc --noEmit`) và bảo đảm `JSDoc`/`@note` được bảo toàn, cập nhật khớp hành vi mới.
2. Nếu MCP `run_project_checks` khả dụng: gọi `run_project_checks({ workspace_id: "<workspace đang mở hoặc gốc nhánh chạm tới>", files: ["<đường dẫn tương đối tệp vừa sửa>"] })` (**truyền rõ `files`, bỏ trống `checks`** để tự ghép `checks`/`required_checks`/`disabled_rules` từ `.agentsfullai/project.json`; kiểm `verification_summary.skipped` không bỏ sót `required_checks`; khi có `task_id`/`fencing_token` từ `@model-router` thì giữ đúng `workspace_id` của lease). Kết hợp chạy các script an toàn trong `package.json` (`harness:*`, `check:*`, `doctor`, `lint`, unit test cô lập trong RAM/mock) tới **0 lỗi thật** — **tuyệt đối không** tự chạy `verify:*`/integration test ghi/xóa/kill-switch lên DB/Redis thật hoặc full production build.
3. Đối chiếu đủ `5/5 tiêu chí` và `Net-Value Gate` của `peak-verification.md` (gồm kỷ luật `"Hỏi ≠ Sửa"`): đạt chuẩn thì kết luận dứt khoát **`ĐẠT >= 99% — CHỐT DỪNG`** kèm 3 căn cứ & giới hạn chưa kiểm chứng, không tự sửa thêm khi không có bằng chứng `file:line` mới.
