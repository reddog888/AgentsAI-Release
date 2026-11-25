# RedDog • Agents AI Local — Changelog

---

## 🚀 Phiên Bản v0.7.10 • Gia Cố SLS Toàn Diện, Đổi Tên Native Antigravity Brain, Bộ Chỉ Mục Bounded I/O & AI Instruction Picker
**Thời điểm phát hành:** 16/10/2026  
**Trạng thái:** Hoàn Tất & Kiểm Thử Toàn Tuyến 100% (140/140 Tests PASS • 0 Fail • 0 Skipped • Thẩm định độc lập 2 vòng qua SLS Review với Claude Opus 5.5 Step 6 & Live Probes thực tế) — Chống Snapshot Date-Drift, Fail-Closed Telemetry Observer, Extended Thinking Clamping, Gemini Web Observation Tri-State, Unified Return Contract, Native Brain Renaming Durable Journal, On-Demand Async Bounded I/O Indexer, AI Instruction Picker Composer Extension (v0.3.1), 6-Tier Effort Parity UI/Extension & Asset Branding.

---

### 🛡️ 1. Khóa Cứng Router Fail-Closed & Chống Snapshot Date-Drift (`src/harness/router.js`)
- **Khóa Cứng Model Matches & Chống Date-Drift (`modelMatches`)**:
  - Triệt tiêu hoàn toàn rủi ro Snapshot Date-Drift: Khi `expectedWire` đã mang hậu tố ngày cụ thể (ví dụ: `gpt-4o-2024-08-06`), hệ thống ép buộc phải khớp chính xác tuyệt đối (`a === wire`), cấm tuyệt đối drift sang phiên bản ngày khác (ví dụ: `gpt-4o-2024-11-20`).
  - Hậu tố ngày hợp lệ: Chỉ khi wire slug là alias chung (chưa gắn ngày), hệ thống mới cho phép gắn thêm hậu tố ngày chuẩn hóa `SNAPSHOT_SUFFIX = /^(-\d{4}-\d{2}-\d{2}|-\d{8})$/`.
  - Chặn đứng hoàn toàn nguy cơ downgrade ngầm dạng prefix (`gpt-5-mini`, `o3-mini`, `gemini-2.5-flash-lite`).
- **Khóa Cứng Admission Snapshot**:
  - Bắt buộc phải có `pinned_snapshot` tại admission (`MISSING_PINNED_SNAPSHOT`) và bắt buộc có đủ `provider`, `account_id`, `model` (`INCOMPLETE_PINNED_SNAPSHOT`).
- **Xác Thực Observer Telemetry & Type-Safety Chặt Chẽ**:
  - Với bất kỳ adapter nào có telemetry quan sát (như Web Bridge), nếu `model_confirmed` hoặc `reasoning_confirmed` không phải boolean `true` (dạng `undefined`, `null`, hoặc chuỗi `"true"`), hệ thống lập tức fail-closed ném `RESULT_MODEL_UNCONFIRMED` / `RESULT_EFFORT_UNCONFIRMED`.
  - Kiểm tra `observed_model` và `telemetry.model_observed`: Ném ngay `RESULT_OBSERVED_MODEL_MISMATCH` nếu model quan sát thực tế bị lệch khỏi snapshot đã khóa.
  - Đối soát Reasoning Effort Parity: Kiểm tra chặt chẽ `reportedEffort` (`reasoning_effort_requested`, `telemetry.reasoning_effort_sent`, `telemetry.reasoning_effort_observed`) đối chiếu với snapshot `snap.reasoning_effort`, ném ngay `RESULT_EFFORT_MISMATCH` khi bị lệch hoặc bị downgrade.

---

