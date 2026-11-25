# 🚀 Nhật Ký Nâng Cấp v0.7.19 (11/11/2026)

> **Trạng thái**: Hoàn Tất & Đã Gia Cố Multi-Hub Brain, Normalizer, Timeout Proxy 300s & Prompt Cache Parity  
> **Thời gian cập nhật**: 14/11/2026  
> **Phiên bản trước**: [v0.7.18](./CHANGELOG_v0.7.18.md)  
> **Kết quả kiểm thử tổng thể**: **24/24 tests mục tiêu Brain & Normalizer + 33/33 tests Wait Control & Emergency Halt PASS 100%; `run-tests.mjs` đạt 5/5 script tích hợp PASS + 823/823 `node --test` PASS (Zero Regression, 0 fail, 0 skipped)**  

---

## 1. Tóm Tắt Trọng Tâm Phiên Bản v0.7.19

1. **Chuẩn Hóa Nhãn Phiên Bản v0.7.19**:
   - Cập nhật nhãn nhận diện tại chân trang Sidebar Web Local Dashboard: `v0.7.19 • Enterprise Core` và query cache-busting `index.css?v=0.7.19`.
2. **Nâng Cấp Toàn Diện Section `"Antigravity Brain"` Thành Cockpit Anti App & Antigravity IDE Hiện Đại**:
   - Hỗ trợ đầy đủ kiến trúc lưu trữ hợp nhất của **Antigravity App (`Antigravity.exe` v2.31.0.0)** và **Antigravity IDE (`Antigravity IDE.exe` v2.6.0)** tại `~/.gemini/antigravity/` (`conversation_summaries.db`, `daemon/hub_<port>.json`, và tiến trình `agy.exe --hub`).
3. **Khắc Phục Triệt Để Timeout Header 10s Cho OpenAI Proxy Gateways (Xpiki / Mwapi)**:
   - Bổ sung helper `openAiHeadersTimeoutMs` nâng trần chờ response headers lên `300_000ms` (5 phút) cho các endpoint HTTPS `api.xpiki.com` và `api.mwapi.dev`, loại bỏ hoàn toàn lỗi ngắt kết nối `Status: Canceled` / `Connection error.` (~10.02s) khi model OpenAI o-series / reasoning proxy suy luận sâu.

---

## 2. Chi Tiết Nâng Cấp Đã Triển Khai

### A. Phát Hiện Lưu Trữ Hợp Nhất & Tự Động Nâng Cấp Đường Dẫn Cũ
- **`agents-ai-local/src/config/index.js`**:
  - Ưu tiên `unifiedBrainRoot` (`~/.gemini/antigravity/brain`) trước `legacyIdeBrainRoot` (`~/.gemini/antigravity-ide/brain`).
  - Tự động nâng cấp `BRAIN_ROOT` trong runtime (khi `NODE_ENV !== 'test'`) nếu phát hiện tệp đánh dấu di trú `.ide_migration` tại thư mục `antigravity-ide` cũ và thư mục lưu trữ hợp nhất mới đã tồn tại.

### B. Đọc Metadata Phong Phú Từ `conversation_summaries.db` (Chỉ Đọc, An Toàn WAL)
- **`agents-ai-local/src/brain/native-summaries-db.js`** *(mới)*:
  - Tạo class `NativeSummariesDb` mở kết nối SQLite `DatabaseSync(..., { open: true, readOnly: true })` và đóng ngay trong khối `finally` (không giữ khóa WAL, không tự tạo file khi thiếu).
  - Xuất helper `parseWorkspaceNames` (giải mã URI folder workspace thành tên ngắn gọn, loại trùng lặp) và `parseSummaryTimestampMs`.
  - Trả về bộ đếm tổng hợp `counts` (`total`, `running`, `idle`, `subagents`) cùng siêu dữ liệu từng phiên (`status`, `step_count`, `workspaces`, `agent_name`, `nesting_depth`, `parent_conversation_id`, `killed`), đồng thời tôn trọng tùy chọn `includeDetails: false` cho payload nhẹ.

