# AgentsFullAI Architecture Decisions Log (ADR)

Tập hợp các quyết định kỹ thuật bất biến (Immutable Architectural Decisions) đã được xác lập và kiểm chứng trong hệ thống.

---

### ADR-001: Strict Quota Hard-Lock & Universal Router (`@model-router`)
- **Trạng thái**: `IMMUTABLE`
- **Quyết định**: Khi người dùng gọi Universal Router `@model-router`, Antigravity IDE vận hành Hybrid và ủy quyền phần suy luận qua MCP tool `delegate_ai` tới đúng tài khoản, model và mức suy luận đang ghim trên Web Local Dashboard. Antigravity IDE giữ vai trò control plane, đóng gói ngữ cảnh, kiểm tra và áp code vào file.
- **Mục đích**: Tiết kiệm tối đa Quota IDE Native, tận dụng gói Web Pro/Plus của người dùng và triệt tiêu hoàn toàn Model Mismatch.

---

### ADR-002: Zero Silent Fallback & Emergency Halt
- **Trạng thái**: `IMMUTABLE`
- **Quyết định**: Khi xảy ra sự cố (hết hạn Cookie, lỗi 401/403/429, Cloudflare challenge, hoặc server 8787 offline), hệ thống **PHẢI PHANH KHẨN CẤP NGAY LẬP TỨC**. Tuyệt đối cấm âm thầm chuyển nguồn mô hình từ Web sang IDE hoặc ngược lại.
- **Mục đích**: Bảo vệ tính minh bạch, giữ nguyên vẹn các file đã hoàn thành tốt trước đó, tránh sinh code rác hoặc phá hỏng logic.

---

### ADR-003: Peak Codebase Hard-Lock (Zero Repair Loop)
- **Trạng thái**: `SUPERSEDED` bởi ADR-010
- **Lý do thay thế**: Khẳng định "code hoàn thiện 10/10, lỗi 100% do mạng" mâu thuẫn với ADR-009 (các lỗi UTF-8, socket Keep-Alive, rò session chéo nằm trong code). Chuyển sang quy chuẩn No Autonomous Repair Loop & Evidence-Driven của ADR-010.

---

### ADR-004: Promise Mutex Quota Synchronization
- **Trạng thái**: `IMMUTABLE` (Ngày áp dụng: 01/10/2026)
- **Quyết định**: Thay thế cờ boolean và timeout 15s bằng `Promise Mutex` (`quotaSyncPromise`) trong `gpt-quota.js`. Mọi thao tác đồng bộ diễn ra đồng thời sẽ chia sẻ chung một Promise và nhận kết quả tức thì khi hoàn tất.
- **Mục đích**: Triệt tiêu hoàn toàn race condition, loại bỏ deadlock và tình trạng kẹt lock `already_running`.

---

### ADR-005: Semantic DOM Scraper với Row Scoring
- **Trạng thái**: `IMMUTABLE` (Ngày áp dụng: 01/10/2026)
- **Quyết định**: Quét DOM trực tiếp trên các tab ChatGPT đang mở thông qua `<progress[value]>` và các selector ngữ nghĩa. Áp dụng hàm `scoreRow(el)` trừ 10 điểm các container cha chứa cả 2 hạn mức để scraper luôn ưu tiên thẻ con riêng biệt.

---

### ADR-006: Gemini Strict User Prefix Hard-Lock
- **Trạng thái**: `IMMUTABLE` (Ngày áp dụng: 28/09/2026)
- **Quyết định**: Mỗi tài khoản Google có Session Index riêng (`/u/N`) lưu trong `bridge.db`. Cấm hardcode `/u/1` hay bất kỳ giá trị mặc định nào. Chỉ Popup Extension đọc từ URL tab thực tế mới được phép ghi nhận prefix.

---

### ADR-007: User-Exclusive Global Single Sticky
- **Trạng thái**: `IMMUTABLE` (Ngày áp dụng: 11/10/2026)
- **Quyết định**: Toàn hệ thống chỉ có một `global_sticky`. Chỉ Người dùng được đổi tài khoản bằng nút Ghim/Sử Dụng trên Web Local; AI, MCP, provider client và worker không được hủy ghim, tự xoay tua hay failover sang account khác.
- **Khóa khi thực thi**: Khi direct execution lease hoặc bridge job còn `queued/running`, mọi yêu cầu đổi ghim phải bị từ chối. Nếu quota/lỗi kết nối xảy ra, hệ thống phanh ngay và chờ Người dùng đổi ghim sau khi tác vụ đã kết thúc an toàn.

---

