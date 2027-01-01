# 📐 CẨM NANG CHUẨN HÓA TÀI LIỆU AI & HARNESS CHO MỌI DỰ ÁN

> **Mục tiêu**: Bảo đảm mọi AI (Native hoặc qua `@model-router`) tạo mới, tổ chức và vận hành **Tài liệu AI (`.ai/`)** và **Harness (`.agentsfullai/project.json`, `.ai/checks/`, `scripts/`)** đúng chỗ ngay từ đầu — áp dụng thống nhất cho **MỌI dự án** (HTML/CSS thuần, Node.js/Fastify, Next.js + Express, Python, Android...).

---

## 1. Công Thức Vàng Duy Nhất

Cả **Tài liệu AI** lẫn **Harness** đều vận hành theo **cùng một công thức thống nhất**:

$$\text{Thực chạy tại Dự án} = \big(\text{LÕI MẶC ĐỊNH LUÔN CÓ} - \text{Vài mục dự án tắt/bớt}\big) + \text{Phần dự án thêm riêng}$$

```text
  🧠 LÕI PHỔ QUÁT (~/.gemini/config/.ai/ + Harness Core: syntax, security, semantics...)
        │
        ├──[1. Dự án KHÔNG khai báo gì thêm]──► Dùng nguyên bản LÕI (chuẩn phổ quát)
        │
        ├──[2. Dự án CÓ file / cấu hình riêng]─► TỰ ĐỘNG GHÉP: [Dự án trước] + [Lõi sau]
        │      • Tài liệu AI: Chỉ viết phần THÊM hoặc GHI ĐÈ; Lõi tự đi kèm làm nền.
        │      • Harness: Bật nhóm Lõi cần dùng + `disabled_rules` (bớt) + script riêng (thêm).
        │
        └──[3. Trường hợp hiếm muốn TẮT HẲN Lõi]► Ghi tường minh `extends: none` hoặc `core: false`
```

---

## 2. Luật 3 Đích Đến (Bắt Buộc Kiểm Tra Trước Khi Tạo Bất Kỳ File Nào)

Trước khi tạo một tệp `.ai/rules/*.md` hay một bộ kiểm tra Harness mới, AI **bắt buộc trả lời tuần tự 3 câu hỏi sau** để đặt đúng kho, **tuyệt đối không đặt nhầm hoặc sửa chéo repo không liên quan**:

| Thứ tự kiểm tra | Phạm vi áp dụng | Đích đặt chuẩn (SSOT) | Hành vi nghiêm cấm |
| :---: | :--- | :--- | :--- |
| **Đích 1** | **Phổ quát mọi ngôn ngữ & mọi dự án** *(không phụ thuộc Next.js, HTML hay framework cụ thể)* | **Kho Lõi `AgentsFullAI/ai-core/`** hoặc **Harness Lõi (`agents-ai-local/src/checks/`)** $\rightarrow$ đồng bộ sang **`~/.gemini/config/.ai/`** | Không sao chép bản Lõi sang từng dự án con để sửa vặt. |
| **Đích 2** | **Dùng chung cho cả một dòng stack / hệ dự án có bộ khung gốc `main-setup`** *(ví dụ: mọi dự án Next.js dùng chung `apiClient`, Bảng CRUD, Bootstrap; hoặc bộ starter HTML/CSS thuần dùng chung)* | **Kho Git `main-setup` của đúng phía tương ứng** (`FE/main-setup` cho Frontend, `BE/main-setup` cho Backend: `.ai/`, `.agentsfullai/project.json`, `scripts/check-*.mjs` **sạch tên route riêng**), sau đó nhân bản/đồng bộ sang các dự án con | **CẤM tạo luật dùng chung chỉ ở 1 dự án con**; **CẤM nhét luật đặc thù của stack web/app vào `AgentsFullAI`**; **CẤM trộn luật Frontend (Bootstrap/UI) sang Backend**; **CẤM trỏ đường dẫn cứng xuyên repo**. |
| **Đích 3** | **Chỉ đặc thù cho duy nhất 1 dự án con** *(ví dụ: route riêng, từ điển class riêng, bảng miễn trừ `table-waivers.json`, hoặc tắt vài rule Lõi không hợp)* | **Ngay trong dự án con đó** (`.ai/rules/*.md`, `.agentsfullai/project.json`, `.ai/checks/*.json`, `scripts/check-*.mjs`) | Không đẩy ngược quy chuẩn cục bộ của 1 dự án lẻ lên `main-setup` hay Kho Lõi. |