### C. Định Tuyến Đa Workspace Hubs & Giám Sát Tiến Trình Anti / IDE
- **`agents-ai-local/src/quota/ide-host-discovery.js`**:
  - Bổ sung `inspectAntiAndIdeProcesses()` và `IdeQuotaHost.inspectEnvironment()` tái sử dụng bộ đệm WMI `processInventory()` (2s) để nhận diện đồng thời `Antigravity.exe` (Anti App), tiến trình chính `Antigravity IDE.exe` (chống đếm trùng renderer child), các `agy.exe --hub` đang mở từng workspace (`--add-dir`), cùng `httpsPort` và `lsVersion` từ `~/.gemini/antigravity/daemon/hub_<port>.json`.
- **`agents-ai-local/src/brain/sync-manager.js`**:
  - Bổ sung `BrainSyncManager.inspectEnvironment()` (che kín CSRF token theo dạng `csrfMasked`, đọc fallback email từ `AppData/Roaming/Antigravity/app_storage.json` ngoài `NODE_ENV=test`).
  - Bổ sung `getAllLanguageServerConfigs()`, `recordConversationHub()`, `_readDaemonHubConfigs()` và cập nhật `getLanguageServerConfig(conversationId)` ưu tiên đúng hub sở hữu phiên, tôn trọng mock `getLanguageServerConfig` trong test suite.
- **`agents-ai-local/src/brain/native-conversation-client.js` & `native-conversation-titles.js`**:
  - Bổ sung `allSummaries()` truy vấn đồng thời tất cả hub đang hoạt động qua `Promise.allSettled` (cô lập hub lỗi không làm sập các hub khỏe mạnh) và ánh xạ `hubByConversation` để lệnh đổi tên `UpdateConversationAnnotations` đi đúng vào hub sở hữu workspace đó.
  - Cập nhật `decorateBrainConversations()` phủ thêm `status`, `step_count`, `workspaces` và `agent_name` từ native summary.

### D. API & Giao Diện Web Local Dashboard (Tri-Layer + Flat Minimalist)
- **`agents-ai-local/src/routes/dashboard.js`**:
  - Kết nối `NativeSummariesDb` (`readCounts()` cho `/environment`, `read()` cho `/brain`) và multi-hub `NativeConversationClient`, vẫn giữ nguyên hợp đồng `include_details=false&include_quota=false`.
  - Bổ sung endpoint mới `GET /api/dashboard/brain/environment` (`Cache-Control: no-store`) trả về trạng thái Anti App, Anti IDE, danh sách hub theo workspace (đã che CSRF token), `active_email`, `plan_name`, `ide_quota` (bao gồm cả chế độ `?stored_only=1` trả thẳng DTO quota) và thống kê kho `storage`.
- **Frontend Tri-Layer (`agents-ai-local/public/dashboard/`)**:
  - `components/brain-logs.html`: Tinh gọn tiêu đề, chia section `#view-brain` thành Cockpit môi trường & Quota phía trên (`#brain-env-panel`, `#brain-env-grid`) và danh sách phiên Brain phía dưới với ô tìm kiếm `#brain-filter-search` cùng 4 pill lọc (`Tất cả`, `Phiên chính`, `Đang chạy`, `Subagents`).
  - `containers/brain-env.js` *(mới)*: Render 4 thẻ Cockpit (Tiến trình Anti & IDE, Cổng Hub & CSRF masked, Tài khoản & Nguồn DB, IDE Live Quota cho Gemini/Claude/GPT/Argon) với escape HTML chống XSS, kèm WeakMap DOM caching (`renderBrainEnvironment` & `renderBrainSummaryMeta`) bỏ qua render lại khi snapshot không đổi.
  - `containers/stats-grid.js`: Nâng cấp `renderBrainList()` hiển thị pill trạng thái `RUNNING`/`IDLE`, tag workspace, số `steps`, nhãn Subagent, dùng 1 `Intl.DateTimeFormat` dùng chung, cache chỉ mục tìm kiếm `WeakMap` và giữ nguyên DOM signature cache.
  - `controllers/brain-env.js` *(mới)*, `controllers/stats.js` & `controllers/tabs.js`: Nút `Làm mới danh sách` chỉ gọi endpoint nhẹ `/api/dashboard/brain` (tự cập nhật counter không kích hoạt quét WMI/Quota thừa), tìm kiếm gộp frame qua `requestAnimationFrame`, và tự động nạp Môi trường + Danh sách phiên khi mở tab.
  - `styles/brain-titles.css`: Tinh giản khoảng cách, giữ style Flat Minimalist (0ms transition, không animation/neon glow, giữ nguyên căn giữa `#brain-rename-dialog`).

