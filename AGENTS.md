# AGENTS.md — AgentsFullAI

## Phạm vi

Tài liệu này định nghĩa các quy tắc kỹ thuật, ranh giới kiến trúc và quy chuẩn phát triển riêng cho repository **AgentsFullAI**.
Quy tắc điều phối AI dùng chung được đóng gói độc lập trong skill `@model-router` (`.ai/model-router.md` và plugin `agentsfullai-local`), chỉ nạp theo cơ chế On-Demand khi có yêu cầu gọi router.
Khi người dùng yêu cầu áp dụng **"chuẩn `.ai`"** (hoặc đính kèm `fullstack` / `frontend` / `backend` từ nút Extension), AI bắt buộc nạp chuỗi điều phối `~/.gemini/config/.ai/rules/{fullstack,frontend,backend}.md` kết hợp tài liệu `.ai/` cục bộ của nhánh mục tiêu và chạy kiểm chứng CPU Harness (`run_project_checks`) trước khi kết thúc.
Chỉ đọc các tài liệu chuyên sâu khi tác vụ có liên quan trực tiếp.

---

## Mục tiêu dự án

- **Sản phẩm**: Nền tảng điều phối đa AI (OpenAI GPT, Anthropic Claude, Google Gemini), quản lý tài khoản, đo hạn mức Quota thời gian thực và đồng bộ hai chiều giữa Local Server và Chrome Extension.
- **Phạm vi**:
  - Backend Local Server (Fastify) phục vụ API điều phối, quản lý DB SQLite và cung cấp MCP Server cho Antigravity IDE.
  - Chrome Extension Manifest V3 kết nối In-Tab Bridge, đọc/ghi Quota tự động và giải quyết tác vụ AI trực tiếp trong tab trình duyệt.
  - Web Local Dashboard giao diện phẳng tối giản (Flat Minimalist) để người dùng theo dõi Quota, ghim tài khoản và cấu hình mô hình.

---

## Công nghệ và môi trường

- **Runtime**: Node.js (v24+ ESM bắt buộc).
- **Backend Framework**: Fastify (port 8787).
- **Database**: SQLite thuần thông qua `node:sqlite` (`DatabaseSync`), file cơ sở dữ liệu `data/bridge.db`.
- **Extension**: Chrome Extension Manifest V3 (Service Worker, In-Tab Scripting Executor, Bridge Poller).
- **Frontend Web Dashboard**: Vanilla JavaScript (Kiến trúc 3 tầng: Containers, Controllers, Utils) + Vanilla CSS Modular Hub (`index.css` tập hợp qua `@import`), hoàn toàn không phụ thuộc build bundler hay framework ngoài.
- **MCP Protocol**: `@modelcontextprotocol/sdk` (Stdio transport).

---

## Cấu trúc và file cốt lõi

Xem sơ đồ đầy đủ 5 phân hệ, danh mục file cốt lõi (bao gồm [gateway-registry.js](agents-ai-local/src/config/gateway-registry.js) — SSOT của **6 API Gateway** + Custom HTTPS Proxy) và hợp đồng bảo trì tại:
- [Bản đồ Kiến trúc Hệ thống Hiện tại (Living Architecture)](docs/ARCHITECTURE.md)
- [Danh mục Toàn bộ Tính năng & Hợp đồng Bảo trì](docs/FEATURES.md)

---

## Ràng buộc triển khai & Bất biến hệ thống

