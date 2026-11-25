# RedDog • Agents AI Local — Changelog

---

## 🚀 Phiên Bản v0.7.11 • Khôi Phục Past Conversations Brain, Nghiệm Thu Claude API Adapter & Đề Án JIT Knowledge Engine
**Thời điểm phát hành:** 17/10/2026<br>
**Trạng thái:** Hoàn Tất & Kiểm Thử Toàn Tuyến 100% (170/170 Tests PASS • 0 Fail • 0 Skipped • Zero Regression) — Tính năng khôi phục Past Conversation theo từng ID từ Brain native (Language Server + UI Controller chống double click), thông tuyến và nghiệm thu probe test Claude API (`@model-router` 1+1=2), thông qua Đề án Kiến trúc v0.7.12 (JIT Knowledge Engine, Task Checkpoint Fencing & Deterministic AST Linter) qua Đại thẩm định chéo 4 AI (Claude Opus 5.5, OpenAI Codex, Claude Web Sonnet, Gemini 4 Argon).

---

### 📌 Mục Tiêu & Định Hướng Nâng Cấp
- Duy trì và phát triển hệ sinh thái **AgentsFullAI** tuân thủ tuyệt đối 10 bất biến hệ thống tại [AGENTS.md](../AGENTS.md).
- Ghi nhận chi tiết, có bằng chứng (Evidence-Driven) mọi đổi mới kỹ thuật, vá lỗi, tối ưu hiệu năng và cập nhật test suite phát sinh kể từ sau mốc phát hành v0.7.10.

---

### 📝 Nhật Ký Thay Đổi (Changelog Logs)

#### 🔗 1. Thiết Lập Chu Kỳ Phát Triển v0.7.11 & Nối Dòng Ngữ Cảnh Bền Vững (Session Continuity)
- **Chuỗi Kế Thừa Phiên Làm Việc (Session Lineage & Checkpoint)**:
  - **Phiên tiền nhiệm (Predecessor)**: `c105a814-07f6-42f9-8c6a-d77e36c405a5` — Hoàn tất đóng gói toàn diện release v0.7.10, đồng bộ hóa 11 mục tính năng cốt lõi, hoàn thiện công cụ AI Instruction Picker v0.3.1 và commit Git sạch (`8e994c6 update v0.7.10`).
  - **Phiên tiếp nối (Active Session)**: `ded82825-1b60-4537-86b7-69abb7602381` — Kích hoạt thành công Skill `recover-chat-history` (theo chuẩn `.ai/skills/recover-chat-history.md`), khôi phục và đồng bộ 100% ngữ cảnh kiến trúc, quyết định kỹ thuật và trạng thái mã nguồn.
- **Bảo Vệ Tính Bền Vững & Phòng Ngừa Mất Dữ Liệu Phiên**:
  - Ghi nhận checkpoint tiến trình và đồng bộ cây tài liệu [CHANGELOG_v0.7.11.md](./CHANGELOG_v0.7.11.md), [changelog/README.md](./README.md) cùng [AGENTS.md](../AGENTS.md).
  - Khóa chặt baseline kiểm thử toàn hệ thống, bảo đảm nguyên tắc Zero Regression trong toàn bộ chu kỳ phát triển mới.

---

#### ⚡ 2. Nghiệm Thu & Thông Tuyến Thành Công Claude API Adapter (`@model-router` Probe Test)
- **Thực Chiến Probe `1 + 1 = ?` Theo Tiêu Chuẩn [model-router.md](../.ai/model-router.md)**:
  - Khởi động kiểm tra tiền trạm `preflight_check` siêu tốc (<4ms), phát hiện và khóa cứng snapshot tài khoản ghim `"API Claude 100$"` (`api-mwapi-100`).
  - Kiểm tra và xác thực ranh giới an toàn: Chặn đứng xung đột `MODEL_CONFIG_CHANGED` khi có thay đổi cấu hình runtime, bảo đảm tính toàn vẹn phiên đàm thoại IDE (`ded82825-1b60-4537-86b7-69abb7602381`).
- **Chẩn Đoán & Khắc Phục Triệt Để 2 Lỗi Thượng Nguồn (Upstream Resolution)**:
  - **Lỗi 404 Not Found (Duplicate Path)**: Phát hiện `@anthropic-ai/sdk` tự động nối `/messages` vào `baseURL`. Đã chuẩn hóa Endpoint cấu hình từ `https://api.mwapi.dev/v1/messages` về `https://api.mwapi.dev`, triệt tiêu hoàn toàn mã lỗi 404.
  - **Lỗi 429 Rate Limit Phân Đoạn**: Bắt đúng mã lỗi `rate_limit_exceeded` ("api key 5小时限额已用完"), kích hoạt phanh an toàn `AccountManager.markCooldown` 60s, không retry và không làm rò rỉ phiên.
