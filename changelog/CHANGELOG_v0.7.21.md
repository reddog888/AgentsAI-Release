# 🚀 Nhật Ký Nâng Cấp v0.7.21 (25/11/2026 – 01/12/2026 – Đã Chốt)

> **Trạng thái**: ✅ Đã Chốt (Finalized — Khởi tạo từ nền tảng `v0.7.20` commit `40c0478`)  
> **Thời gian thực hiện**: 25/11/2026 – 01/12/2026  
> **Phiên bản tiếp theo**: [v0.7.22](./CHANGELOG_v0.7.22.md)  
> **Phiên bản trước (Đã chốt & Push Git)**: [v0.7.20](./CHANGELOG_v0.7.20.md) (`40c0478`)  

---

## 1. Trọng Tâm Nâng Cấp Phiên Bản v0.7.21

1. **Gia Cố Toàn Diện Hệ Thống Build Release & Node SEA (`AgentsAI-Server.exe` / `server.cjs`)**:
   - Khắc phục triệt để các sai khác runtime giữa môi trường **Dev ESM (`src/server.js`)** và bản **Build Node SEA (`Desktop/AgentsAI-Release/AgentsAI-Server.exe`)**, bảo đảm Build vận hành tương đương 100% Dev ngay từ lần khởi động đầu tiên.
2. **Đồng Bộ 1:1 Menu, Gia Cố Runtime Extension & Tương Thích Antigravity IDE `v2.9.0+`**:
   - Chuẩn hóa căn lề phải và hoán đổi `✓` / mũi tên submenu `›` giống hệt **Select Model** mặc định của Antigravity IDE, bỏ nền cố định `[aria-checked="true"]`, vá lỗi tự đóng menu khi `blur` khỏi iframe chat, chống đè tooltip hệ thống khi đang hover, cô lập `changeAccount` đa cửa sổ và tinh gọn mã trùng lặp giữ nguyên hiệu năng 0ms / zero-allocation.
   - Cập nhật `scripts/patch-agy-change-account.mjs` (`npm run patch:ide`) tương thích **Antigravity IDE `v2.9.0+`** (nhận diện động biến VS Code API `vscodeVar` và chịu lệch xuống dòng ở Status Menu), đồng thời bổ sung cảnh báo rõ ràng trong `settings-injector.cjs` khi IDE vừa nâng cấp làm mất patch.
3. **Chuẩn Hóa Tài Liệu AI & Harness Mặc Định Kèm Lõi (`Auto Core-Extend` & Luật 3 Đích Đến)**:
   - Chuyển `core-resolver.js` sang mặc định luôn ghép `[Dự án trước] -> [Lõi sau]` (Opt-Out qua `extends: none`/`core: false`), đồng bộ `runProjectChecks` + `HarnessRouter.completeTask` đọc `checks`/`required_checks`/`disabled_rules` trong `.agentsfullai/project.json`, và ban hành [Cẩm nang Chuẩn hóa Tài liệu AI & Harness](../docs/ai-and-harness-setup-guide.md) kèm đồng bộ tự động `syncAiCore()`.
4. **Tối Ưu Quota Gemini IDE, Khôi Phục Anti Thường (`v2.35.2+`) & Thống Kê Tokens/Cache**:
   - Ẩn hoàn toàn phần GPT/Claude ở chế độ Gemini IDE trên Web Local khi tài khoản không có số đo hợp lệ hoặc là snapshot (`account-card.js`, `brain-env.js`).
   - Khôi phục đọc Quota Live từ **Antigravity App ("Anti thường" `v2.35.2+`)** dùng cổng động (`--https_server_port 0`) qua PEB `EnvCsrfToken` và `daemon/hub_<httpPort>.json`, vẫn giữ nghiêm thứ tự ưu tiên **Anti IDE $\rightarrow$ GG Anti VS Code $\rightarrow$ Anti thường**.
   - Bổ sung hiển thị **Cache (`đọc / ghi`)** trên thẻ `Tokens Xử Lý` (`stats-grid.html`, `stats-grid.js`) và tính chính xác tổng Tokens không cộng trùng OpenAI `cached_tokens` (`UsageLogger.getSummary()`).
   - Tinh gọn hệ thống nút khởi chạy trong repo: loại bỏ 6 file trùng/hardcode ở `agents-ai-local/`, chỉ giữ bộ script động chuẩn tại gốc repo (`Start.vbs`, `Stop.vbs`, `start.sh`, `stop.sh`).