---

## 3. Quy Chuẩn Tạo Tài Liệu AI (`.ai/` & `AGENTS.md`)

1. **Mặc định luôn kèm Lõi (Auto Core-Extend)**:
   - Khi dự án có tệp trùng ID với Kho Lõi (ví dụ `.ai/rules/coding.md`, `.ai/rules/design.md`), `core-resolver.js` **tự động nạp cả 2** theo thứ tự **`[Dự án trước] -> [Lõi sau]`**.
   - Điều khoản của Dự án luôn thắng các điều khoản Lõi mâu thuẫn (**Conflict Shadowing**); các điều khoản Lõi không mâu thuẫn vẫn tự động có hiệu lực.
   - **Lợi ích**: Dự án con không cần viết lại toàn bộ chuẩn mực lập trình/bảo mật/UX phổ quát; chỉ cần viết ngắn gọn **phần đặc thù thêm hoặc phần sửa lại so với Lõi**.
   - **Kích hoạt 1 chạm cho Native AI & `@model-router`**: Chọn mục **`fullstack`** trên nút Extension Chat Composer (click trực tiếp = kích hoạt cả Frontend + Backend; hover chọn riêng **`frontend`** [`frontend.md`] hoặc **`backend`** [`backend.md`]). Khuyến nghị thêm 1 câu lưới bảo hiểm vào `AGENTS.md` ở gốc mọi dự án (`main-setup`, `Mimimusic`, `Voxen`...):
     > *Khi người dùng yêu cầu "chuẩn `.ai`", tự nạp `~/.gemini/config/.ai/rules/{fullstack,frontend,backend}.md` kết hợp `.ai/SKILL.md`, `.ai/rules/*` của nhánh chạm tới và chạy Harness trước khi kết thúc.*
   - **Mẫu đầu file chuẩn `.ai/rules/<id>.md` tại Dự án / `main-setup`** *(giúp giữ đủ Lõi cả khi chạy qua `@model-router` lẫn khi bấm nút Extension chat với Native AI trực tiếp)*:
     ```markdown
     ---
     id: coding
     title: "Chuẩn lập trình — <Tên dự án hoặc main-setup>"
     kind: guidance
     ---

     > **Nền tảng Lõi**: Tự động ghép `~/.gemini/config/.ai/rules/coding.md` qua Router (khi dùng Native trực tiếp, đọc kèm tệp Lõi này; quy định của Project bên dưới luôn ưu tiên cao hơn).
     ```
     *(Nếu khai báo trường `kind:` trong YAML Frontmatter, chỉ dùng 1 trong 3 giá trị hợp lệ của JIT Indexer: `guidance`, `invariant`, hoặc `lint-enforced`.)*
2. **Cách tắt Lõi khi thực sự cần (Opt-Out)**:
   - Chỉ khi dự án có chủ đích thay thế hoàn toàn Lõi cho đúng tài liệu đó mới khai báo ở YAML Frontmatter:
     ```yaml
     ---
     id: design
     extends: none
     ---
     ```
     *(hoặc `core: false` — ngoại trừ `model-router` luôn giữ 1 bản theo cơ chế Dual-Core Authority).*
3. **Đồng bộ Kho Lõi ra máy**:
   - Chạy `node agents-ai-local/scripts/sync-router-core.mjs` (hoặc `npm --prefix agents-ai-local run doctor`) tại `AgentsFullAI` để đồng bộ byte-for-byte cả `model-router.md` lẫn toàn bộ `ai-core/` sang `~/.gemini/config/.ai/`.
4. **Quy tắc sạch trên Git**:
   - Trên bất kỳ `main-setup` hoặc dự án nào cần lưu bộ `.ai/` và `AGENTS.md` trên Git, phải kiểm tra `.gitignore` bảo đảm **không** chặn `.ai/`, `.agentsfullai/project.json`, `!.agentsfullai/knowledge/` (cùng `!.agentsfullai/knowledge/**`) và `AGENTS.md` (chỉ ignore `.agentsfullai/state/` hoặc các tệp trạng thái runtime tạm).
   - Tuyệt đối không chứa bí mật (`.env`, cookie, token) hoặc đường dẫn tuyệt đối trỏ sang thư mục dự án khác.

---

## 4. Quy Chuẩn Tạo Harness Cho Mọi Dự Án (`.agentsfullai/project.json`)

