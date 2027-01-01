# 🏛️ Kiến Trúc Hệ Thống AgentsFullAI (Living Architecture Baseline)

> **Phiên bản đối chiếu hiện hành**: `v0.7.26` (Node.js ESM v24+, Fastify 5, SQLite WAL `node:sqlite`, Vanilla JS Tri-Layer, Chrome MV3, MCP Stdio).  
> **Vai trò tài liệu**: Bản đồ sự thật về kiến trúc **đang chạy thực tế** của toàn bộ workspace AgentsFullAI. Không chứa kế hoạch tương lai (`plans/`) hay nhật ký phiên bản (`changelog/`).  
> **Luật & Bất biến hệ thống**: Xem [AGENTS.md](../AGENTS.md). **Danh mục toàn bộ tính năng**: Xem [FEATURES.md](./FEATURES.md).

---

## 1. Bức Tranh Toàn Cảnh (Workspace & Luồng Điều Phối)

AgentsFullAI gồm 5 khối phối hợp trên cùng một máy trạm cục bộ:

```text
  [1] Người dùng & IDE / CLI (Antigravity IDE, VS Code / Cursor, Codex Desktop & CLI)
       │  • Select Model `Orchestrator [Mod]` (2-level AI/Model/Effort) + Nút Tài liệu AI + Nút Ngữ Cảnh (tools/*)
       │  • Settings/Status Change Account & Dual Auto-Heal (agy-change-account-patcher.cjs)
       │  • Hook Phanh Khẩn Cấp (native-emergency-halt.cjs) & Plugin (plugins/agentsfullai-local/)
       ▼
  [2] MCP Stdio Server (agents-ai-local/src/mcp/server.js — 15 tools)
       │  • Active Instance Auto-Switching (~/.gemini/config/agents-ai-local / agents-ai-active-instance.json)
       │  • Harness Control Plane: Lease + Fencing Token + Pre-Dispatch Normalizer + JIT Knowledge
       ▼
  [3] Fastify Local Control Server :8787 (agents-ai-local/src/server.js)
       ├──► [3a] SQLite WAL (data/bridge.db — 33 bảng gồm provider_request_aliases) & AES Credential Vault
       ├──► [3b] Provider Direct/API Clients (OpenAI, Claude/Xpiki/Mwapi/YeToken/LinksAPI, Gemini/CloudCode)
       ├──► [3c] Antigravity Brain Sync, IDE Host Discovery (gRPC/HTTPS/PEB/WinCred) & Codex App Server
       ├──► [3d] Web Cockpit Dashboard (/ -> public/dashboard/, /pricing, /reddog)
       ▼
  [4] Chrome Extension Manifest V3 (chrome-extension/)
       │  • Bridge Poller (/api/bridge/*) & In-Tab Self-Contained Executors (ChatGPT, Claude, Gemini Web)
       │  • Quota Scraper (claude-quota, gemini-quota, gpt-quota) -> POST /api/sync-quota
       ▼
  [5] Kho Tri Thức & Kiểm Định Chuẩn (ai-core/ + agents-ai-local/src/checks/ + .agentsfullai/)
          • syncRouterCore() / syncAiCore() -> ~/.gemini/config/.ai/
          • Deterministic Checkers (syntax, security, backend, style, conventions, seo, jsx, docker)
```

---

## 2. Cấu Trúc Thư Mục Toàn Workspace