5. **Chuẩn Hóa Nhãn Phát Hành & Đồng Bộ Tài Liệu AI Sang `v0.7.21`**:
   - Cập nhật nhãn nhận diện trên Web Local Dashboard: `v0.7.21 • Enterprise Core` và query cache-busting `index.css?v=0.7.21` ([index.html](../agents-ai-local/public/dashboard/index.html)).
   - Giữ nguyên toàn vẹn hồ sơ phát hành đã push lên Git của [v0.7.20](./CHANGELOG_v0.7.20.md) (`40c0478`).
   - Đồng bộ [HUONG_DAN_SU_DUNG.md](../HUONG_DAN_SU_DUNG.md), [README.md](../README.md), [AGENTS.md](../AGENTS.md) và [changelog/README.md](./README.md) cho chu kỳ `v0.7.21`.

---

## 2. Chi Tiết Thay Đổi Kỹ Thuật (Sau Mốc Push `40c0478`)

### A. Tương Thích Runtime Node SEA & SQLite Migration Cho Bản Build
- **`agents-ai-local/src/db/client.js`**:
  - Di dời `CREATE INDEX IF NOT EXISTS idx_usage_events_acc_req ON usage_events(account_id, request_id)` xuống ngay **sau** bước `ALTER TABLE usage_events ADD COLUMN request_id TEXT DEFAULT ''`. Khắc phục lỗi `ERR_SQLITE_ERROR: no such column: request_id` khi `AgentsAI-Server.exe` khởi động trên file `bridge.db` kế thừa từ bản Release cũ (`v0.7.18` trở về trước).
- **`agents-ai-local/src/config/index.js`**:
  - Ưu tiên nhận diện `packageRoot` chứa đồng thời `public/` và `package.json` trước khi dò ngược `../../package.json`.
  - Nhận diện `isBuildBinary` (`agentsai-server`) tại thời điểm static import (khi `process.argv[1]` chưa có script path) để `AgentsAI-Server.exe` luôn gắn đúng `AgentsAI-Release/data/bridge.db`, trong khi chế độ `--mcp` vẫn đi qua `resolveActiveDbPath()`.
- **`agents-ai-local/src/mcp/stdio-guard.js`, `src/server.js` & `scripts/sync-router-core.mjs`**:
  - Nạp `stdio-guard.js` ngay dòng đầu `server.js` kèm nhận diện `isFastifyHttpOnly` và thêm chốt kiểm tra `path.basename(process.argv[1]).startsWith('sync-router-core')` trong `sync-router-core.mjs` để `AgentsAI-Server.exe --mcp` và `server.cjs --mcp` giữ `stdout` JSON-RPC sạch 100%, không lẫn log CLI.
- **`agents-ai-local/src/discovery/dependency-graph.js` & `src/knowledge/on-demand-documents.js`**:
  - Kiểm tra `fs.existsSync(WORKER_SCRIPT_PATH)` để tự động fallback `buildStaticGraph` khi `context-collector-worker.js` đã được inline trong bundle CJS/SEA.
  - Phân giải `ai-core/catalog.json` tại `packageRoot` (trong Release) trước khi fallback về `packageRoot/..` (trong Dev).
- **`agents-ai-local/src/checks/runner.js` & `src/checks/eslintPatch.js`**:
  - Chuyển sang gọi `'node'` thay `process.execPath` khi tiến trình hiện tại là `AgentsAI-Server.exe` để tránh spawn nhầm binary server khi chạy `--check` hoặc ESLint.

### B. Quy Trình Đóng Gói 1 Chạm & Tài Liệu Người Dùng (`build.mjs`, `HUONG_DAN_SU_DUNG.md`, `README.md`)
- **`agents-ai-local/scripts/build.mjs`**:
  - Dùng đường dẫn tương đối `dist/AgentsAI-Server.exe` kèm cơ chế retry 3 lần (delay 800ms) cho `postject` nhằm chống lỗi transient trên Windows ngay sau khi copy binary 97 MB.
  - Đóng gói kèm `scripts/patch-agy-change-account.mjs`, `docs/`, `changelog/` sang `Desktop/AgentsAI-Release`.
  - Bổ sung `syncInstalledExtensionFromVsix()` tự giải nén `.vsix` đồng bộ SHA-256 100% cho extension cục bộ Anti IDE & VSCode sau mỗi lần build.
- **`HUONG_DAN_SU_DUNG.md`, `README.md`, `AGENTS.md`**:
  - Cập nhật quy chuẩn `12 Bất biến hệ thống`, `npm run build:check`, `npm run patch:ide`, API Gateway Info Modal, Prompt Cache 5m/1h, Active Instance Auto-Switching, và bổ sung `gateway-registry.js` / `ide-host-discovery.js` vào bảng module cốt lõi `AGENTS.md`.