### 🌐 2. Chuẩn Hóa 3 Nấc Wire Thinking & Tri-State Observation Gemini Web (`src/providers/gemini/web-protocol.js`)
- **Ánh Xạ Wire Thinking Levels Chuẩn Google Gemini**:
  - Ánh xạ chính xác 3 nấc wire thinking: `none/low -> 1`, `medium -> 2`, `high/max -> 3`.
  - Phân định tri-state an toàn tại `assertGeminiWebModelObserved`: trả về `{ confirmed: false, reason: 'NO_OBSERVED_MODEL_SIGNAL' }` khi thiếu tín hiệu DOM.
- **Chống Downgrade Substring & Chống Model Thử Nghiệm**:
  - Triển khai regex `/^([\s-]*(high|20\d{6}|20\d{2}-\d{2}-\d{2}))?$/i` cho hậu tố model quan sát.
  - Cho phép hậu tố `High` (do Gemini Web DOM chip hiển thị khi bật High Thinking) và hậu tố ngày chuẩn.
  - Chặn đứng hoàn toàn nguy cơ `3.8 Flash-Lite` và model thử nghiệm `3.8 Flash-Thinking` lọt qua khi route yêu cầu `3.8 Flash`.
- **Phân Định Rành Mạch Intent vs Observation Telemetry (`src/providers/gemini/client.js` & `web-client.js`)**:
  - Telemetry trả về đầy đủ và minh bạch: `requested_model`, `observed_model`, `model_confirmed`, `reasoning_effort_requested`.

---

### 🧠 3. Kích Hoạt Extended Thinking & Clamping An Toàn Claude Web (`src/providers/claude/web-client.js`)
- **Bảng Hằng Số Budget Tokens Chuẩn (`ClaudeWebClient.buildRequestBody`)**:
  - `none: 0`, `low: 1024`, `medium: 4000`, `high: 8000`, `xhigh/max: 16000`.
  - Phân biệt rõ rệt giữa `none` (tắt thinking hoàn toàn, không gửi block `thinking` và `rendering_mode`, không gửi `budget_tokens: 0` gây lỗi API) và `low` (bật thinking 1024 token tối thiểu của Claude API).
  - Tự động clamp `max_tokens` thông minh theo model output limits: tối đa `8192` cho Claude 3.5 Sonnet và tối đa `64000` cho Claude 3.7+ (`Math.min(maxAllowed, Math.max(16000, budgetTokens + 8000))`).
  - Từ chối ngay lập tức các mức effort lạ bằng `CLAUDE_WEB_EFFORT_UNSUPPORTED`.
  - Tham chiếu trực tiếp `ClaudeWebClient.#THINKING_BUDGET` và `ClaudeWebClient.resolveWebModel`, bảo đảm an toàn 100% khi gọi tách rời (destructure call).

---

### 🌉 4. Khóa Cứng Đối Chiếu Model & Thích Ứng Reasoning Động GPT Web Bridge (`chrome-extension/bg/worker/tab-executor.js`)
- **Triệt Tiêu Fallback Model Giả**:
  - Trả model chính xác từ Web payload: `model: returnedModelSlug || null`. Nếu Web không trả slug, `model` là `null` và router sẽ ném lỗi ngay lập tức.
- **Xác Thực Chặt Chẽ Model & Effort Confirmation**:
  - `model_confirmed`: Xác thực bằng so khớp một chiều với `SNAPSHOT_SUFFIX`, chống date-drift khi model gửi đi đã có ngày.
  - `reasoning_confirmed`: Đối chiếu chính xác `returnedReasoningEffort === reqBody.reasoning_effort`.
- **Thích Ứng Reasoning Effort Động Theo Mảng Năng Lực Model**:
  - Thay thế mapping cứng tĩnh bằng cơ chế phân tích mảng `supportedEfforts` (`capabilityKey.split(',')`).
  - Tự động chọn mức effort tối ưu cao nhất không vượt quá `reasoningStep` người dùng yêu cầu trên thang chuẩn 6 nấc (`['none', 'low', 'medium', 'high', 'xhigh', 'max']`).

---