| Thư mục / Tệp gốc | Vai trò hiện tại | Điểm vào & Ghi chú |
| :--- | :--- | :--- |
| `agents-ai-local/src/` | Lõi Server Fastify, MCP Server, Harness, Providers, Quota, Brain, Checks | [server.js](../agents-ai-local/src/server.js), [mcp/server.js](../agents-ai-local/src/mcp/server.js) |
| `agents-ai-local/public/` | Web Cockpit Dashboard (Tri-Layer Vanilla JS + Modular CSS Hub), `/pricing`, `/reddog` | [dashboard/index.html](../agents-ai-local/public/dashboard/index.html), [dashboard/app.js](../agents-ai-local/public/dashboard/app.js) |
| `agents-ai-local/docs/` | 15 đặc tả bảo trì chuyên sâu theo từng phân hệ (On-Demand) | Xem mục lục tại [FEATURES.md](./FEATURES.md) |
| `agents-ai-local/scripts/` | Vận hành, test runner cô lập DB, doctor, đồng bộ core & đóng gói Node SEA | [run-tests.mjs](../agents-ai-local/scripts/run-tests.mjs), [diagnose.mjs](../agents-ai-local/scripts/diagnose.mjs), [build.mjs](../agents-ai-local/scripts/build.mjs) |
| `chrome-extension/` | Extension MV3 kết nối Web Tab Bridge & đọc Quota trình duyệt | [manifest.json](../chrome-extension/manifest.json), [background.js](../chrome-extension/background.js) |
| `tools/` | Bộ mở rộng cho Antigravity IDE, VS Code/Cursor và Codex CLI | `antigravity-model-router-chat-button/`, `vscode-model-router/`, `codex-model-router/` |
| `plugins/agentsfullai-local/` | Plugin đóng gói skill `model-router`, rule an toàn và logo chính thức | [plugin.json](../plugins/agentsfullai-local/plugin.json) |
| `ai-core/` | 12 tài liệu chuẩn lõi (`rules/*` gồm bộ 3 điều phối `fullstack`/`frontend`/`backend`, `skills/recover-chat-history.md`) + `catalog.json` | Đồng bộ sang `~/.gemini/config/.ai/` qua [sync-router-core.mjs](../agents-ai-local/scripts/sync-router-core.mjs) |
| `.ai/` | Bộ luật Router (`model-router.md`), `RULE_GUIDE.md` và rule cục bộ cho repo | [model-router.md](../.ai/model-router.md) |
| `scripts/` | Script bảo trì IDE ở tầng root (`npm run patch:ide` — wrapper CLI dùng chung lõi Auto-Heal) | [patch-agy-change-account.mjs](../scripts/patch-agy-change-account.mjs) |
| `docs/` | **Hồ sơ Hiện trạng Hệ thống** & cẩm nang chuẩn dùng chung (đóng gói kèm Release) | [ARCHITECTURE.md](./ARCHITECTURE.md), [FEATURES.md](./FEATURES.md), [ai-and-harness-setup-guide.md](./ai-and-harness-setup-guide.md) |
| `plans/` & `changelog/` | ADR kiến trúc đang áp dụng + kế hoạch mở (`plans/`); lịch sử phiên bản (`changelog/`) | Tối giản, không dùng thay cho tài liệu hiện trạng |

---

## 3. Phân Hệ Backend (`agents-ai-local/src/`)