### C. Đồng Bộ UI & Gia Cố Anti IDE Chat Button Extension (`tools/antigravity-model-router-chat-button/`, `tools/vscode-model-router/`)
- **`ui/composer-view.cjs`, `ui/composer.css` & `tools/vscode-model-router/layouts/vscode.css`**:
  - Đồng bộ 1:1 với menu **Select Model** gốc của Antigravity IDE: tách SVG icon dùng chung `createSvgIcon`, thay mũi tên `'›'` bằng chevron SVG `14×14`, dùng `justify-between` + `flex-1 min-w-0`, giữ mục đang chọn ở chữ sáng + dấu tích `✓` sát lề phải và tự hoán đổi sang mũi tên submenu khi `:hover` / `:focus-visible` / `[aria-expanded="true"]`, bỏ nền cố định `[aria-checked="true"]` và chỉ tô nền khi `:hover` / `:focus-visible` / `[aria-expanded="true"]`.
  - Thêm `setTooltip()` + `data-tooltip-open="1"` và reset tọa độ đo tooltip trước khi tính `getBoundingClientRect()` nhằm tránh tooltip gốc trình duyệt bật đè khi đang hover.
- **`composer-button.cjs` & `checks/renderer-performance.cjs`**:
  - Tự đóng menu khi mất focus khỏi `<iframe>` qua sự kiện `blur` trên `globalThis` (`syncGlobalListeners()`), gom 4 vòng lặp cập nhật DOM nút ngữ cảnh thành `paintContextButtons()`, và ưu tiên focus mục đang chọn khi mở submenu bằng `ArrowRight`.
- **`host/ide-session.cjs`, `host/settings-injector.cjs` & `cdp-client.cjs`**:
  - Tái sử dụng `createRendererExpression()` từ `renderer-payload.cjs`, bổ sung `evalIfLive()`, kiểm tra `stopped` trong `discover()`, chờ `refreshTask` đang chạy hoàn tất trong `reconnect()`, gọi `fail()` trước `socket.close()` khi CDP timeout, giới hạn `antigravity.changeAccount` chỉ chạy ở cửa sổ IDE đang focus và kiểm tra `document.body || document.documentElement` trước khi gắn `MutationObserver` Settings.

### D. Chuẩn Hóa Tài Liệu AI & Harness Mặc Định Kèm Lõi (`Auto Core-Extend` & Luật 3 Đích Đến)
- **`agents-ai-local/src/knowledge/core-resolver.js`**:
  - Chuyển sang chế độ mặc định **tự động luôn kèm Lõi (`auto:core`)** theo thứ tự `[Dự án trước] -> [Lõi sau]` khi tài liệu dự án trùng ID với Lõi mà không khai báo tắt; hỗ trợ Opt-Out tường minh qua `extends: none` hoặc `core: false` (vẫn giữ nguyên 1 bản `model-router.md` và `AGENTS.md` theo Dual-Core Authority), đồng bộ khớp 1:1 đường dẫn `agents`/`skill` với Extension Composer.
- **`agents-ai-local/src/checks/runner.js`, `src/harness/router.js`, `src/knowledge/resolver.js`, `src/mcp/server.js`**:
  - `runProjectChecks` khi bỏ trống `checks` tự giữ nền Core `['syntax', 'security']` (+ `'eslint'` nếu có) và tự đọc `checks`, `required_checks`, `disabled_rules` trong `.agentsfullai/project.json`; khóa cứng không cho phép tắt `syntax/*`, `security/*`, `io/*`, `checks/*`.
  - Đồng bộ `filterApplicableProjectRequiredChecks` trong `HarnessRouter.completeTask` để tôn trọng `disabled_rules` và phạm vi framework thực tế của workspace, tránh kẹt giả `GATE_SCOPE_INSUFFICIENT`; gỡ dấu vết tên dự án ngoài khỏi `resolver.js`.
- **`agents-ai-local/scripts/sync-router-core.mjs` & `scripts/diagnose.mjs`**:
  - Bổ sung `syncAiCore()` tự đồng bộ SHA-256 trọn bộ `9/9` tài liệu `ai-core/` cùng [docs/ai-and-harness-setup-guide.md](../docs/ai-and-harness-setup-guide.md) sang `~/.gemini/config/.ai/` và tích hợp kiểm tra `#8 AI Core Docs Parity` vào `npm run doctor`.