- **Phân Tách Chính Sách Quota API Chuyên Biệt (`api-usage-policy.js`) & Cập Nhật UI Dashboard**:
  - **Cô lập Logic Quota API (`isApiAccount`)**: Tài khoản API (`execution_mode: 'api'`) độc lập hoàn toàn với giới hạn tỷ lệ phần trăm (rolling 5h / weekly) của gói Web subscription, không bị phanh quota ảo. Trạng thái tài khoản (`cooldown`, `expired`, `disabled`) vẫn được bảo toàn nguyên vẹn.
  - **Bóc Tách & Tuân Thủ Header `Retry-After`**: Tự động nhận diện cả định dạng số giây (float/int) lẫn HTTP-date RFC, fallback 60.000ms an toàn, bảo đảm không bao giờ retry request API khi nhà cung cấp yêu cầu chờ.
  - **Chuẩn Hóa DTO Quota `api_usage`**: Trả về dữ liệu lượng token thực tế tiêu thụ từ SQLite `usage_events`, tuyệt đối không mượn snapshot live quota của Web hay hiển thị $0.00 khi chưa có billing.
  - **Đồng Bộ Giao Diện Web Dashboard**: Thẻ tài khoản hiển thị badge `API Transport`, loại bỏ các thanh đo phần trăm Web và hiển thị tổng số input/output token đã sử dụng.
- **Kết Quả Nghiệm Thu Thành Công Tuyệt Đối (Live Verification)**:
  - **Model**: `claude-sonnet-5-5` (Wire Slug API qua `claude_api_reasoner`).
  - **Câu trả lời**: `1 + 1 = 2` (Độ trễ phản hồi: `1.800ms`, tiêu thụ 6.651 input tokens / 3 output tokens).
  - **Vòng đời Hybrid**: Chuyển trạng thái `PLAN_READY` $\rightarrow$ Gemini Native Executor xác nhận và commit `complete_hybrid_task` (`COMPLETED`, Fencing Token `#188`, giải phóng lease an toàn).
  - **Nhật ký SQLite**: Ghi nhận sự kiện `#4060` trong `usage_events` với `status: 'success'`.

---

#### 🧠 3. Khôi Phục Past Conversations Theo Từng ID Từ Brain Native
- **Nút Hành Động Khôi Phục Độc Lập Cho Từng Phiên**:
  - Mỗi phiên trong Brain Logs có một nút **Khôi phục** nằm cạnh nút Đổi tên. Nút chỉ sáng khi hệ thống đọc được danh mục native và xác nhận ID đang bị thiếu, có file DB SQLite hội thoại hợp lệ và không có thao tác xung đột; trạng thái không rõ (`unknown`) luôn khóa cứng nút (`disabled`).
- **Xác Thực 2 Đầu Chống Gửi Trùng & Tương Tác Backend An Toàn**:
  - Backend kiểm tra lại membership trước và sau khi backup, dùng chung khóa mutex theo ID với đổi tên (`Durable Title Mutex`), gán mã yêu cầu chống gửi trùng (`idempotency_key`) và chỉ nạp một bước cuối bằng `GetCascadeTrajectorySteps`. Tuyệt đối không gửi prompt, không tự ý tạo phiên mới và không can thiệp sửa trực tiếp file DB native của IDE.
- **Sao Lưu SQLite Nhất Quán & Thư Mục Backup Riêng Biệt**:
  - Thực hiện sao lưu SQLite nhất quán (gồm cả WAL/SHM), annotation và UI state tại thư mục riêng `%LOCALAPPDATA%/AgentsFullAI/Backups/brain-history` (nằm ngoài Git). Lỗi trong quá trình backup lập tức chặn đứng thao tác; bảo toàn nguyên vẹn tên, ID và nội dung phiên gốc.
- **Xác Nhận Kép Qua Language Server & Topic UI**:
  - Chỉ xác nhận khôi phục thành công khi cả Language Server Loopback và topic UI `trajectorySummaries` đều khớp đúng ID. Độ trễ topic chỉ dẫn tới kiểm tra đọc có giới hạn (bounded poll), không kích hoạt nạp lại phiên tự động.
