# Architecture Decision Record (ADR-008)
# Hybrid Harness Router Architecture, Capability-Driven Adapters & Non-Conflicting Migration Strategy

- **Trạng thái**: ACCEPTED & IMMUTABLE BASELINE
- **Ngày lập**: 11/10/2026
- **Phạm vi**: AgentsFullAI, Global Core (`~/.gemini/config/rules/AGENTS.md`), Antigravity IDE MCP Server
- **Kế thừa từ**: `plans/plan-hybrid-harness-router-migration.md`

---

## 1. Ngữ cảnh & Động lực (Context & Motivation)

Dự án **AgentsFullAI** hiện đang vận hành nền tảng điều phối đa AI trên Fastify Local Server (Port 8787) và Antigravity IDE qua giao thức MCP (`@modelcontextprotocol/sdk`). Trước đợt chuyển đổi này, hệ thống chủ yếu hỗ trợ hai transport:
1. `web`: In-Tab Bridge qua Chrome Extension Manifest V3 kết nối các giao diện web (`chatgpt.com`, `claude.ai`, `gemini.google.com`).
2. `api`: Gọi HTTP API trực tiếp bằng API Key (`openai`, `claude`).

Để nâng tầm hệ thống lên chuẩn **Hybrid Harness Router**, mục tiêu đặt ra là:
- **Antigravity IDE Native (Gemini)** giữ vai trò **Control Plane & Executor**: Thực hiện các thao tác nặng trực tiếp trên workspace (quét cấu trúc thư mục, đọc/sửa file, chạy lệnh terminal, build/test, thu thập evidence).
- **Harness đang được Người dùng ghim (Codex/GPT, Claude hoặc Gemini)** đảm nhiệm **Reasoning, Planning & Review**: Tiếp nhận context pack có cấu trúc, suy luận chuyên sâu, lập kế hoạch hành động và review đối soát kết quả.

---

## 2. Bất biến Hệ thống Không Thể Đổi (System Invariants)

1. **Global Single Sticky**: Toàn hệ thống chỉ duy trì DUY NHẤT một tài khoản mang trạng thái "Đang Dùng" tại một thời điểm trên toàn bộ các provider.
2. **User-Exclusive Account Control**: Chỉ Người dùng được đổi/ghim tài khoản trên Web Local Dashboard (`http://localhost:8787`). Tuyệt đối cấm AI, MCP, worker hay backend tự động round-robin, auto-rotate, account fallback hay silent fallback.
3. **Control Plane Isolate**: Antigravity Native luôn là control plane và executor workspace mặc định. Child Harness không được tự ý sửa workspace khi chưa có chỉ định hoặc khi task đang giao cho Gemini executor.
4. **Mutual Exclusion (Execution Lease)**: Gemini và Harness ngoài không được đồng thời ghi sửa workspace; bắt buộc có `workspace_lease` gắn fencing token.
5. **Single-Send & At-Most-Once per Phase**: Mỗi logical request của một phase có một `request_id` bất biến và chỉ được gửi đúng một lần. Timeout chỉ tạo trạng thái `pending/unknown`, không tự retry prompt.
6. **No Fake / Speculative Quota**: Quota không có snapshot live chính thức phải mang trạng thái `unknown`; tuyệt đối không tự đặt cap ảo (200/40, 1400/300) để phanh nhầm. Rate-limit chỉ phân loại từ HTTP 429 hoặc error codes chuẩn.
7. **Recursion Guard**: Chặn đứng tuyệt đối việc child Harness gọi ngược `delegate_ai` / `model-router` (Hop Count = 1).
8. **Concurrency Limit v1**: Tối đa 1 Hybrid task active toàn hệ thống tại một thời điểm.

---

## 3. Taxonomy Bốn Tầng Phân Tách Tuyệt Đối (Strict 4-Tier Taxonomy)

Tuyệt đối không suy diễn `execution_mode` chỉ từ hình dạng credential (ví dụ: CLI token không đồng nghĩa với Web transport). 4 khái niệm sau được phân tách độc lập:

| Khái niệm | Định nghĩa | Giá trị chuẩn | Nguồn sự thật (SSOT) |
|:---|:---|:---|:---|
| `provider` | Nhà cung cấp AI đang được ghim | `openai`, `claude`, `gemini` | Bảng `system_state` khóa `global_sticky` |
| `execution_mode` | Chế độ thực thi do Người dùng chọn | `web`, `api`, `ide` | Cấu hình lưu trên Web Local / SQLite |
| `adapter_id` | Định danh module adapter thực thi | `codex_app_server`, `openai_web`, `openai_api`, `claude_cli`, `claude_api`, `gemini_native`, `gemini_web` | Harness Registry quản lý nội bộ |
| `auth_type` | Loại thông tin xác thực | `api_key`, `oauth_refresh`, `web_cookie` | Cột `auth_type` trong bảng `accounts` |

**Quy tắc ánh xạ Adapter**:
- `(openai, ide)` ➔ `codex_app_server`
- `(openai, web)` ➔ `openai_web`
- `(openai, api)` ➔ `openai_api`
- `(claude, ide)` ➔ `claude_cli` (nếu capability hỗ trợ; nếu không: báo `ADAPTER_UNAVAILABLE`, cấm fallback sang web/api)
- `(claude, api)` ➔ `claude_api`
- `(gemini, ide)` ➔ `gemini_native` (control plane direct execution)
- `(gemini, web)` ➔ `gemini_web`

---

## 4. Kiểm Kê Cơ Sở Dữ Liệu & Chiến Lược Migration Không Trùng Lặp (DB Mapping)

### 4.1. Bảng hiện hữu và quyết định giữ nguyên:
- `system_state (key, value, updated_at)`: Giữ làm SSOT cho `global_sticky`, `global_execution_lock`, và model configs. Bổ sung `sticky_revision` tracking.
- `accounts`: Giữ nguyên thông tin tài khoản, credential vault (`encrypted_key`), trạng thái `status`.
- `bridge_jobs`: Dành riêng cho Web In-Tab Bridge task; giữ nguyên hợp đồng ACK `task_id` + `jobId` v0.7.6.
- `gpt_pins`, `gpt_pin_heads`, `gpt_runs`, `gpt_thread_locks`: Dành riêng cho Web GPT Work pinning. Không dùng cho Codex thread để tránh làm sai lệch ngữ nghĩa.
- `web_sessions`: Dành riêng cho Web chat context.

### 4.2. Schema mục tiêu cho Hybrid Harness (Độc Lập & Không Trùng Lặp):
1. `hybrid_tasks`:
   - `id TEXT PRIMARY KEY` (dạng `task-uuid`)
   - `request_id TEXT NOT NULL UNIQUE` (idempotency key cho phase khởi tạo)
   - `workspace_id TEXT NOT NULL`
   - `ide_conversation_id TEXT NOT NULL`
   - `phase TEXT NOT NULL` (`ADMITTED`, `REASONING_QUEUED`, `REASONING_RUNNING`, `PLAN_READY`, `EXECUTING`, `REVIEW_READY`, `REVIEW_RUNNING`, `COMPLETED`, `FAILED`, `HALTED`)
   - `status TEXT NOT NULL` (`active`, `completed`, `failed`, `halted`)
   - `pinned_snapshot_json TEXT NOT NULL` (snapshot bất biến: account_id, provider, execution_mode, adapter_id, model, reasoning, sticky_revision)
   - `criteria_json TEXT` (danh sách success criteria & stop conditions)
   - `result_json TEXT`
   - `error_json TEXT`
   - `created_at INTEGER NOT NULL`
   - `updated_at INTEGER NOT NULL`

2. `delegation_runs`:
   - `id TEXT PRIMARY KEY` (dạng `run-uuid`)
   - `task_id TEXT NOT NULL REFERENCES hybrid_tasks(id)`
   - `request_id TEXT NOT NULL UNIQUE` (idempotency key của phase hiện tại)
   - `parent_request_id TEXT` (trỏ về phase cha nếu là review)
   - `phase TEXT NOT NULL` (`reasoning`, `review`, `plan`)
   - `commit_state TEXT NOT NULL` (`NOT_SENT`, `DISPATCHED`, `RESULT_RECORDED`, `ACKED`)
   - `adapter_id TEXT NOT NULL`
   - `adapter_job_id TEXT`
   - `payload_hash TEXT NOT NULL`
   - `result_json TEXT`
   - `error_json TEXT`
   - `created_at INTEGER NOT NULL`
   - `updated_at INTEGER NOT NULL`