- **`docs/ai-and-harness-setup-guide.md`, `docs/slash-commands-guide.md`, `plans/adr-012-harness-subagent-rule-division.md`, `ai-core/README.md`**:
  - Ban hành **Luật 3 Đích Đến** (Lõi phổ quát $\leftrightarrow$ Kho `main-setup` dùng chung dòng stack $\leftrightarrow$ Dự án con thêm/bớt riêng) kèm 3 mẫu cấu hình cho mọi loại dự án (HTML/CSS/JS thuần, Node/Fastify, hệ Web Fullstack).

### E. Tương Thích Antigravity IDE `v2.9.0+` (`Change Account` & `Settings Injector`)
- **`scripts/patch-agy-change-account.mjs` (`npm run patch:ide`)**:
  - Tự động nhận diện động biến VS Code API (`vscodeVar`: đổi từ `n` ở `v2.8` sang **`l`** ở `v2.9.0`) và `ctxVar` (`a`) trực tiếp từ lời gọi `commands.registerCommand("antigravity.signOut", ...)`, thay toàn bộ tham chiếu `n.` trong snippet `antigravity.changeAccount` bằng `${vscodeVar}.`.
  - Nâng cấp neo Status Menu (`target1Re`) sang biểu thức chính quy chịu lệch xuống dòng giữa `label:"Account",` và `kind:${vscodeVar}.QuickPickItemKind.Separator` (báo lỗi rõ ràng nếu mất neo); giữ 100% tính idempotent qua các lần chạy liên tiếp.
- **`tools/antigravity-model-router-chat-button/extension/host/settings-injector.cjs`**:
  - Thay `.catch(() => {})` im lặng khi gọi `antigravity.changeAccount` bằng cảnh báo `showWarningMessage` hướng dẫn chạy `npm run patch:ide` + `Reload Window` nếu IDE vừa tự cập nhật làm mất patch, đồng thời đồng bộ bản đã vá sang thư mục extension cục bộ.
- **`agents-ai-local/src/test/change-account-consensus.test.mjs`**:
  - Bổ sung bài test fixture cô lập kiểm chứng `patchAgyIde()` hoạt động idempotent trên cả hai cấu trúc minify `v2.8` (`n`) và `v2.9+` (`l`).

### F. Quota Gemini IDE (`Anti Thường` & Ẩn 3P Rỗng), Thống Kê Tokens/Cache & Tinh Gọn Script Khởi Chạy
- **`agents-ai-local/public/dashboard/containers/account-card.js` & `containers/brain-env.js`**:
  - Bỏ fallback ép vòng `N/A Tuần` (`showCWeek = cWeekPct !== null`) và lọc `is_snapshot !== true` để ẩn hoàn toàn nhóm GPT/Claude khi tài khoản Gemini IDE không có dữ liệu đo hợp lệ; đồng bộ logic `hasQuotaMetric()` cho ô `IDE Live Quota` trong Brain cockpit.
- **`agents-ai-local/src/quota/ide-host-discovery.js` & `docs/ide-quota-hosts.md`**:
  - Mở rộng đọc PEB `EnvCsrfToken` cho `language_server.exe` và bổ sung `createDaemonHubLookup()` quét `~/.gemini/antigravity/daemon/hub_<httpPort>.json` khớp `pid` cho **Antigravity App (`app` v2.35.2+)** dùng cổng động `--https_server_port 0`, giữ nguyên ưu tiên `antigravity_ide` $\rightarrow$ `vscode_extension` $\rightarrow$ `app` và giữ `httpPort` đồng nhất với `protocol: 'https:'`.
- **`agents-ai-local/src/pool/usage-logger.js`, `public/dashboard/components/stats-grid.html`, `containers/stats-grid.js`, `styles/stats.css`**:
  - Mở rộng `UsageLogger.getSummary()` cộng `cache_read_tokens` + `cache_write_tokens` (tách riêng `cached_tokens` đã nằm trong `prompt_tokens` của OpenAI bằng `MAX(0, input_tokens - cache_read_tokens)` để không cộng trùng) và hiển thị `Cache: X đọc / Y ghi` ngay dưới `in / out` trên thẻ **Tokens Xử Lý**.
- **Tinh gọn Launcher Repo**:
  - Gỡ 6 file trùng lặp/cứng đường dẫn trong `agents-ai-local/` (`start.vbs`, `stop.vbs`, `restart.vbs`, 3 shortcut `.lnk`), giữ bộ script động chuẩn duy nhất ở gốc repo (`Start.vbs`, `Stop.vbs`, `start.sh`, `stop.sh`).

---