1. **Kiến Trúc Ghim Độc Tôn 1:1 Theo Hãng (Global Active Sticky + Per-Provider Sticky 1:1 = 3)**:
   - Hệ thống duy trì DUY NHẤT một tài khoản đang hoạt động (`ĐANG DÙNG`) tại một thời điểm tại khóa `global_sticky` trong `system_state`, đồng thời cho phép ghim dự phòng tối đa `1:1` cho mỗi hãng AI (`sticky_gemini`, `sticky_openai`, `sticky_claude` — tối đa 3 tài khoản ghim toàn hệ thống: `1 ĐANG DÙNG` + `2 ĐÃ GHIM`).
   - Chỉ Người dùng được ghim/đổi tài khoản thủ công trên Web Local, hoặc chuyển nhanh hãng đang hoạt động (giữa các tài khoản đã ghim sẵn) qua `Select Model → Orchestrator [Mod]` trong Antigravity IDE. Cấm round-robin, auto-rotation, fallback hay MCP tool tự đổi tài khoản.
   - Khi có direct execution lease hoặc bridge job `queued/running`, mọi thao tác đổi/hủy ghim, vô hiệu hóa, xóa hay reset session bị từ chối khẩn cấp.

2. **Bảo Toàn Trạng Thái Nguồn (Source-Aware Status Preservation)**:
   - Sử dụng cú pháp SQL nguyên tử `CASE WHEN source = 'user' THEN status ELSE ... END` trong `upsertGuarded` để bảo đảm hành động của người dùng không bao giờ bị worker ngầm ghi đè.

3. **Khóa Cứng Session Index Gemini (`user_prefix` `/u/N`)**:
   - `user_prefix` trong SQLite là nguồn sự thật duy nhất cho tài khoản Gemini. Tuyệt đối không tự ý gán hay fallback mặc định sang `/u/1`. Chỉ cập nhật khi Extension phát hiện URL tab thực.

4. **Bộ Điều Phối In-Tab Độc Lập (Self-Contained In-Tab Executor)**:
   - Script gửi prompt trên tab trình duyệt (ChatGPT, Claude, Gemini) phải hoàn toàn tự chứa (self-contained), không tham chiếu biến môi trường ngoài để tránh ô nhiễm context.

5. **Hợp Đồng ACK và Outbox Bền Vững**:
   - ACK thành công bắt buộc trả `task_id` chuẩn khớp chính xác; Outbox chỉ gửi lại kết quả đã hoàn thành của đúng job, không chạy lại prompt khi ACK gián đoạn.
   - Terminal delivery mâu thuẫn phải trả `JOB_TERMINAL_CONFLICT` và không ghi đè kết quả đầu tiên; nếu lỗi, phanh ngay và yêu cầu chỉ thị từ người dùng. Chi tiết: `model-router.md §3`.

6. **Phanh Nhanh, Không Gửi Trùng (Bounded Wait & Single Send)**:
   - Web/IDE giữ ngân sách 90s chờ + 15s recovery. API worker giữ tối đa 360s (`headersMs` 300s cho các HTTPS proxy gateway đã đăng ký) từ HTTP dispatch đầu tiên; riêng MCP `delegate_ai` trả sớm ở `150s` (`MCP_API_CALLER_WAIT_MS < 180s` của Anti IDE) với `job_id`/`request_id`/`awaiting_result` và không abort worker đang xử lý trên server.
   - Trong lượt xảy ra lỗi/timeout: cấm gọi lại `delegate_ai`, cấm fallback sang nguồn khác, dừng báo trạng thái/`job_id`. Sau lỗi chỉ tra cứu đọc trạng thái qua `get_delegate_job` (hỗ trợ `task_id`, `request_id` `req-...`, và mã `REQUEST ID` provider như `x-oneapi-request-id`) hoặc `get_bridge_job`. Chi tiết: `model-router.md §3`.

7. **Điều Tra Có Bằng Chứng (Evidence-First)**:
   - Không đọc/sửa mã trong chính lượt MCP vừa lỗi. Khi Người dùng yêu cầu chẩn đoán ở lượt mới: kiểm tra có mục tiêu theo thứ tự Response → SQLite → Log trước khi chuyển cho Router. Chi tiết: `model-router.md §5`.

8. **Session Binding Có Phạm Vi & Quota Không Suy Đoán**:
   - `bind-session` chỉ cập nhật khi request cung cấp đồng thời `workspace_id` và `ide_conversation_id`. OpenAI không có snapshot live hợp lệ phải mang trạng thái `unknown`. Phân loại rate limit duy nhất từ HTTP 429 hoặc error code chuẩn.

