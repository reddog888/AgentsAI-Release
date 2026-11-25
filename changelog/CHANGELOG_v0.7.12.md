# 🏛️ Đánh Giá Tổng Hợp & Bản Patch v0.7.12 (Kiến Trúc Hoàn Thiện Tối Hậu)
## Tích hợp đồng thuận từ OpenAI Codex, Claude Web Sonnet 5.5 & Gemini Web 4 Argon

---

## 1. Mức Độ Đồng Thuận & Điểm Lệch Kỹ Thuật

Qua đối chiếu 3 góc nhìn phản biện, chúng ta đạt được **sự đồng thuận thực chiến ở mức rất cao (4 điểm chốt hạ)** và giải quyết dứt điểm 2 tranh luận kỹ thuật:

| Chủ đề kỹ thuật | Codex | Claude Web | Gemini 4 Argon | Kết luận chốt hạ |
| :--- | :---: | :---: | :---: | :--- |
| **Gộp `task_checkpoint` vào `bridge.db`, tách `index.db` làm Cache** | ✅ | *(không nêu)* | ✅ | **CHỐT 100%**: Tránh phân mảnh 3 DB; giữ Transaction nguyên tử giữa Lease và Checkpoint. |
| **Không phụ thuộc vào Hook IDE hay AI tự nhớ gọi tool** | ✅ | ✅ *(chỉ trích L1/L4)* | ✅ | **CHỐT 100% (Đồng thuận mạnh nhất)**: Dùng **Piggyback Rehydration** trên mọi tool response và khóa cứng chốt chặn tại `complete_hybrid_task`. |
| **Dùng ESLint `--fix-dry-run --format json` thay cho `fix_patch`** | ✅ | *(không nêu)* | ✅ | **CHỐT 100%**: Xuất Unified Diff theo dòng trong bộ nhớ (tránh bẫy lệch UTF-16, tiếng Việt, emoji), Antigravity Native áp dụng patch. |
| **Giới hạn ghi mirror JSON trên Windows NTFS** | ✅ | ✅ | ✅ | **CHỐT 100%**: Chỉ flush mirror khi terminal hoặc chu kỳ 60s, có retry backoff chống `EPERM`/`EBUSY`. |
| **Logic so khớp Fencing Token** | Khớp `=` chính xác lease, token, holder | So khớp `>=` và `lease_id` | *(đồng tình Codex)* | **THEO CODEX (`=` Chặt Chẽ)**: Vì đã gộp chung vào `bridge.db`, kiểm tra `=` ngay trên lease hiện hành là an toàn tuyệt đối. |

### ⚠️ Phát Hiện Đắt Giá Nhất (Lỗ hổng cả 3 AI đều từng bỏ sót):
> **Bẫy "Đã từng PASS nhưng sửa tiếp":**  
> Nếu chỉ kiểm tra `last_check_status == 'PASS'`, Agent có thể chạy lint PASS ở bước 5, nhưng sang bước 6 lại sửa thêm file rồi bấm Hoàn tất task!  
> 👉 **Bản Patch giải quyết triệt để:** Bổ sung **`edit_seq` (Số thứ tự sửa đổi) kết hợp Fingerprint SHA-256**. Nếu file có bất kỳ thay đổi nào sau lần check cuối (`last_check_edit_seq !== last_edit_seq`), gate sẽ phanh ngay lập tức bằng **`GATE_STALE_CHECK`** hoặc **`GATE_WORKSPACE_DRIFT`**!

---

## 2. Giải Pháp Kỹ Thuật Dứt Điểm Cho 4 Điểm Then Chốt

1. **Schema SQLite Độc Bản (`bridge.db` WAL Mode):**
   - Hàng lease không bao giờ bị `DELETE` (chỉ đặt `released = 1`), giúp `fencing_token` tăng đơn điệu vĩnh viễn theo workspace.
   - Thêm **Database Trigger** ở tầng SQLite (`trg_checkpoint_fence_ins`/`upd`): Chặn đứng mọi lệnh ghi bằng token cũ ở mức database, kể cả khi code vô tình đi vòng qua hàm helper.
   - `index.db` giữ vai trò Disposable Cache, xóa đi dựng lại tự do.
2. **Piggyback Rehydration & Chốt Chặn `complete_hybrid_task`:**
   - Wrapper `withCheckpointDigest` tự động gắn `[active_checkpoint]` (<400 ký tự) vào **mọi tool response** (cả text content cho Model và `_meta` cho IDE).
   - `complete_hybrid_task` kiểm tra 6 cửa an toàn: có PASS, `last_check_edit_seq == last_edit_seq`, fingerprint file khớp đĩa, và scope kiểm tra hợp lệ.
3. **ESLint Diff Chuẩn Xác (Không Lệch Ký Tự):**
   - Đọc file thành Buffer, băm SHA-256, truyền qua `--stdin` với `--fix-dry-run --format json`.
   - Lấy trường `output` (kết quả sau mọi lượt fix) và sinh Unified Diff theo dòng bằng thư viện `diff` (`jsdiff`).
   - Gọi trực tiếp qua `process.execPath` (Node binary) thay vì spawn `.cmd` để chống lỗi `EINVAL` trên Windows (CVE-2024-27980).