### ADR-008: Hybrid Harness Router & Capability-Driven Architecture
- **Trạng thái**: `IMMUTABLE` (Ngày áp dụng: 11/10/2026)
- **Tài liệu chi tiết**: [.ai/adr/001-hybrid-harness-router.md](file:///d:/Quan_ly_server_android/AgentsFullAI/.ai/adr/001-hybrid-harness-router.md)
- **Quyết định**:
  1. Phân chia rõ vai trò: Antigravity IDE Native (Gemini) làm Control Plane & Workspace Executor; Harness đang ghim (Codex/GPT, Claude, Gemini) làm Planner, Reasoner & Reviewer.
  2. Taxonomy 4 tầng nghiêm ngặt: `provider` (openai/claude/gemini), `execution_mode` (web/api/ide), `adapter_id` (codex_app_server/openai_web/...), `auth_type` (api_key/oauth_refresh/web_cookie). Không tự suy đoán execution mode từ loại credential.
  3. Bất biến Single Sticky & Lease: Giữ nguyên duy nhất 1 `global_sticky` do Người dùng ghim. Khóa workspace bằng `workspace_leases` với fencing token chống xung đột ghi sửa đồng thời.
  4. Single-Send & No Silent Fallback: Mỗi logical request có một `request_id` bất biến, gửi duy nhất 1 lần. Khi timeout hoặc lỗi thì dừng và báo cáo, cấm tự retry prompt hoặc đổi account.

---

### ADR-009: Gemini Dual-Cursor Quarantine & Atomic CAS Thread Isolation
- **Trạng thái**: `IMMUTABLE` (Ngày áp dụng: 14/10/2026 - Phiên bản: v0.7.9)
- **Tài liệu chi tiết**: [CHANGELOG_v0.7.9.md](file:///d:/Quan_ly_server_android/AgentsFullAI/changelog/CHANGELOG_v0.7.9.md)
- **Quyết định**:
  1. **Chuẩn hóa 16-hex & Cặp con trỏ nguyên tử**: Định danh `conversation_id`, `response_id`, `choice_id` bắt buộc tuân thủ chuẩn 16-hex Google (`c_[a-f0-9]{16}`, `rc_[a-f0-9]{16}`, `f_[a-f0-9]{16}`). Tự động cắt bỏ hoàn toàn hậu tố DOM Angular (`-xx`). Con trỏ `rc_` và `f_` luôn gửi và lưu theo cặp nguyên tử (`sanitizeGeminiCursorPair`); nếu 1 trong 2 vế bị thiếu hoặc hỏng thì coi như rỗng cả hai để tránh bị Google API từ chối.
  2. **Cách ly con trỏ CAS (Compare-and-Swap Quarantine)**: Khi gặp lỗi `BardErrorInfo`, hệ thống sử dụng truy vấn CAS nguyên tử chỉ xóa bỏ con trỏ tin nhắn bị từ chối (`last_response_id = NULL`, `last_choice_id = NULL`) và **bảo tồn nguyên vẹn `conversation_id`** cùng cấu hình `user_prefix`, không bao giờ xóa sổ session web. Thread tự động phục hồi ở lượt gửi tiếp theo.
  3. **Khóa chống rẽ nhánh hội thoại (`GEMINI_THREAD_DIVERGED`) & lối thoát `HALTED_NEEDS_USER`**:
     - Khi session đã ghim mà Gemini Web trả về `conversation_id` khác, hệ thống phanh ngay, không ghi đè SQLite.
     - Job chuyển phase `HALTED_NEEDS_USER`, kèm bằng chứng telemetry: `expected_conversation_id`, `observed_conversation_id`, `request_id`, thời điểm.
     - Caller bắt buộc gọi `complete_hybrid_task` với trạng thái HALTED để giải phóng lease; không gửi lại prompt.
     - **Chỉ Người dùng** được quyết định hướng xử lý trên Web Local (Giữ thread cũ thử lại thủ công, hoặc Đổi/Ghim lại phiên mới). AI/MCP không được tự ý rẽ nhánh hay ghi đè.
  4. **Toàn vẹn luồng dữ liệu & Cô lập phiên chéo**: Sử dụng `Buffer.concat(chunks).toString('utf8')` trong `httpRequest` bảo toàn tuyệt đối tiếng Việt đa byte; giải phóng socket Keep-Alive bằng `res.resume()`; cô lập phiên luồng trực tiếp không qua MCP tại `/api/bridge/execute` theo scope dành riêng `provider:account_id:__direct__:active` (xem Session Scope chuẩn tại architecture.ai.md §2.4) triệt tiêu nguy cơ rò rỉ session giữa các tài khoản và workspace.

---

### ADR-010: No Autonomous Repair Loop & Evidence-Driven Fix
- **Trạng thái**: `IMMUTABLE` (Thay thế ADR-003)
- **Quyết định**:
  1. **Phanh trước, không tự sửa**: Khi gặp lỗi kết nối Web (Cookie hết hạn, 401/403/429, Cloudflare challenge, server 8787 offline, timeout), AI phanh theo ADR-002 và báo cáo mã lỗi kèm bằng chứng kỹ thuật. Cấm tự quét mã nguồn, cấm tự sửa code, cấm retry prompt trong cùng một lượt.
  2. **Mặc định nghi ngờ môi trường**: Lỗi kết nối được xem là sự cố môi trường (mạng/cookie/Cloudflare/phiên web) cho đến khi có bằng chứng ngược lại.
  3. **Điều kiện được phép sửa code** (phải đủ cả ba):
     - Có bằng chứng xác định lỗi nằm trong code: stack trace rõ ràng, log request/response đã che giấu bí mật (redacted), hoặc test tái hiện lỗi thất bại.
     - Người dùng phê duyệt phương án sửa ở lượt làm việc tiếp theo.
     - Bản sửa đi kèm test hồi quy và được ghi nhận minh bạch trong CHANGELOG/ADR (tiền lệ: ADR-009).
  4. **Giới hạn vòng lặp**: Tối đa 1 vòng chẩn đoán + đề xuất cho mỗi sự cố. Không có vòng sửa–thử–sửa tự động; hết vòng chuyển `HALTED_NEEDS_USER`.
- **Mục đích**: Chặn đứng vòng lặp sửa code rác gây phá vỡ kiến trúc khi lỗi đến từ môi trường, đồng thời bảo đảm các lỗi code thực tế được xử lý bài bản, có bằng chứng và được kiểm thử nghiêm ngặt.