9. **Ranh Giới Executor Lease & Adapter Capability (ADR-008)**:
   - Caller hiện hành (Codex hoặc Antigravity IDE) giữ vai trò Control Plane & Workspace Executor. Harness ngoài ghim (Codex, Claude, Gemini) đảm nhiệm Reasoning/Plan/Review qua Capability-Driven Routing.
   - Bắt buộc duy trì `workspace_lease` gắn Fencing Token đơn điệu tăng để ngăn xung đột ghi đồng thời; profile Harness con mặc định Read-Only (`Hop Count = 1`).

10. **Chuẩn Hóa 16-Hex, Cặp Nguyên Tử & CAS Quarantine Gemini Web (Zero Session Loss)**:
    - Con trỏ Google Gemini (`response_id`, `choice_id`) và `conversation_id` bắt buộc tuân thủ chuẩn 16-hex, cắt hậu tố Angular `-xx`, lưu và gửi theo cặp nguyên tử.
    - Lỗi `BardErrorInfo` dùng CAS xóa con trỏ bị từ chối và bảo tồn nguyên vẹn `conversation_id`. Cấm tuyệt đối Gemini tự ý đổi thread mới (`GEMINI_THREAD_DIVERGED`).

11. **Khóa Miệng Phỏng Đoán & Phân Quyền Bộ Não — Chân Tay (ADR-009)**:
    - Trong các tác vụ ủy quyền qua `@model-router` (P1–P3): Caller hiện hành (Codex hoặc Anti IDE) giữ vai trò Chân Tay (đọc/sửa file, chạy lệnh/test, thu thập evidence); lập luận nguyên nhân gốc rễ và chỉ thị sửa lỗi thuộc độc quyền của Harness ngoài qua `operation: "reasoning"` hoặc `"review"`. (Khi làm việc native độc lập ngoài Router, Native tự do phân tích logic dựa trên bằng chứng).
    - **Cưỡng Chế Dispatch**: Khi người dùng chọn `Orchestrator [Mod]` trong `Select Model`, yêu cầu `@model-router` hoặc đính kèm `model-router.md`, caller bắt buộc phải dispatch qua MCP (`preflight_check` $\rightarrow$ `delegate_ai`), Native được tóm tắt, giải thích kết quả và gợi ý bước tiếp theo bên ngoài khung. Kết luận cho tác vụ đã ủy quyền phải đến từ Router.
    - **Speculation Lockout & Khóa Miệng Khi Phanh**: Cấm tuyệt đối Native tự quy kết nguyên nhân ra bên ngoài nếu không trích dẫn bằng chứng trực tiếp. Khi `preflight_check`/`delegate_ai` lỗi hoặc timeout, phanh ngay lập tức: xuất trình báo cáo lỗi theo Template chuẩn (mã lỗi, thông báo, Job ID), đưa ra các hướng lựa chọn hành động và DỪNG LỜI NGAY; cấm Native tự ý phân tích kiến trúc hay giải quyết bài toán gốc thay cho Bộ Não ngoài khi chưa có chỉ thị rõ ràng từ Người dùng. Chi tiết: `model-router.md §5`.