- **Giao Diện Chống Bấm Kép & Trải Nghiệm Tối Giản**:
  - Giao diện người dùng chống bấm kép (`isPending`), hiển thị thông báo trạng thái rõ ràng. Sau khi khôi phục, khuyến nghị người dùng chọn **File → Exit toàn bộ Anti IDE** để Native IDE lưu danh mục bền vững vào đĩa.
  - Modal đổi tên tái sử dụng cấu trúc `.modal-card`, khôi phục `margin: auto` và giới hạn viewport để căn giữa chuẩn mực.

---

#### 🏛️ 4. Xác Lập Đề Án Kiến Trúc: JIT Knowledge Engine, Task Checkpoint & Deterministic AST Linter ([plans/plan-jit-knowledge-engine-ast-linter.md](../plans/plan-jit-knowledge-engine-ast-linter.md))
- **Đại Thẩm Định Chéo Đa AI (Cross-AI Architectural Consensus)**:
  - Khởi tạo đề án chiến lược được đối soát 4 vòng giữa **Claude Opus 5.5**, **OpenAI Codex**, **Claude Web Sonnet 5.5** và **Gemini Web 4 Argon**.
  - Đạt đồng thuận kỹ thuật tuyệt đối về việc chuyển dịch 80% quy tắc cơ học sang ESLint AST Linter, module hóa tri thức JIT theo file và thiết lập chốt chặn trạng thái nhiệm vụ bền vững.
- **Hợp Nhất 4 Trụ Cột Kỹ Thuật Đột Phá**:
  1. **SQLite 2 Tầng**: Giữ `data/bridge.db` làm Durable State (Lease + Checkpoint) đảm bảo Transaction nguyên tử; tách `data/index.db` làm Disposable Cache có thể xóa và lazy rebuild tự do.
  2. **Piggyback Rehydration & Verification Gate**: Đính kèm tự động `_active_checkpoint_digest` (<400 ký tự) vào mọi tool response, không phụ thuộc IDE hook; khóa chốt chặn nghiệm thu tại `complete_hybrid_task` chặn đứng lỗi `GATE_STALE_CHECK` và `GATE_WORKSPACE_DRIFT`.
  3. **ESLint Line-Based Unified Diff**: Sử dụng `eslint --fix-dry-run --format json` tạo diff theo dòng an toàn tuyệt đối với tiếng Việt, emoji và CRLF; Antigravity Native giữ vai trò Executor duy nhất áp dụng diff.
  4. **Kiểm Soát I/O Windows NTFS**: Thay thế việc spam ghi file bằng cơ chế `atomicWrite` có retry backoff lũy thừa cho `EPERM`/`EBUSY` và flush mirror JSON định kỳ 60s.
- **Lộ Trình Triển Khai 6 Giai Đoạn**: Khởi tạo kế hoạch chi tiết tại [plans/plan-jit-knowledge-engine-ast-linter.md](../plans/plan-jit-knowledge-engine-ast-linter.md) sẵn sàng triển khai từng bước có kiểm thử cô lập.

---

### 🧪 Bộ Kiểm Thử Xác Thực
- **Toàn Bộ Test Suite Tự Động**: Đạt **170 / 170 tests PASS 100%** (0 failure, 0 skipped, 0 cancelled, thời gian chạy ~15.3s qua `node scripts/run-tests.mjs`).
- **Phân Bổ Chi Tiết Các Bộ Test Suite**:
  1. **Brain History & Recovery (`src/test/brain-history.test.mjs` & `brain-history-ui.test.mjs`)**: 30 tests kiểm thử trích xuất steps, khôi phục ID thiếu, kiểm tra membership, chống bấm kép và đồng bộ Language Server.
  2. **API Usage Policy & Headers (`src/test/api-usage-policy.test.mjs`)**: 9 tests xác thực cô lập quota API, phân giải header Retry-After, transport precedence và tính toàn vẹn DTO usage.
  3. **SLS Model & Effort Parity (`src/test/sls-model-effort-parity.test.mjs`)**: 20 tests kiểm thử chống downgrade prefix, chống date-drift, type-safety observer telemetry, Claude Extended Thinking injection & Gemini Web 3-tier thinking.
  4. **Brain Native Titles & Performance (`src/test/brain-native-titles.test.mjs` & `brain-performance.test.mjs`)**: 16 tests xác thực nhật ký bền vững, bounded I/O, cache LRU 128 mục, warm list 0 byte I/O.
  5. **Toàn bộ hệ thống lõi**: 95 tests (Pool, Live Quota Sync, Server Endpoints, Codex Harness Contract, Hybrid Harness Integration, Adaptive Policy Engine, Tool Gateway, Review Gate, Session Binding Guard, Gemini Dual-Cursor Quarantine, Robustness Hardening).