### 📦 5. Hợp Đồng Dữ Liệu Đồng Nhất 3 Provider (Unified Return Contract)
- Cả 3 Provider (`OpenAIClient`, `ClaudeClient`, `GeminiClient`) trên cả Web và API đều trả về các trường chuẩn ở cấp root:
  - `text`: Nội dung văn bản hoàn chỉnh.
  - `model`: Định danh model chính thức được ghi nhận.
  - `requested_model`: Định danh model được chỉ định ban đầu.
  - `observed_model`: Model quan sát thực tế từ telemetry/DOM (hoặc model API).
  - `model_confirmed`: Trạng thái xác nhận model thực tế.
  - `reasoning_effort_requested`: Mức suy luận yêu cầu.
  - `reasoning_confirmed`: Trạng thái xác nhận mức suy luận.
  - `usage`: { `input_tokens`, `output_tokens` }.
  - `latency_ms`: Thời gian thực thi.
- Bổ sung `reasoning_effort_requested` vào `jobRecord` trong `CodexAppServerAdapter` bảo đảm chuẩn hóa hợp đồng toàn diện.

---

### 🧬 6. Giao Dịch Đổi Tên Native Antigravity Brain & Durable Journal (`src/brain/`)
- **Tương Tác Native Trực Tiếp Qua Loopback Language Server (`NativeConversationClient`)**:
  - Giao tiếp trực tiếp với tiến trình Language Server nội bộ của Anti IDE qua HTTP JSON loopback (`127.0.0.1:<httpPort>`), endpoint `/exa.language_server_pb.LanguageServerService/`.
  - Chỉ cho phép 2 RPC trong danh sách an toàn cố định: `GetAllCascadeTrajectories` (đọc tóm tắt phiên) và `UpdateConversationAnnotations` (cập nhật `{ cascadeIds: [id], annotations: { title }, mergeAnnotations: true }`).
  - **Zero-Pollution & Không Hack Giao Diện**: Tuyệt đối không can thiệp Chrome DevTools Protocol (CDP) hook vào renderer, không inject mã vào React Fiber, không gửi chat prompt giả lập, không sửa ID, transcript, artifact hay bundle IDE.
  - Xác thực qua header `x-codeium-csrf-token`, giới hạn kích thước response tối đa 8MB và thời hạn deadline 3000ms.
- **Quy Trình Đổi Tên Bền Vững & Không Gửi Lại Mù Quáng (`NativeConversationTitles`)**:
  - **Durable Title Journal (Nhật Ký Tên Bền Vững)**: Ghi nhật ký trạng thái `<DB_DIR>/brain-title-backups/<request_id>.json` xuống đĩa trước khi gọi RPC native. Nếu ghi file thất bại, phanh khẩn cấp lập tức (`BACKUP_FAILED`), không gửi lệnh native.
  - **Quy trình 3 pha nguyên tử**:
    1. `prepared`: Lưu bản ghi gồm `conversation_id`, `before_title`, `title`, `request_id`, `created_at`.
    2. Gửi RPC native `UpdateConversationAnnotations` duy nhất 1 lần (Single Mutation).
    3. **Read-Back Verification**: Đọc lại ngay native summary từ Language Server IDE để kiểm chứng tên đã lưu thực tế (`after.summary === input.title`). Khi khớp chính xác, cập nhật phase sang `confirmed`.
  - **Bảo Vệ Kết Quả Chưa Xác Định (`RENAME_RESULT_UNKNOWN`)**:
    - Khi gặp timeout hoặc mất kết nối sau lệnh ghi, trạng thái nhật ký chuyển sang `unconfirmed`. Hệ thống **tuyệt đối không tự động retry hay tự hoàn tác** nhằm triệt tiêu nguy cơ duplicate send.
    - Cùng một `request_id` khi gọi lại được xử lý idempotent: Nếu đã `confirmed` thì trả receipt thành công ngay, nếu `unconfirmed` thì trả lỗi 409 hướng dẫn người dùng làm mới danh sách.
  - **Khóa Tranh Chấp Concurrency (`Set busy`)**: Chặn đứng mọi yêu cầu đổi tên đồng thời trên cùng một `conversation_id` (`RENAME_BUSY`).
  - **Tiền Trạm An Toàn**: Bắt buộc phiên phải ở trạng thái rảnh `CASCADE_RUN_STATUS_IDLE` và không bận (`!summary.notFullyIdle`), tên cũ phải khớp với giao diện (`NATIVE_TITLE_CHANGED`).
