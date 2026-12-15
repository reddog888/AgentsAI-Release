---
id: backend
title: "Chuẩn .ai Backend — On-Demand Core"
version: "1.0.0"
kind: guidance
---

# Chuẩn `.ai` Backend

> Bộ điều phối chuẩn `.ai` chuyên biệt cho **Backend** (Node.js, Fastify, Express, SQLite, MongoDB/Mongoose, API/CLI...). Chỉ nạp ngữ cảnh và bộ kiểm chứng Backend, tuyệt đối không kéo luật CSS/UI/SEO vào làm nhiễu phiên làm việc.

## 1. Định Vị & Chuỗi Nạp Backend (`[Dự án trước] -> [Lõi sau]`)

1. **Xác định đúng nhánh Backend** qua `<workspace>/AGENTS.md`: `.ai/` tại gốc (kho độc lập / `base`), nhánh con cấp 1–3 (`Backend*/.ai/`, `BE/**/.ai/`, `projects/**/<subproject>/.ai/`) hoặc gói con thực thi (`<subpackage>/.agentsfullai/project.json`). Chỉ làm việc trong nhánh Backend; không tự sửa chéo sang Frontend hay chạy `git`.
2. **Tầng Dự án** *(đọc các tệp thực sự tồn tại tại nhánh Backend)*:
   - `<backend>/AGENTS.md` (nếu có) và **`<backend>/.ai/SKILL.md`** (bắt buộc tra trước để tái sử dụng middleware xác thực, error handler tập trung, helper DB/validation/date và chuẩn contract API sẵn có).
   - `<backend>/.ai/rules/{coding,general}.md` (kèm `docker.md` khi chạm `Dockerfile*` / `docker-compose*` / `.dockerignore`).
   - `<backend>/.agentsfullai/project.json` và mục `scripts` trong `<backend>/package.json`.
3. **Tầng Lõi (`~/.gemini/config/.ai/rules/`)** *(trừ khi tệp dự án ghi `extends: none` hoặc `core: false`; điều khoản Dự án luôn thắng Lõi khi mâu thuẫn)*:
   - `ai-standards.md`, `peak-verification.md`, `experience.md`, `general.md`, `coding.md`.
4. **Khi ủy quyền qua `@model-router`**:
   - Transport hỗ trợ `selected_documents` (Claude API/Web, OpenAI API/Web/IDE, Gemini API): truyền `selected_documents: ["backend"]`, kèm `"skill"` (khi nhánh có `.ai/SKILL.md`) và `"docker"` nếu chạm cấu hình container.
   - Nếu `preflight_check` là `gemini` (`web` hoặc `ide`): **không** truyền `selected_documents` (tránh `DOCUMENT_DELIVERY_UNSUPPORTED`), tóm tắt ràng buộc Backend vào `constraints` / `native_summary`.

## 2. Trọng Tâm Thực Thi Bổ Khuyết (Ngoài Tầng Lõi)

- Mọi mutation nhiều bước hoặc cạnh tranh ghi phải nguyên tử (SQLite `BEGIN IMMEDIATE` + CAS, MongoDB/SQL transaction hoặc cập nhật kèm điều kiện trạng thái).
- Bảo đảm index phù hợp (đặc biệt composite index cho truy vấn lọc kép) và tránh truy vấn N+1.
- Ưu tiên `async/await` nhất quán thay cho chuỗi `.then().catch()` rải rác; mọi lỗi biết trước xử lý trong `try`, `catch` chỉ gọi error handler tập trung theo `coding.md`.

## 3. Chốt Chặn Kiểm Chứng Backend (`>= 99%` & Harness Backend)

1. Kiểm tra cú pháp (`node --check` trên mọi tệp JS/MJS/CJS vừa sửa và `JSON.parse` nếu sửa JSON).
2. Nếu MCP `run_project_checks` khả dụng: gọi `run_project_checks({ workspace_id: "<workspace đang mở hoặc gốc nhánh/gói Backend>", files: ["<đường dẫn tương đối tệp vừa sửa>"] })` (bỏ trống `checks` để tự ghép `.agentsfullai/project.json` của nhánh Backend: `syntax`, `security`, `backend`, `docker` khi chạm file Docker; khi có `task_id`/`fencing_token` từ `@model-router` thì giữ đúng `workspace_id` của lease), kết hợp chạy các script trong `<backend>/package.json` (`verify:*`, `harness:be*`, `harness:all`, `doctor`, unit/integration test liên quan) tới **0 lỗi thật**.
3. Đạt ngưỡng `>= 99%` theo `peak-verification.md` thì chốt ngay, không tinh chỉnh vi mô gây làm lố; báo rõ nếu chưa kiểm chứng trên tiến trình server thật hoặc môi trường triển khai thực tế.
