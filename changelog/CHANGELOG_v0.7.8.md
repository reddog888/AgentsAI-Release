# RedDog • Agents AI Local — Changelog

---

## 🚀 Phiên Bản v0.7.8 • Adaptive Tri-Harness Router Policy Engine, Read-Only Tool Gateway, Direct Reasoner & Hardened State Lifecycle
**Thời điểm phát hành:** 13/10/2026  
**Trạng thái:** Hoàn Tất & Kiểm Thử Toàn Tuyến 100% (48/48 Core & Integration Tests PASS • Thẩm định độc lập qua Live MCP Probe & Claude Sonnet 5.5 Reasoner) — Native-First, Evidence-Driven Escalation, Fencing Token Workspace Leases, Zero Fallback & Strict Single Send

---

### 🛡️ 1. Hạt Nhân Điều Phối Thích Ứng (Adaptive Tri-Harness Router Policy Engine)
- **Triết lý vận hành**: *"Native-first, evidence-driven escalation, một tài khoản ghim, không fallback ngầm"*.
- **4 Execution Profiles Chuẩn Hóa**:
  - **P0 (Native Only)**: Giải quyết trực tiếp nội bộ bởi Antigravity Native, **external quota = 0**, không tiêu thụ quota bên ngoài đối với các tác vụ cơ học, đơn file, rủi ro thấp.
  - **P1 (External Reasoner)**: Đóng gói context tĩnh một lượt, ủy quyền tư duy/plan cho model đang ghim (Web/API/IDE). Antigravity Native giữ độc quyền write lease.
  - **P2 (Read-only Child Harness)**: Khám phá ngữ cảnh có kiểm soát bằng Codex App Server. Claude IDE child harness chưa được công bố khả dụng; Claude Web/API đi qua P1 reasoner.
  - **P3 (Independent Review)**: Kiểm soát đối soát độc lập qua `ReviewGate`, mặc định tối đa 1 vòng, yêu cầu bằng chứng cụ thể (evidence required), ngăn ngừa review vô tận.
- **Task Classifier Không Dùng AI (`src/harness/policy/task-classifier.js`)**:
  - Phân loại xác định intent, scope, risk, context discovery, determinism bằng phân tích tĩnh $O(1)$ ($<1\text{ms}$).
  - Nhận diện 9 Hard Escalation Triggers (auth, session, lease, schema, concurrency...) loại trừ P0 khi có rủi ro cao.
- **Chế độ Vận Hành Mặc Định**:
  - Mặc định chạy **Shadow Mode** an toàn (đo lường và ghi nhận log đề xuất profile mà không can thiệp hành vi người dùng).
  - Hỗ trợ kích hoạt **Active Mode** linh hoạt qua `policy_config: { mode: 'active' }`.

---

### 🔒 2. Cổng Công Cụ An Toàn Chỉ Đọc (Read-Only Tool Gateway — `src/harness/tools/`)
- **7 Công Cụ Khám Phá Ngữ Cảnh Chuẩn Hóa**:
  - `workspaceManifest`: Quét tổng quan cấu trúc cây thư mục và loại hình dự án.
  - `listFiles`: Liệt kê tệp có giới hạn độ sâu và tự động lọc bỏ các thư mục ignore (`node_modules`, `.git`, `dist`, `build`).
  - `readFileRange`: Đọc khoảng dòng chính xác với giới hạn byte (tối đa 256KB/lần) và tự động che giấu bí mật (secret redaction).
  - `searchText`: Tìm kiếm mẫu chuỗi/regex an toàn.
  - `readSymbolOutline`: Trích xuất danh mục hàm, class, export mà không nạp toàn bộ file.
  - `readGitDiff`: Đọc thay đổi git diff phục vụ review độc lập.
  - `requestMoreContext`: Yêu cầu Antigravity Native cung cấp thêm file theo cấu trúc chuẩn.
- **Ranh Giới Bảo Mật Tuyệt Đối**:
  - Chặn đứng path traversal (`ContextPackBuilder.assertSafePath`).
  - Nghiêm cấm đọc tệp nhạy cảm (`.env`, `token_vault`, `bridge.db`, ssh keys).
  - Ghi nhận Audit Log toàn diện cho từng lệnh gọi công cụ.

---

### 🔄 3. Bộ Adapter Direct Reasoner & Cổng Đối Soát (Review Gate)
- **Direct Reasoner Adapter (`src/harness/direct-reasoner-adapter.js`)**:
  - Cung cấp adapter chuyên trách P1 đóng gói ngữ cảnh 1 lượt, ánh xạ trực tiếp đến đúng provider và model snapshot đang ghim.
  - Bảo toàn lỗi provider và cam kết không retry ngầm.