12. **Quy Chuẩn Tự Động Hóa Build & Bảo Vệ Mục Tiêu (Automated Build & Targeted Protection)**:
    - **Ranh giới Tuyệt đối Dev vs Release**: Toàn bộ mã nguồn môi trường phát triển (Dev) giữ nguyên 100% dạng ESM Vanilla JavaScript thô và HTML/CSS Modular Hub nguyên bản. Tuyệt đối không can thiệp mã hóa, minify hay đóng gói vào môi trường Dev.
    - **Cơ chế Kích hoạt Build**: Chỉ kích hoạt quy trình build khi người dùng chạy `npm run build` (hoặc `npm run build:check`) hoặc đưa ra chỉ thị rõ ràng ("build", "đóng gói", "tạo bản release").
    - **Quy trình Build 1 Chạm Tự Động**: Khi nhận yêu cầu build, Agent/Script tự động giải phóng tiến trình cũ (`taskkill /F /IM AgentsAI-Server.exe`), chạy chẩn đoán `diagnose.mjs`, bundle và đóng gói qua Node SEA (`AgentsAI-Server.exe` với `useCodeCache: true`), đóng gói VSIX cho Anti IDE & VSCode, và xuất bản trọn vẹn ra `Desktop/AgentsAI-Release`.
    - **Bảo tồn Git Release & Dữ liệu Thực tế**: Không tạo file `.zip`. Tự động giữ nguyên thư mục `.git`, thư mục dữ liệu `data/` (database SQLite lưu tài khoản & quota) và file `.env` an toàn trong thư mục release, tuyệt đối không xóa làm mất dữ liệu của người dùng khi build lại. Tự động đồng bộ database ban đầu từ Dev sang Release nếu Release chưa có dữ liệu.
    - **Tự động Phân giải Máy chủ Hoạt động Độc tôn (Active Instance Auto-Switching)**: Khi Fastify Server chạy (Build hoặc Dev), tự động đăng ký trạng thái và đường dẫn DB vào registry `~/.gemini/config/agents-ai-active-instance.json`. MCP Server trong IDE tự động phát hiện và kết nối đúng DB của máy chủ đang hoạt động thực tế. Bộ giám sát nhàn rỗi (`Idle Watcher`) tự khởi động lại MCP khi máy chủ chuyển đổi mà không cần người dùng thao tác thủ công.

---

## Quy chuẩn code & Kiến trúc dự án

### 1. Phân Tách Frontend Tri-Layer & CSS Modular Hub
- **Cấu trúc HTML**: Phân tách thành các khối component độc lập.
- **Cấu trúc CSS**:
  - File `agents-ai-local/public/dashboard/index.css` chỉ đóng vai trò Import Hub siêu nhẹ (~15 dòng) nạp các module qua `@import './styles/...';`.
  - Không viết CSS inline hoặc dồn cục vào một file lớn.
- **Cấu trúc JavaScript**:
  - `agents-ai-local/public/dashboard/utils/`: Hàm thuần tiện ích, không phụ thuộc DOM hoặc state.
  - `agents-ai-local/public/dashboard/containers/`: Renderer giao diện thẻ tài khoản chi tiết (`DocumentFragment` batch insertion).
  - `agents-ai-local/public/dashboard/controllers/`: Xử lý tương tác qua Event Delegation (`data-action`), debounce và gọi API.

### 2. Giao Diện Tối Giản Đạt Đỉnh (Flat Minimalist UI)
- Loại bỏ toàn bộ `transition`, `animation`, hiệu ứng phát sáng neon `box-shadow` và `transform: scale()` trên thanh điều khiển để tối ưu hóa hiệu năng phản hồi ($0\text{ms}$).
- Thanh trượt Mức suy luận (Reasoning Effort 1..6) có 6 mốc phân chia (Ticks 1..6), phản hồi click/hover mượt mà và tự khóa (`not-allowed`) khi ở chế độ Auto.

### 3. Tối Ưu Hóa & An Toàn Database (Zero Regression)
- **Composite Indexing**: Khai báo index phức hợp trên SQLite cho các truy vấn lọc kép (ví dụ: `account_id` + `created_at`) để duy trì độ phức tạp $O(\log N)$.
- **In-Memory Cache Auto-Pruning**: Bộ nhớ đệm (như `snlm0eCache`) phải dọn dẹp theo cơ chế On-Access nhằm giải phóng RAM, không dùng `setInterval` ngầm làm treo tiến trình Node.js.