1. **Tự động kích hoạt theo cấu hình dự án**:
   - Khi gọi `run_project_checks({ workspace_id, task_id, fencing_token, files })` mà bỏ trống `checks`, Harness Lõi tự động:
     1. Giữ nền an toàn phổ quát `['syntax', 'security']` (tự động bật thêm `'backend'` trên dự án Node.js BE Express/Fastify/Koa/Hono/Mongoose, `'docker'` khi tệp mục tiêu là `Dockerfile*`/`.dockerignore`/`docker-compose*.yml`, và `'eslint'` nếu dự án có cài ESLint).
     2. Đọc `.agentsfullai/project.json` (tìm theo thứ tự `.agentsfullai/project.json` $\rightarrow$ `.ai/project.json` $\rightarrow$ `project.json`) để tự động gộp thêm các nhóm trong `checks` và `required_checks` (`semantics`, `style`, `seo`, `conventions`, `backend`, `docker`...), khớp 100% với chốt chặn `complete_hybrid_task`.
     3. **Hỗ trợ trực tiếp Workspace cha FullStack / Monorepo (cấp 1–3)**: Khi mở thư mục cha chứa nhiều nhánh con (`Frontend*/`, `Backend*/`, `FE/main-setup`, `BE/base`, `projects/App/App_Frontend`...), toàn bộ chuỗi `Extension -> Core Resolver -> run_project_checks -> complete_hybrid_task -> get_context -> Static Graph` tự động phân giải `package.json` (JSX `.js` qua `syntax:eslint`), `.agentsfullai/project.json`, `.ai/`, `jsconfig.json`/`tsconfig.json` theo đúng nhánh con sở hữu từng tệp và khóa phạm vi theo `contextFiles` để không rò rule giữa các dự án anh em.
2. **Bớt vài rule ở Lõi bằng `disabled_rules`**:
   - Nếu dự án muốn dùng một nhóm Lõi (ví dụ `style` hoặc `semantics`) nhưng muốn bỏ qua vài rule cụ thể không hợp với kiến trúc của mình, khai báo `"disabled_rules"` trong `.agentsfullai/project.json` (hỗ trợ cả wildcard như `"bootstrap/*"`).
   - **Bất biến an toàn**: Tuyệt đối không cho phép tắt các rule thuộc `syntax/*`, `security/*`, `io/*`, `checks/*` và `backend/catch-only-error-handler`.
3. **Thêm Harness riêng của dòng stack hoặc dự án con**:
   - Đặt script kiểm tra đặc thù (như kiểm tra API contract `@apiClient`, kiểm tra hằng số, kiểm tra schema riêng) vào `scripts/` ngay tại **`main-setup`** (nếu dùng chung cho cả dòng stack — Đích 2) hoặc tại **dự án con** (nếu chỉ dự án đó dùng — Đích 3), đồng thời cấu hình trong `package.json` (`npm run prebuild` / `check:*`).
4. **Khai báo Multi-Root Read-Only (`allowed_roots`) cho dự án FullStack đa nhánh (Fail-Closed)**:
   - Với dự án tách nhánh (`Backend` + `Frontend_NextJS14` + `docs`), khai báo thêm mục `"allowed_roots"` trong `.agentsfullai/project.json` (đặt tại nhánh con hoặc tại thư mục dự án cha 1 cấp có tham chiếu `primary`) để `@model-router` API được đọc đối chiếu hợp đồng FE ↔ BE qua cú pháp `@fe/...`, `@docs/...`:
     ```json
     {
       "allowed_roots": {
         "be": "./Backend",
         "fe": "./Frontend_NextJS14",
         "docs": "./docs"
       }
     }
     ```
   - **Bất biến bảo mật**: `delegate_ai.allowed_roots` chỉ được phép **thu hẹp tập con** từ danh sách đã tin cậy này; tuyệt đối không tự mở rộng sang thư mục anh em ngoài khai báo, chặn symlink/junction trỏ chéo giữa các root và giữ nguyên bộ lọc cấm `.env*`, `.git`, `token_vault`.

---

## 5. Ba Mẫu Chuẩn Áp Dụng Ngay Cho Từng Loại Dự Án

