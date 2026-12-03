# AGENTS.md — AgentsFullAI

## Phạm vi

Tài liệu này định nghĩa các quy tắc kỹ thuật, ranh giới kiến trúc và quy chuẩn phát triển riêng cho repository **AgentsFullAI**.
Quy tắc điều phối AI dùng chung được đóng gói độc lập trong skill `@model-router` (`.ai/model-router.md` và plugin `agentsfullai-local`), chỉ nạp theo cơ chế On-Demand khi có yêu cầu gọi router.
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

| Đường dẫn | Trách nhiệm |
| :--- | :--- |
| `agents-ai-local/src/server.js` | Entry point máy chủ Fastify (Port 8787), đăng ký routes, plugins và lifecycle |
| `agents-ai-local/src/mcp/server.js` | MCP Server `agents-ai-local` cung cấp công cụ điều phối AI (`delegate_ai`, `preflight_check`...) |
| `agents-ai-local/src/db/client.js` | Quản lý kết nối SQLite `DatabaseSync`, WAL mode và schema migrations |
| `agents-ai-local/src/config/gateway-registry.js` | Single Source of Truth cho 5 API Gateway, `headersMs` và ma trận Prompt Cache `5m`/`1h` |
| `agents-ai-local/src/quota/ide-host-discovery.js` | Triple-Guard phát hiện host IDE/App & CSRF token v2.8+/v2.35.2+ (CLI, C# PEB `AgyEnv`, Daemon Hub theo PID) |
| `agents-ai-local/src/pool/account-manager.js` | Quản lý vòng đời tài khoản, cooldown, token rolling window và logic Sticky ghim |
| `agents-ai-local/src/guard/preflight.js` | Kiểm tra tiền trạm siêu tốc (<5ms) trạng thái server, tài khoản ghim và quota an toàn |
| `agents-ai-local/src/providers/` | Client giao tiếp đa AI: OpenAI Web/API, Claude Web/API, Gemini Web |
| `agents-ai-local/src/providers/gemini/cursor-sanitizer.js` | Chuẩn hóa định danh 16-hex, cắt hậu tố DOM Angular và ép cặp con trỏ nguyên tử (Atomic Pair) |
| `chrome-extension/bg/worker/bridge-poller.js` | Service Worker poller liên tục nhận task từ Fastify server |
| `chrome-extension/bg/worker/gemini-tab-executor.js` | In-Tab Scripting Executor tự chứa cho Google Gemini Web (`inTabGeminiExecutor`) |
| `chrome-extension/bg/bridge-task-runner.js` | Bộ điều phối thực thi nhiệm vụ In-Tab vào trang chat web |
| `chrome-extension/bg/quota/quota-parser.js` | Bộ bóc tách hạn mức Quota từ DOM và response mạng của AI Provider |
| `tools/antigravity-model-router-chat-button/extension/host/settings-injector.cjs` | Runtime CDP Injector tiêm tùy chọn Change Account vào Settings iframe và bắt sự kiện |
| `agents-ai-local/public/dashboard/index.html` & `app.js` | Giao diện Web Dashboard điều khiển Quota và cấu hình tài khoản |
| `agents-ai-local/public/dashboard/styles/` | 10 module CSS chuyên biệt (Variables, Base, Sidebar, Header, Stats, Accounts, Badges, Modal...) |
| `agents-ai-local/public/dashboard/containers/` | Render component UI (`account-card.js`, `accounts.js`, `ide-quota.js`, `stats-grid.js`) |
| `agents-ai-local/public/dashboard/controllers/` | Xử lý sự kiện và API mutations (`accounts.js`, `modal.js`, `stats.js`, `sync-bridge.js`) |
| `agents-ai-local/public/dashboard/utils/` | Tiện ích thuần (`utils.js`, `quota-utils.js`) |

---

## Ràng buộc triển khai & Bất biến hệ thống

1. **Kiến Trúc Ghim Đơn Toàn Cục (Global Single Sticky)**:
   - Hệ thống chỉ duy trì DUY NHẤT một tài khoản mang trạng thái "Đang Dùng" tại một thời điểm trên toàn bộ các provider, lưu tại `global_sticky` trong `system_state`.
   - Chỉ Người dùng được đổi tài khoản bằng thao tác **Ghim/Sử Dụng** thủ công trên Web Local. Cấm round-robin, auto-rotation, fallback hay MCP tool tự đổi tài khoản.
   - Khi có direct execution lease hoặc bridge job `queued/running`, mọi thao tác đổi/hủy ghim, xóa hay reset session bị từ chối khẩn cấp.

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
   - Web/IDE giữ ngân sách 90s chờ + 15s recovery. API caller chờ tối đa 360s (headersMs 300s cho Mwapi/Xpiki) từ HTTP dispatch đầu tiên; hết hạn chỉ trả `jobId/awaiting_result` chứ không abort worker đang xử lý trên server.
   - Trong lượt xảy ra lỗi/timeout: cấm gọi lại `delegate_ai`, cấm fallback sang nguồn khác, dừng báo trạng thái/jobId. Sau lỗi chỉ tra cứu đọc trạng thái qua `get_delegate_job`/`get_bridge_job`. Chi tiết: `model-router.md §3`.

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
    - **Cưỡng Chế Dispatch**: Khi người dùng yêu cầu `@model-router` (hoặc đính kèm `model-router.md`), caller bắt buộc phải dispatch qua MCP (`preflight_check` $\rightarrow$ `delegate_ai`), Native được tóm tắt, giải thích kết quả và gợi ý bước tiếp theo bên ngoài khung. Kết luận cho tác vụ đã ủy quyền phải đến từ Router.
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

### 4. Kiến Trúc Extension Chat Composer (Nút Ngữ Cảnh & Tài Liệu)
- **Độc lập tuyệt đối**: Nút tài liệu và Nút chọn Ngữ cảnh (1..4) cho `@model-router` hoàn toàn tách biệt khỏi Model và Effort native của Anti IDE.
- **Flat Minimalist UX**: Nhãn toolbar ngắn gọn dứt khoát (`Low`, `Medium`, `High`, `Max`), không dùng thanh trượt kéo để tránh trượt sai mức. Menu popover sử dụng icon vector SVG Checkmark Lucide (`M20 6 9 17l-5-5`), tự động căn lề phải.
- **Chống xung đột tuần tự (Monotonic Sequence)**: Đánh số thứ tự `seq` tăng đơn điệu cho mỗi mutation nhằm loại bỏ 100% tình trạng phản hồi polling cũ/trễ ghi đè lên lựa chọn của người dùng.

---

## Lệnh phát triển và kiểm thử

| Mục đích | Lệnh đã xác minh | Điều kiện / Ghi chú |
| :--- | :--- | :--- |
| Kiểm tra cú pháp | `node --check <file_path>` | Chạy trước khi commit bất kỳ file JS nào |
| Chạy Server Fastify | `node src/server.js` | Thư mục làm việc: `agents-ai-local/`. Do Người dùng chủ động chạy |
| Đóng gói Bản Release | `npm run build` (`node agents-ai-local/scripts/build.mjs`) | Tự động chẩn đoán, bundle Node SEA, đóng gói VSIX và xuất ra `Desktop/AgentsAI-Release` |
| Kiểm tra & Build kết hợp | `npm run build:check` | Chạy `doctor` trước khi thực thi `build` |
| Chẩn đoán Sức Khỏe Hệ Thống | `npm run doctor` (`node scripts/diagnose.mjs`) | Kiểm tra WAL, Account ghim, Probe, Lease, Linter (<500ms) |
| Chạy Test Suite Tổng thể | `npm run test:all` (`node scripts/run-tests.mjs`) | Thư mục: `agents-ai-local/` hoặc root (các script tích hợp + 903/903 `node --test` PASS, kiểm chứng 2026-12-02) |
| Test Tách Miền (Nhanh & Cô Lập) | `npm run test:brain` / `test:router` / `test:xpiki` / `test:model` / `test:harness` / `test:gemini` / `test:codex` | Dùng `run-tests.mjs --group=...` (hỗ trợ gộp `--group=a,b`) cô lập DB test tạm, không chạm `bridge.db` thật |
| Test Chuyển đổi DB Active Instance | `node src/test/active-instance-switching.test.mjs` | Thư mục: `agents-ai-local/` (4/4 tests PASS) |
| Test Model Catalog & Revision | `node src/test/user-model-catalog.test.mjs` | Thư mục: `agents-ai-local/` (13/13 tests PASS) |
| Test Hardening 6 Điểm Model | `node src/test/model-hardening-6points.test.mjs` | Thư mục: `agents-ai-local/` (15/15 tests PASS) |
| Kiểm tra Extension Chat Button | `node tools/antigravity-model-router-chat-button/checks/context-slider.cjs` | Thư mục root (5/5 checks PASS trong thư mục checks/) |
| Vá Change Account IDE (v2.8+ / v2.9.0+) | `npm run patch:ide` (`node scripts/patch-agy-change-account.mjs`) | Tự động phân giải động `vscodeVar`/identifier, chịu lệch xuống dòng và vá `package.json` + `extension.js` khi IDE cập nhật |
| Test Đổi Tài Khoản Consensus | `node src/test/change-account-consensus.test.mjs` | Bộ test xác thực an toàn path traversal, stale LS promotion guard 15s và CDP disposeEpoch |
| Test Gateway Billing & Parity | `node src/test/gateway-billing.test.mjs` | Thư mục: `agents-ai-local/` (33/33 tests PASS) |
| Test API Gateway Info Modal | `node src/test/api-info-modal.test.mjs` | Thư mục: `agents-ai-local/` (40/40 tests PASS) |
| Test Claude Prompt Cache & Non-Cache | `node src/test/claude-prompt-cache.test.mjs` | Thư mục: `agents-ai-local/` (23/23 tests PASS) |
| Test Quota & Sync | `node src/test/quota-calculation.test.js` | Thư mục: `agents-ai-local/` |
| Test Điểm cuối Server | `node src/test/server-endpoints.test.js` | Thư mục: `agents-ai-local/` |
| Test Con Trỏ & CAS Gemini | `node src/test/gemini-cursor-quarantine.test.mjs` | Bộ 6 bài test xác thực sanitizer, CAS và zero regression |
| Test Gia cố Kiến trúc v0.7.5 | `node src/test/robustness-hardening.test.js` | Bộ 5 bài test xác thực tính bền vững hệ thống |

---

## Tiêu chí hoàn thành thay đổi

- Không tự ý sửa mã nguồn nghiệp vụ khi chưa có yêu cầu cụ thể.
- **Không rút gọn mã test khi đang PASS (No Premature Test Refactoring)**: Không tự ý cắt bớt assertions, xóa fixture hoặc gộp các file test lớn đang chạy ổn định chỉ để làm ngắn mã nếu không có lỗi hoặc yêu cầu cụ thể.
- Mọi thay đổi logic JS bắt buộc phải vượt qua kiểm tra cú pháp `node --check`.
- Không đưa token, cookie, khóa API bí mật hoặc trạng thái tài khoản tạm thời vào tài liệu workspace.
- Bảo toàn nguyên vẹn tính nhất quán giữa Backend, SQLite, Extension và Frontend Dashboard.

---

## Tài liệu chuyên sâu

- [Hướng dẫn Chuẩn Tạo Tài liệu AI & Harness cho Mọi Dự án](docs/ai-and-harness-setup-guide.md) — Luật 3 Đích Đến (Lõi / `main-setup` / Dự án con) và cơ chế Mặc định Luôn Có Lõi (Thêm/Bớt).
- [ADR-012: Phân Định Ranh Giới 3 Trụ Cột Harness — SubAgent — Tài Liệu AI & Chuyển Đổi Quy Tắc Voxen](plans/adr-012-harness-subagent-rule-division.md)
- [Cẩm Nang Lệnh Slash (/goal, /boost, /teamwork...)](docs/slash-commands-guide.md) — tra cứu nhanh 3 nhóm lệnh slash và các combo thực chiến trong Antigravity IDE.
- [ADR-011: Thu Thập Ngữ Cảnh Bằng Máy & Thanh Mức Quét 4 Cấp Cho Mwapi](plans/adr-011-mwapi-context-discovery.md)
- [Kế hoạch Thu Thập Ngữ Cảnh Bằng Máy Cho Mwapi](plans/plan-mwapi-context-discovery.md)
- [Hợp đồng bảo trì Xpiki Claude API Agentic](agents-ai-local/docs/xpiki-session-maintenance.md) — đọc trước khi sửa session, cache, tool/coverage hoặc timeout/lease của Xpiki.
- [Hợp đồng bảo trì Gemini IDE Live Quota](agents-ai-local/docs/gemini-ide-quota-maintenance.md) — đọc trước khi sửa quota IDE, OAuth quota, formatter hoặc nhãn Live; không phục hồi Snapshot thành Live.
- [Nhật ký Nâng cấp v0.7.23 (02/12/2026 – Đang phát triển)](changelog/CHANGELOG_v0.7.23.md)
- [Nhật ký Nâng cấp v0.7.22 (01/12/2026 – 02/12/2026)](changelog/CHANGELOG_v0.7.22.md)
- [Nhật ký Nâng cấp v0.7.21 (25/11/2026 – 01/12/2026)](changelog/CHANGELOG_v0.7.21.md)
- [Nhật ký Nâng cấp v0.7.20 (14/11/2026 – 25/11/2026)](changelog/CHANGELOG_v0.7.20.md)
- [Nhật ký Nâng cấp v0.7.19 (11/11/2026)](changelog/CHANGELOG_v0.7.19.md)
- [Nhật ký Nâng cấp v0.7.18 (09/11/2026)](changelog/CHANGELOG_v0.7.18.md)
- [Nhật ký Nâng cấp v0.7.17](changelog/CHANGELOG_v0.7.17.md)
- [Nhật ký Nâng cấp v0.7.16](changelog/CHANGELOG_v0.7.16.md)
- [Nhật ký Nâng cấp v0.7.15](changelog/CHANGELOG_v0.7.15.md)
- [Phiên Codex Desktop từ Web Local](agents-ai-local/docs/codex-app-sessions.md) — danh mục/cache/binding OpenAI IDE; chưa bật gửi/nhận khi chưa xác minh owner Desktop.
- [Nhật ký Nâng cấp v0.7.14](changelog/CHANGELOG_v0.7.14.md)
- [Nhật ký Nâng cấp v0.7.13](changelog/CHANGELOG_v0.7.13.md)
- [Nhật ký Nâng cấp v0.7.12](changelog/CHANGELOG_v0.7.12.md)
- [Kế hoạch JIT Knowledge Engine & AST Linter](plans/plan-jit-knowledge-engine-ast-linter.md)
- [Bản đồ Kiến trúc Workspace](workspace.manifest.json)
- [Nhật ký Nâng cấp v0.7.11](changelog/CHANGELOG_v0.7.11.md)
- [Nhật ký Nâng cấp v0.7.10](changelog/CHANGELOG_v0.7.10.md)
- [Nhật ký Nâng cấp v0.7.9](changelog/CHANGELOG_v0.7.9.md)
- [Nhật ký Nâng cấp v0.7.8](changelog/CHANGELOG_v0.7.8.md)
- [Cẩm Nang Chuẩn Hóa Kiến Trúc 2 Tầng (Lịch sử migration)](.ai/RULE_GUIDE.md)

<!-- Hệ thống tác nhân AI: tên chung cho toàn bộ nền tảng.
Hệ thống/Backend: server, SQLite, định tuyến, quản lý tài khoản/quota và khóa an toàn.
Harness: cơ chế tổ chức vòng làm việc của model — cấp ngữ cảnh, điều phối công cụ, giới hạn ngân sách và lưu kết quả.
Công cụ — Tools: các thao tác cụ thể như đọc file, tìm mã, lấy diff, chạy kiểm tra.
Tác nhân phụ — Subagents: AI được giao một nhiệm vụ riêng, chẳng hạn rà soát ngữ cảnh hoặc kiểm tra Gemini. -->
