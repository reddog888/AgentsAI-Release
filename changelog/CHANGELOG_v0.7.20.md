# 🔥 Nhật Ký Nâng Cấp v0.7.20 (14/11/2026 – 25/11/2026)

> **Trạng thái**: 🔥 Đã Chốt & Hoàn Tất Toàn Diện (Finalized)  
> **Thời gian cập nhật**: 25/11/2026  
> **Phiên bản trước**: [v0.7.19](./CHANGELOG_v0.7.19.md)  
> **Kết quả kiểm thử tổng thể**: **5/5 script tích hợp PASS + 857/857 `node --test` PASS (Zero Regression, 0 fail, 0 skipped); Gateway Billing 33/33 PASS, Modal Info 40/40 PASS, Prompt Cache 23/23 PASS, Change Account Consensus & Modern Host 58/58 PASS, In-Tab Isolated Serialization & SLS Parity 3/3 PASS**

---

## 1. Tóm Tắt Trọng Tâm Phiên Bản v0.7.20

1. **Đổi Tài Khoản Antigravity Native Từ Settings IDE (Change Account Consensus & Token Vault)**:
   - **Runtime CDP Injector**: Tiêm tùy chọn *"Change Account"* trực tiếp vào trang `settings-standalone` iframe của Antigravity IDE qua Chrome DevTools Protocol (`settings-injector.cjs`), bắt sự kiện click và kích hoạt lệnh `antigravity.changeAccount` mà không can thiệp DOM tĩnh.
   - **Token Vault Switch Endpoints**: Cung cấp 2 route mới `/api/ide/vault-accounts` (lấy danh sách tài khoản kèm quota 5h/tuần và trạng thái xác thực) và `/api/ide/vault-accounts/switch-token` (cấp phát token OAuth từ `ide_account_vault`, bảo toàn `previous_keyring` để không mất refresh token cũ, thăng cấp Native mà không thay đổi ghim `global_sticky` Web Local).
   - **Cửa Sổ Bảo Vệ 15s & Chống Lây Nhiễm Quota**: Đóng gói `BrainSyncManager.resolveLiveNativeEmail({ storedOnly, force })` kết hợp bộ đệm `_promotedNative` và biến đếm thế hệ `_nativeSwitchGeneration`; khi Language Server chưa kịp khởi động lại và vẫn trả email cũ, hệ thống tự động trả về `null` thay vì ghép quota cũ sang tài khoản mới.
   - **Vá Lỗi Ngầm Lõi IDE & Tinh Gọn Triệt Để**:
     - Sửa lỗi nghiêm trọng `ReferenceError: _srvMgr is not defined` trong `agy/vscode/extension.js` bằng cách hoist `const _srvMgr` và `let restartedServer = false` ra ngoài scope `withProgress`.
     - Tách `_syncIdeState` thành `_pushUssState` và `_syncLocalFilesAndStatus` giúp thao tác ghi storage/secrets/status chỉ chạy 1 lần.
     - Gom luồng đọc Quota IDE dùng chung trong `dashboard.js` qua `resolveIdeQuotaWithVault`, loại bỏ hoàn toàn các import và biến chết (`fs`, `fileURLToPath`, `__filename`, `__dirname`, `_nonNativeQuotaCache`).
2. **Chuẩn Hóa Nhãn Phát Hành v0.7.20**:
   - Cập nhật nhãn nhận diện tại chân trang Sidebar Web Local Dashboard: `v0.7.20 • Enterprise Core` và query cache-busting `index.css?v=0.7.20`.
3. **Hệ Thống Kiểm Thử Tách Miền Nhanh, Gộp Nhóm & Cô Lập DB (`--group=` trong `run-tests.mjs`)**:
   - Triển khai kiểm thử tách 7 miền chuyên biệt (`brain`, `router`, `xpiki`, `model`, `harness`, `gemini`, `codex`) và hỗ trợ gộp nhiều nhóm trong **1 tiến trình / 1 DB tạm duy nhất** (`--group=router,xpiki`, `--group=gemini,codex`), rút ngắn thời gian check xuống `0.2s – 13s` thay vì chạy toàn bộ `~83s` mọi lúc.
   - Bảo đảm 100% các lệnh `test:*` chạy trong môi trường DB cô lập (`NODE_ENV=test`, `AGENTS_TEST_MODEL_CATALOG`, temp SQLite tự xóa `-wal`/`-shm` ở khối `finally`), tuyệt đối không chạm `data/bridge.db` đang vận hành.
