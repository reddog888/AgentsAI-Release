# 🚀 Nhật Ký Nâng Cấp v0.7.24 (03/12/2026 – 08/12/2026 – Đã Chốt)

> **Trạng thái**: ✅ Đã Chốt (Finalized — Khởi tạo từ nền tảng `v0.7.23` đã chốt)  
> **Thời gian thực hiện**: 03/12/2026 – 08/12/2026  
> **Phiên bản tiếp theo**: [v0.7.25](./CHANGELOG_v0.7.25.md)  
> **Phiên bản trước (Đã chốt)**: [v0.7.23](./CHANGELOG_v0.7.23.md)

---

## 1. Trọng Tâm Phiên Bản v0.7.24

- Sẵn sàng tiếp nhận các chỉnh sửa, vá lỗi hoặc tối ưu thực chiến phát sinh từ nền tảng `v0.7.23` đã chốt (`906/906 node --test` PASS, `7/7 run_project_checks` PASS, `doctor` `0 FAIL`, giả lập Build + Clone PASS).

---

## 2. Tối Ưu Hóa YeToken & Chống Bắn Thừa Request API Gateway

- **Gộp yêu cầu đồng thời (Single-Flight) & Tôn trọng `statPath: null`** ([gateway-billing.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/config/gateway-billing.js)):
  - Thêm bộ gộp in-flight theo khóa `accountId:page` (tách riêng theo `database` qua `WeakMap`) và cắt lát kết quả theo `limit`, loại bỏ tình trạng bắn kép lên Gateway khi bấm *"Cập nhật ngay"* gọi song song `/quota` và `/request-logs`.
  - Sửa lỗi `resolveLiveProtocolCandidates` ghi đè `gw.statPath === null` bằng `baseAdapter.statPath`, giúp **YeToken** bỏ qua hoàn toàn `/api/log/self/stat` đúng như cấu hình trong [gateway-registry.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/config/gateway-registry.js#L204-L220).
- **Khóa chặt `skip_live=1`, sửa vòng lặp key `0` request & bỏ fallback `/api/pricing` trùng** ([routes/accounts.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/routes/accounts.js)):
  - Chặn nhánh tự đồng bộ `global_sticky` (`yetoken` / `linksapi`) trong `GET /api/accounts` khi client truyền `?skip_live=1`.
  - Luôn lưu `is_live_gateway: true` trong `syncLiveTokenQuota` (mà không ghi đè `requests` local về `0` khi `/api/log/self` fallback) và kiểm tra `!parsed?.billing?.is_live_gateway`, tránh lỗi key mới chưa có lượt gọi bị gọi mạng lặp lại mỗi lần đọc `/api/accounts`.
  - Xóa lời gọi `syncGatewayPricing` trùng lặp sau `pullGatewayLogs` trong `GET /api/accounts/:id/request-logs`.
- **Chống render kép Modal & đồng bộ `observed_at` lần mở đầu** ([controllers/api-info-modal.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/public/dashboard/controllers/api-info-modal.js)):
  - Truyền `skipSummaryRender: true` khi `handleRefreshLive()` gọi song song `loadRequestLogs` để phần tóm tắt Modal chỉ render 1 lần sau khi `Promise.all` hoàn tất; cập nhật `cached.quota.observed_at` khi nhận `token_info`.
- **Kiểm thử hồi quy bổ sung**: Thêm các test mới trong [gateway-billing.test.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/test/gateway-billing.test.mjs), [provider-api-usage.test.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/test/provider-api-usage.test.mjs), và [api-info-modal.test.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/test/api-info-modal.test.mjs).

---

## 3. Chuẩn Hóa Hồ Sơ Hiện Trạng Hệ Thống (`docs/ARCHITECTURE.md` & `docs/FEATURES.md`)

- Ban hành bộ **Living Documentation** chuẩn Tech & Antigravity/AI ngay tại [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) và [docs/FEATURES.md](../docs/FEATURES.md), tổng kê toàn bộ kiến trúc workspace và tính năng đang chạy thực tế (`v0.7.24`) kèm hợp đồng bảo trì và lệnh test tương ứng.
- Cập nhật mục **§7 Hồ Sơ Hiện Trạng Hệ Thống** trong [docs/ai-and-harness-setup-guide.md](../docs/ai-and-harness-setup-guide.md) (đồng bộ sang `~/.gemini/config/.ai/`) để chuẩn hóa cho mọi dự án khác (`AGENTS.md` giữ luật, `.ai/` giữ đồ nghề tái sử dụng, `docs/` giữ bản đồ sự thật hiện tại, `plans/` & `changelog/` giữ ADR/lịch sử).
- Gắn liên kết trực tiếp tại [AGENTS.md](../AGENTS.md) và chuyển hướng bản cũ [.ai/architecture.ai.md](../.ai/architecture.ai.md) (`v0.7.9`) sang [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md).
- Tinh gọn [AGENTS.md](../AGENTS.md) theo chuẩn §7 (đồng bộ số liệu **6 API Gateway**, bỏ bảng trùng lặp đã chuyển sang `docs/`) và bổ sung guard đường dẫn tương đối (`resolveWithinRoot`) + đồng bộ manifest cho [sync-router-core.mjs](../agents-ai-local/scripts/sync-router-core.mjs).

---

## 4. Tinh Gọn Chống Treo Nút Tài Liệu Khi Tắt Thông Báo IDE (`model-router-chat-button`)

- **Giải phóng không chặn `showWarningMessage` / `showErrorMessage`** ([ide-session.cjs](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/antigravity-model-router-chat-button/extension/host/ide-session.cjs)): Đưa việc gọi `showWarningMessage` / `showErrorMessage` xuống sau khi `finally` đã nhả `current.busy = false` và gọi `complete()`, kèm 1 dòng gợi ý ngắn trên thanh Status Bar (`setStatusBarMessage`), tránh trường hợp tắt thông báo IDE làm kẹt nút ở trạng thái `disabled`.
- **Kiểm thử hồi quy**: Bổ sung test trong [session-lifecycle.cjs](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/antigravity-model-router-chat-button/checks/session-lifecycle.cjs) mô phỏng `showWarningMessage` không resolve.

---

## 5. Custom Cá Nhân Mặc Định Cho Các Lượt Gọi API Qua Router (`api-custom-prompt.md`)

- **Tệp cấu hình chỉnh tay duy nhất** ([api-custom-prompt.md](../ai-core/api-custom-prompt.md) & [api-custom-prompt.js](../agents-ai-local/src/harness/api-custom-prompt.js)): Nạp On-Access theo `mtimeMs + size` (không `setInterval`), tự lọc HTML comment, giữ cố định chuẩn `.ai` (`SLS`, ngưỡng `99%`, chống làm lố/ảo giác, trả lời tóm tắt tiếng Việt), đồng bộ sang `~/.gemini/config/.ai/api-custom-prompt.md` qua [sync-router-core.mjs](../agents-ai-local/scripts/sync-router-core.mjs).
- **Tích hợp toàn tuyến API & chống mất `native_summary`**: Nối tự động vào `buildLayeredSystemPrompt` ([pre-dispatch-normalizer.js](../agents-ai-local/src/harness/pre-dispatch-normalizer.js)) cho Claude Agentic/Mwapi và `DirectReasonerAdapter` ([direct-reasoner-adapter.js](../agents-ai-local/src/harness/direct-reasoner-adapter.js)) cho OpenAI/Claude/Gemini API (kèm truyền `native_summary` đã redact vào user prompt khi khác `prompt` gốc để giữ `systemPrompt` tĩnh cho Prompt Cache, và sắp xếp file prefix tất định trên OpenAI/Gemini API giống Claude); miễn trừ nguyên vẹn `connection_probe`, benchmark sạch và nhánh `web`.

---

## 6. Hủy Tác Vụ Liên Tiến Trình (`Fastify` $\leftrightarrow$ `MCP`) & Đồng Nhất `workspace_id` (`d:\` / `D:\`)

- **Ngắt worker API/Xpiki tức thì khi bấm "Chat mới" từ Dashboard**:
  - [account-manager.js](../agents-ai-local/src/pool/account-manager.js): Bọc 5 câu lệnh hủy (`hybrid_tasks`, `delegation_runs`, `task_checkpoint`, `workspace_leases`, `workspace_lease`) trong giao dịch nguyên tử `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`.
  - [router.js](../agents-ai-local/src/harness/router.js): Chuyển bộ đếm trong `HarnessRouter.execute()` sang nhịp kiểm tra `2s` (`unref()`, vẫn gia hạn lease mỗi `20s`); khi thấy `hybrid_tasks.phase === 'CANCELLED_BY_USER'` trong SQLite, tự kích hoạt `abortExecution()` ngắt `ApiWaitControl.controller` và trả về đúng mã `SESSION_RESET_BY_USER` (không ghi đè sang `FAILED`).
- **Chuẩn hóa `workspace_id` xuyên biên Hook $\rightarrow$ Router $\rightarrow$ Commit**:
  - Chuẩn hóa đường dẫn `file:///` ở [native-halt.js](../agents-ai-local/src/guard/native-halt.js), tại `admit()` và `completeTask()` trong [router.js](../agents-ai-local/src/harness/router.js), cũng như trong [claude-agentic-runner.js](../agents-ai-local/src/harness/claude-agentic-runner.js).
  - Bảo toàn tương thích ngược cho các bản ghi `hybrid_tasks` / `xpiki_sessions` cũ lưu chữ thường hoặc `/` thông qua tra cứu `normalizeWorkspaceId(row.workspace_id)` khi commit và `XpikiSession.matchesScope()` tại [xpiki-session.js](../agents-ai-local/src/harness/xpiki-session.js).
- **Kiểm thử hồi quy bổ sung**: Thêm test hủy liên tiến trình + chuẩn hóa `d:\`/`D:\` trong [api-session-reset.test.mjs](../agents-ai-local/src/test/api-session-reset.test.mjs) và đồng bộ assertion trong [emergency-halt.test.mjs](../agents-ai-local/src/test/emergency-halt.test.mjs).

---

## 7. Cơ Chế Dual Auto-Heal Cho Change Account Xuyên Bản Cập Nhật Antigravity IDE (`v2.8+` $\rightarrow$ `v2.10.0+`)

- **Lõi vá dùng chung an toàn đa môi trường** ([agy-change-account-patcher.cjs](../tools/antigravity-model-router-chat-button/extension/host/agy-change-account-patcher.cjs)):
  - Hợp nhất toàn bộ logic vá vào một module CJS tự chứa gắn tag `/* [AGY_CA_REV:2] */`, fast-path kiểm tra `<5ms`, khóa file đa cửa sổ trong `os.tmpdir()` fail-closed `4s`, kiểm tra cú pháp V8 trong RAM (`node:vm`) trước khi ghi (tương thích Electron Extension Host, Node CLI và Node SEA), ghi nguyên tử + rollback khi lỗi và lưu `~/.gemini/config/agents-ai-install-root.json` để dùng chuẩn cho cả Clone lẫn Release.
  - [patch-agy-change-account.mjs](../scripts/patch-agy-change-account.mjs) thu gọn thành wrapper CLI mỏng gọi chung lõi này.
- **Kích hoạt tự động ở 2 điểm**:
  - **Trong Extension IDE** ([extension.cjs](../tools/antigravity-model-router-chat-button/extension/extension.cjs), [settings-injector.cjs](../tools/antigravity-model-router-chat-button/extension/host/settings-injector.cjs), [runtime-files.json](../tools/antigravity-model-router-chat-button/extension/runtime-files.json)): tự kiểm tra/vá khi mở IDE (`vscode.env.appRoot/extensions/agy`) và khi bấm nút trong Settings, hiển thị thông báo **"Reload Window"** 1 chạm khi vừa khôi phục xong sau update (không lặp dialog lúc startup nhưng luôn phản hồi khi người dùng bấm tay).
  - **Khi khởi động Local Server** ([server.js](../agents-ai-local/src/server.js)): tự gọi `ensureAgyIdePatched` khi khởi chạy Fastify Server (Dev & `AgentsAI-Server.exe` Release; bỏ qua `--hook`, `--mcp` và `NODE_ENV=test`).
- **Kiểm thử hồi quy bổ sung**: [change-account-autoheal.cjs](../tools/antigravity-model-router-chat-button/checks/change-account-autoheal.cjs) và test `ensureAgyIdePatched` trong [change-account-consensus.test.mjs](../agents-ai-local/src/test/change-account-consensus.test.mjs).