### E. Tối Ưu Hóa Hiệu Năng & Giảm Tải Đã Kiểm Chứng
- **Loại bỏ quét đĩa extension thừa (`ide-host-discovery.js`)**: `IdeQuotaHost.resolve('gemini')` bỏ qua quét đồng bộ 4 thư mục `.vscode`/`.antigravity-ide` vì chỉ nhánh OpenAI/Codex sử dụng danh sách extension.
- **Gộp yêu cầu đồng thời & Cache 2s (`sync-manager.js`)**: `BrainSyncManager.inspectEnvironment({ force })` gộp các lượt đọc song song qua `_envPending` + giữ cache 2s (tránh chạy lặp đọc cấu hình khi mở tab), gom logic tìm hub vào helper `_resolveHubList()` và bổ sung `forgetConversationHub()` dọn cache khi xóa phiên.
- **Truy vấn SQLite đếm nhanh (`native-summaries-db.js`)**: Bổ sung `NativeSummariesDb.readCounts()` chỉ chạy 1 câu truy vấn tổng hợp cho `/environment` thay vì đọc và giải mã JSON hàng, kèm fast-path cho `workspace_uris` rỗng.

### F. Xóa Phiên Brain An Toàn Đa Tầng (RPC + Disk + SQLite Summaries)
- **`agents-ai-local/src/brain/native-conversation-client.js`**:
  - Tách helper `_postJsonRpc` dùng chung HTTP transport (không trùng lặp code); giữ nguyên allowlist nghiêm ngặt 3 phương thức metadata trên `call()` và bổ sung phương thức tường minh `deleteTrajectory(cfg, id)` gọi `DeleteCascadeTrajectory` (`{ cascadeId }`) kèm `forgetConversation(id)`.
- **`agents-ai-local/src/brain/native-conversation-delete.js`** *(mới)*:
  - Tạo `NativeConversationDelete` dùng chung `busy` Set mutex với Đổi tên & Khôi phục, kiểm tra UUID nghiêm ngặt chống path traversal, chặn xóa phiên `RUNNING`/`!idle` (`409 NATIVE_CONVERSATION_BUSY`), gọi `DeleteCascadeTrajectory` trên đúng hub sở hữu khi IDE/App đang mở, đồng thời dọn song song tệp phiên (`brain/<id>`, `conversations/<id>.db*`, `annotations/<id>.pbtxt`, `chapter_titles/<id>.pb`) và xóa dòng thừa trong `conversation_summaries.db` (bao gồm `conversations_fts`, kiểm tra read-only trước để không tranh chấp khóa ghi SQLite nếu LS đã xóa sẵn).
- **`agents-ai-local/src/brain/native-conversation-titles.js`, `src/routes/brain-titles.js` & `src/routes/dashboard.js`**:
  - Gắn cờ `delete_available`/`delete_unavailable_reason` qua `canDeleteNative()`, đăng ký `DELETE /api/dashboard/brain/:conversationId` bảo vệ bằng `isLocalAction(..., 'delete-conversation')`.