- **Cổng Đối Soát Độc Lập (`src/harness/policy/review-gate.js`)**:
  - Bắt buộc kiểm tra điều kiện kích hoạt review (chỉ review khi có thay đổi critical hoặc policy yêu cầu).
  - Giới hạn cứng tối đa 1 vòng review (bounded rounds) để tránh lãng phí token và thời gian.
  - Đánh tụt hạng (demote) các cảnh báo không kèm bằng chứng kỹ thuật khách quan từ blocker xuống warning.

---

### ⚡ 4. Gia Cố Vòng Đời Trạng Thái & Khắc Phục 5 Lỗ Hổng Cốt Lõi
- **Chuẩn Hóa Vòng Đời P0 Native-Only Lifecycle (`src/harness/router.js`)**:
  - Khắc phục lỗi khai man hoàn thành: Chuyển `ADMITTED -> EXECUTING` (thay vì vội vã đánh dấu `COMPLETED`), cấp write lease `gemini_executor` với Fencing Token đơn điệu tăng cho Antigravity Native Host, trả về `completable: true`.
  - Antigravity Native Host thực thi mã trong workspace rồi gọi `completeTask()` để xác minh lease và commit `COMPLETED`. Hỗ trợ công thái học cả `camelCase` lẫn `snake_case`.
- **Allowlist RPC Tuyệt Đối Cho Codex App-Server Client (`src/harness/codex-app-server-client.js`)**:
  - Thay thế wildcard `method.includes('auth')` bằng allowlist chính xác: `method === 'account/chatgptAuthTokens/refresh'`.
- **Khóa Cứng Credential Từ Token Vault Trong Codex Adapter (`src/harness/codex-adapter.js`)**:
  - Loại bỏ hoàn toàn fallback đọc file `~/.codex/auth.json` cục bộ, bảo đảm 100% token được lấy từ Token Vault / DB của đúng tài khoản đang ghim, triệt tiêu nguy cơ trôi token hay lẫn lộn session.
- **Bảo Toàn Tuyệt Đối Single Send & Chuẩn Hóa Rate Limit Trong Claude Client (`src/providers/claude/client.js`)**:
  - Xóa bỏ 100% khối retry fallback khi stream rỗng.
  - Chuẩn hóa hàm `isRateLimit` chỉ bắt HTTP 429 và mã lỗi chuẩn (`rate_limit_error`, `insufficient_quota`), không bắt từ khóa văn bản `quota`.
- **Bổ Sung Nhánh Chuyển Đổi State Machine (`src/harness/state-machine.js`)**:
  - Bổ sung `EXECUTING` vào tập transition hợp lệ từ `ADMITTED`.

---

### 📊 5. Tối Ưu Hóa REST API & Dashboard Telemetry
- **API Giám Sát Adaptive Policy & Tool Audit (`src/routes/dashboard.js`)**:
  - `GET /api/dashboard/adaptive-policy`: Xem cấu hình policy hiện hành (active/shadow), danh mục adapter, ngân sách tác vụ.
  - `GET /api/dashboard/tool-audit`: Theo dõi lịch sử gọi tool của Tool Gateway.
  - Cập nhật telemetry flag `p0_native_first_enabled: isPolicyActive` phản ánh trung thực trạng thái động của router.

---

### ✅ 6. Kiểm Thử Toàn Tuyến & Bằng Chứng Nghiệm Thu (Zero Regression)
- **48/48 Core & Integration Tests PASS 100%** (`npm test`):
  - `adaptive-policy-engine.test.mjs`: 7/7 tests PASS (Test 7 xác thực E2E P0 lifecycle trọn vẹn).
  - `direct-reasoner-adapter.test.mjs`: 2/2 tests PASS.
  - `tool-gateway.test.mjs`: 9/9 tests PASS.
  - `review-gate.test.mjs`: 6/6 tests PASS.
  - `harness-contract.test.mjs` & `hybrid-harness-integration.test.mjs`: 13/13 tests PASS.
  - `codex-harness-contract.test.mjs` & `cloud-code-client.test.js`: 11/11 tests PASS.
- **Standalone Tests PASS 100%**:
  - `server-endpoints.test.js`: 10/10 tests PASS.
  - `robustness-hardening.test.js`: 8/8 tests PASS.
  - `quota-calculation.test.js`: 3/3 tests PASS.
- **Cú pháp JS toàn dự án**: 0 lỗi (`node --check` 100% pass).