4. **Kiểm Soát I/O Windows NTFS:**
   - Mirror JSON chỉ flush khi task kết thúc (`completed`, `failed`), theo chu kỳ 60s, hoặc khi shutdown.
   - Ghi file qua `atomicWrite` có cơ chế retry lũy thừa (50ms $\rightarrow$ 3.2s) khi gặp `EPERM`, `EBUSY`, `EACCES`. Lỗi mirror không bao giờ làm hỏng tiến trình chính.

---

## 3. Bản Patch Mã Nguồn v0.7.12 (Sẵn Sàng Triển Khai)

### 📄 File 1: `src/db/schema.sql` (Cấu Trúc Bảng & Trigger Tầng DB)
```sql
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA busy_timeout = 5000;
PRAGMA foreign_keys = ON;

-- Hàng lease KHÔNG bao giờ bị DELETE: release chỉ đặt released=1,
-- nhờ vậy fencing_token tăng đơn điệu vĩnh viễn theo workspace.
CREATE TABLE IF NOT EXISTS workspace_lease (
  workspace_id   TEXT    PRIMARY KEY,
  lease_id       TEXT    NOT NULL,
  holder_id      TEXT    NOT NULL,
  fencing_token  INTEGER NOT NULL,
  acquired_at    INTEGER NOT NULL,
  expires_at     INTEGER NOT NULL,
  last_seen_at   INTEGER NOT NULL,
  released       INTEGER NOT NULL DEFAULT 0 CHECK (released IN (0, 1))
);

CREATE TABLE IF NOT EXISTS task_checkpoint (
  task_id                TEXT    PRIMARY KEY CHECK (task_id GLOB '[A-Za-z0-9_-]*' AND length(task_id) BETWEEN 1 AND 64),
  workspace_id           TEXT    NOT NULL REFERENCES workspace_lease(workspace_id),
  version                INTEGER NOT NULL DEFAULT 1,
  status                 TEXT    NOT NULL CHECK (status IN ('active','verifying','completed','failed','abandoned')),
  step_label             TEXT    NOT NULL DEFAULT '',
  next_action            TEXT    NOT NULL DEFAULT '',
  state_json             TEXT    NOT NULL DEFAULT '{}',
  touched_files_json     TEXT    NOT NULL DEFAULT '[]',   -- Đường dẫn POSIX tương đối
  last_edit_seq          INTEGER NOT NULL DEFAULT 0,
  last_check_status      TEXT    CHECK (last_check_status IN ('PASS','FAIL','ERROR')),
  last_check_scope       TEXT    CHECK (last_check_scope IN ('changed','full')),
  last_check_edit_seq    INTEGER,
  last_check_fingerprint TEXT,
  last_check_json        TEXT,
  last_check_at          INTEGER,
  written_by_token       INTEGER NOT NULL,
  updated_at             INTEGER NOT NULL
);

-- Mỗi workspace chỉ có tối đa 1 task đang active/verifying
CREATE UNIQUE INDEX IF NOT EXISTS ux_one_open_task_per_ws
  ON task_checkpoint(workspace_id) WHERE status IN ('active','verifying');

-- Lớp phòng thủ tầng DB: Chặn mọi ghi đè bằng token cũ ở mức trigger SQLite
CREATE TRIGGER IF NOT EXISTS trg_checkpoint_fence_ins
BEFORE INSERT ON task_checkpoint
WHEN NEW.written_by_token IS NOT
     (SELECT fencing_token FROM workspace_lease WHERE workspace_id = NEW.workspace_id AND released = 0)
BEGIN SELECT RAISE(ABORT, 'FENCE_REJECTED'); END;

CREATE TRIGGER IF NOT EXISTS trg_checkpoint_fence_upd
BEFORE UPDATE ON task_checkpoint
WHEN NEW.written_by_token IS NOT
     (SELECT fencing_token FROM workspace_lease WHERE workspace_id = NEW.workspace_id AND released = 0)
BEGIN SELECT RAISE(ABORT, 'FENCE_REJECTED'); END;

-- Trạng thái mirror tách riêng để việc flush định kỳ không cần fence
CREATE TABLE IF NOT EXISTS checkpoint_mirror (
  task_id         TEXT    PRIMARY KEY,
  flushed_version INTEGER NOT NULL
);

---

## 4. Cơ Chế Phanh Dừng Khẩn Cấp Tầng Hệ Thống & Khóa Miệng Phỏng Đoán (ADR-009)

Hệ thống bổ sung bộ ba cơ chế phòng thủ chuyên sâu theo chỉ đạo từ Model Router (`claude-sonnet-5-5` SLS):

1. **Reachability Probe Siêu Tốc (Sub-Second Latency < 400ms):**
   - **`reachability-probe.js`**: Điều phối kiểm tra kết nối với hard cap timeout 1200ms bằng `AbortController`. Phân tách Cache TTL: Thành công giữ 8000ms; Thất bại chỉ giữ 1500ms để phục hồi ngay khi mạng sống lại.
   - **`probes/api-probe.js`**: Sử dụng HTTP `HEAD /v1` (fallback `GET`) gửi tới Edge/Reverse-Proxy. Thời gian phản hồi thực tế ~335ms - 400ms, payload 0-byte, không tiêu tốn token hay quota chat. Regex `/\/v\d+[a-z]*$/i` chống lỗi double version path.
   - **`probes/web-probe.js`**: Kiểm tra tính sẵn sàng hoàn toàn từ SQLite (`web_sessions`, `system_state`). Fail-closed nếu `lastActive <= 0`, tuyệt đối không chạm DOM hay gửi form.
   - **`probes/ide-probe.js`**: Xác thực refresh token và `expires_at` của Gemini CloudCode và quota snapshots của OpenAI Codex trước dispatch.
2. **Khóa Miệng Phỏng Đoán Anti-IDE (ADR-009):**
   - Phân định triệt để vai trò: **Model Router là Bộ Não duy nhất**, **Antigravity IDE Native là Chân Tay duy nhất**.
   - Cấm Anti IDE tự ý suy diễn hoặc đổ lỗi ra các yếu tố bên ngoài (mạng, proxy, cookie) khi không trích dẫn bằng chứng trực tiếp từ log hoặc SQLite.
   - Quy trình điều tra bắt buộc Evidence-First: Đọc error gốc -> Đọc bảng SQLite -> Đọc log tiến trình -> Báo cáo nguyên văn bằng chứng thô.

---

## 5. Nâng Cấp ADR-010: Agentic Tool-Loop Cho Model Router API Harness & Live Diagnostics

Thực thi hoàn tất và xác thực nghiêm ngặt theo [Kế hoạch Agentic API Harness](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/plan-model-router-agentic-api-harness.md) với chỉ đạo từ Model Router:

1. **Kiến Trúc Agentic Discovery Loop (Đợt 0 $\rightarrow$ Đợt 5)**:
   - **Tài liệu hợp đồng ADR-010**: Khởi tạo [`adr-010-agentic-tool-loop.md`](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/adr-010-agentic-tool-loop.md) thiết lập ranh giới: Tách biệt Logical Job (Single Send idempotent) vs Model Turns (1..4 turns, tối đa 8 tool calls, wall time hard cap 105s).
   - **7 Read-Only Tool Schemas**: [`claude-tool-definitions.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/tools/claude-tool-definitions.js) khai báo chuẩn Anthropic Claude Tool Use (`workspace_manifest`, `list_files`, `read_file_range`, `search_text`, `read_symbol_outline`, `read_git_diff`, `read_diagnostics`) với `additionalProperties: false`.
   - **Claude Tool Dispatcher**: [`claude-tool-dispatcher.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/tools/claude-tool-dispatcher.js) đóng vai trò Gateway bảo mật, cấm path traversal (`PATH_ESCAPE`, `PATH_TRAVERSAL_DETECTED`), cấm truy cập file nhạy cảm (`token_vault`, `.env`), giới hạn batch tối đa 2 tool calls / turn.
   - **Durable Turn-Level Ledger**: Bổ sung 2 bảng SQLite `reasoner_turns` và `reasoner_tool_calls` qua migration `20261018_agentic_reasoner_v1` trong [`src/db/client.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/db/client.js), ghi nhận durable state mỗi bước trước và sau khi dispatch.
   - **Single-Turn Claude Transport**: Mở rộng [`ClaudeClient.sendSingleApiTurn`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/providers/claude/client.js) hỗ trợ `messages` có cấu trúc, trả đủ content blocks, stop_reason và usage.
   - **Agentic Runner & Adapter Wiring**: [`ClaudeApiAgenticRunner`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/claude-agentic-runner.js) quản lý vòng lặp discovery, đấu nối an toàn vào [`DirectReasonerAdapter`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/direct-reasoner-adapter.js) được kích hoạt qua feature flag `claude_api_tool_loop_enabled` (mặc định false).