- **Frontend Nút Xóa & Dialog Xác Nhận (`public/dashboard/`)**:
  - `components/brain-delete-modal.html` *(mới)*, `controllers/brain-delete.js` *(mới)*, `controllers/brain-history.js`, `containers/stats-grid.js`, `styles/brain-titles.css` & `index.html`: Thêm nút `Xóa` phong cách Flat Minimalist (0ms, disable khi `RUNNING` hoặc đang xử lý qua `window.brainPendingIds` dùng chung), hộp thoại xác nhận hiển thị rõ tiêu đề & ID phiên chống bấm nhầm double-click, xóa ngay dòng trên DOM (`0ms`) khi xác nhận thành công và đồng bộ lại bộ đếm từ Backend.

### G. Gia Cố An Toàn Multi-Hub Brain, Route Delete & Pre-Dispatch Normalizer (12/11/2026)
- **Định tuyến Multi-Hub & Tra cứu UUID bất biến hoa/thường (`native-conversation-client.js`, `native-conversation-titles.js`)**:
  - Xuất helper `getSummaryById()` tra cứu UUID không phân biệt hoa/thường; giữ quyền sở hữu xác định theo hub đầu tiên trả summary trong `allSummariesDetailed()` / `allSummaries()` (không để hub sau ghi đè `hubByConversation`).
  - `connection(conversationId)` kiểm tra `active.length > 0` và chỉ tin cậy `hubByConversation` khi hub đó vẫn đang hoạt động; từ chối `IDE_UNAVAILABLE` khi ở chế độ multi-hub nhưng không còn hub nào.
  - `NativeConversationTitles.rename()` chủ động khám phá hub sở hữu qua `allSummariesDetailed()` khi chưa có mapping hoặc khi hub mặc định lỗi; chỉ trả `404 NATIVE_CONVERSATION_NOT_FOUND` khi mọi hub hoạt động đều xác nhận không có ID (trả `503 IDE_RPC_UNAVAILABLE` nếu có hub lỗi chưa quét đủ).
- **Xóa Phiên An Toàn Fail-Closed & Trạng Thái Cleanup Trung Thực (`native-conversation-delete.js`, `routes/brain-titles.js`, `server.js`, `public/dashboard/controllers/brain-delete.js`, `brain-titles.js`)**:
  - `_inspectAndDeleteNative()` đóng lỗi (`IDE_RPC_UNAVAILABLE`, 503) ngay khi bất kỳ hub nào lỗi (`succeeded === 0 || rejectedCount > 0`); `_cleanSummariesDb()` dùng `COLLATE NOCASE` bảo đảm dọn sạch dòng UUID bất biến hoa/thường.
  - `_safeJoin()` chuẩn hóa kiểm tra biên bằng `path.relative()`.
  - Khi `rpcDeleted === true` nhưng tệp đĩa hoặc `conversation_summaries.db` còn bị IDE giữ khóa (`disk.locked || db.locked`), trả về `commit_state: 'confirmed_with_cleanup_pending'` kèm `cleanup_pending` và hiển thị thông báo rõ ràng trên UI `brain-delete.js` (đồng thời chuẩn hóa `window.brainPendingIds` dạng lowercase xuyên suốt `brain-delete.js`, `brain-titles.js`, `stats-grid.js`).
  - Các route `DELETE`, `POST .../restore` và `PATCH .../title` trong `routes/brain-titles.js` đồng bộ kiểm tra UUID 36 ký tự chuẩn trên `params` và `request_id`, kết hợp đối chiếu `request.raw?.socket?.remoteAddress` trong `isLocalAction`; `server.js` khóa tường minh `trustProxy: false` và giới hạn CORS cho loopback (`localhost`, `127.0.0.1`, `[::1]`) cùng `chrome-extension://`.