4. **Tinh Gọn Thực Thi Root & Khắc Phục Lỗi Encoding Dashboard**:
   - Bỏ tầng spawn trung gian `npm --prefix agents-ai-local` tại [package.json](../package.json) root: cả 7 lệnh `test:*` gọi trực tiếp `node agents-ai-local/scripts/run-tests.mjs --group=...`.
   - Khắc phục lỗi mã hóa UTF-8 (mojibake) tại thông báo `CODEX_IDE_ACCOUNT_REQUIRED` trong `agents-ai-local/src/routes/dashboard.js`.
5. **Nâng Cấp API Gateway Info Modal, YeToken Billing, Prompt Cache & Phân Biệt Cache 5' / 1h**:
   - Tự động nhận diện thời gian thực Quota, Group và chi phí từ API Gateway (YeToken, LinksAPI, Mwapi, Xpiki).
   - Chuẩn hóa Prompt Cache Core (mặc định bật 5m cho Claude API, hỗ trợ opt-out `no_cache: true` qua `parseUserCacheIntent`, gạt sạch cờ nội bộ khỏi wire, gắn `cache_control` ở block-level text cuối của system).
   - Phân biệt Cache Write 5m vs 1h: SQLite (`usage_events.cache_write_1h_tokens`), parser `readNewApiCacheTokens`, route `/request-logs`; giao diện Modal giữ nguyên `📝 X` gọn nhẹ cho mặc định 5m (không hiện nhãn thừa) và chỉ gắn `📝 Y 1h` (màu cyan) khi có token ghi 1h.
   - Gia cố timeout mạng (3.5s $\rightarrow$ 8s) cho gateway quốc tế, bảo vệ tổng token trọn đời tài khoản khi phân trang log (`syncLiveTokenQuota` chỉ nạp trang 1 và không ghi đè khi token cũ lớn hơn), gom `pullGatewayLogs` tái sử dụng.
   - Tinh gọn tái sử dụng 4 module lõi (`checkpoint.js`, `claude-agentic-runner.js`, `prompt-cache.js` [94 dòng], `delegate-ai.js` [263 dòng]) và bộ đôi modal (`containers/` + `controllers/api-info-modal.js`).
6. **Hoàn Thiện & Tinh Gọn Pipeline Gemini Web In-Tab Bridge (`Model-Router Web Gemini`)**:
   - **In-Tab Executor Tự Chứa (`gemini-tab-executor.js`, 531 dòng)**: Thực thi same-origin `fetch` trực tiếp bên trong tab Chrome qua `chrome.scripting.executeScript`, hỗ trợ `extractBardBootstrap`, thăm dò Deep Think `hNvQHb` sớm (`400ms` ở `attempt 0`), ép cặp con trỏ nguyên tử 16-hex (`cleanR && cleanRc`), chống tách rời con trỏ & chệch thread (`GEMINI_THREAD_DIVERGED`), và phân biệt chính xác `NOT_SENT` vs `SEND_UNKNOWN` qua cờ `injected`.
   - **Điều Phối & Lưu Trữ Bền Vững**: Mở rộng `bridge-poller.js` sang `?provider=all`, bọc `failTask` trong giao dịch `BEGIN IMMEDIATE` chống race condition `JOB_TERMINAL_CONFLICT`, dọn stale cursor Gemini trong `completeTask`, chặn rò rỉ `:active` vào scoped session và bảo vệ nhánh query `?c=` theo host trong `tab-detector.js`.
   - **Tinh Gọn & Vá Hồi Quy Đa Tầng (16 File Pipeline)**: Chuẩn hóa helper dùng chung (`matchesNormalizedGeminiModel`, `DATE_SUFFIX_RE` chống Snapshot Drift, `buildBardHeaders`, `REDIRECT_BODY_HEADERS`, `matchConversationFromUrl`, `sessionGet`/`sessionSet`, `getReceiptEntry`, `SYNC_STORAGE_KEYS`), thêm cờ `/i` cho `CURSOR_RE.conversation` (`C_` hoa) và gom kiểm tra `INVALID_GEMINI_CURSOR`.

---

## 2. Chi Tiết Nâng Cấp & Ghi Chú Bảo Trì

