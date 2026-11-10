# Hybrid Harness Router — Contract & Schema Reference

Tài liệu đặc tả hợp đồng dữ liệu, lược đồ JSON Schemas, cấu trúc Database SQLite và cơ chế chuyển đổi trạng thái phục vụ luồng **Hybrid Harness Router (v0.7.7 / ADR-008)**.

---

## 1. Hợp Đồng Yêu Cầu Đã Thẩm Định (Internal Admitted Envelope)

Được tạo nguyên tử bởi `HarnessRouter.admit()` sau khi vượt qua Preflight Gatekeeper:

```json
{
  "task_id": "task-1728640000000-a1b2c3",
  "request_id": "req-1728640000000-d4e5f6",
  "parent_request_id": null,
  "workspace_id": "AgentsFullAI",
  "ide_conversation_id": "conv-uuid",
  "phase": "reasoning",
  "mode": "reasoning",
  "prompt": "Nội dung yêu cầu từ lập trình viên...",
  "pinned_snapshot": {
    "account_id": "acc-openai-1",
    "provider": "openai",
    "execution_mode": "ide",
    "adapter_id": "codex_app_server",
    "model": "gpt-6.1-sol",
    "sticky_revision": 1
  },
  "tool_policy": {
    "workspace_write": false,
    "account_mutation": false,
    "delegate_recursion": false
  },
  "context_pack": {
    "manifest": ["src/server.js", "package.json"],
    "files": [
      {
        "path": "package.json",
        "content": "{ ... }",
        "size": 1024
      }
    ],
    "diff": [],
    "evidence": [],
    "constraints": ["Zero silent fallback", "Single sticky"],
    "hash": "a1b2c3d4e5f67890",
    "totalBytes": 1024
  },
  "success_criteria": ["All tests pass"],
  "stop_conditions": ["Max review rounds reached"],
  "fencing_token": 1
}
```

---

## 2. Hợp Đồng Kết Quả Suy Luận (Reasoning Result Contract)

Được trả về bởi phương thức `HarnessAdapter.submitReasoning()`:

```json
{
  "task_id": "task-1728640000000-a1b2c3",
  "request_id": "req-1728640000000-d4e5f6",
  "phase": "reasoning",
  "status": "completed",
  "commit_state": "ACKED",
  "diagnosis": [
    "Phân tích nguyên nhân và kiến trúc hiện tại..."
  ],
  "plan": [
    "Bước 1: Điều chỉnh logic tại...",
    "Bước 2: Chạy kiểm thử..."
  ],
  "files_to_change": ["src/models/model-engine.js"],
  "commands_to_run": ["npm.cmd test"],
  "invariants": ["Single sticky", "No speculative quota"],
  "review_points": [],
  "success_criteria": ["All tests pass"],
  "stop_conditions": [],
  "model": "gpt-6.1-sol",
  "provider": "openai",
  "account_id": "acc-openai-1",
  "session_ref": "thread-codex-12345",
  "job_id": "job-1728640000000-xyz",
  "capabilities_used": ["supportsPlan", "supportsReasoning"],
  "usage_source": "live",
  "evidence": [
    { "type": "turn_verified", "completedAt": 1728640005000 }
  ],
  "text": "Văn bản phản hồi tổng hợp cho lập trình viên..."
}
```

---

## 3. Bảng Năng Lực (Capability Manifest Schema)

Khai báo năng lực thực tế của từng Adapter (`adapter.capabilities()`):

| Thuộc tính | Kiểu | Mô tả |
|:---|:---|:---|
| `provider` | `string` | `openai`, `claude`, `gemini` |
| `transport` | `string` | `codex_app_server`, `claude_cli`, `gemini_native`, `openai_web` |
| `supportsPlan` | `boolean` | Có khả năng xuất bản vẽ kế hoạch từng bước hay không |
| `supportsReasoning`| `boolean` | Hỗ trợ suy luận sâu (Reasoning / Extended Thinking) |
| `supportsReview` | `boolean` | Hỗ trợ nhận diff và evidence để review đối soát |
| `supportsStream` | `boolean` | Có hỗ trợ stream sự kiện thời gian thực |
| `supportsResume` | `boolean` | Hỗ trợ khôi phục thread đã lưu |
| `supportsApproval`| `boolean` | Cơ chế xin phê duyệt cấp quyền thao tác |
| `toolsExposed` | `string[]` | Danh sách công cụ được expose (chỉ read-only) |
| `readOnlyWorkspace`| `boolean` | Luôn `true` cho Harness Planner |
| `usageType` | `string` | `live`, `provider_response`, `local_observation`, `unknown` |