### 4. Kiến Trúc Extension Chat Composer (Select Model `[Mod]`, Nút Tài Liệu AI & Nút Ngữ Cảnh)
- **Tích hợp `Select Model` (`Orchestrator <Model> <Effort> [Mod ⓘ] >`)**: Mục kích hoạt `@model-router` nằm trực tiếp trong menu `Select Model` của Antigravity IDE (cùng tooltip `ⓘ` đồng bộ native) với submenu 2 cấp (`[Gemini | GPT | Claude]` → `Model` → `Effort`), chuyển nhanh hãng/model/effort cho tài khoản đã ghim sẵn (1:1 theo hãng) và đồng bộ hai chiều với SQLite / Web Local.
- **Nút Tài Liệu AI & Nút Ngữ Cảnh độc lập**: Nút Tài liệu AI (nhãn mặc định `AGENTS`, đầu danh sách có `model-router` đính kèm nhanh Dual-Core 1 lượt, `fullstack` → submenu `frontend`/`backend`, tự dò `.ai/` nhánh con cấp 1–3 cho tài liệu thường) và Nút chọn Ngữ cảnh (`Low`, `Medium`, `High`, `Max`) hoàn toàn tách biệt khỏi Model và Effort native của Anti IDE; VS Code extension cô lập chỉ gắn nút Tài liệu AI (`documentOnly: true`).
- **Flat Minimalist UX & Chống xung đột tuần tự (Monotonic Sequence)**: Không dùng thanh trượt kéo để tránh trượt sai mức; menu popover sử dụng icon vector SVG Checkmark Lucide (`M20 6 9 17l-5-5`) và tự căn lề. Đánh số thứ tự `seq` tăng đơn điệu cho mỗi mutation nhằm loại bỏ 100% tình trạng phản hồi polling cũ/trễ ghi đè lên lựa chọn của người dùng.

---

## Lệnh phát triển và kiểm thử

*(Chi tiết lệnh kiểm thử từng tính năng xem tại [docs/FEATURES.md](docs/FEATURES.md).)*

| Mục đích | Lệnh đã xác minh | Điều kiện / Ghi chú |
| :--- | :--- | :--- |
| Kiểm tra cú pháp | `node --check <file_path>` | Chạy trước khi commit bất kỳ file JS nào |
| Chạy Server Fastify | `node src/server.js` | Thư mục làm việc: `agents-ai-local/`. Do Người dùng chủ động chạy |
| Đóng gói Bản Release | `npm run build` / `npm run build:check` | Đóng gói Node SEA + VSIX xuất ra `Desktop/AgentsAI-Release` (`build:check` chạy `doctor` trước) |
| Chẩn đoán Sức Khỏe Hệ Thống | `npm run doctor` (`node scripts/diagnose.mjs`) | Kiểm tra WAL, Account ghim, Probe, Lease, Linter, Core Parity (<500ms) |
| Chạy Test Suite Tổng thể | `npm run test:all` (`node scripts/run-tests.mjs`) | Toàn bộ script tích hợp + suite `node --test` trên DB test cô lập |
| Test Tách Miền (Nhanh & Cô Lập) | `npm run test:brain` / `test:router` / `test:xpiki` / `test:model` / `test:harness` / `test:gemini` / `test:codex` | Dùng `run-tests.mjs --group=...` (hỗ trợ gộp `--group=a,b`) |
| Kiểm tra Extension Chat Button | `node tools/antigravity-model-router-chat-button/checks/context-slider.cjs` | Chạy từ root (`6` checks độc lập trong `checks/`) |
| Vá Change Account IDE (v2.8+ → v2.10.0+) | `npm run patch:ide` (`node scripts/patch-agy-change-account.mjs`) | Tự vá tự động (Dual Auto-Heal) khi khởi động IDE Extension / Server; chạy tay khi cần ép vá |

---

## Tiêu chí hoàn thành thay đổi

- Không tự ý sửa mã nguồn nghiệp vụ khi chưa có yêu cầu cụ thể.
- **Không rút gọn mã test khi đang PASS (No Premature Test Refactoring)**: Không tự ý cắt bớt assertions, xóa fixture hoặc gộp các file test lớn đang chạy ổn định chỉ để làm ngắn mã nếu không có lỗi hoặc yêu cầu cụ thể.
- Mọi thay đổi logic JS bắt buộc phải vượt qua kiểm tra cú pháp `node --check`.
- Không đưa token, cookie, khóa API bí mật hoặc trạng thái tài khoản tạm thời vào tài liệu workspace.
- Bảo toàn nguyên vẹn tính nhất quán giữa Backend, SQLite, Extension và Frontend Dashboard.