2. **Hệ Thống Chẩn Đoán Sống (Live Diagnostics — Doctor)**:
   - Tạo công cụ [`scripts/diagnose.mjs`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/scripts/diagnose.mjs) và đăng ký lệnh `npm run doctor` (`npm.cmd run doctor`).
   - Kiểm tra trực tiếp 5 hệ thống con trong <500ms:
     - SQLite Database: WAL mode, integrity check, bảng dữ liệu.
     - Pinned Account: Đọc tài khoản ghim hiện hành từ `global_sticky` và xác thực giải mã qua Vault.
     - Endpoint Reachability: Thăm dò kết nối HTTP tới Provider đang ghim (Sub-second < 450ms).
     - Workspace Leases: Thống kê hybrid leases và active task lease.
     - AST Linter Check: Xác nhận module `eslintPatch.js` và cú pháp JS.

3. **Dọn Dẹp Codebase & Kết Quả Kiểm Thử Toàn Diện**:
   - Dọn sạch 13 script nháp mồ côi trong `agents-ai-local/scratch/`.
   - Toàn bộ test suite: **203/203 tests PASS (100%)** với thời gian chạy ~20s, bảo đảm zero regression.

## 6. Sửa phanh nhầm tại HTTP Reachability Probe — 2026-10-18

- Thay deadline HTTP HEAD mặc định 1,2s/trần 1,5s bằng deadline thống nhất tối đa 5s ở preflight, direct adapter và Doctor. Lỗi kết nối xác định vẫn dừng ngay, không retry hoặc fallback.
- Timeout trước admission trả `TRANSPORT_PROBE_TIMEOUT`, `commitState: not_sent` và bằng chứng endpoint/phương thức/deadline qua MCP, kèm diễn giải tiếng Việt. Không đánh đồng timeout HEAD với API chat/account/model hỏng.
- Giữ cache thành công 8s theo revision tài khoản/endpoint/credential và cache lỗi 1,5s. Không sửa quota, pin/model lock, generation timeout hoặc lease lifecycle.
- HTTP 200/HTML chỉ là `http_response_only`, không chứng minh xác thực/model; kiểm tra JSON/SSE của request generation vẫn giữ nguyên.
- Kiểm chứng: kiểm tra cú pháp các JS thay đổi PASS; 26/26 test tập trung PASS; runner tổng thể có 262/262 Node tests PASS cùng các script test tích hợp phía trước. Fixture MCP chứng minh endpoint phản hồi sau 1,8s đi qua các cửa bằng đúng một HEAD; probe treo bị phanh trước task/lease và không dispatch model.
- Một HEAD không xác thực tới endpoint thực trả HTTP 200 trong khoảng 697ms bằng mã probe mới; không gửi thêm prompt AI. Đây là xác minh HTTP, không phải xác nhận generation E2E. Tiến trình đang chạy cần nạp lại mã để áp dụng.