- **Endpoint Bảo Vệ Cục Bộ (`src/routes/brain-titles.js`)**:
  - Đăng ký `PATCH /api/dashboard/brain/:conversationId/title` với bộ lọc an toàn `isLocalAction`: Chỉ chấp nhận request từ localhost / loopback (`127.0.0.1`, `::1`), kiểm tra origin và yêu cầu header `X-AgentsFullAI-Action: rename-conversation`.

---

### ⚡ 7. Bộ Chỉ Mục Brain Conversation On-Demand & Bounded I/O (`src/brain/conversation-index.js`)
- **Quét Bounded Head Byte Thay Vì Đọc Toàn Bộ File**:
  - Thay thế hoàn toàn cơ chế cũ đọc/đếm toàn bộ các file transcript khổng lồ (vốn gây nghẽn I/O khi lịch sử trò chuyện lớn).
  - Chỉ đọc tối đa 64 KiB đầu tiên (`HEAD_BYTES = 65536`) của `transcript.jsonl` để trích xuất title & preview từ `USER_INPUT` hoặc `USER_EXPLICIT`.
  - Trình phân tích dừng ngay khi tìm thấy entry hợp lệ đầu tiên của người dùng, làm sạch các thẻ `<USER_REQUEST>`, `@[]` và khoảng trắng thừa.
- **Giới Hạn Concurrency Bounded & Stat-Based LRU Cache**:
  - Khống chế tải I/O đồng thời tối đa 4 tác vụ (`mapBounded` với concurrency = 4), duy trì FPS ổn định $0\text{ms}$ giật lag.
  - Bộ nhớ đệm LRU tối đa 128 mục dựa trên composite stat key (`dev:ino:size:mtimeMs:ctimeMs`).
  - **Zero I/O Warm Read**: Với các session không thay đổi `mtime/size`, lần đọc tiếp theo tốn đúng **0 bytes** I/O từ đĩa.
  - Tự động dọn dẹp các mục cũ sau 5 phút (On-access cache pruning). Hoàn toàn không dùng filesystem watcher hay background timer gây hao pin và leak bộ nhớ.
- **Tối Ưu Hóa Tuyến Đường `/api/dashboard/brain` (`src/routes/dashboard.js`)**:
  - Hỗ trợ tham số query `?include_quota=false&include_details=false`.
  - Dashboard tải danh sách phiên hội thoại tức thì mà không bị chặn bởi tác vụ tính toán quota IDE phức tạp.

---

### 🎨 8. Giao Diện Flat Minimalist & Điều Khiển Đổi Tên Chống Double Submit (`public/dashboard/`)
- **Modal Đổi Tên Native Chuẩn Flat Minimalist (`brain-rename-modal.html` & `brain-titles.css`)**:
  - Tuân thủ quy chuẩn thiết kế tối giản phẳng: Loại bỏ toàn bộ `transition`, `animation`, hiệu ứng scale/glow trên các nút bấm và modal dialog.
  - Tách module CSS chuyên biệt `styles/brain-titles.css` được import trực tiếp qua CSS Modular Hub `index.css`.
