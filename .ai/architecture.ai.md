# AgentsFullAI Architecture Specification

- **Version**: 1.1.0
- **Status**: Production Architecture Baseline (Hardened v0.7.9)
- **Paradigm**: Local-First Control Plane & Multi-Provider AI Orchestration

---

## 1. High-Level Architecture Overview

```
                      [ AI Providers / Web Portals ]
               chatgpt.com  │  gemini.google.com  │  claude.ai
                            │
                            ▼
          [ Chrome Extension Bridge (Manifest V3) ]
          - Native Cookies & Session Discovery
          - Semantic DOM Scraper (Zero-Navigation)
          - Promise Mutex Quota Synchronizer
                            │
                            ▼ HTTP / SSE (Port 8787)
          [ Fastify Local Control Server (:8787) ]
          - Routes: /api/accounts, /api/sync-quota, /api/preflight
          - Account Manager & Global Single Sticky
          - Token Vault & Cloud Code API Client
          - Session Isolation & Atomic CAS Cursor Quarantine
                            │
          ┌─────────────────┴─────────────────┐
          ▼                                   ▼
 [ SQLite Database: bridge.db ]      [ Tri-Layer Modular Dashboard ]
 - accounts, web_sessions            - utils/ (quota-utils, formatters)
 - quota_events, usage_logs          - containers/ (cards, grids, modals)
 - composite indexes $O(\log N)$     - controllers/ (events, actions)
                                              │
                                              ▼
                             [ Antigravity IDE Native MCP Server ]
                             - preflight_check (<5ms gatekeeper)
                             - delegate_to_gpt / gemini / claude
                             - delegate_ai (Hybrid Harness Router)
```

---

## 2. Component Specifications

### 2.1. Fastify Server (`agents-ai-local/src/`)
- **Port**: `8787` (chỉ user khởi động, cấm IDE tự chạy ngầm).
- **Core modules**:
  - `pool/account-manager.js`: Duy trì đúng một `global_sticky`; chỉ Người dùng đổi tài khoản bằng thao tác Ghim/Sử Dụng thủ công trên Web Local.
  - Không tự xoay tua, không fallback tài khoản và không cho AI/MCP hủy hoặc đổi ghim. Khi hết quota hay mất kết nối, tác vụ phải phanh ngay và chờ Người dùng xử lý.
  - `routes/accounts.js`: Nhận quota từ extension, phân loại detected tier, user prefix.
  - `routes/bridge.js`: Điều phối In-Tab bridge theo Session Scope chuẩn (§2.4); luồng trực tiếp không qua MCP bị khóa vào scope `provider:account_id:__direct__:active`, triệt tiêu rò rỉ chéo giữa account, workspace và phiên chat.
  - `guard/preflight.js`: Kiểm tra tiền trạm siêu tốc (<5ms) trong RAM trước khi truyền tải mạng.

### 2.2. Chrome Extension Bridge (`chrome-extension/`)
- **Quản lý Quota**:
  - `gpt-quota.js`: Quét trực tiếp DOM từ các tab đang mở với thuật toán Row Scoring và Promise Mutex chống race condition.
  - `gemini-quota.js`: Khóa cứng theo session index `/u/N` của Google Account.
  - `claude-quota.js`: Đồng bộ token và usage qua session key.

### 2.3. Dashboard (`agents-ai-local/public/dashboard/`)
- Kiến trúc **Flat CSS & Tri-Layer Modular JavaScript**:
  - Không lồng sâu selector SCSS.
  - Tách bạch 3 tầng: `utils/` -> `containers/` -> `controllers/`.
  - Hub `index.css` nhẹ nhàng import các module styles chuyên biệt.

### 2.4. Storage (`bridge.db`)
- SQLite cơ sở dữ liệu với WAL mode (`node:sqlite`).
- **Session Scope chuẩn**: `web_sessions.session_key = provider:account_id:workspace_id:conversation_id`.
  - `workspace_id`: đường dẫn tuyệt đối đã chuẩn hóa của workspace IDE gọi lệnh.
  - `conversation_id`: `ide_conversation_id` của phiên Antigravity IDE gọi lệnh.
- **Default session**:
  - Luồng MCP (`delegate_ai`): không có default. Thiếu `workspace_id` hoặc `ide_conversation_id` → phanh `SESSION_SCOPE_REQUIRED`.
  - Luồng trực tiếp (Dashboard, probe kết nối `1 + 1 = ?`, gọi tay `/api/bridge/execute`): dùng scope dành riêng `provider:account_id:__direct__:active`, cách ly hoàn toàn với scope MCP.
- Cấm dùng chuỗi `default` hoặc suy đoán scope theo phiên mở gần nhất.

### 2.5. Provider Client & Sanitizer Pipeline (`agents-ai-local/src/providers/`)
- **Gemini Web Client & Cursor Sanitizer (`providers/gemini/`)**:
  - `cursor-sanitizer.js`: Chuẩn hóa định danh 16-hex Google, cắt bỏ hậu tố DOM Angular (`-xx`), xử lý con trỏ cặp nguyên tử (`sanitizeGeminiCursorPair`).
  - `web-client.js`: Giao tiếp Batchexecute API, decode stream đa byte tiếng Việt bằng `Buffer.concat(chunks).toString('utf8')`, giải phóng socket Keep-Alive bằng `res.resume()`, Compare-and-Swap (CAS) quarantine bảo tồn `conversation_id`.
  - **Thread Divergence**: Khi Google Gemini trả về `conversation_id` lệch với phiên đã ghim → phanh `GEMINI_THREAD_DIVERGED`, job chuyển sang `HALTED_NEEDS_USER` lưu đầy đủ bằng chứng expected/observed. Lối thoát (Giữ thread cũ / Đổi ghim phiên mới) chỉ do Người dùng quyết định trên Web Local Dashboard (ADR-009 mục 3).
- **OpenAI & Claude Clients**:
  - Giao tiếp trực tiếp qua Web Bridge (In-Tab Scripting Executor) hoặc API Client (Anthropic Messages API, OpenAI Chat Completions), tích hợp Secret Redaction và Bounded Wait.