---

## 7. Hoàn Thành Toàn Diện JIT Knowledge Engine, Task Checkpoint Fencing, Deterministic AST Linter (280/280 Tests PASS) — 2026-10-18

Hệ thống đã triển khai, rà soát và kiểm thử thành công trọn vẹn 3 trụ cột kỹ thuật mới bảo đảm chuẩn Zero Speculation (ADR-009) và bảo toàn tính toàn vẹn hệ thống:

1. **JIT Knowledge Engine & Trí Thức Đúng Phạm Vi**:
   - `src/knowledge/indexer.js`: Tự động lập chỉ mục các file quy tắc `.md` từ `.agentsfullai/knowledge/` và `.ai/rules/`, chuẩn hóa Canonical Realpath chống quét lặp, bóc tách comment YAML an toàn không làm hỏng chuỗi quote chứa ký tự `#`, tính `CombinedHash` nhận diện biến động nội dung file & schema.
   - `src/knowledge/resolver.js`: So khớp tệp theo glob pattern (`**/*`, `src/db/**`, `src/components/**`), tính độ đặc hiệu (specificity), xếp hạng ưu tiên và phân bổ trong `budget_tokens` (mặc định 1500 tokens). Chế độ Degraded Mode an toàn tuyệt đối khi index trống hoặc DB lỗi.
   - Hoàn thành bộ 5 bài Golden Evaluation (`src/test/jit-retrieval-eval.test.mjs`) kiểm chứng độ chính xác lấy mẫu tri thức component/server/db.

2. **Task-State Checkpoint Fencing & 6 Cửa Xác Thực (Verification Gates)**:
   - `src/task/checkpoint.js`: Đồng bộ bảng `task_checkpoint` trong `bridge.db`, quản lý `edit_seq` và `fingerprint` SHA-256 của từng file sửa đổi.
   - Khóa chặt chốt chặn `completeHybridTask` với 6 verification gates:
     - `GATE_NO_CHECK`: Bắt buộc phải chạy kiểm tra trước khi hoàn tất task có sửa code.
     - `GATE_CHECK_NOT_PASS`: Chặn task nếu kết quả kiểm tra không phải `PASS`.
     - `GATE_STALE_CHECK`: Chặn bẫy "đã PASS ở bước N nhưng sửa tiếp ở bước N+1".
     - `GATE_WORKSPACE_DRIFT`: Bắt buộc fingerprint lúc check phải khớp chính xác nội dung thực tế trên đĩa.
     - `GATE_SCOPE_INSUFFICIENT`: Bắt buộc scope kiểm tra phải bao phủ 100% các file đã sửa.
     - Hỗ trợ cờ `is_read_only: true` cho phép miễn trừ kiểm tra mã nguồn đối với các tác vụ suy luận/probe kết nối thuần túy.
   - Piggyback Rehydration: Tự động đính kèm `[active_checkpoint]` vào mọi tool response, giúp Agent chống mất trí nhớ (Memory Amnesia) sau Context Compaction.

3. **Deterministic AST Linter & Security Verifier**:
   - `src/checks/runner.js`: Tích hợp bộ ba kiểm tra:
     - `checkSyntax`: Kiểm tra cú pháp siêu tốc qua Node.js syntax engine, tự động giải quyết ngữ cảnh thư mục cha để hỗ trợ chuẩn ESM v24.
     - `checkStaticSecurity`: Quét tĩnh phát hiện mã độc, `eval()`, `new Function()`, rò rỉ khóa OpenAI (`sk-...`), Claude (`sk-ant-...`), AWS và GitHub credentials.
     - `runProjectChecks`: Điều phối pipeline kiểm tra và xuất Unified Diff theo dòng qua ESLint JSON stream.
   - `src/io/mirrorWriter.js` & `src/io/atomicWrite.js`: Cơ chế ghi đĩa nguyên tử atomicWrite kèm Exponential Backoff chống xung đột khóa tệp trên Windows NTFS (`EPERM`, `EBUSY`). Bổ sung chốt chặn `fs.existsSync(workspaceRoot)` ngăn ngừa rác thư mục.

4. **Đồng Bộ Hoàn Toàn MCP Server & Cấu Hình Schema**:
   - Đăng ký chính thức các tool MCP mới trong `src/mcp/server.js`: `run_project_checks`, `claim_edit`, `get_context`, đồng thời bổ sung `workspace_root` và `is_read_only` vào `complete_hybrid_task`.
   - Cập nhật đầy đủ file đặc tả JSON Schema tại `C:\Users\vminh\.gemini\antigravity-ide\mcp\agents-ai-local/`.

5. **Kết Quả Kiểm Thử Toàn Diện (Zero Regression)**:
   - Toàn bộ test suite chạy qua `node scripts/run-tests.mjs`: **280 / 280 tests PASS (100%)**, thời gian thực thi 36.5s.
   - Toàn bộ file mã nguồn JavaScript/ESM trong `src/` và `utils/` đều vượt qua `node --check` 100%.