### Mẫu A: Dự án HTML / CSS / JS Thuần (Static Landing / Mini Web)
- **Tài liệu AI**: Vẫn giữ đủ khuôn 4 ngăn (`AGENTS.md`, `.ai/` mặc định fallback Lõi `~/.gemini/config/.ai/` hoặc thêm `.ai/rules/design.md` ghi bảng màu/font chữ riêng, kèm `docs/ARCHITECTURE.md` + `docs/FEATURES.md` bản rút gọn vài dòng).
- **`.agentsfullai/project.json`** *(chỉ bật thêm `"style"` khi kiểm tra `.css`/`.scss` hoặc khi dự án tự định nghĩa `.ai/checks/class-order.json`)*:
  ```json
  {
    "schema_version": 1,
    "project_id": "html-static-site",
    "checks": ["syntax", "security"],
    "required_checks": ["security"]
  }
  ```

### Mẫu B: Dự án Độc Lập Không Giống Web UI (Node.js / Fastify / CLI / Backend như `AgentsFullAI`)
- **Tài liệu AI**: `AGENTS.md` + các file `.ai/rules/{general,coding,design}.md` chỉ ghi quy chuẩn Fastify/SQLite/ESM/Flat-UI; Lõi phổ quát tự động ghép ở tầng sau.
- **`.agentsfullai/project.json`**: Bật `syntax`, `security`, `backend` (và `eslint` nếu dự án cấu hình ESLint), không bật `style`/`conventions` của UI web.

### Mẫu C: Hệ Dự Án Có Bộ Khung Gốc `main-setup` + Nhiều Dự Án Con (Next.js / Express...)
- **Tại `main-setup` (Đích 2 — lưu Git)**:
  - **Phía Frontend (`FE/main-setup`)**: Chứa bộ `.ai/rules/*.md` chuẩn chung của toàn stack web (bao gồm quy chuẩn CSS Variables `--[Component/Scope]-[State/Variant]-[Property]-custom`, `.field-error` & Zero Icon Shift) + `.ai/checks/class-order.json` chuẩn chung + `.agentsfullai/project.json` mẫu + `scripts/harness-fe-api.mjs` (viết sạch tổng quát, đọc prefix riêng từ config chứ không hardcode tên nghiệp vụ của 1 dự án con); Harness Core (`scss-checker.js`) tự bật `style/custom-var-state-order` và `style/undefined-custom-var` trên dự án Bootstrap / `Variables.scss`.
  - **Phía Backend (`BE/main-setup`)**: Chứa `.ai/rules/{general,coding}.md` + `.agentsfullai/project.json` (`syntax`, `security`, `backend`) + `middleware/error.js` chuẩn `defaultError` (`console.error` kèm `[timeString] [service]` phía Server, response `500` chỉ trả `service` + `timeString` cho Client, tách khỏi validation trong `try`) + `scripts/harness-be-routes.js` & `scripts/harness-be-code.js`.
- **Tại Dự án con (Đích 3 — ưu tiên cao nhất)**:
  - Kế thừa bộ `main-setup` vào chính repo của mình để chạy độc lập (Docker/CI/prebuild không phụ thuộc thư mục ngoài).
  - Bổ sung hoặc bớt phần khác biệt ngay tại `.ai/rules/*.md`, `.ai/checks/table-waivers.json`, `.ai/checks/class-order.json`, và `"disabled_rules"` trong `.agentsfullai/project.json`.

---

## 6. Quy Chuẩn Phối Hợp Subagents & Harness (Trụ Cột 1 + 2)

1. **Phân vai Subagents đúng ngữ cảnh (không lạm dụng token cho việc nhỏ)**:
   - **`DeepInvestigator` / `research` (Read-Only):** Dùng khi cần điều tra sâu nhiều module/luồng dữ liệu chéo (FullStack FE–BE, SSR/Docker, concurrency/race condition). Chỉ đọc mã, trích dẫn đường dẫn + dòng chính xác, không suy diễn ngoài code đã đọc.
   - **`DeepCoder` (Workspace Execution):** Dùng khi cần thi công đồng bộ nhiều file/lớp theo bản thiết kế đã chốt rõ (kết hợp `validate` ngay sau khi sửa). Không dùng cho tác vụ sửa 1–2 file cục bộ.
   - **`browser` / `/teamwork`:** Dùng cho kiểm thử giao diện trực tiếp trên Chrome hoặc kiểm toán đa vòng đối kháng cho hạng mục lớn.