---

## 4. Máy Trạng Thái & Chuyển Đổi Hợp Lệ (State Machine Specification)

### 4.1. Task Lifecycle (`TASK_PHASES`)
```text
ADMITTED
  └──> REASONING_QUEUED
         └──> REASONING_RUNNING
                └──> PLAN_READY
                       └──> EXECUTING
                              ├──> REVIEW_READY ──> REVIEW_RUNNING ──> EXECUTING
                              └──> COMPLETED
```
- **Terminal States**: `COMPLETED`, `FAILED`, `HALTED`, `CANCELLED_BY_USER`.
- **Trạng thái gián đoạn / timeout**: `PENDING_UNKNOWN` (chỉ cho phép tra cứu chỉ đọc qua `get_delegate_job`, cấm gửi lại prompt).

Sau khi Gemini Native Executor hoàn tất hoặc bị dừng, bắt buộc gọi `complete_hybrid_task` với
`task_id`, `workspace_id`, `fencing_token` và phase terminal (`COMPLETED`, `FAILED` hoặc `HALTED`).
Lệnh này ghi nhận kết quả và giải phóng lease; không được tự sửa trực tiếp SQLite.

### 4.2. 4-Tier Commit State per Run (`COMMIT_STATES`)
```text
NOT_SENT ──> DISPATCHED ──> RESULT_RECORDED ──> ACKED
```
- **Terminal Conflict**: Nếu task đã ở trạng thái terminal và nhận được terminal delivery mâu thuẫn $\rightarrow$ Bắt buộc ném `TerminalConflictError` (HTTP 409 `JOB_TERMINAL_CONFLICT`), không ghi đè kết quả đầu tiên.

---

## 5. Lược Đồ Cơ Sở Dữ Liệu SQLite (`bridge.db`)

| Bảng | Cột chính | Trách nhiệm |
|:---|:---|:---|
| `hybrid_tasks` | `id`, `request_id`, `workspace_id`, `phase`, `status`, `pinned_snapshot_json`, `result_json`, `error_json` | Quản lý vòng đời task Orchestration |
| `delegation_runs`| `id`, `task_id`, `request_id`, `parent_request_id`, `phase`, `commit_state`, `payload_hash` | Quản lý một lượt gọi/phase đơn lẻ |
| `harness_sessions`| `id`, `scope_key`, `provider`, `account_id`, `adapter_id`, `session_ref`, `sticky_revision` | Lưu trữ con trỏ thread (Codex threadId...) |
| `workspace_leases`| `workspace_id`, `task_id`, `fencing_token`, `holder`, `expires_at` | Đảm bảo tính loại trừ lẫn nhau trên workspace |
| `harness_events` | `id`, `task_id`, `run_id`, `event_type`, `event_json`, `created_at` | Nhật ký stream events append-only |
| `schema_migrations`| `version`, `applied_at` | Kiểm soát phiên bản migration cơ sở dữ liệu |

---

## 6. Danh Mục Mã Lỗi Chuẩn Hóa (`HarnessError`)

| Mã lỗi | Nguyên nhân | Hướng xử lý |
|:---|:---|:---|
| `ADAPTER_UNAVAILABLE` | Không có adapter cho bộ `(provider, execution_mode)` | Dừng ngay, cấm silent fallback sang transport khác |
| `RECURSION_DETECTED` | Child Harness cố gọi ngược lại router (`hop_count >= 1`) | Chặn đứng đệ quy vô hạn |
| `JOB_TERMINAL_CONFLICT`| Nhận terminal delivery mâu thuẫn với kết quả terminal đầu | Giữ nguyên kết quả đầu, trả HTTP 409 |
| `WORKSPACE_LEASE_EXPIRED`| Fencing token không khớp hoặc lease bị task khác giữ | Dừng thao tác ghi đĩa, bảo toàn an toàn workspace |
| `PIN_REQUIRED` | Chưa có tài khoản nào được ghim toàn cục | Yêu cầu Người dùng mở Dashboard và bấm Ghim |
| `MODEL_MISMATCH` | Tài khoản ghim không khớp provider được gọi | Dừng khẩn cấp, yêu cầu Người dùng đổi ghim thủ công |
| `ACCOUNT_MUTATION_LOCKED`| Có task hoặc bridge job đang active khi đổi ghim | Từ chối đổi/hủy ghim cho tới khi task terminal an toàn |