- **Bộ Điều Khiển An Toàn (`public/dashboard/controllers/brain-titles.js`)**:
  - Sử dụng Event Delegation trên `document`, đảm bảo sự kiện tồn tại bền vững qua các lần re-render giao diện.
  - Tự sinh `request_id` chuẩn UUIDv4 cho mỗi phiên mở modal.
  - **Chống Double Submit**: Vô hiệu hóa input, khóa nút Lưu (`save.disabled = true`), đổi nhãn sang `"Đang lưu…"`, chặn phím Esc và sự kiện hủy (`cancel`) khi tiến trình đang diễn ra.
  - Khi gặp lỗi mạng hoặc trạng thái chưa xác nhận, khóa vĩnh viễn nút lưu (`blocked = true`) và hiển thị thông báo lỗi rõ ràng, ngăn chặn người dùng spam thao tác.
  - Cơ chế `fetchBrainData({ force: true })` chủ động hủy request cũ (`AbortController`) và loại bỏ phản hồi trễ (stale response) để bảo toàn tên mới cập nhật.
- **Bảo Vệ XSS Triệt Để**: Toàn bộ `title`, `id`, `native_title` trong container `stats-grid.js` được escape an toàn qua `escapeHtml()`.

---

### 🎯 9. AI Instruction Picker — Antigravity Model Router Chat Button (v0.3.1)
- **Tích Hợp Document Picker Trực Tiếp Vào Composer (`tools/antigravity-model-router-chat-button/`)**:
  - Tiện ích gọn nhẹ kết nối qua `remote-debugging-port: 9337` (`~/.antigravity-ide/argv.json`), thay thế hoàn toàn extension shortcut thanh trạng thái cũ.
  - Hiển thị Text-Only Document Picker nằm ngay bên cạnh thanh điều khiển model/effort trong native composer của Anti IDE.
  - Đính kèm tài nguyên hướng dẫn với cờ an toàn `autoSend: false`: Chỉ chèn tài liệu vào khung nhập, **tuyệt đối không tự ý submit prompt** và không can thiệp vào lựa chọn model/effort của IDE.
- **Cơ Chế Phân Giải Đường Dẫn Chuẩn 2 Tầng (Project-First -> Core-Fallback)**:
  - Ưu tiên tìm kiếm tài liệu trong thư mục Workspace của dự án trước (`.ai/model-router.md`, `AGENTS.md`, `.ai/SKILL.md`, `.ai/rules/...`).
  - Chỉ khi gặp lỗi `FileNotFound` mới tìm tiếp trong Global Core (`~/.gemini/config`). Nếu tài liệu rỗng, hỏng hoặc vượt quá kích thước (256 KB), hệ thống dừng lại chứ không fallback bừa bãi.
- **Mở Rộng Danh Mục Tài Liệu Chọn Nhanh & Nhóm Menu Phân Cấp An Toàn**:
  - Bổ sung nhóm mục cha không thể đính kèm `Khác` (`id: 'other'`, `selectable: false`) chứa danh mục 5 quy tắc và kỹ năng chuyên biệt:
    - `ai-standards.md` (`.ai/rules/ai-standards.md`)
    - `docker.md` (`.ai/rules/docker.md`)
    - `seo.md` (`.ai/rules/seo.md`)
    - `ui-generator.md` (`.ai/rules/ui-generator.md`)
    - `recover-chat-history.md` (`.ai/skills/recover-chat-history.md`)
  - **Khóa Cứng An Toàn Tại `resolve()` và `attach()`**:
    - `resolve()`: Chặn đứng mọi mục có `selectable === false` hoặc thiếu `project`/`core`, ném lỗi chuẩn: `"Mục này không phải tài liệu để đính kèm."`.
    - `attach()`: Kiểm tra tiền trạm catalog `item.selectable !== false` trước khi kích hoạt quy trình gửi tài liệu vào composer. Triệt tiêu hoàn toàn rủi ro gửi nhầm mục container rỗng hoặc nhãn submenu.