| Module (`src/...`) | Trách nhiệm chính |
| :--- | :--- |
| `config/` | Cấu hình runtime ([index.js](../agents-ai-local/src/config/index.js)), registry Dev/Build độc tôn ([active-instance.js](../agents-ai-local/src/config/active-instance.js)), bảng Gateway & Cache 5m/1h ([gateway-registry.js](../agents-ai-local/src/config/gateway-registry.js)), Engine tính giá động & Single-Flight Logs ([gateway-billing.js](../agents-ai-local/src/config/gateway-billing.js)). |
| `db/` | Kết nối SQLite WAL (`node:sqlite` `DatabaseSync`), khởi tạo/di trú 33 bảng tại [client.js](../agents-ai-local/src/db/client.js) (gồm `provider_request_aliases`, `bridge_jobs`, `codex_app_bindings`, `sqlite_sequence`) và khóa thuê workspace tại [lease.js](../agents-ai-local/src/db/lease.js). |
| `pool/` | Quản lý tài khoản & Ghim 1:1 theo hãng (`global_sticky` + `sticky_<provider>`) ([account-manager.js](../agents-ai-local/src/pool/account-manager.js)), mã hóa AES Vault ([vault.js](../agents-ai-local/src/pool/vault.js)), chính sách API Usage (`api-usage-policy.js`, `provider-api-usage.js`), bộ đếm token/chi phí (`usage-logger.js`) và làm mới phiên OpenAI. |
| `guard/` | Preflight <5ms ([preflight.js](../agents-ai-local/src/guard/preflight.js)), quota guard, alignment guard, reachability probe (`probes/api-probe.js`, `ide-probe.js`, `web-probe.js`), cơ chế Phanh Khẩn Cấp ([native-halt.js](../agents-ai-local/src/guard/native-halt.js)). |
| `providers/` | Adapter 3 hãng AI: Claude (`anthropic-sdk.js`, `xpiki-chat-client.js`, `prompt-cache.js`, `thinking-budget.js`, `web-client.js`), OpenAI (`client.js`, `agentic-chat-client.js` cho SSE `delta.tool_calls` + Prefix Cache, `sentinel.js`, `web-client.js`), Gemini (`client.js`, `cloud-code-client.js`, `ide-quota-grpc.js`, `cursor-sanitizer.js`, `web-client.js`, `web-protocol.js`) và `common/` (`context-file-order.js`, `custom-key-tester.js`, `model-response-classifier.js`) + Wait Budget (`api-wait-control.js`: caller MCP `150s` / worker `360s`), `bounded-api-fetch.js` (bắt header Request ID) & Exact Endpoint chung. |
| `harness/` | Bộ định tuyến năng lực ([router.js](../agents-ai-local/src/harness/router.js)), State Machine, Workspace Lease & Fencing Token, Multi-Root Fail-Closed (`workspace-roots.js` với `@<alias>/...`), Pre-Dispatch Normalizer (`CROSS_FILE_VERIFICATION_DIRECTIVE`), chỉ thị API cá nhân ([api-custom-prompt.js](../agents-ai-local/src/harness/api-custom-prompt.js)), ánh xạ `REQUEST ID` đối tác ([provider-request-aliases.js](../agents-ai-local/src/harness/provider-request-aliases.js)), tra cứu chỉ đọc 3 loại ID (`generic-job-lookup.js`), Context Budget/Coverage (`realpath` canonical key)/Prefetch, Result Validator, Review Gate, Agentic Tool Loop đa hãng (`claude-agentic-runner.js`, `tools/*`), `xpiki-session.js` (scope v3 Multi-Root) và hủy liên tiến trình `CANCELLED_BY_USER`. |
| `brain/` | Đồng bộ trạng thái Antigravity IDE & Language Server ([sync-manager.js](../agents-ai-local/src/brain/sync-manager.js)), đọc OAuth Win32 Credential Manager ([windows-credential-auth.js](../agents-ai-local/src/brain/windows-credential-auth.js)), quản lý lịch sử/tiêu đề/xóa phiên (`native-conversation-*`, `native-history-store.js`, `conversation-index.js`). |
| `quota/` | Phát hiện IDE Host v2.8+/v2.9+/v2.35.2+ ([ide-host-discovery.js](../agents-ai-local/src/quota/ide-host-discovery.js)), đọc Quota Gemini IDE (`gemini-modern-ide.js`), Codex IDE (`codex-modern-ide.js`, `codex-native-usage.js`), chuẩn hóa `quota-formatter.js`. |
| `codex-app/` | Runtime, catalog & workspace binding đọc Quota Codex Desktop (`runtime.js`, `catalog.js`, `bindings.js`, `connection.js`). |
| `discovery/` | Thu thập ngữ cảnh tự động theo đồ thị phụ thuộc 4 cấp (`dependency-graph.js`, `context-collector-worker.js` hỗ trợ path aliases theo nhánh con FullStack/monorepo, `mwapi-bootstrap-collector.js`) dùng chung cho cả **3 hãng API (`Claude` · `OpenAI/Astra` · `Gemini`)** kèm Multi-Root `@<alias>/...` và ngân sách `turn1BudgetTokens`. |
| `knowledge/` & `task/` | JIT Knowledge Engine & Core Resolver (ghép `[Dự án] -> [Lõi]`, dò nhánh con `.ai/` cấp 1–3 & khóa phạm vi `contextFiles` chống rò rule chéo) trong `knowledge/`; Task Checkpoint & Mirror trong `task/`. |
| `checks/` | 11 module kiểm định tĩnh (`runner.js` tự phân giải ngữ cảnh nhánh con qua `resolveFileProjectRoot`, `backend-checker.js`, `date-timezone-checker.js`, `style-semantic-checker.js`, `class-order-checker.js`, `conventions-checker.js`, `scss-checker.js`, `seo-checker.js`, `jsx-structure.js`, `docker-checker.js`, `eslintPatch.js` hỗ trợ `displayPath`). |
| `bridge/` & `gpt-work/` | Hàng đợi & Outbox bền vững cho Extension Web Bridge (`bridge-manager.js`); ghim luồng & khóa thread GPT Work (`gpt-work/*`). |
| `models/` & `context/` | Catalog Model động theo DB (`model-engine.js`), đóng gói Handoff & quét Secret (`handoff-packager.js`, `secret-guard.js`, `workspace-scanner.js`). |
| `routes/` | 12 tệp HTTP route bản chuẩn: `health`, `accounts`, `dashboard`, `codex-app`, `reddog`, `pricing`, `bridge`, `preflight`, `context-discovery`, `models`, `brain-titles`, `template-renderer` *(riêng `/gemini` — `gemini-page.js` & `public/gemini/` — và `/agency` — `agency-page.js` & `public/agency/` quản trị kho độc lập `Partner-API-Gateway` — chỉ nạp ở Dev dưới cờ `!__AGENTS_RELEASE_BUILD__`, tự loại khỏi Release Build)*. |