### A. Kiến Trúc Đổi Tài Khoản Native (Change Account Consensus)
- **`tools/.../extension/host/settings-injector.cjs`**:
  - Tiêm DOM phần tử `agy-change-account-row` vào iframe Settings khi phát hiện nút *Sign In* / *Sign Out*.
  - Helper `closeEntry(id, entry, clearFromMap = true)` gom sạch 6 khối dọn dẹp CDP kết nối; chỉ xóa khỏi `activeClients` Map khi `activeClients.get(id) === entry`, loại bỏ race condition khiến catch/detached của kết nối cũ xóa nhầm client mới.
  - Cơ chế `disposeEpoch` / `scanEpoch` ngăn chặn client bị rò rỉ hoặc tiếp tục evaluate sau khi injector đã bị dispose giữa chừng `connect()`.
  - Loại bỏ `minInterval = 25000` khi `activeClients.size === 0` (chỉ throttle 10s khi đã có client Settings hoạt động), giúp nút **Change Account** hiển thị tức thì (<1s) khi người dùng vừa mở Settings; chạy `npm run build` để đồng bộ runtime sang thư mục extension đã cài đặt.
- **`agents-ai-local/src/quota/ide-host-discovery.js` & `gemini-modern-ide.js` (Host Discovery v2.8+ & Switch Guard)**:
  - Triển khai **Triple-Guard** tìm CSRF token cho Antigravity IDE v2.8.0+ / CLI >= 1.5.2 (CommandLine regex → C# PEB `[AgyEnv]::TryReadToken` gom chung probe UTF-8/UTF-16, cache `AgyEnv_v2.dll` → Daemon Hub JSON); sửa comment `#` chuẩn PowerShell trong `catch`.
  - Truyền `{ force }` xuyên qua `IdeQuotaHost.resolve('gemini', { force })` và thêm helper `promotedEmailDuringSwitch()` trong `GeminiModernIde.readOnce` để từ chối identity LS cũ (`IDE_QUOTA_IDENTITY_CHANGED`) trong cửa sổ 15s chuyển tài khoản.
- **`agents-ai-local/src/config/active-instance.js` & `src/mcp/server.js` (Active DB Switching Cực Gọn)**:
  - Loại bỏ kiểm tra biến môi trường không tồn tại `AGENTS_AI_DB_PATH` (chuẩn hóa `DB_PATH`), tái sử dụng `unregisterActiveServer()` cho signal handlers (`exit`/`SIGINT`/`SIGTERM`).
  - Thêm guard `explicitDbEnv` ngăn lặp restart khi dùng `DB_PATH` tùy chỉnh và gom kiểm tra chuyển DB lúc nhàn rỗi vào helper `exitIfActiveDbChanged()`.
- **`scripts/patch-agy-change-account.mjs` (`npm run patch:ide`)**:
  - Tự động phân giải identifier, vá `package.json` và `extension.js` khi Antigravity IDE nâng cấp v2.8+.
- **Gia Cố Build Release & Node SEA Compatibility (`config/index.js`, `sync-router-core.mjs`, `stdio-guard.js`, `dependency-graph.js`, `on-demand-documents.js`, `checks/runner.js`, `checks/eslintPatch.js`, `scripts/build.mjs`)**:
  - `config/index.js`: Ưu tiên nhận diện thư mục gốc Release (`public/` + `package.json`) và nhận diện `AgentsAI-Server.exe` SEA (`isBuildBinary`) để máy chủ Release luôn gắn đúng `AgentsAI-Release/data/bridge.db` khi khởi chạy trực tiếp (trong khi `--mcp` vẫn qua `resolveActiveDbPath`).
  - `sync-router-core.mjs` & `stdio-guard.js` & `server.js`: Chặn `Sync result:` in nhầm ra `stdout` khi `argv[1] === __filename` trong Node SEA/`server.cjs` và nạp `stdio-guard.js` ngay dòng đầu `server.js` (kèm nhận diện `isFastifyHttpOnly`), giữ luồng MCP JSON-RPC `AgentsAI-Server.exe --mcp` sạch tuyệt đối.
  - `dependency-graph.js` & `on-demand-documents.js`: Kiểm tra `fs.existsSync(WORKER_SCRIPT_PATH)` để fallback trực tiếp `buildStaticGraph` trong bundle CJS/SEA và phân giải `ai-core/catalog.json` tại `packageRoot` trong Release.
  - `checks/runner.js` & `checks/eslintPatch.js`: Dùng `'node'` thay `process.execPath` khi chạy bên trong `AgentsAI-Server.exe` để tránh spawn nhầm binary SEA.
  - `db/client.js`: Di dời tạo chỉ mục `idx_usage_events_acc_req` xuống sau bước migration `ALTER TABLE usage_events ADD COLUMN request_id` để các file `bridge.db` từ bản Release cũ (v0.7.18 trở về trước) tự nâng cấp mượt mà khi khởi động `AgentsAI-Server.exe`.
  - `scripts/build.mjs` & Tài liệu người dùng (`HUONG_DAN_SU_DUNG.md`, `README.md`): Đóng gói kèm `scripts/patch-agy-change-account.mjs`, `docs/`, `changelog/` sang Release; tự động giải nén đồng bộ SHA-256 extension cục bộ Anti IDE & VSCode từ `.vsix`; cập nhật đầy đủ hướng dẫn `v0.7.20`.
- **`agents-ai-local/src/brain/sync-manager.js`**:
  - `extractConversationTitle(conversationId)`: Bổ sung xử lý an toàn `null` / `undefined`, trả về `default-` fallback thay vì quăng ngoại lệ `TypeError: Cannot read properties of undefined (reading 'substring')`.
  - `promoteVaultAccountToNative(email)`: Cập nhật `system_state.ide_native_live_email`, đặt mốc bảo vệ 15s tại `_promotedNative = { email, at, generation }`, tăng `_nativeSwitchGeneration` đơn điệu và dọn sạch cache RAM liên quan (`_liveStatusCache`, `_nativeQuotaCache`, `_lsConfig`).
  - `resolveLiveNativeEmail({ storedOnly, force })`: Phân giải email Native ưu tiên LS live, tôn trọng bảo vệ 15s sau khi promote, và fallback SQLite `system_state`. Khi `storedOnly = true`, bỏ qua cache RAM để đảm bảo nguồn sự thật đơn nhất.
  - `fetchLiveLanguageServerStatus`: Kiểm tra `startGeneration === this._nativeSwitchGeneration` để hủy bỏ RPC cũ đang bay; nếu LS trả về email cũ trong cửa sổ 15s bảo vệ, hàm trả về `null` để ngăn `getNativeQuota` ghép nhầm dữ liệu quota cũ sang tài khoản mới.
  - `getNativeQuota`: Coalesce các request đồng thời qua `_pendingNativeQuotaPromise`, dọn sạch promise này ngay khi có lệnh thăng cấp tài khoản để request kế tiếp chạy fresh RPC.
- **`agents-ai-local/src/routes/dashboard.js`**:
  - `GET /api/ide/vault-accounts`: Trả về danh sách tài khoản Google IDE trong Vault có `refresh_token`, format quota 1 lần duy nhất từ `vaultRows` qua `QuotaFormatter.formatVaultResponse`, sắp xếp tài khoản Native lên đầu và ưu tiên tài khoản còn nhiều quota 5h nhất.
  - `POST /api/ide/vault-accounts/switch-token`: Nhận diện `previous_keyring` từ client và lưu vào Vault trước khi cấp token mới (tránh mất mát credential cũ); chỉ thăng cấp Native khi refresh token thành công từ Google Cloud Code.
  - `resolveIdeQuotaWithVault`: Đóng gói hàm dùng chung giữa `GET /api/dashboard/stats` và `GET /api/dashboard/ide-quota`, giảm tải truy vấn lặp vào `AccountManager`.
- **`agy/vscode/extension.js` (Lõi Antigravity IDE)**:
  - Hoán đổi biến `const _srvMgr` và `let restartedServer = false` ra ngoài scope `withProgress(...)`. Khắc phục triệt để lỗi `ReferenceError: _srvMgr is not defined` làm treo IDE khi kiểm tra trạng thái khởi động lại backend.
  - Gỡ bỏ fallback HTTP dư thừa `/api/dashboard/ide-quota?stored_only=1` cùng cổng trong `_fetchVaultList` (giữ luồng `/api/ide/vault-accounts` -> `_runNodeVaultScript("list", "")`).
  - Tách hàm ghi `_pushUssState` và `_syncLocalFilesAndStatus` qua helper `_applyAccountState()`, thực thi nguyên tử 1 lần khi cập nhật trạng thái IDE.

### B. Hermetic Domain-Scoped Test Runner (`agents-ai-local/scripts/run-tests.mjs`)
- **JSDoc & Note chốt kiến trúc**: Bổ sung khối Note đầu file và JSDoc đầy đủ cho `normalizeTestArg()`, `buildCommandsForFiles()`, và `resolveGroupCommands()`.
- **7 Miền Kiểm Thử Cô Lập**:
  - `brain` (6 files), `router` (5 files), `xpiki` (4 files), `model` (`model-engine.test.js` + 2 `node --test` files), `harness` (2 files), `gemini` (đầy đủ 7 files `cloud-code-client` + `gemini-*`), `codex` (đầy đủ 5 files `codex-*` + `gpt-*`).
- **Hỗ trợ gộp nhóm & file lẻ linh hoạt**:
  - `--group=a,b` tự phân giải, khử trùng lặp qua `buildCommandsForFiles()` và chạy chung trong 1 temp DB.
  - Chạy file lẻ tự chuẩn hóa `\` trên Windows / tiền tố `agents-ai-local/` và tự tách `STANDALONE_SCRIPTS` khỏi cờ `--test`.
- **Note ranh giới**: `test:ide` (`src/test/ide-integration.test.js`) cố tình tách riêng ngoài `run-tests.mjs` vì kịch bản tích hợp này kiểm tra tài khoản Vault thật (`binbom1234567890@gmail.com`).

### C. Tối Ưu Gọi Lệnh Root & Route Dashboard
- **`package.json` (Root) & `agents-ai-local/package.json`**: Đồng bộ đầy đủ `test`, `test:all`, `doctor`, `test:brain`, `test:router`, `test:xpiki`, `test:model`, `test:harness`, `test:gemini`, `test:codex`; root gọi thẳng `node agents-ai-local/scripts/run-tests.mjs --group=...` để giảm overhead tạo tiến trình `npm` phụ.
- **`agents-ai-local/src/routes/dashboard.js`**: Chuẩn hóa thông báo tiếng Việt UTF-8 sạch tại route `GET /api/dashboard/codex-quota` (`CODEX_IDE_ACCOUNT_REQUIRED`).
- **`AGENTS.md`**: Cập nhật bảng lệnh phát triển/kiểm thử với đầy đủ `--group=...`, `--group=a,b`, mốc nghiệm thu `858/858` và bài test mới `change-account-consensus.test.mjs`.

### D. Tối Ưu Hóa & Đồng Nhất Kiến Trúc API Gateway (Gateway Registry & Request Logs)
- **Tập trung hóa Registry Độc tôn (`src/config/gateway-registry.js`)**:
  - Tạo mới module `gateway-registry.js` đóng vai trò Single Source of Truth cho toàn bộ 5 gateway: `mwapi`, `xpiki`, `linksapi`, `boxying`, `uuapi`.
  - Cấu hình thống nhất: `id`, `name`, `domains`, `headersMs`, `hasLiveUsage`, `usageUrl`, `usageNormalizer`, `currency`, `badgeClass`, `sourceBadgeClass`, và `calculateClaudeCost`.
  - Hỗ trợ tra cứu siêu tốc $O(1)$: `findGatewayByUrl`, `findGatewayByAccount`, `getGatewayHeadersTimeoutMs`, `calculateGatewayClaudeCost`.
- **Loại bỏ trùng lặp mã nguồn backend**:
  - `anthropic-sdk.js`: Loại bỏ các hàm nhận diện URL thủ công rải rác; `createAnthropicClient` dùng trực tiếp `getGatewayHeadersTimeoutMs(account)`.
  - `client.js`: `calculateClaudeCost` và 2 luồng dispatch (`executeWithFailover`, `sendSingleApiTurn`) rút gọn chuỗi kiểm tra gateway rườm rà thành 1 dòng `findGatewayByAccount(account)?.id`.
  - `provider-api-usage.js`: `apiUsageProvider(account)` tái sử dụng registry, `refreshProviderApiUsage` dùng trực tiếp `gw.usageUrl` và `gw.usageNormalizer`.
  - `routes/accounts.js`: Rút gọn chuỗi lồng ternary của `logSource` thành công thức tổng quát `gateway ? \`${gateway}_local\` : ...`.
- **Đồng bộ hóa Frontend & Giao Diện Modal ("Show List Req")**:
  - Tạo mới `public/dashboard/utils/gateway-catalog.js` và nhúng vào `index.html`.
  - `containers/api-info-modal.js`: Sử dụng `DEFAULT_GATEWAYS` và `resolveGateway` thay thế các chuỗi lồng ternary dài dòng; `hasCostUsd` tự động phân loại tiền tệ (USD vs Credits) chuẩn xác cho mọi gateway.
  - `controllers/api-info-modal.js`: Khắc phục lỗi thiếu badge cho LinksAPI, Boxying, UU API; tự động sinh nhãn và CSS badge cho mọi gateway hiện tại và tương lai.
- **Kiểm thử chuyên sâu (`src/test/gateway-registry.test.mjs`)**: 8/8 test PASS kiểm tra nhận diện domain, chống subdomain spoofing, timeout headers, và tính toán chi phí.

### E. Tinh Gọn Lõi, Prompt Cache & Gia Cố API Gateway Modal ("Show List Req")
- **Gia Cố Live Gateway Fetcher & YeToken Auto-Sync (`src/config/gateway-billing.js`)**:
  - Tăng `GATEWAY_FETCH_TIMEOUT_MS = 8000` (8s), loại bỏ lỗi ngắt kết nối do mạng quốc tế khi truy vấn danh sách 100 log items từ YeToken / NewAPI.
  - Tự động nhận diện và đồng bộ `group`, `used_quota`, `remain_quota` từ `/api/token/` và `/api/token/logs`, phản ánh đúng chi phí và nhóm mới sau khi nạp tiền hoặc đổi group.
- **Chuẩn Hóa Prompt Cache Core & Phân Biệt 5' vs 1h (`prompt-cache.js`, `gateway-registry.js`, `delegate-ai.js`)**:
  - Mặc định bật Cache 5m (`type: 'ephemeral'`) cho tài khoản Claude API được hỗ trợ; hỗ trợ opt-out tức thì (`no_cache: true` / `cache: false` / `prompt_cache: false`) qua `parseUserCacheIntent()`.
  - Khai báo năng lực cache làm Single Source of Truth trong `gateway-registry.js` (`cacheCapability: { supported, ttl_1h, mode }`), tự động downgrade an toàn `1h -> 5m` trên các gateway chỉ hỗ trợ 5 phút.
  - Áp dụng `cache_control` ở cấp độ block-level trên khối text cuối của `system` (không chèn top-level và không làm biến đổi mảng `messages`), gạt sạch cờ nội bộ qua `stripInternalFields()` trước khi gửi wire.
  - Khép kín luồng phân biệt Cache Write 5m và 1h: migration cột `cache_write_1h_tokens` trong SQLite `usage_events`, bóc tách `cw` (5m) và `cw1h` (1h) trong `gateway-billing.js`, trả `cache_write_1h` từ route `/request-logs`; giao diện modal giữ nguyên hiển thị `📝 X` (amber) cho mặc định 5m mà không hiện nhãn thừa, chỉ gắn thêm nhãn `📝 Y 1h` (cyan) khi có token ghi 1h để giảm tải thị giác và tinh gọn logic.
- **Sửa Lỗi & Tinh Gọn Modal Request Logs (`containers/` & `controllers/api-info-modal.js`, `routes/accounts.js`)**:
  - Đặt guard `hasFullTokens`: Ngăn chặn việc nạp 20 bản ghi trang 1 ghi đè làm sụt giảm tổng token trọn đời của tài khoản (`syncLiveTokenQuota` chỉ chạy ở `page === 1` và bảo vệ token cũ).
  - Tách hàm dùng chung `pullGatewayLogs` thay thế 3 khối fetch lặp lại trong `routes/accounts.js`.
  - Sửa chuẩn hóa bộ chọn ID `pool-${provider}` và tự động re-query badge khi re-render để tránh lỗi detached DOM element.
  - Tối ưu hiệu năng modal đạt $0\text{ms}$ delay, hỗ trợ đầy đủ phím bấm bàn phím và sao chép 1 chạm Request ID.
  - Tinh gọn UI & CSS Modal theo chuẩn Flat Minimalist: Loại bỏ vạch kẻ `api-info-sep` thừa thãi, thiết lập khoảng cách dọc `gap: 0.85rem` trong `#api-info-summary`, bọc khối Daily và Rate Limits trong `.api-info-section` (`gap: 0.35rem`) chấm dứt hoàn toàn tình trạng dính chùm; tinh chỉnh huy hiệu ID và font tiêu đề section nhỏ gọn, thanh thoát.
  - **Bộ nhớ đệm Response Cache phía Client (`fetchAPI` SWR-like, 5-Phút mặc định)**: Bổ sung tiện ích `fetchAPI(url, options, cacheConfig)` trong `public/dashboard/utils/utils.js` (chỉ cache GET JSON theo `expiresAt` từng mục, mặc định 5 phút = 300.000ms), gộp request song song (SWR In-flight Deduplication) kèm cô lập `AbortSignal` theo từng người gọi (`withAbort`), dọn dẹp On-Access giải phóng RAM và `invalidateApiCache(target)` khớp chính xác theo key hoặc segment đường dẫn; tinh gọn bỏ alias thừa (`.cache`/`.clear`/`.invalidate`/`DEFAULT_TTL_MS`). Mở rộng sang `models-config.js` để nạp `/api/models` tức thì $0\text{ms}$ (kèm invalidate sau khi migrate `localStorage`) và gia cố `reloadSequences` trong `controllers/accounts.js`.
- **Tinh Gọn & Tái Sử Dụng 4 Module Lõi**:
  - `src/task/checkpoint.js`: Tinh giản logic lưu trữ và khôi phục checkpoint workspace, loại bỏ code thừa.
  - `src/harness/claude-agentic-runner.js`: Tối ưu hóa vòng lặp runner, chuyển tiếp cờ `no_cache` / `cache_ttl`, gỡ bỏ import không dùng.
  - `src/providers/claude/prompt-cache.js`: Tinh gọn xuống **94 dòng**, fast-path đánh giá năng lực tài khoản 0 truy vấn DB khi có sẵn bản ghi tài khoản.
  - `src/mcp/delegate-ai.js`: Tinh gọn xuống **263 dòng**, thay thế regex thô sơ bằng `parseUserCacheIntent()` chính xác tuyệt đối.

### F. Pipeline Gemini Web In-Tab Bridge & Tinh Gọn Toàn Diện (22/11/2026)
- **In-Tab Scripting Executor Tự Chứa (`chrome-extension/bg/worker/gemini-tab-executor.js`, 531 dòng)**:
  - Triển khai `inTabGeminiExecutor` chạy độc lập hoàn toàn trong `ISOLATED` world của tab `gemini.google.com` (`chrome.scripting.executeScript`), dùng same-origin `fetch` với TLS/HTTP2 của Chrome.
  - Tự chứa helper `fail(code, error, commitState, extra)`, `extractBardBootstrap`, regex tĩnh `R_HEX_RE`/`RC_HEX_RE`/`R_JSON_RE`/`RC_JSON_RE`, ép cặp con trỏ nguyên tử 16-hex (`cleanR && cleanRc`), chuẩn hóa `sanitizeConvId` cho `c_`/`C_`, phát hiện chệch thread (`GEMINI_THREAD_DIVERGED`), và thăm dò sớm Deep Think `hNvQHb` (`400ms` ở `attempt 0`).
  - Trong `executeGeminiWebInTab`, dùng chung `base`, theo dõi cờ `injected` để phân biệt `NOT_SENT` vs `SEND_UNKNOWN`, và kiểm tra `ackRes.ok` khi báo cáo về `/api/bridge/complete`.
- **Extension Poller, Outbox & Popup (`bridge-poller.js`, `bridge-task-runner.js`, `tab-detector.js`, `cookie-extractor.js`, `popup-controller.js`)**:
  - `bridge-poller.js`: Chuyển `/api/bridge/poll?provider=all&wait=15000`, định tuyến `task.provider === 'gemini'` sang `executeGeminiWebInTab`.
  - `bridge-task-runner.js`: Gom helper `getReceiptEntry(key)` cho toàn bộ điểm đọc receipt outbox/recovery, giữ nguyên thứ tự ghi `gptReplayFilter:v1` trước khi xóa tombstone.
  - `tab-detector.js` & `cookie-extractor.js`: Gom `matchConversationFromUrl`, tách `isChatGptHost` bảo vệ cả nhánh query `?c=`, gom `sessionGet`/`sessionSet` với fallback RAM.
  - `popup-controller.js`: Bổ sung `SYNC_STORAGE_KEYS` (bảo toàn 100% key `chrome.storage.local` hiện hành) và `onQuotaSyncResponse` cho `FORCE_SYNC_QUOTA`.
- **Backend Protocol, Validator, Sanitizer & Bridge (`web-protocol.js`, `web-client.js`, `cursor-sanitizer.js`, `result-validator.js`, `client.js`, `bridge.js`, `bridge-manager.js`)**:
  - `web-protocol.js` & `result-validator.js`: Xuất `matchesNormalizedGeminiModel` dùng chung, tách `DATE_SUFFIX_RE` bảo vệ chống Snapshot Drift trên `modelMatches`, dùng `Array(97).fill(null)`.
  - `web-client.js` & `cursor-sanitizer.js`: Đưa `REDIRECT_BODY_HEADERS` lên cấp module, tái sử dụng `BROWSER_UA` và `buildBardHeaders`, thêm cờ `/i` cho `CURSOR_RE.conversation`.
  - `bridge-manager.js` & `routes/bridge.js`: Bọc `failTask` trong `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK` chống race `JOB_TERMINAL_CONFLICT`, cho phép `completeTask` dọn stale cursor Gemini khi `parent_message_id` rỗng, chặn rò rỉ `:active` vào scoped session, bảo toàn legacy base key và gom kiểm tra `INVALID_GEMINI_CURSOR`.

---

## 3. Bằng Chứng Kiểm Thử (Verified 25/11/2026 — Sau Mọi Chỉnh Sửa Cuối)

- **Kiểm tra cú pháp (`node --check`)**: Toàn bộ các module sửa đổi (`settings-injector.cjs`, `active-instance.js`, `mcp/server.js`, `gemini-modern-ide.js`, `ide-host-discovery.js`, pipeline Gemini Web & Gateway/Modal) đạt **0 lỗi cú pháp**, và biên dịch C# `AgyEnv` qua `Add-Type` thành công (`CSHARP_COMPILE_OK`).
- **Kiểm chứng Cô lập & SLS Parity**:
  - `inTabGeminiExecutor` isolated serialization (`new Function` scope độc lập): **`ISOLATED_SERIALIZATION_AND_GUARDS_100_OK`**.
  - `sls-model-effort-parity.test.mjs`: **3/3 PASS** (bảo vệ chống Snapshot Drift & model/effort alignment).
  - Xác minh trực tiếp: `modelMatches` chặn drift ngày (`false`), `extractChatGptConversationId` chặn host lạ ở `?c=` (`null`), `sanitizeGeminiConversationId('C_...')` chuẩn hóa thành `c_...`.
- **Bộ Kiểm Thử API Gateway, Prompt Cache & Modal**:
  - `gateway-billing.test.mjs`: **33/33 tests PASS** (Pure-JS Safe Expression Parser, token補充, currency, tiered expressions, 5m/1h live log splitting).
  - `api-info-modal.test.mjs`: **40/40 tests PASS** (Modal rendering, Stale response guard, reload status, safe cost parsing, default 5m uncluttered & 1h badge rendering, fetchAPI response cache với `expiresAt` theo từng mục, custom TTL, force bypass, SWR in-flight deduplication, cô lập `AbortSignal` theo caller, `invalidateApiCache` theo segment đường dẫn, `isApiAccountMode` verification, và modal cache/refresh integration).
  - `claude-prompt-cache.test.mjs`: **23/23 tests PASS** (Wire sanitization, block-level system cache_control, probe bypass, gateway capability matrix, 1h downgrade, nested usage).
  - **Live Browser Subagent Verification**: Kiểm chứng trực tiếp trên Chrome DevTools với tài khoản YeToken: hiển thị trọn vẹn 4 thẻ stats, nạp 43 dòng request logs, ấn "Cập nhật ngay" thành công trong ~1.5s.
- **Bộ Kiểm Thử Change Account Consensus, Active Instance & Modern Host**:
  - `server-endpoints.test.js`: **10/10 integration tests PASS**
  - `active-instance-switching.test.mjs` + `change-account-consensus.test.mjs` + `ide-quota-modern-host.test.mjs`: **58/58 tests PASS** (`0 fail`, `0 skipped`).
- **Toàn bộ Test Suite Tổng thể (`npm run test:all`)**: **5/5 script tích hợp PASS + 857/857 `node --test` PASS** (`0 fail`, `0 skipped`).
- **Chẩn đoán & Kiểm tra ngoại tuyến Extension**:
  - `npm run doctor`: **PASS** (WAL `ok`, Lease & Linter chuẩn xác; lưu ý chạy `npm run build` để đồng bộ `settings-injector.cjs` ra bản extension cài đặt).
  - `session-lifecycle.cjs`: **PASS** (Anti IDE discovery, ancestry cycle protection, workspace scoping).
  - `context-slider.cjs`: **PASS** (Context button & menu sync, unavailable state & recovery).
- **Tính toàn vẹn Database thực tế ([bridge.db](../agents-ai-local/data/bridge.db))**:
  - `global_sticky`: `openai_api-gpt-xpiki` (nguyên vẹn 100%, bảo toàn Bất biến #1).
  - `ide_native_live_email`: `binbom1234567890@gmail.com`.
  - `ide_account_vault`: 5/5 tài khoản Google AI Pro được bảo toàn nguyên trạng.