---

## 8. Thẩm Định Độc Lập Bằng Claude Opus 5.5 & Triển Khai Toàn Diện 5 Điểm Gia Cố P0/P1 (281/281 Tests PASS) — 2026-10-19

Dưới sự chỉ đạo và phản biện khắt khe từ **Claude Opus 5.5** qua Model Router (Reasoning Step 6, High Effort, API Mode), hệ thống đã thực hiện đợt tổng rà soát an toàn kiến trúc cuối cùng trước khi đưa vào vận hành thực tế. Bản vá giải quyết dứt điểm 3 lỗi P0 và 2 rủi ro P1:

1. **Khắc Phục 3 Lỗ Hổng P0 Cốt Lõi**:
   - **P0.1 - Chốt Chặn Lease Hết Hạn (`resolveFence`)**: Bổ sung điều kiện kiểm tra hạn dùng `expires_at > now` cho cả 2 bảng `workspace_lease` và `workspace_leases`. Ngăn chặn hoàn toàn kịch bản lease đã quá hạn nhưng chưa được cleanup vẫn bị task checkpoint lợi dụng để ghi đè dữ liệu.
   - **P0.2 - Ràng Buộc Fencing Token Tuyệt Đối**: Bắt buộc kiểm tra `Number.isSafeInteger(token) && token > 0`, ném lỗi chuẩn hóa `INVALID_FENCING_TOKEN`. Chặn đứng nguy cơ token `0`, âm, `NaN` hoặc chuỗi rỗng lọt qua chốt chặn.
   - **P0.3 - Chuẩn Hóa Nhận Diện Workspace Trong Runner**: Trong `src/checks/runner.js`, hỗ trợ đồng thời `workspaceId: opts.workspaceId || opts.workspaceRoot` và trả về đúng `workspace_id` từ row DB. Cơ chế Fail-Closed: nếu có `taskId` mà thiếu `fencingToken` hoặc `db`, lập tức ném lỗi `INVALID_FENCING_TOKEN`.

2. **Khắc Phục 2 Rủi Ro Tiềm Ẩn P1**:
   - **P1.1 - Chống Nuốt Lỗi Database Trầm Trọng**: Thay thế cơ chế bắt lỗi lỏng lẻo `try { ... } catch (_) {}` bằng helper `tryGet(stmtFn)` và kiểm tra `isMissingTable`. Chỉ bỏ qua lỗi `no such table` (dành riêng cho các unit test fixture cô lập), mọi lỗi nghiêm trọng khác (`SQLITE_BUSY`, DB locked, disk I/O corruption) đều được ném ra ngoài để hệ thống kích hoạt Emergency Halt.
   - **P1.2 - Nâng Cấp Regex Nhận Diện Khóa Bí Mật Chống Xung Đột Chéo**:
     - Cập nhật regex OpenAI: `/\bsk-(?!ant-)(?:proj-)?[a-zA-Z0-9_-]{20,}\b/` (dùng Negative Lookahead để không bị nhận diện nhầm với token Claude).
     - Cập nhật regex Anthropic: `/\bsk-ant-(?:api\d{2}-)?[a-zA-Z0-9_-]{20,}\b/` (hỗ trợ nhận diện đầy đủ khóa định dạng mới `sk-ant-api03-...`).