- **Chuẩn Hóa Pre-Dispatch (`src/harness/pre-dispatch-normalizer.js`, `context-pack.js`)**:
  - Thu hẹp `isIdeOutOfRootNote()` chỉ cho phép soft-drop đường dẫn `.gemini/antigravity/brain/<id>/...`, ngăn các đường dẫn ngoài workspace kiểu `.../brain/<id>/walkthrough.md` lọt qua kiểm tra bảo mật `CONTEXT_PACK_SECURITY_VIOLATION`.
  - Bổ sung kiểm tra quantifier `?` lồng/liên tiếp (`a??`, `(a?)+`, `(a|b)?+`) vào bộ chặn ReDoS `validateCustomRegexPattern` mà vẫn cho phép `(?:...)` và lazy quantifier đơn (`*?`, `+?`, `{m,n}?`).
  - Thống nhất phép đo dung lượng `Buffer.byteLength(JSON.stringify(pack), 'utf8')` giữa `buildContextPack()` và `validateContextPack()`, kèm `wire_byte_estimate` / `wire_byte_limit_exceeded` trong báo cáo distillation và thực thi giới hạn `CONTEXT_PACK_TOO_LARGE` khi truyền tường minh `wireByteUpperBound` hoặc `enforceWireByteUpperBound`.
- **Tối Ưu Payload, Phân Loại Lỗi DB & Cache Nhẹ (`native-summaries-db.js`, `stats-grid.js`, `brain-env.js`)**:
  - Giới hạn biên không âm cho `step_count` / `nesting_depth`, bổ sung `lastErrorReason` phân loại `missing` / `locked` / `schema_incompatible` / `read_error`, và lược bỏ trường chi tiết thừa (`preview`, `parent_conversation_id`, `killed`) khi `includeDetails: false` (vẫn giữ `workspaces`, `agent_name`, `nesting_depth` phục vụ lọc UI).
  - `stats-grid.js` lọc bỏ phần tử rỗng với `.filter(Boolean)` và dùng chuỗi chữ ký nhẹ phân tách bằng `\x1f`/`\x1e` thay vì `JSON.stringify` toàn mảng; `controllers/brain-env.js` thêm cache TTL `3000ms` phía client khi `!force`.

### H. Gia Cố Timeout Headers 300s Cho OpenAI Proxy Gateways & Đồng Bộ Protocol Parity (12/11 - 14/11/2026)
- **Cấu hình Timeout Headers Riêng Biệt Cho OpenAI Proxy Gateways (`src/providers/openai/client.js`)**:
  - Xuất hàm `openAiHeadersTimeoutMs(account)` kèm chú thích JSDoc chuẩn mực; phân tích URL `account?.base_url` để cấp đúng `headersMs: 300_000` (5 phút) cho các gateway có độ trễ suy luận sâu (`https://api.xpiki.com` và `https://api.mwapi.dev`).
  - Duy trì mức timeout an toàn mặc định `10_000ms` (10s) cho HTTP thông thường, URL không hợp lệ hoặc các endpoint OpenAI tiêu chuẩn khác nhằm hạn chế ảnh hưởng ngoài phạm vi.
  - Truyền trường `headersMs` vào `createBoundedApiFetch({ apiWaitControl: apiWait, headersMs })` trong nhánh OpenAI API SDK, triệt tiêu hoàn toàn sự cố ngắt kết nối `Status: Canceled` / `Connection error.` tại mốc ~10.02s khi gọi `gpt-6.1-sol` qua Xpiki.
- **Kiểm Thử Ranh Giới & Khả Năng Chịu Lỗi Bounded Fetch (`src/test/api-wait-control.test.mjs`)**:
  - Bổ sung unit test kiểm tra toàn diện `openAiHeadersTimeoutMs`: xác nhận không abort tại `10_001ms` đối với endpoint Xpiki / Mwapi HTTPS và abort chính xác tại tổng thời gian `300_000ms` (`10_001 + 289_999ms`) với mã `API_TRANSPORT_TIMEOUT`.
  - Kiểm chứng các trường hợp biên: URL HTTP, hostname lạ, trường `base_url` bị thiếu hoặc null đều giữ nguyên trần `10_000ms`.
