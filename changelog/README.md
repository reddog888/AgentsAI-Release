# Changelog Index — AgentsFullAI

Mục lục tổng hợp các phiên bản nâng cấp của hệ sinh thái **AgentsFullAI**.

---

## 📌 Danh Sách Các Phiên Bản

- **🚀 [v0.7.26 (15/12/2026 – 01/01/2027 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.26.md)** — *Chốt toàn diện nền tảng `v0.7.26`: tối ưu đối tác thống nhất **YeToken 3 AI** (`Claude` · `GPT` · `Gemini`) kèm điều phối chủ động Prompt Cache `5m` | `1h` & parser `billing_expr` bậc thang, chế độ Test Console **`Khác` (Stateless Custom Key Tester 1–5 models)**, **OpenAI/Astra Read-Only Agentic Tool Loop**, **Universal Context Discovery 4 cấp (`Low..Max`)** kế thừa từ workspace cha, **Multi-Root Fail-Closed (`allowed_roots`)**, chống nạp trùng Bootstrap Context, khôi phục nút đính kèm nhanh `model-router` đầu menu Tài liệu AI, thử nghiệm `CodexCliAdapter` (`openai:cli` opt-in), gia cố `CREDENTIAL_TYPE_MISMATCH` & `NATIVE_SWITCH_UNCONFIRMED`, cùng cách ly Build/Fresh Clone sạch sẽ (`1099/1099` `run-tests.mjs` PASS, `6/6` Anti IDE checks PASS, `4/4` VS Code suites PASS, `4/4` Codex installer tests PASS, `doctor` `7 PASS / 0 FAIL`).*
- **🚀 [v0.7.25 (08/12/2026 – 14/12/2026 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.25.md)** — *Chốt toàn diện nền tảng `v0.7.25`: tích hợp `Orchestrator (Router) [Mod]` trực tiếp vào `Select Model` (submenu 2 cấp `[Gemini | GPT | Claude] → Model → Effort`), nâng cấp ghim độc tôn `1:1 = 3` theo hãng (`1 ĐANG DÙNG` + `2 ĐÃ GHIM`), bộ điều phối chuẩn `.ai` 1 chạm (`fullstack`/`frontend`/`backend`) & phân giải FullStack/Monorepo cấp 1–3, Prompt Cache vòng lặp tool Claude API, chuẩn hóa phí GPT có cache, làm mới Quota Live Gemini IDE 1 chạm, cô lập `documentOnly` VS Code, loại bỏ AST `/gemini` khỏi bản Release và hỗ trợ cài đặt Codex trực tiếp từ gói Release. Đã xác minh: `10/10` `run_project_checks` PASS (`0 issues`), `105/105` test domain (`model,router,harness`) PASS, `6/6` checks Anti IDE PASS, `4/4` suites VS Code PASS, `4/4` tests Codex Installer PASS, `doctor` `7 PASS / 0 FAIL`, và Build + Clone Release live MCP (`15` tools) PASS.*
- **🚀 [v0.7.24 (03/12/2026 – 08/12/2026 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.24.md)** — *Chốt toàn diện nền tảng `v0.7.24`: hủy tác vụ liên tiến trình (`Fastify` $\leftrightarrow$ `MCP`) & đồng nhất `workspace_id` (`d:\` / `D:\` / `/`), cùng cơ chế **Change Account Dual Auto-Heal** xuyên bản cập nhật Antigravity IDE (`v2.8+` $\rightarrow$ `v2.10.0+`). Đã xác minh: `920/920` test `node --test` PASS, `5/5` script tích hợp PASS, `6/6` checks Anti IDE Extension PASS, check VS Code Extension PASS, `doctor` `0 FAIL`, và `esbuild` bundle `server.js` PASS.*

- **🚀 [v0.7.23 (02/12/2026 – 03/12/2026 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.23.md)** — *Khôi phục đồng bộ `refresh_token` qua Windows Credential Manager (`gemini:antigravity`) trên Antigravity IDE `v1.13.0` / `v2.9.0` (`agy.exe --hub`), phá vòng lặp kẹt `0` tài khoản trên QuickPick Change Account & Dashboard (`sync-current`, auto-sync `vault-accounts?stored_only=1`, `gemini-adapter`), loại bỏ hoàn toàn tên biến minified hardcode & đường dẫn máy cá nhân trong `patch-agy-change-account.mjs`, `build.mjs`, `active-instance.js`, và bổ sung kiểm tra `Anti IDE Change Account` trong `doctor` (**7/7 `run_project_checks` PASS, 5/5 checks Extension PASS, `doctor` `0 FAIL`, Clone+Build PASS, 906/906 `node --test` PASS**).*

- **🚀 [v0.7.22 (01/12/2026 – 02/12/2026 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.22.md)** — *Phanh Khẩn Cấp trả lời ngay lý do trong chat Anti IDE (`nativeHaltReport`/`reportHalt`, tách rõ `503 No available channel`, `401/403`, `Insufficient account balance`, `MCP_TOOL_UNAVAILABLE`, bỏ false-positive `khi dùng model-router`), đóng gói tự chứa Plugin + Logo (`plugins/agentsfullai-local/`) & Hook (`native-emergency-halt.cjs` / `install-native-emergency-halt.mjs`) + tự động `syncAiCore`/`syncBundledPlugin` vào bản Release, đọc Quota song song đa cửa sổ Anti IDE cùng email (**Harness `run_project_checks` PASS, `doctor` `0 FAIL`, 903/903 `node --test` PASS**).*

- **🚀 [v0.7.21 (25/11/2026 – 01/12/2026 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.21.md)** — *Gia cố Build Release & Node SEA, đồng bộ 1:1 UI/hành vi menu Anti IDE Chat Button, chuẩn hóa **Tài liệu AI & Harness Mặc Định Kèm Lõi (`Auto Core-Extend` & Luật 3 Đích Đến)** cùng đồng bộ tự động `syncAiCore()`, nâng cấp **`patch-agy-change-account.mjs` (`npm run patch:ide`) tương thích Antigravity IDE `v2.9.0+`**, ẩn GPT/Claude rỗng ở Gemini IDE, khôi phục Quota Live từ **Anti thường (`v2.35.2+`)**, bổ sung **Tokens + Cache (`đọc / ghi`)** không cộng trùng trên Dashboard và tinh gọn launcher gốc (**9/9 script Extension PASS, `doctor` `0 FAIL`, live `v2.9.0` Quota/CDP PASS, 895/895 `node --test` PASS**).*

- **🔥 [v0.7.20 (14/11/2026 - 25/11/2026 - Đã Chốt Toàn Diện)](./CHANGELOG_v0.7.20.md)** — *Đổi tài khoản Native từ Settings IDE (CDP Injector tức thì & Token Vault), Cửa sổ bảo vệ 15s chống lây nhiễm Quota (`promotedEmailDuringSwitch` + `{ force }`), Host Discovery Triple-Guard v2.8+ (`AgyEnv.TryReadToken`), Active DB Switching cực gọn, API Gateway Info Modal & YeToken Billing Auto-Sync, Prompt Cache 5'/1h, Tinh gọn 4 module lõi & Pipeline Gemini Web In-Tab Bridge (**5/5 script tích hợp + 857/857 `node --test` PASS, Gateway Billing 33/33 PASS, Modal 40/40 PASS, Prompt Cache 23/23 PASS, Consensus & Modern Host 58/58 PASS**).*

- **[v0.7.19 (11/11/2026 - 14/11/2026)](./CHANGELOG_v0.7.19.md)** — *Nâng cấp Section Antigravity Brain thành Cockpit Anti App & IDE Hiện Đại (Đọc `conversation_summaries.db`, Định tuyến Multi-Hub `agy.exe --hub`, API `/api/dashboard/brain/environment`, Xóa phiên an toàn đa tầng `DeleteCascadeTrajectory` + Disk + SQLite, Giao diện Cockpit 4 thẻ & Bộ lọc Tri-Layer Flat Minimalist), Gia cố Pre-Dispatch Normalizer, Khắc phục Timeout 300s Header cho OpenAI Proxy Gateways (Xpiki/Mwapi), Chuẩn hóa Prompt Cache Parity và Nhãn `v0.7.19 • Enterprise Core` (823/823 tests `node --test` PASS 100% + 5 script suite PASS)*

- **[v0.7.18 (09/11/2026 - 10/11/2026)](./CHANGELOG_v0.7.18.md)** — *Quy Chuẩn Tự Động Hóa Build 1 Chạm (Node SEA & VSIX), Bảo Toàn Dữ Liệu data/ .env .git (Bất biến #12), Nhận Diện Máy Chủ Hoạt Động Độc Tôn (Active Instance Auto-Switching & Idle Watcher), Full DB-Driven Model Catalog (SQLite SSOT provider_models, Đồng Bộ Cache Đa Tiến Trình catalog_revision), Khóa Cứng Native IDE & Lệnh Khóa Miệng Gag Order, Tri-Model Consensus (788/788 Tests PASS)*
  - Đóng gói toàn bộ hệ sinh thái qua Node SEA (`AgentsAI-Server.exe`), VSIX cho Anti IDE & VSCode, bảo toàn tuyệt đối thư mục dữ liệu `data/` (SQLite), file cấu hình `.env` và repo `.git` khi build (Bất biến #12).
  - Tự động nhận diện máy chủ hoạt động độc tôn: khi Build chạy, MCP tự động kết nối vào DB của Build; khi Dev chạy, MCP tự động kết nối vào DB của Dev; Idle Watcher tự thoát nhàn rỗi để nạp DB mới mà không cần reload IDE thủ công.
  - Chuyển dịch toàn diện danh mục model sang SQLite `provider_models`, đồng bộ RAM cache đa tiến trình tức thì $O(1)$ qua `catalog_revision`.
  - Khóa cứng Native IDE khi dùng Model Router qua `native-halt.js` (cưỡng chế router directive từ `lastUserInput`, tước quyền kỹ sư và ép Gag Order Presenter Template khi Emergency Halt).
  - Tri-Model Consensus (Codex, Claude Opus 5.5, Gemini 4 Argon): Thẩm định chuyên sâu và đồng thuận 100% về cơ chế State ACK & Lease Release trong kịch bản Late Result Recovery (ADR-008 & ADR-012).
  - Bộ kiểm thử và xác thực đạt chuẩn tuyệt đối 788/788 Tests PASS 100% (Zero Regression).

- **[v0.7.17 (08/11/2026)](./CHANGELOG_v0.7.17.md)** — *Chuẩn hóa Duy Nhất 2 Bản model-router.md & Khóa Đồng Bộ Lõi Vĩnh Viễn, Triệt Tiêu Lỗi Phanh Oan Xpiki & Mwapi, Tinh Gọn Live Countdown, Nút làm mới Quota 300ms, Design Tokens Modular Hub, TTL Quota IDE 30 phút, Khắc phục Argon Non-Native gRPC ACP, Tích hợp Codex CLI Caller Model Router, Khóa Cứng Model Claude API & Tiếp Nhận Phân Kỳ Nhãn Mwapi, Chat Mới An Toàn Cho API (756/756 Tests PASS)*
  - Hoàn tất và chốt phát hành v0.7.17 sau khi nghiệm thu toàn diện; nâng tổng số bài kiểm thử lên 756/756 PASS 100%.

- **[v0.7.16 (04/11/2026)](./CHANGELOG_v0.7.16.md)** — *Gia Cố Prefix Caching Xpiki Chat Completions, Deterministic File Ordering, Telemetry cache_read_status, ADR-012 Phân Định 3 Trụ Cột, Tinh Gọn Composer, Quota Argon Cyan & 3P Disabled, Cẩm Nang Lệnh Slash & Đồng Bộ Enterprise Core (730/730 Tests PASS)*
  - Gia cố Wire Protocol Xpiki Chat Completions: Chuẩn hóa `content: ""` khi chỉ có `tool_calls`, map đầy đủ `stop_reason` (`tool_calls` $\rightarrow$ `tool_use`, `length` $\rightarrow$ `max_tokens`, `stop` $\rightarrow$ `end_turn`), Single Send `maxRetries: 0`, timeout trần `headersMs: 300_000`.
  - Sắp xếp tệp tất định (Deterministic File Ordering): Tự động sắp xếp mảng file theo thứ tự từ điển ASCII của `path` trước khi format fileBlocks đưa vào `fullPrompt`, bảo đảm tiền tố byte-for-byte đồng nhất 100%.
  - Bổ sung Telemetry `cache_read_status` 3 trạng thái (`not_reported`, `reported`, `invalid`) vào `prompt_cache` chẩn đoán trung thực.
  - Gia cố Test Hygiene & Hermetic DB Cleanup: Tự động khôi phục tài khoản ghim thực tế của người dùng và dọn sạch fixture khỏi `bridge.db`.
  - Thẩm định kiến trúc chuyên sâu từ Claude Sonnet (Mwapi) & Claude Opus 5.5 (Xpiki), nghiệm thu thực tế thành công 100% với model `claude-opus-5-5` (5.6s - 18s) và chứng minh vòng đời nối phiên `XpikiSession` liên tục qua các revision.
  - Ban hành Đặc tả Kiến trúc ADR-012: Phân định ranh giới 3 trụ cột kỹ thuật, khép kín hợp đồng giao nhận `selected_documents` đồng bộ Native Executor và Reasoner ngoài.
  - Tinh gọn nhãn hiển thị menu tài liệu Anti IDE Composer: loại bỏ toàn bộ hậu tố `.md` trên 11 mục (`AGENTS`, `SKILL`, `coding`, `design`...), tiết kiệm không gian và tối ưu UX.
  - Khắc phục xung đột Quota Gemini 4 Argon: family `gemini_argon`, 3 vòng tròn Cyan (`#06b6d4`), layout 2 cột kép; bảo toàn số đo Claude/GPT 5h `is-disabled` (55%).
  - Tinh gọn đạt đỉnh hiệu năng render Quota: 0ms delay Flat Minimalist, Selective In-Place DOM Mutation (`patchAccountCardQuota`).
  - Ban hành Cẩm nang Lệnh Slash (`docs/slash-commands-guide.md`): Phối hợp các nhóm lệnh `/goal`, `/boost`, `/teamwork`...
  - Đồng bộ toàn diện Đặc tả Lõi Model Router v0.7.16 (Enterprise Core) trên cả 3 vị trí (Workspace, Global Config, App Data), bảo đảm tính nhất quán tuyệt đối cho caller đa workspace.
  - Bổ sung Harness Checker chống rò rỉ style SCSS/Toastify (`checkSectionToastifyLeak` trong `runner.js`) bảo vệ layout giao diện.
  - Toàn bộ test suite hệ thống đạt **730/730 tests PASS 100% (Zero Regression)**.


- **[v0.7.15 (31/10/2026)](./CHANGELOG_v0.7.15.md)** — *Phiên Codex Desktop App & CAS Binding, Quota IDE 3 Tầng, Mwapi Context Discovery (ADR-011), Discrete Popover Menu Composer, Tinh Gọn AGENTS.md & Kiến Trúc Tri Thức 3 Tầng (704/704 Tests PASS)*
  - Quản lý phiên Codex Desktop, snapshot RAM Single-Flight, bảng binding CAS `codex_app_bindings` và Modal Flat Minimalist.
  - Chuẩn hóa thứ tự ưu tiên Quota IDE 3 tầng cho Gemini & GPT, CAS Failure Invalidation 6 trường quan sát.
  - Harness Thu Thập Ngữ Cảnh Bằng Máy (Context Discovery ADR-011) cho Mwapi: 4 cấp quét, đồ thị tĩnh AST, Skeleton wire budget parity, bảo mật Secret Redaction (Pattern 8 backreference), kế thừa Monorepo không cần `.git`.
  - Tái cấu trúc Nút Chọn Ngữ Cảnh Composer Anti IDE: Popover Menu phẳng tối giản (`Low`, `Medium`, `High`, `Max`), icon SVG Checkmark Lucide, Monotonic sequence `seq` loại bỏ triệt để 5 ca biên.
  - Tinh gọn 21% bộ quy tắc `AGENTS.md`, phân định thẩm quyền Router vs Project rules, phạm vi hóa ADR-009 cho P1–P3, xác minh 35/35 đường dẫn đĩa.
  - Chuẩn hóa đặc tả `model-router.md`, giải quyết mâu thuẫn P0 Native, thiết lập Kiến Trúc Tri Thức 3 Tầng (`ai-core/README.md`).
  - Toàn bộ test suite hệ sinh thái đạt **704/704 tests PASS 100% (Zero Regression)**.

- **[v0.7.14 (Đã chốt nội dung)](./CHANGELOG_v0.7.14.md)** — *Extension model-router VS Code, quota Dashboard và Claude API/Xpiki*
  - Xpiki Chat Completions, continuation SQLite, cache usage và worker sau timeout caller.
  - Hợp đồng tool/coverage/checkpoint, chặn reset API nhầm và ghi chú bảo trì; xem các điểm review còn chờ xử lý trong changelog.

- **[v0.7.13 (21/10/2026)](./CHANGELOG_v0.7.13.md)** — *Kiến Trúc Tri Thức Hybrid 2 Tầng, Phanh Dừng Khẩn Cấp Bounded Wait 180s Chuẩn HTTP, Đồng Bộ gRPC Gemini IDE Quota & AST Linter*
  - Triển khai Kiến Trúc Tri Thức 2 Tầng: Kho tài liệu lõi Universal Core `ai-core/` độc lập tech-stack, quy chuẩn dự án `.ai/rules/` với nguyên tắc Cự Ly Ưu Tiên & Triệt Tiêu Mâu Thuẫn (`Proximity Precedence & Conflict Shadowing`).
  - Runtime Resolver `core-resolver.js` và `on-demand-documents.js`: Kế thừa `depth = 1`, symlink guard, raw-buffer SHA-256 hash và parity verification.
  - Harness Checkers tự động: AST-based `jsx-structure.js` (Babel parser) và Pattern-based `style-semantic-checker.js` (Bootstrap gutter, W3C HTML5 semantics, Reboot redundancy, No silent catch).
  - Phanh dừng khẩn cấp Bounded Wait 180s chuẩn HTTP (`ApiWaitControl`): Kích hoạt mốc 3 phút khi HTTP socket dispatch, ngân sách chuẩn bị 10s riêng biệt, xóa bỏ idle cutoff 30s khi có wait control để bảo vệ Extended Thinking suy luận sâu.
  - Quản lý Worker Liveness theo Runtime Evidence (`active-workers.js`): Tuân thủ triệt để Anti-Speculation Lockout (ADR-009).
  - Mở rộng hữu hạn cho tác vụ phức tạp: `policy_config.extended_task` (8 turns model, 7 context expansions, 48 tool calls).
  - Tái cấu trúc Quota Gemini IDE Live & Đồng Bộ gRPC Daily Parity (`ide-quota-grpc.js`, `quota-formatter.js`, `cloud-code-client.js`): Kết nối trực tiếp endpoint `daily-cloudcode-pa.googleapis.com` qua HTTP/2 gRPC Protobuf, loại bỏ bẫy REST giả mạo, hiển thị trung thực `N/A` khi chưa xác minh.
  - Đóng gói bản phân phối độc lập `AgentsAI-Server.exe` (Node SEA, 91.5 MB).
  - Bộ test suite toàn tuyến đạt **422/422 tests PASS 100% (Zero Regression)**.

- **[v0.7.12 (18/10/2026)](./CHANGELOG_v0.7.12.md)** — *Kiến Trúc Hoàn Thiện Tối Hậu, JIT Knowledge Engine, Task Checkpoint Fencing & Deterministic AST Linter*
  - Tích hợp đồng thuận 4 AI (OpenAI Codex, Claude Sonnet 5.5, Gemini 4 Argon): Gộp `task_checkpoint` vào `bridge.db`, tách `index.db` làm Disposable Cache.
  - Piggyback Rehydration: Tự động đính kèm `[active_checkpoint]` (<400 ký tự) vào mọi tool response và khóa cứng chốt chặn 6 cửa an toàn tại `complete_hybrid_task`.
  - Cơ chế Fingerprint SHA-256 & `edit_seq`: Chặn đứng bẫy "Đã từng PASS nhưng sửa tiếp" bằng `GATE_STALE_CHECK` và `GATE_WORKSPACE_DRIFT`.
  - ESLint Diff chuẩn xác không lệch ký tự: Đọc buffer stdin `--fix-dry-run --format json`, sinh unified diff và gọi qua `process.execPath` chống lỗi `EINVAL` trên Windows NTFS.
  - Kiểm soát I/O Windows NTFS: Mirror JSON flush chu kỳ 60s hoặc terminal, `atomicWrite` retry lũy thừa chống `EPERM`/`EBUSY`.

- **[v0.7.11 (17/10/2026)](./CHANGELOG_v0.7.11.md)** — *Khôi Phục Past Conversations Brain Native, Nghiệm Thu Claude API Adapter, Chính Sách Quota API & Master Plan v0.7.12*
  - Khôi phục Past Conversation theo từng ID từ Brain native với xác nhận kép Language Server và topic UI `trajectorySummaries`.
  - Nghiệm thu thông tuyến Claude API Adapter (`@model-router` 1+1=2) với model `claude-sonnet-5-5`, giải quyết triệt để lỗi 404 duplicate path và 429 rate limit.
  - Phân tách chính sách Quota API chuyên biệt (`api-usage-policy.js`): Trả DTO `api_usage`, bóc tách `Retry-After` chuẩn và hiển thị trung thực trên UI Dashboard.
  - Hoàn tất Đề án Kiến trúc v0.7.12 (JIT Knowledge Engine, Task Checkpoint Fencing & Deterministic AST Linter) qua Đại thẩm định chéo 4 AI.
  - Bộ test suite toàn tuyến đạt 170/170 tests PASS 100% (Zero Regression).

- **[v0.7.10 (16/10/2026)](./CHANGELOG_v0.7.10.md)** — *Gia Cố SLS Toàn Diện, Đổi Tên Native Antigravity Brain, Bộ Chỉ Mục Bounded I/O & AI Instruction Picker*
  - Khóa cứng `modelMatches` chống Snapshot Date-Drift (`gpt-4o-2024-08-06` vs `2024-11-20`) và fail-closed observer telemetry.
  - Gemini Web Tri-State (3 nấc thinking) & Claude Web Extended Thinking với `THINKING_BUDGET` chuẩn cùng `max_tokens` clamping an toàn.
  - Giao dịch đổi tên native Anti IDE qua Loopback Language Server, lưu nhật ký bền vững (`Durable Title Journal`) và xác thực Read-Back.
  - Bộ chỉ mục Brain Conversation On-Demand: Bounded Head Byte (64 KiB), LRU Cache 128 mục, warm list tốn đúng 0 byte I/O, concurrency I/O <= 4.
  - Giao diện Flat Minimalist & Controller đổi tên chống Double Submit, khóa nút lưu khi lỗi/chờ xử lý và escape XSS triệt để.
  - AI Instruction Picker (v0.3.1): Text-only document picker tích hợp trực tiếp composer qua port 9337, phân giải 2 tầng Project-First -> Core-Fallback, mở rộng nhóm submenu 'Khác' và khóa an toàn.
  - Chuẩn hóa động 6 nấc reasoning effort (none..max) đồng bộ UI - Extension - Codex Adapter và bộ nhận diện thương hiệu logo AgentsFullAI.
  - Bộ test suite toàn tuyến đạt 140/140 tests PASS 100%.

- **[v0.7.9 (14/10/2026)](./CHANGELOG_v0.7.9.md)** — *Gemini Session Hardening, Dual-Cursor Sanitizer, Atomic CAS Quarantine & Buffer UTF-8 Stream*
  - Chuẩn hóa định danh 16-hex Google (`r_`, `rc_`, `c_`), cắt bỏ hậu tố Angular DOM `-xx`.
  - Ép cặp con trỏ nguyên tử `sanitizeGeminiCursorPair` và Compare-and-Swap (CAS) phục hồi phiên không mất `conversation_id`.
  - Phanh khẩn cấp `GEMINI_THREAD_DIVERGED` chống ghi đè phiên ghim, chuyển phase `HALTED_NEEDS_USER`.
  - Sửa lỗi decode stream UTF-8 đa byte tiếng Việt bằng `Buffer.concat(chunks).toString('utf8')`.
  - Cô lập fallback session theo `${provider}:${accountId}:active` tại `/api/bridge/execute`.

- **[v0.7.8 (13/10/2026)](./CHANGELOG_v0.7.8.md)** — *Adaptive Tri-Harness Router Policy Engine, Read-Only Tool Gateway & Fencing Token Lease*
  - 4 Execution Profiles: `P0_NATIVE_ONLY`, `P1_EXTERNAL_REASONER`, `P2_CHILD_HARNESS`, `P3_INDEPENDENT_REVIEW`.
  - Task Classifier không dùng AI ($O(1) <1\text{ms}$) với 9 Hard Escalation Triggers.
  - Cổng 7 công cụ khám phá chỉ đọc (Read-Only Tool Gateway) với Path Traversal Guard và Secret Redaction.
  - Bộ điều phối P0 Native Lifecycle với Fencing Token đơn điệu tăng và bảo vệ xung đột ghi đĩa đồng thời.

---

## 📐 Quy Ước Lưu Trữ & Định Dạng
1. **Đặt tên tệp**: `CHANGELOG_v<major>.<minor>.<patch>.md`.
2. **Cấu trúc chuẩn**:
   - Header phiên bản, ngày phát hành và trạng thái kiểm thử (Test Pass Rate).
   - Chi tiết kỹ thuật phân chia theo từng module kiến trúc.
   - Bằng chứng kiểm thử (Evidence-Driven) và đối chiếu bảo mật.