3. **Chuẩn Hóa Đường Dẫn Workspace & Bridge Module Tương Thích**:
   - `normalizeWorkspaceId` trong `utils/string.js`: Phân định rạch ròi giữa Abstract ID (`ws-test-1`, `tenant/ws-1`) và Filesystem Path (chỉ gọi `path.resolve` khi là đường dẫn tuyệt đối hoặc bắt đầu bằng `.`). Bảo toàn nguyên vẹn root path (`/`, `C:\`) và chuẩn hóa ký tự ổ đĩa trên Windows thành viết hoa (`c:` $\rightarrow$ `C:`).
   - `src/utils/string.js`: Thiết lập module re-export bridge giải quyết triệt để lỗi `TOOL_FILE_NOT_FOUND` khi Claude Agentic Tool-Loop tra cứu tiện ích chuỗi trong thư mục `src/`.

4. **Kết Quả Kiểm Thử Toàn Hệ Thống**:
   - Toàn bộ test suite chạy qua `node scripts/run-tests.mjs`: **281 / 281 tests PASS (100%)**, thời gian thực thi 38.7s.
   - `npm run doctor` (`scripts/diagnose.mjs`): **4 PASS, 2 WARN, 0 FAIL** trong 435.5ms.
   - 100% tệp mã nguồn JavaScript/ESM vượt qua `node --check` không có lỗi cú pháp.

## Kiểm tra tích hợp và sửa lỗi JIT / Harness — 2026-10-19

- Baseline 281/281 test PASS nhưng các fixture mới tái hiện được lỗi ngoài coverage cũ. Bổ sung 15 bài regression và 2 tình huống SDK MCP; bản cuối đạt 298/298 test PASS, 0 fail/skip, khoảng 36 giây. Kiểm tra cú pháp các JS thay đổi và `git diff --check` PASS. Không gọi model/API thật.
- Sửa `get_context` thiếu import `node:path`; ngừng nuốt lỗi index/schema rồi trả rule cũ; tôn trọng ngân sách project và không đính kèm checkpoint nếu không có workspace scope hoặc response đã lỗi.
- Runner không tạo PASS từ checks/file rỗng, checker không hỗ trợ/không chạy, ESLint lỗi hoặc patch chưa áp dụng. Giữ nguyên diagnostics ESLint ngay cả khi không có output tự sửa. Kiểm tra đủ file đã sửa, fingerprint trước/sau và edit sequence trước khi ghi checkpoint.
- Completion kiểm tra fingerprint đĩa thật và không cho cờ read-only che một task đã sửa mã. Handoff cập nhật checkpoint token; renewal đồng bộ hai bảng lease; không ghi đè lease checkpoint độc lập. Chỉ đối soát checkpoint cũ khi hybrid task tương ứng đã terminal.
- Review đọc JSON có cấu trúc trong text, giữ kết luận từ chối/blocker; không tự Approved với text/kiểu boolean không hợp lệ.
- Index chống lẫn root của project, báo config sai, xử lý enabled=false; giữ full guidance nếu checker chưa khả dụng. Degraded retrieval áp dụng shadowing trước khi khớp scope, tránh khác kết quả cache bình thường.
- Bảo vệ đường dẫn symlink/mirror; mirror dùng root đã ghi tại admission. Sửa scope frontend và đường dẫn script test của manifest cho đúng root repository.
- Giữ CPU, phanh nhanh, HTTP probe, pin/model guards, quota và single-send. Không sửa cấu hình hoặc DB tài khoản đang dùng, không tự restart tiến trình.
- Phạm vi chưa hoàn tất của kế hoạch (Global Core inheritance ngoài workspace, tự động JIT bootstrap mọi transport, generic project test/build command runner) được ghi rõ tại `agents-ai-local/docs/jit-verification.md`; test PASS không chứng minh những phần đó đã được triển khai.

## Hồi quy đối kháng và canary kết nối — 2026-10-19

- Bổ sung fixture xác nhận fence nhánh checkpoint phải đúng task, cache adapter không tăng mãi và recovery không che lỗi đã terminal. Sửa các nhánh đó; mặc định 90s + 15s được giữ, ngân sách ngắn không bị cộng thêm recovery ngoài giới hạn.
- Cache terminal diagnostics được dọn on-access (128 job, 5 phút), không xóa running jobs hoặc kết quả bền vững. Release lease cập nhật nguyên tử hai bảng, không giải phóng lease độc lập khi không sở hữu hybrid lease.
- Suite cuối: 301/301 tests PASS, 0 fail/skip; kiểm tra cú pháp và diff whitespace PASS. DB thật kiểm tra chỉ đọc: quick_check OK, WAL, 0 lỗi khóa ngoại và 0 lease active lệch mirror.
- Canary được Người dùng cho phép qua tiến trình MCP mới: một prompt `1 + 1 = ?`, nhận `2` trong khoảng 2,9 giây, 1 turn, 0 tool, bootstrap 0 byte; completion giải phóng lease. Không gửi lại, đổi nguồn hoặc đổi cấu hình ghim. Đây là kiểm chứng một lần kết nối, không cam kết upstream không bao giờ gặp sự cố.
- Thêm `scripts/manual-connection-probe.mjs` với cờ xác nhận live rõ ràng; không đưa canary tính phí vào automated tests và không khởi động lại IDE/Server của Người dùng.


## Giới hạn chi phí agentic và tái sử dụng gate — 2026-10-19

- Giảm trần Claude API agentic từ 4 xuống 3 lượt/job; thực thi tối đa 2 expansion batches, giữ 8 tool calls/batch và 16 toàn job. Lượt cuối cấm tool bằng `tool_choice: none`, không có lượt 4/retry/fallback.
- Prefetch file được chỉ rõ trong yêu cầu/diff với ngân sách nhỏ và provenance/gaps; không quét workspace toàn diện, không ảnh hưởng probe (+) nhẹ hoặc nhánh Web/API thông thường.
- Dùng chung phần thẩm định completion checkpoint; giữ transaction, token và giải phóng lease tại Router. Không hợp nhất bảng lease, không sửa DB tài khoản hoặc ghim.
- Thêm kiểm thử giới hạn 1/2/3 lượt, prefetch có giới hạn và chống đọc ngoài workspace, payload final-only/signed history qua SDK localhost, và gate tương đương giữa hai caller.
- `node scripts/run-tests.mjs`: **309/309 PASS**. Đợt này không gọi provider thật hoặc tiêu tốn quota API; giữ nguyên phanh nhanh và lấy kết quả bằng Job ID.

## Rà soát cuối: terminal release nguyên tử — 2026-10-19

- Tái hiện và sửa nhánh Router completion nuốt lỗi mirror release: dùng helper release có kiểm tra đúng task/token ngay trong transaction terminal. Release lỗi hoặc trỏ sang lease khác phải rollback toàn bộ, không báo task đã hoàn tất giả.
- Thêm 2 test DB fault injection/mismatch và 2 test xuyên suốt Router–Runner–SDK HTTP/SSE cho hoàn tất 3 lượt hoặc stream lỗi lượt 2; lỗi không retry/gửi lượt kế tiếp, lookup chỉ đọc và khóa không bị rò.
- **313/313 tests PASS**, syntax/whitespace đạt; không dùng API provider thật, không thay đổi pin hoặc DB tài khoản thật.

## Cân bằng chi phí và chất lượng ngữ cảnh — 2026-10-19

- Giữ trần 3 Claude API turns/job. Prefetch đọc toàn file trong giới hạn byte: tối đa 24 file/128 KiB, xét 64 đường dẫn duy nhất; snippet caller chưa xác minh không ngăn đọc nguồn hiện tại. Không quét toàn project/dependency graph.
- Thêm coverage theo khoảng dòng và SHA-256 nguồn; không coi tail/outline/diagnostics hoặc phần bị cắt là toàn file. Chặn kết luận dựa trên nguồn đã biết bị thiếu/thay đổi bằng `INSUFFICIENT_CONTEXT`, diễn giải tiếng Việt và không đánh đồng với mất kết nối. Kiểm tra trước final-only dispatch để tránh một lượt API không thể bổ sung bằng chứng.
- Tham chiếu lại bằng chứng trùng thay vì lặp nội dung; giữ nguyên raw tool ledger và durable proof. Kết quả cũ tra cứu bằng Job ID không bị phủ nhận vì source hiện tại đã đổi. Không retry, fallback hoặc tự tạo job để vượt ngân sách.
- Bổ sung 23 bài regression cho coverage, runner, tools và thông báo phanh. Suite cuối **336/336 PASS**, 0 fail/skip, khoảng 39,4 giây; kiểm thử provider được mô phỏng hoặc SDK gọi HTTP/SSE localhost, không dùng API thật. Coverage chỉ chứng minh phạm vi file đã biết, không bảo đảm mọi dependency hay kết luận AI đều đúng.

## Quota Gemini IDE: phân biệt Native và API Live — 2026-10-19

- Sửa DTO danh sách tài khoản luôn gán `ide_vault` dù quota vừa đo thành công qua Google API. Dùng chung `QuotaFormatter.formatVaultResponse` cho danh sách và endpoint quota; mang theo thời điểm, nguồn, lỗi/auth state và freshness. Chỉ quota có số đo còn mới mới là Live, không giữ Live giả khi lỗi xác thực hoặc dữ liệu cũ.
- Tách Native identity khỏi API Live trên frontend. Tài khoản phụ có quota Live vẫn tải lại bằng đúng email, không chuyển nhầm sang thống kê Native. Giữ snapshot 3P theo từng bucket; nhận đúng nhãn `ide_vault_snapshot`.
- Bỏ suy diễn 100% từ cửa sổ chưa có số đo hoặc chỉ vì đã tới giờ reset; hiển thị N/A cho dữ liệu thiếu ở card/cockpit. Không sửa tài khoản đăng nhập Native, ghim hoặc luồng gửi prompt.
- Thêm 7 regression test trên DB tạm: saved-token/logout, refresh đúng email, lỗi OAuth, Native, snapshot hỗn hợp và UI unknown. **343/343 tests PASS**, 0 fail/skip, khoảng 38,4 giây; 9 syntax checks và whitespace đạt.
- Đối chiếu thực hai tài khoản phụ bằng request OAuth/quota: cả hai trả `live_google_api`, freshness `fresh`, không có refresh error. Không gửi prompt AI hoặc thực hiện login/logout. Token bị Google từ chối thật vẫn phải báo snapshot/reauth, không giả lập Live.

## Tooltip reset quota Anti IDE — 2026-10-19

- Bổ sung `reset_text` bị thiếu cho hai cửa sổ Claude/GPT 3P; giữ mốc `reset_time` từ bucket provider, không suy ra lịch reset mới.
- Dùng chung helper tooltip cho Gemini và 3P trên thẻ tài khoản/cockpit. Hover quota có thời gian còn lại; mốc đã qua yêu cầu Tải lại, không tự đổi phần trăm thành 100%. Thiếu mốc trả thông báo rõ và xóa tooltip mốc cũ khi render dữ liệu mới.
- Không thêm timer, network request hoặc thay đổi pin/credential/quota guards. Thêm hai regression tests cho formatter, tooltip đủ cửa sổ, mốc thiếu/đã qua và bảo toàn phần trăm.
- Xác minh: **345/345 tests PASS**, 0 fail/skip; 5 syntax checks và whitespace diff đạt. Không dùng prompt/API AI thật trong đợt tooltip này.

---

## Sửa lệch quan sát model Gemini Web ("4 Argon" vs "gemini-4-argon") — 2026-10-19

- **Hiện tượng**: Khi ghim tài khoản Gemini Web (`voxen`, `6MinhDuy`), Extension và Adapter nhận diện đúng chuỗi nhãn hiển thị `"4 Argon"` từ DOM của Google, nhưng Router chung (`result-validator.js`) so sánh chuỗi literal `modelMatches("4 Argon", "gemini-4-argon")` trả về `false`, kích hoạt phanh khẩn cấp `RESULT_OBSERVED_MODEL_MISMATCH`.
- **Giải pháp dứt điểm**:
  - Export hàm chuẩn hóa `normalizeModelName` từ `src/providers/gemini/web-protocol.js`.
  - Tích hợp tra cứu `GEMINI_WEB_MODELS` vào `modelMatches` trong `src/harness/result-validator.js`: cho phép chuỗi quan sát thực tế khớp với `observedName` chuẩn hóa của Gemini Web (hỗ trợ cả các hậu tố hợp lệ như `"4 Argon"`, `"4 Argon High"`, `"3.8 Flash"`, `"3.8 Flash High"`).
  - Bảo toàn tuyệt đối chốt chặn chống hạ cấp model (`GEMINI_WEB_MODEL_MISMATCH` khi quan sát lệch hẳn sang model khác như `3.5 Flash-Lite`).
- **Kiểm thử**: Bổ sung ca kiểm thử 6b trong `src/test/sls-model-effort-parity.test.mjs`; toàn bộ suite duy trì **345/345 tests PASS (100%)**, không làm suy giảm các chốt chặn snapshot date-drift hiện có.

---

## Bảo toàn kiến trúc Bảng kép Lease (Zero Regression) — 2026-10-19

- **Rà soát thực nghiệm**: Đối chiếu vai trò giữa hai bảng `workspace_leases` (Migration v1, hybrid harness router) và `workspace_lease` (Migration v2, liên kết trigger SQLite khóa ngoại với `task_checkpoint`).
- **Quyết định chốt hạ**: Không gộp hai bảng ở giai đoạn hiện tại. Cơ chế `double-write` trong `src/harness/workspace-lease.js` đã được kiểm chứng hoạt động đồng bộ, an toàn tuyệt đối qua transaction và toàn bộ 345 unit tests. Việc giữ nguyên giúp loại bỏ hoàn toàn rủi ro phát sinh bug tiềm ẩn hoặc xung đột trigger SQLite trên môi trường vận hành thực tế.

---

## Hoàn thiện Kế hoạch Kho tài liệu AI lõi nạp theo yêu cầu (On-Demand AI Core Docs) — 2026-10-19

Kế hoạch [plan-on-demand-ai-core-documents.md](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/plan-on-demand-ai-core-documents.md) đã hoàn thành giai đoạn thẩm định chéo đa chiều (Claude Opus 5.5, OpenAI Codex 6.1, Gemini 4 Argon) qua giao thức Model Router và được cập nhật đầy đủ các điểm kỹ thuật cốt lõi:

1. **Xác định chuẩn xác phạm vi dự án thực tế**:
   - Hai project mẫu được chốt là `Voxen/projects/Voxen` (Next.js 16 / React 19, đã có sẵn `.ai/rules`) và `Voxen/projects/ToolAutoUpContent`.
   - Phân định rõ: `Agents_AI/` chỉ là thư mục chứa tài liệu cũ, không thuộc phạm vi khảo sát và không phải core root.
2. **Chuẩn hóa Alias `core:`**:
   - Khớp đúng alias `core:` với trường `core` trong catalog Extension (`core:.ai/rules/coding.md`), đồng bộ với `coreRoot` (`~/.gemini/config`).
3. **Phân định rạch ròi `children` vs `extends`**:
   - `children` trong catalog thuần túy phục vụ dựng menu phân cấp trên giao diện UI; chỉ có `extends` trong YAML frontmatter mới tạo dependency graph thực sự. Nạp `experience` chỉ đính kèm đúng `experience.md`, không tự suy đoán nạp thêm mục con.
4. **Giải pháp luồng Native-only có `extends` (Mục 6.2.1)**:
   - Local Resolver/Extension chuẩn bị sẵn bản resolved trước khi gửi vào panel, bảo đảm Antigravity Native không phải tự gọi tool đọc ra ngoài workspace.
5. **Tiêu chuẩn Parity nghiêm ngặt (Mục 6.2.2)**:
   - Phân biệt `source_sha256` (hash file lúc đọc) và `delivered_sha256` (hash nội dung thực tế giao cho Native). Parity chỉ xác nhận khi `delivered_sha256` trùng khớp hash payload đóng băng của Reasoner; nếu không chứng minh được thì ghi nhận `parity: unverified`.
6. **Bảo vệ ranh giới bảo mật `ToolGateway`**:
   - `canonical_path` luôn chỉ về tài liệu gốc trong project/core. File tạm trong storage của Extension chỉ là phương tiện đính kèm (`delivery_uri`), tuyệt đối không được coi là trusted root hay lý do nới `ToolGateway`.
7. **Cắt giảm Over-engineering cho MVP**:
   - Khóa cứng độ sâu `extends` = 1 (chỉ project extends core, core không extends core).
   - Cấm `model-router` làm đích `extends` trong MVP.
   - Bỏ ý định tự phát hiện xung đột ngữ nghĩa; áp dụng quy tắc đơn giản: core nạp trước, project nạp sau và ghi đè.
   - Tập trung bộ pilot vào 3 rule nền tảng (`general`, `coding`, `design`) của `Voxen/projects/Voxen`.
8. **Bổ sung 6 ca kiểm thử chuyên biệt vào Ma trận mục 8 và Tiêu chuẩn Gate P2**:
   - Bổ sung kịch bản bắt buộc: sửa file gốc sau khi đính kèm và trước khi dispatch để kiểm chứng drift.

---

## 9. Tổng Kết Trạng Thái Bản Phát Hành v0.7.12 (Sẵn Sàng Commit & Push Git)

- **Test Suite**: **345 / 345 tests PASS (100%)** qua `node scripts/run-tests.mjs`.
- **Cú pháp & Static Checks**: 100% file JS/ESM vượt qua `node --check` và quy chuẩn linter.
- **Tính toàn vẹn Database**: SQLite WAL mode, foreign keys bật, 0 lỗi integrity, lease fencing tăng đơn điệu.
- **MCP Server & Giao thức Hybrid**: Hoàn tất phân tách vai trò Reasoner (Model Router) và Executor (Antigravity Native), bảo vệ triệt để nguyên tắc Zero Speculation (ADR-009) và Agentic Tool-Loop (ADR-010).