3. `harness_sessions`:
   - `id TEXT PRIMARY KEY`
   - `scope_key TEXT NOT NULL UNIQUE` (`provider:account_id:workspace_id:ide_conversation_id`)
   - `provider TEXT NOT NULL`
   - `account_id TEXT NOT NULL`
   - `adapter_id TEXT NOT NULL`
   - `session_ref TEXT NOT NULL` (e.g. Codex threadId)
   - `sticky_revision INTEGER NOT NULL`
   - `created_at INTEGER NOT NULL`
   - `updated_at INTEGER NOT NULL`

4. `workspace_leases`:
   - `workspace_id TEXT PRIMARY KEY`
   - `task_id TEXT NOT NULL REFERENCES hybrid_tasks(id)`
   - `fencing_token INTEGER NOT NULL`
   - `holder TEXT NOT NULL` (`gemini_executor` | `harness_planner`)
   - `expires_at INTEGER NOT NULL`
   - `created_at INTEGER NOT NULL`

---

## 5. Kiến Trúc Adapter & Hợp Đồng Giao Tiếp (Harness Interface)

Tất cả các Harness Adapter bắt buộc phải implement interface chuẩn:

```javascript
export class HarnessAdapter {
  /** @returns {Promise<{ ok: boolean, code?: string, message?: string }>} */
  async preflight(snapshot) { throw new Error('Not implemented'); }

  /** @returns {Promise<CapabilityManifest>} */
  async capabilities(snapshot) { throw new Error('Not implemented'); }

  /** @returns {Promise<{ sessionRef: string }>} */
  async startSession(input) { throw new Error('Not implemented'); }

  /** @returns {Promise<{ sessionRef: string }>} */
  async resumeSession(input) { throw new Error('Not implemented'); }

  /** @returns {Promise<{ jobId: string, status: string }>} */
  async submitReasoning(input) { throw new Error('Not implemented'); }

  /** @returns {AsyncIterable<HarnessEvent>} */
  async *streamEvents(jobRef) { throw new Error('Not implemented'); }

  /** @returns {Promise<ReasoningJobState>} */
  async inspectJob(jobRef) { throw new Error('Not implemented'); }

  /** @returns {Promise<{ approved: boolean }>} */
  async requestApproval(input) { throw new Error('Not implemented'); }

  /** @returns {Promise<{ cancelled: boolean }>} */
  async cancel(jobRef) { throw new Error('Not implemented'); }

  /** @returns {Promise<UsageState>} */
  async getUsageState(snapshot) { throw new Error('Not implemented'); }
}
```

---

## 6. Giao Thức Codex App Server (Protocol Specification)

Codex App Server giao tiếp qua JSON-RPC (stdio transport):
1. **Initialize Phase**:
   - Gửi `initialize` request với capabilities, profile allowlist (read-only workspace).
   - Chờ response thành công.
   - Gửi notification `initialized`.
2. **Session / Thread Phase**:
   - Bắt đầu: `thread/start` nhận `result.thread.id`.
   - Khôi phục: `thread/resume` với `thread.id` đã lưu trong `harness_sessions`.
3. **Turn Phase**:
   - Gửi `turn/start` kèm prompt và context pack.
   - Lắng nghe stream events: `item/created`, `item/updated`, v.v.
   - Kết thúc: Chờ event `turn/completed`.
   - **Quy tắc thành công**: Turn CHỈ được coi là thành công khi `turn.status === 'completed'`. Mọi trạng thái `failed` hay `interrupted` đều là terminal failure.
4. **Token Refresh**: Khi OAuth token hết hạn, restart child process App Server với access token mới và `thread/resume` đúng ID.

---

## 7. Lộ Trình Triển Khai Kiểm Thử (Verification Roadmap)

- **Stage A (Contract-Only)**: Schemas, Interface, Mock Adapter, Registry, Recursion Guard. 100% Deterministic Unit Tests. Không gọi network thật.
- **Stage B (Codex Reasoning)**: `ide` execution mode, App Server lifecycle, session recovery, stream event consumer.
- **Stage C (Gemini Executor Handoff)**: Context pack builder, file verification, command executor, lease fencing token, evidence collection.
- **Stage D (Claude & Gemini Harness)**: Verification and implementation for remaining adapters.
- **Stage E (Hardening)**: Crash recovery, timeout isolation, regression test suite (đảm bảo 100% test cũ vẫn PASS).