- **Đối Soát & Xác Thực Cơ Chế Prompt Caching Đa Gateway (Mwapi vs Xpiki)**:
  - **Mwapi (`/v1/messages`)**: Tự động nhận diện tài khoản qua `isClaudePromptCacheEligible()`, gán `cache_control: { type: 'ephemeral' }` vào system prompt và tool definitions; ghi nhận số đo thực tế từ `bridge.db` đạt tới **165,135 – 328,450 tokens cache read** và **131,020 – 302,334 tokens cache creation**.
  - **Xpiki (`/v1/chat/completions`)**: Tuân thủ giao thức OpenAI Chat Completions, bảo toàn cấu trúc Prefix bất biến theo ADR-008/012 để gateway tự động hit cache; telemetry adapter ghi nhận số đo thực tế đạt tới **74,752 – 78,976 tokens cache read**.
  - Cả hai luồng `P1_EXTERNAL_REASONER` và `P3_INDEPENDENT_REVIEW` đều vận hành chuẩn xác theo đúng đặc tả của nhà cung cấp.

> [!NOTE]
> **Ghi Chú Về Vận Hành & Khởi Động Lại Server Khi Đổi Mã Nguồn:**
> - Nếu đang chạy máy chủ Fastify hoặc MCP Server ở chế độ nền, việc thay đổi mã nguồn trong `src/providers/openai/client.js` yêu cầu khởi động lại tiến trình để Node.js ESM nạp phiên bản mới nhất vào RAM.
> - Các tài khoản sử dụng `api_endpoint_exact: 1` phải khai báo đường dẫn tuyệt đối đầy đủ (ví dụ `https://api.xpiki.com/v1/chat/completions` hoặc `https://api.mwapi.dev/v1/messages`), cơ chế `withExactApiEndpoint` sẽ bảo toàn 100% URL gốc mà không bị SDK tự động nhân đôi tiền tố `/v1/...`.

---

## 3. Bằng Chứng Kiểm Thử (Verified 14/11/2026)

1. **Test Suite Mục Tiêu (Brain Cockpit, Pre-Dispatch Normalizer & Wait Control)**:
   - `agents-ai-local/src/test/brain-modern-cockpit.test.mjs` — **18/18 tests PASS** (`NativeSummariesDb` & `lastErrorReason`, `inspectAntiAndIdeProcesses`, multi-hub ownership, case-insensitive UUID, rename owner discovery + `503` partial outage vs `404` healthy absent check, fail-closed delete khi `rejectedCount > 0`, `COLLATE NOCASE` cleanup, `confirmed_with_cleanup_pending`, strict UUID params & `request_id` validation trên `DELETE`/`PATCH`/`POST`, UI sandbox danh sách/lọc/xóa/escape XSS).
   - `agents-ai-local/src/test/pre-dispatch-normalizer.test.mjs` — **6/6 tests PASS** (bảo vệ đường dẫn `walkthrough.md` ngoài workspace, `wire_byte_estimate` khớp 100% `Buffer.byteLength(JSON.stringify(pack), 'utf8')` giữa `buildContextPack()` và `validateContextPack()`, thực thi `wireByteUpperBound`, chặn ReDoS quantifier `?`, giữ nguyên `(?:...)` và lazy quantifier đơn).
   - `agents-ai-local/src/test/api-wait-control.test.mjs` & `emergency-halt.test.mjs` — **33/33 tests PASS** (xác thực boundary `openAiHeadersTimeoutMs` 300s cho Xpiki/Mwapi, 10s cho endpoint khác, fake-timer beyond `10_001ms`, Mwapi native payload/auth, và emergency halt).
2. **Chẩn Đoán Sức Khỏe Hệ Thống (`node scripts/diagnose.mjs`)**: **5 PASS, 2 WARN (ngoài phạm vi runtime), 0 FAIL** (`1224.6ms`).
3. **Bộ Test Suite Tổng Thể (`node scripts/run-tests.mjs`)**: **PASS 100%** (5/5 script tích hợp độc lập PASS + **823/823 tests `node --test` PASS, 0 fail, 0 skipped, `91202.9ms`**).
4. **Kiểm Tra Cú Pháp (`node --check`)**: Vượt qua 100% trên toàn bộ các tệp JS Backend, Frontend và Test đã chỉnh sửa.