---

## 4. Ranh Giới Giao Tiếp & Bất Biến Kiến Trúc Cốt Lõi

1. **Global Active Sticky + Per-Provider Sticky 1:1 (`global_sticky` + `sticky_<provider>`)**: Chỉ duy nhất 1 tài khoản ở trạng thái `"ĐANG DÙNG"` tại một thời điểm, kèm tối đa 1 tài khoản ghim dự phòng (`"ĐÃ GHIM"`) cho mỗi hãng còn lại (`1:1 = 3`); chỉ thay đổi qua thao tác người dùng trên Web Local hoặc `Select Model → Orchestrator [Mod]`, bị khóa khi có lease/job đang chạy.
2. **Đọc thụ động vs Cập nhật chủ động**: Mọi đường dẫn nạp trang Dashboard (`GET /api/accounts?skip_live=1`, `GET /api/dashboard/stats?stored_only=1`) chỉ đọc dữ liệu đã lưu trong SQLite, không fan-out ra nhà cung cấp khi F5.
3. **At-Most-Once & Bounded Wait**: API worker chờ tối đa `360s` (`headersMs 300s` cho gateway proxy / `10s` cho direct official); riêng MCP `delegate_ai` trả sớm ở `150s` (`MCP_API_CALLER_WAIT_MS < 180s` của Anti IDE) kèm `task_id` / `request_id` mà không abort worker; `bounded-api-fetch.js` và `provider_request_aliases` liên kết chéo upstream `REQUEST ID` cho `get_delegate_job`. Web/IDE chờ `90s + 15s` recovery. Hết hạn chỉ trả `jobId` / `awaiting_result`, tuyệt đối không tự gửi lại prompt khi chưa rõ trạng thái commit.
4. **Lease & Fencing Token**: Thao tác ghi workspace và `complete_hybrid_task` gắn `fencing_token` đơn điệu tăng; `workspace_id` được chuẩn hóa thống nhất qua `normalizeWorkspaceId` (`d:\` / `D:\` / `/`); Harness phụ mặc định Read-Only (`Hop Count = 1`).
5. **Dev vs Release Boundary**: Mã nguồn Dev giữ nguyên Vanilla ESM & HTML/CSS phân tách. Đóng gói Node SEA + VSIX ra `Desktop/AgentsAI-Release` chỉ chạy khi người dùng kích hoạt `npm run build` / `npm run build:check`.