2. **Kỷ luật Bắt buộc với Mọi Subagent & Executor**:
   - **Không đọc `.env*`, không tự chạy `git`**: Khi kiểm tra Docker/môi trường chỉ đọc tệp mẫu hoặc bộ lọc `KEY=xxx`, giữ nguyên comment nghiệp vụ, code khóa (`// 🔥 Đã đạt đỉnh...`), và cặp log `// console.log('check: ...')` / `// console.log('check re render')`.
   - **Chốt chặn Harness trước khi kết thúc**: Sau mọi lượt sửa mã (dù do AI chính hay Subagent thực hiện), **bắt buộc** chạy `run_project_checks` (bỏ trống `checks` để tự ghép từ `.agentsfullai/project.json`) **và** các script kiểm tra riêng của dự án (`npm run lint` / `harness:*` / `check:*`) cho tới khi 0 lỗi thật; **không** tự kích hoạt full production build nặng (`npm run build`, `next build`) trừ khi người dùng yêu cầu rõ.

---

## 7. Hồ Sơ Hiện Trạng Hệ Thống (`docs/ARCHITECTURE.md` & `docs/FEATURES.md` — Bền Vững 1–2 Năm)

Mọi dự án (dù nhỏ hay chạy dài 1–2 năm) **tự tạo và duy trì ngay trong repo của mình** đủ 4 ngăn tài liệu tách bạch (chỉ phần Lõi dùng chung tại `~/.gemini/config/.ai/` được đồng bộ sẵn trên máy) — không nhồi tính năng nghiệp vụ vào `.ai/SKILL.md` hay `AGENTS.md`:

| Thư mục / Tệp | Vai trò duy nhất (SSOT) | Quy tắc giữ gọn |
| :--- | :--- | :--- |
| **`AGENTS.md`** *(Root)* | **Luật chơi & La bàn**: nguyên tắc bất biến, lệnh chạy/test, và mục lục link sang `docs/`. | Luôn ngắn gọn để AI nạp đầu phiên; **không** liệt kê chi tiết hàng chục tính năng ở đây. |
| **`.ai/`** *(hoặc `.agents/`)* | **Luật code & Kho đồ nghề tái sử dụng** (`rules/*`, `SKILL.md` chứa UI components, hooks, utils dùng lại). | Chỉ sửa khi thêm/đổi **đồ nghề dùng chung** hoặc **quy chuẩn kỹ thuật**; tách khỏi danh sách tính năng nghiệp vụ. |
| **`docs/`** | **Bản đồ sự thật của hiện tại** (người + mọi AI đều đọc được):<br>1. `docs/ARCHITECTURE.md`: Sơ đồ tổng thể, các phân hệ, luồng dữ liệu chéo, phân quyền/môi trường.<br>2. `docs/FEATURES.md`: Tổng kê mọi tính năng đang chạy *(Mô tả · File FE/BE/DB · Bất biến cấm phá · Test/Spec)*. | **Khi xong 1 tính năng lớn**: cập nhật 3–4 dòng tương ứng vào `docs/FEATURES.md` (và `docs/ARCHITECTURE.md` nếu đổi cấu trúc). Khi vượt ~35–40 tính năng, giữ bảng tóm tắt ở `docs/FEATURES.md` và tách spec sâu vào `docs/features/*.md` hoặc `<subpackage>/docs/`. |
| **`plans/` & `changelog/`** | **Tương lai & Quá khứ**: ADR + plan *đang mở* (`plans/`); nhật ký từng phiên bản (`changelog/`). | Xong plan nào → chốt tóm tắt vào `docs/` & `changelog/`, rồi dọn plan cũ; **không** để `plans/` làm nguồn tra cứu hiện trạng. |

- **Áp dụng cho dự án FullStack tách 2 kho (FE + BE chung 1 Workspace cha)**:
  - Giữ nguyên `.ai/SKILL.md` và Harness riêng bên trong từng kho con (`FE/` và `BE/`) để build/CI/Docker chạy độc lập (không hardcode đường dẫn xuyên repo trong code/script).
  - Đặt **`docs/ARCHITECTURE.md` + `docs/FEATURES.md`** dùng chung ở thư mục Workspace cha (hoặc liên kết từ `AGENTS.md` ở gốc) để AI FullStack nhìn thấy ngay toàn bộ cầu nối FE ↔ BE ↔ DB ↔ Realtime mà không bị chia làm 2 nửa rời rạc.
  - Tài liệu mẫu tham chiếu ngay tại kho gốc: [ARCHITECTURE.md](./ARCHITECTURE.md) và [FEATURES.md](./FEATURES.md).