---

## Tài liệu chuyên sâu

- [Bản đồ Kiến trúc Hệ thống Hiện tại (Living Architecture)](docs/ARCHITECTURE.md) — sơ đồ tổng thể workspace, 15 MCP tools, các phân hệ Backend/Frontend/Extension/IDE và bất biến giao tiếp.
- [Danh mục Toàn bộ Tính năng & Hợp đồng Bảo trì](docs/FEATURES.md) — bảng tổng kê mọi tính năng đang chạy, file nguồn, giới hạn cấm phá và lệnh kiểm thử tương ứng.
- [Hướng dẫn Chuẩn Tạo Tài liệu AI & Harness cho Mọi Dự án](docs/ai-and-harness-setup-guide.md) — Luật 3 Đích Đến, Mặc định Luôn Có Lõi (Thêm/Bớt) và chuẩn Hồ sơ Hiện trạng `docs/ARCHITECTURE.md` + `docs/FEATURES.md`.
- [Cẩm Nang Lệnh Slash (/goal, /boost, /teamwork...)](docs/slash-commands-guide.md) — tra cứu nhanh 3 nhóm lệnh slash và các combo thực chiến trong Antigravity IDE.
- [ADR-012: Phân Định Ranh Giới 3 Trụ Cột Harness — SubAgent — Tài Liệu AI & Chuyển Đổi Quy Tắc Voxen](plans/adr-012-harness-subagent-rule-division.md)
- [ADR-011: Thu Thập Ngữ Cảnh Bằng Máy & Thanh Mức Quét 4 Cấp Cho Mwapi](plans/adr-011-mwapi-context-discovery.md)
- [Kế hoạch Thu Thập Ngữ Cảnh Bằng Máy Cho Mwapi](plans/plan-mwapi-context-discovery.md)
- [Kế hoạch JIT Knowledge Engine & AST Linter](plans/plan-jit-knowledge-engine-ast-linter.md)
- [Hợp đồng bảo trì Xpiki Claude API Agentic](agents-ai-local/docs/xpiki-session-maintenance.md) — đọc trước khi sửa session, cache, tool/coverage hoặc timeout/lease của Xpiki.
- [Hợp đồng bảo trì Gemini IDE Live Quota](agents-ai-local/docs/gemini-ide-quota-maintenance.md) — đọc trước khi sửa quota IDE, OAuth quota, formatter hoặc nhãn Live; không phục hồi Snapshot thành Live.
- [Phiên Codex Desktop từ Web Local](agents-ai-local/docs/codex-app-sessions.md) — danh mục/cache/binding OpenAI IDE; chưa bật gửi/nhận khi chưa xác minh owner Desktop.
- [Nhật ký Nâng cấp v0.7.26 (Đã chốt)](changelog/CHANGELOG_v0.7.26.md) · [Bản trước v0.7.25 (Đã chốt)](changelog/CHANGELOG_v0.7.25.md) · [Bản đồ Workspace](workspace.manifest.json) · [Lịch sử Migration 2 tầng](.ai/RULE_GUIDE.md)

<!-- Hệ thống tác nhân AI: tên chung cho toàn bộ nền tảng.
Hệ thống/Backend: server, SQLite, định tuyến, quản lý tài khoản/quota và khóa an toàn.
Harness: cơ chế tổ chức vòng làm việc của model — cấp ngữ cảnh, điều phối công cụ, giới hạn ngân sách và lưu kết quả.
Công cụ — Tools: các thao tác cụ thể như đọc file, tìm mã, lấy diff, chạy kiểm tra.
Tác nhân phụ — Subagents: AI được giao một nhiệm vụ riêng, chẳng hạn rà soát ngữ cảnh hoặc kiểm tra Gemini. -->