## 3. Bằng Chứng Kiểm Thử (Verified 25/11/2026 – 01/12/2026)

- **Extension Anti IDE & VSCode (`tools/antigravity-model-router-chat-button/checks/*`, `tools/vscode-model-router/*`) — 01/12/2026**:
  - `node --check` trên toàn bộ file `.cjs` trong extension, `scripts/patch-agy-change-account.mjs` và `agy/vscode/extension.js` sau patch — **PASS**.
  - `context-slider.cjs`, `renderer-performance.cjs`, `instruction-catalog.cjs`, `attachment-confirm.cjs`, `session-lifecycle.cjs`, `test.cjs`, `session-test.cjs`, `spacing-test.cjs`, `update-test.cjs` — **9/9 script PASS**.
  - `npm run doctor` (`diagnose.mjs`) — **6 PASS, 2 WARN (chưa kiểm chứng), 0 FAIL** (`Router Core Parity` & `AI Core Docs Parity` khớp 100% SHA-256).
- **Tương Thích Thực Tế Antigravity IDE `v2.9.0` — 01/12/2026**:
  - `npm run patch:ide` chạy 2 lần liên tiếp (idempotent) trên `Antigravity IDE v2.9.0` — **PASS** (`Server Manager: Gd.AntigravityServerManager`, `Status Container: Zq`, `Settings Opener: Yq`, `VSCode API Var: l`).
  - Đối soát toàn bộ API nội bộ trong `v2.9.0` (`AntigravityServerManager`, `antigravityUnifiedStateSync`, `uss-userStatus`/`uss-oauth`, `AUTH_SYNC_SECRET_KEY`, `app_storage.json`, Credential `'gemini:antigravity'`) — **100% tương thích**.
  - Live `npm --prefix agents-ai-local run check:quota` và `GET /api/dashboard/ide-quota`: đọc thành công `source: 'live_language_server'` (`ide_host: 'antigravity_ide'`, `Google AI Pro`); `GET /api/ide/vault-accounts?stored_only=1` trả đủ `6` tài khoản; CDP Chat iframe xác nhận `__agentsfullaiComposerButton` (`installed: true`).
- **Toàn bộ Test Suite (`npm run test:all`) — 01/12/2026**: **Các script tích hợp PASS + `895/895` `node --test` PASS** (`0 fail`, `0 skipped`, bao gồm ca test mới cho `patchAgyIde` `v2.8`/`v2.9+`, ẩn GPT/Claude khi thiếu trên Gemini IDE, Anti App `v2.35.2+` qua TLS loopback và `UsageLogger.getSummary()` không cộng trùng OpenAI cache).
- **Build & Chẩn đoán (`npm run build` / `npm run build:check`) — 01/12/2026**:
  - **EXIT 0** (`diagnose.mjs`: **6 PASS, 2 WARN (chưa kiểm chứng), 0 FAIL**; đóng gói `AgentsAI-Server.exe`, `agentsfullai-model-router-anti-ide-0.3.1.vsix`, `agentsfullai-model-router-vscode-0.1.0.vsix`, đồng bộ extension cục bộ và xuất bản ra `C:\Users\vminh\OneDrive\Desktop\AgentsAI-Release`).
- **Kiểm chứng Live trên `C:\Users\vminh\OneDrive\Desktop\AgentsAI-Release\AgentsAI-Server.exe` — 25/11/2026**:
  - HTTP `200 OK` toàn bộ tuyến chính (`/health` `mode: "build"`, `/dashboard`, `/pricing`, `/reddog`, `/api/accounts`, `/api/models`, `/api/dashboard/stats`, `/api/dashboard/ide-quota` `live_language_server`, `/api/dashboard/brain/environment`, `/api/ide/vault-accounts`, `/api/context-discovery/settings`, `/api/accounts/api-yetoken/request-logs`).
  - MCP `--mcp` (`AgentsAI-Server.exe` & `server.cjs`) trả đủ **15 tools** JSON-RPC sạch; MCP của IDE tự động chuyển DB sang `AgentsAI-Release/data/bridge.db` qua `agents-ai-active-instance.json`.
  - Nghiệm thu thực chiến `@model-router` (`preflight_check` → `delegate_ai` → `complete_hybrid_task`) thông tuyến với `api-yetoken` (`claude-opus-5-5`, xác minh kênh `F1-Kiro` / `F2-Kiro`).
- **An toàn Git Push**: Xác minh `git check-ignore -v` và `git ls-files` ở cả 2 repo Dev & Release đều chặn 100% `data/`, `*.db*`, `.env`.