- **Menu Phân Cấp & Tối Ưu Hiệu Năng Cực Hạn (Zero-Allocation Warm Reuse)**:
  - Hỗ trợ menu con dạng submenu mở rộng tại hàng `experience.md` (`coding`, `design`, `general`) và hàng `Khác`.
  - Tự động lật hướng (flip left) khi chạm mép màn hình, hỗ trợ đầy đủ phím điều hướng ArrowRight, ArrowLeft, Escape.
  - Tái sử dụng node DOM không phân bổ bộ nhớ: 50 chu kỳ mở/di chuột/đóng menu con tạo mới đúng 0 node DOM; 1000 mutation text luồng không trigger quét lại composer.
  - Đạt 100% PASS trên bộ test kiểm thử cô lập offline (`checks/instruction-catalog.cjs` và `checks/renderer-performance.cjs`).
  - Kèm script khởi chạy tự động `Launch-Antigravity-IDE.cmd`.

---

### 🎚️ 10. Chuẩn Hóa 6 Nấc Reasoning UI - Backend & Bộ Nhận Diện Thương Hiệu Mới
- **Đồng Bộ Hoàn Hảo 6 Nấc Reasoning UI - Backend (`public/dashboard/utils/models-config.js`)**:
  - Chuẩn hóa lại 6 mức nấc theo thang chuẩn:
    - Nấc 1: `none` ("Tối thiểu" - 0% - `tier-badge-free`)
    - Nấc 2: `low` ("Nhẹ" - 20% - `tier-badge-go`)
    - Nấc 3: `medium` ("Vừa" - 40% - `tier-badge-plus`)
    - Nấc 4: `high` ("Cao" - 60% - `tier-badge-pro`)
    - Nấc 5: `xhigh` ("Rất cao" - 80% - `tier-badge-k12`)
    - Nấc 6: `max` ("Tối đa" - 100% - `tier-badge-ultra`)
- **Bộ Nhận Diện Thương Hiệu AgentsFullAI (Extension v1.3.1 & Dashboard)**:
  - Tích hợp biểu tượng chính thức `agentsfullai-logo.png` đa kích thước (16, 32, 48, 128) vào Chrome Extension Manifest V3.
  - Cập nhật OpenGraph metadata và favicon trên toàn bộ các trang giao diện Dashboard (`/dashboard`, `/`, `/reddog`).

---

### 🧪 11. Bộ Kiểm Thử Tự Động Toàn Tuyến Đạt 140 / 140 Tests PASS (100%)
- **Tổng Thể Toàn Bộ Test Suite**:
  - Đạt **140 / 140 tests PASS 100%** (0 failure, 0 skipped, thời gian chạy ~13s qua `node scripts/run-tests.mjs`).
- **Phân Bổ Chi Tiết Các Bộ Test Suite**:
  1. **SLS Model & Effort Parity (`src/test/sls-model-effort-parity.test.mjs`)**: 20 tests kiểm thử chống downgrade prefix, chống date-drift, type-safety observer telemetry, Claude Extended Thinking injection & Gemini Web 3-tier thinking.
  2. **Gemini Web Model Routing (`src/test/gemini-web-model-routing.test.mjs`)**: 3 tests xác thực route exact model/thinking level và fail-closed khi gặp model lạ/downgrade.
  3. **Brain Native Titles (`src/test/brain-native-titles.test.mjs`)**: 7 tests xác thực nhật ký bền vững, single mutation, read-back verification, idempotent replay, chặn busy session và bảo vệ lỗi timeout.
  4. **Brain Title UI Controller (`src/test/brain-title-ui.test.mjs`)**: 5 tests kiểm tra chống double submit, chặn cancel khi pending, hiển thị trạng thái unknown an toàn và escape HTML chống XSS.
  5. **Brain Performance & Bounded I/O (`src/test/brain-performance.test.mjs`)**: 4 tests xác thực cold read chỉ 128 KiB cho 5x2MB transcripts, warm list 0 byte I/O, concurrency I/O $\le 4$, cache 128 mục và coalesce burst RPC.
  6. **Toàn bộ hệ thống lõi**: Pool, Live Quota Sync, Server Endpoints, Codex Harness Contract, Hybrid Harness Integration, Adaptive Policy Engine, Tool Gateway, Review Gate, Session Binding Guard, Gemini Dual-Cursor Quarantine, Robustness Hardening.
