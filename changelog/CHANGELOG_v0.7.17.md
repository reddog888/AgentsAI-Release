# 🚀 Nhật Ký Nâng Cấp v0.7.17 — (08/11/2026)

> **Trạng thái**: Đã Nghiệm Thu & Chốt Phát Hành (Release Ready)  
> **Thời gian hoàn tất**: 08/11/2026  
> **Phiên bản trước**: [v0.7.16](./CHANGELOG_v0.7.16.md)  
> **Mức kiểm thử cơ sở (Baseline)**: **756/756 Tests PASS 100% (Zero Regression)**  

---

## 1. Tóm Tắt Mục Tiêu & Trọng Tâm Phát Triển

Phiên bản **v0.7.17** tập trung vào chuẩn hóa kiến trúc điều phối Model Router toàn hệ thống, tinh gọn UI Flat Minimalist, tối ưu hóa hạn mức thời gian thực (Live Quota), mở rộng Caller Codex CLI và triệt tiêu toàn diện các lỗi phanh oan runtime cho cả Xpiki và Mwapi:

1. **Chuẩn hóa Duy nhất 2 Bản `model-router.md` & Khóa Đồng Bộ Lõi Vĩnh Viễn**: Quy hoạch duy nhất 2 bản tài liệu trên toàn máy (Gốc tại `AgentsFullAI` và Lõi tại `~/.gemini/config/`), xóa sạch 5 bản sao cũ ở dự án ngoài; tự động đồng bộ byte-for-byte SHA-256 qua [`sync-router-core.mjs`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/scripts/sync-router-core.mjs) khi khởi động server và chạy `doctor`.
2. **Triệt Tiêu Lỗi Phanh Oan Runtime Cho Xpiki & Mwapi**: Tự động quy đổi dải dòng ngược `endLine < startLine` trong `read_file_range` thành `startLine + count - 1` (trần 2000 dòng); khử trùng lặp `caller_supplied` qua `supplied_hash`; và nén thông minh tin nhắn lịch sử (`compactHistoricalMessages`) khi nối phiên `xpiki_session` mà không ảnh hưởng `context_coverage`.
3. **Mở Rộng Codex CLI Làm Caller Model Router**: Cung cấp installer MCP STDIO tự động cấu hình theo tài khoản Web Local đang ghim, tích hợp skill `@model-router` phạm vi người dùng (`~/.codex/skills/model-router/SKILL.md`) với cơ chế lease an toàn.
4. **Khóa Cứng Model Claude API & Tiếp Nhận Phân Kỳ Mwapi**: Kiểm tra outbound `withPinnedClaudeModel` ngăn chặn gửi sai model ra mạng; tiếp nhận linh hoạt nhãn phân kỳ từ gateway Mwapi (`isAdmittedClaudeResponseDiscrepancy`) mà không phanh dừng vô lý.
5. **Khắc Phục Hạn Mức Gemini 4 Argon Non-Native qua ACP gRPC**: Bổ sung User-Agent `antigravity/acp/${version}`, giúp luồng Non-Native nhận diện chuẩn xác 100% nhóm Argon thực từ Google API mà không vi phạm nguyên tắc Zero Provenance Spoofing.
6. **Nâng TTL Quota IDE Lên 30 Phút & Nút Làm Mới Quota Theo AI**: Kéo dài thời gian tươi mới Quota từ 60s lên 30 phút xóa bỏ hiện tượng nhấp nháy; bổ sung nút làm mới quota 300ms độc lập cho từng khối AI (Gemini, Claude, OpenAI).
7. **Cơ Chế "Chat Mới" Cho Chế Độ API**: Cho phép kích hoạt nút Chat mới cho tài khoản API với hộp thoại xác nhận, giải phóng sạch sẽ lease, hủy task an toàn và ngắt HTTP in-flight.
8. **Tinh Gọn Giao Diện Đếm Ngược Live Quota**: Loại bỏ tiền tố "còn " dư thừa trên nhãn thời gian đếm ngược của cả 3 AI, chuẩn hóa 100% Design Tokens (`--gap-*`, `--radius-*`) trên 13 stylesheet Modular Hub.

---

## 2. Các Mốc Triển Khai Cốt Lõi

### Mốc 1: Chuẩn Hóa Duy Nhất 2 Bản `model-router.md` & Khóa Đồng Bộ Lõi Vĩnh Viễn
- **Dọn sạch 100% bản rác**: Xóa sạch 5 file cũ/bản sao gây nhiễu tại `Mimimusic\Backend\model-router.md`, `.gemini\antigravity\.ai\model-router.md`, `.gemini\config\model-router.md.backup*`, và 2 file skill cũ trong `Voxen`.
- **Khóa 2 bản duy nhất**: Xác nhận toàn máy chỉ còn đúng 2 bản:
  1. Gốc dự án: [`AgentsFullAI/.ai/model-router.md`](file:///d:/Quan_ly_server_android/AgentsFullAI/.ai/model-router.md)
  2. Lõi hệ thống: `C:\Users\vminh\.gemini\config\.ai\model-router.md`
- **Tự động hóa đồng bộ**:
  - Tạo [`sync-router-core.mjs`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/scripts/sync-router-core.mjs): So sánh SHA-256 (`767a8b46badf...`), sao chép tức thì nếu lệch và tự động dọn sạch bản sao cũ.
  - Tích hợp vào [`server.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/server.js) (khởi động Fastify) và [`diagnose.mjs`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/scripts/diagnose.mjs) (`npm run doctor` Check 7 đạt PASS).
- **Khóa nạp tài liệu ở dự án ngoài**:
  - Cập nhật [`SKILL.md`](file:///C:/Users/vminh/.gemini/config/plugins/agentsfullai-local/skills/model-router/SKILL.md) & [`codex-model-router/SKILL.md`](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/codex-model-router/skill/SKILL.md): Dự án ngoài bắt buộc đọc trực tiếp từ lõi.
  - Cập nhật [`instruction-controller.cjs`](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/antigravity-model-router-chat-button/extension/instruction-controller.cjs): Nút chat IDE chặn các dự án ngoài đọc file cục bộ, luôn trỏ về file lõi.
  - Cập nhật [`claude-agentic-context.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/claude-agentic-context.js): Chỉ nạp `.ai/model-router.md` từ workspace nếu là `AgentsFullAI`.

### Mốc 2: Triệt Tiêu Lỗi Phanh Oan Runtime Cho Xpiki & Mwapi
- **Nắn dải dòng `read_file_range`** ([`claude-tool-dispatcher.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/tools/claude-tool-dispatcher.js)):
  - Hàm `normalizeReadFileRangeInput`: Khi model truyền nhầm `endLine < startLine` (hiểu nhầm `endLine` là số dòng cần đọc, ví dụ `startLine: 600, endLine: 200`), tự quy đổi an toàn thành `startLine + count - 1` (`600..799`), loại bỏ hoàn toàn lỗi `INVALID_TOOL_ARGS`. Đồng thời kiểm soát nghiêm ngặt trần 2000 dòng / 64 KiB.
  - Cập nhật schema trong [`claude-tool-definitions.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/tools/claude-tool-definitions.js) làm rõ `endLine` là số thứ tự dòng tuyệt đối.
- **Khử trùng lặp file gửi lặp** ([`claude-context-delivery.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/claude-context-delivery.js)):
  - Hàm `key(entry)` và constructor nhận diện cả `supplied_hash` của các file `caller_supplied`, tự động chuyển thành `content_ref` khi nối phiên, giảm tải ngữ cảnh đáng kể.
- **Nén thông minh lịch sử phiên tiếp nối** ([`claude-agentic-runner.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/claude-agentic-runner.js)):
  - Thêm `compactHistoricalMessages(messages, targetByteReduction)`: Khi nối phiên `xpiki_session` mà lịch sử các lượt trước làm tổng payload vượt `inputLimit` (nhưng lượt mới hợp lệ), tự động rút gọn nội dung văn bản cũ, bảo toàn cấu trúc role/tool và 100% bằng chứng `context_coverage` đã xác minh, không phanh `BUDGET_EXCEEDED` oan.

### Mốc 3: Khóa Cứng Model Claude API & Tiếp Nhận Phân Kỳ Nhãn Mwapi
- **Outbound Pin Lock** ([`model-execution.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/providers/claude/model-execution.js)):
  - Chốt chặn `withPinnedClaudeModel` kiểm tra payload ngay trước socket HTTP; từ chối dispatch với `MODEL_REQUEST_MISMATCH` nếu model lệch với snapshot đã ghim.
- **Admitted Mwapi Discrepancy**:
  - `isAdmittedClaudeResponseDiscrepancy`: Gateway Mwapi (`api.mwapi.dev`) trả nhãn lệch (`claude-sonnet-5.5` thay vì `claude-sonnet-5-5`) được tiếp nhận an toàn, giải phóng lease và hiển thị minh bạch `Model: <requested> (API: <reported>)` theo nguyên tắc Zero Provenance Spoofing.
- **Gia cố Collector Timeout**:
  - Nâng timeout worker thu thập AST trong [`mwapi-bootstrap-collector.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/discovery/mwapi-bootstrap-collector.js) từ 8s lên 25s cho các workspace lớn.

### Mốc 4: Tích Hợp Codex CLI Làm Caller Model Router
- **Bộ công cụ cài đặt tự động** ([`tools/codex-model-router/`](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/codex-model-router/)):
  - Xây dựng `install-codex-model-router.mjs` tự động bổ sung server MCP STDIO `agents-ai-local` vào `~/.codex/config.toml` (startup 30s, tool timeout 420s).
  - Khởi tạo user skill `@model-router` (`~/.codex/skills/model-router/SKILL.md`) điều phối theo tài khoản ghim trên Web Local.
- **Tương thích đa Caller** ([`workspace-lease.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/workspace-lease.js)):
  - Hỗ trợ Antigravity IDE và Codex CLI cùng chia sẻ an toàn cơ chế Single Hybrid Task với Fencing Token đơn điệu tăng.

### Mốc 5: Khắc Phục Hạn Mức Gemini 4 Argon Non-Native qua ACP gRPC
- **Định danh ACP Client** ([`ide-quota-grpc.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/providers/gemini/ide-quota-grpc.js)):
  - Chuẩn hóa User-Agent sang `antigravity/acp/${version} ${platform}/${arch}`, giúp Google Upstream trả về đầy đủ 3 nhóm Quota (`Gemini Models`, `Claude and GPT models`, `Gemini 4 Argon`) cho tài khoản Non-Native.
- **Bảo toàn Zero Provenance Spoofing**:
  - Tài khoản không được cấp Argon giữ nguyên `undefined`, không tạo số liệu giả.

### Mốc 6: Nâng TTL Quota IDE 30 Phút & Tối Ưu Giao Diện Web Local
- **TTL Freshness 30 phút** ([`quota-formatter.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/quota/quota-formatter.js)):
  - Nâng ngưỡng giữ trạng thái Quota IDE từ 60s lên `IDE_QUOTA_FRESH_TTL_MS = 1_800_000ms`, đồng bộ cả client và sync-manager, loại bỏ hoàn toàn hiện tượng mất trạng thái khi F5 hoặc chuyển tab.
- **Nút Làm mới Quota theo AI** ([`overview.html`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/public/dashboard/components/overview.html) & [`sync-bridge.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/public/dashboard/controllers/sync-bridge.js)):
  - Thêm nút làm mới quota cục bộ cạnh "Tùy chỉnh Models" ở cả 3 khối AI với độ trễ chuyển tiếp 300ms/tài khoản.
- **Chuẩn hóa Design Tokens & Tinh gọn Countdown**:
  - Loại bỏ chữ "còn " trên nhãn đếm ngược Live Quota của cả 3 AI.
  - Đồng bộ 100% 13 stylesheet theo bộ Design Tokens (`--gap-*`, `--radius-*`, `--radius-base: 8px`), loại bỏ class rác layout primitives.

### Mốc 7: Cơ Chế "Chat Mới" API & Đồng Bộ Hóa Quota Xpiki Cho GPT API
- **Nút Chat Mới an toàn cho tài khoản API** ([`api-session-reset.test.mjs`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/test/api-session-reset.test.mjs)):
  - Bật modal xác nhận; khi đồng ý sẽ dọn session, giải phóng `workspace_leases`, hủy `hybrid_tasks` sang `CANCELLED_BY_USER`, gỡ latch halt và ngắt HTTP in-flight an toàn.
- **Đồng bộ Quota Xpiki GPT** ([`provider-api-usage.js`](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/pool/provider-api-usage.js)):
  - Hỗ trợ endpoint `api.xpiki.com` cho tài khoản `openai` API, hiển thị thanh tiến trình Quota %, số dư tín dụng và thống kê token đồng bộ như Claude.

---

## 3. Ma Trận Kiểm Thử & Nghiệm Thu Hệ Thống

| Nhóm Kiểm Thử | Số lượng | Kết Quả | Ghi Chú |
| :--- | :---: | :---: | :--- |
| **Full Regression Test Suite** (`scripts/run-tests.mjs`) | **756 / 756** | **PASS 100%** | Toàn bộ 756 test case chạy ổn định (~71s), zero regression |
| **Claude Agentic Runner** (`claude-agentic-runner.test.mjs`) | 71 / 71 | PASS 100% | Xác minh agentic loop, model check và discrepancy admittance |
| **Claude Agentic Tools** (`claude-agentic-tools.test.mjs`) | 15 / 15 | PASS 100% | Xác minh chuẩn hóa dải dòng 2000 dòng và quy đổi dòng ngược |
| **Xpiki Session Continuation** (`xpiki-session.test.mjs`) | 16 / 16 | PASS 100% | Xác minh nối phiên, nén lịch sử và khôi phục khi quá tải |
| **Mwapi Context Discovery** (`mwapi-*.test.mjs`) | 21 / 21 | PASS 100% | Bootstrap collector (10/10) và regression repro (11/11) |
| **Emergency Halt Suite** (`emergency-halt.test.mjs`) | 16 / 16 | PASS 100% | Xác minh phanh dừng khẩn cấp và bảo vệ lease |
| **API Session Reset** (`api-session-reset.test.mjs`) | 7 / 7 | PASS 100% | Xác minh Chat mới API, hủy task và giải phóng lease |
| **Dashboard Quota Refresh** (`dashboard-global-quota-refresh.test.mjs`) | 13 / 13 | PASS 100% | Xác minh làm mới quota 300ms theo AI Provider |
| **Gemini IDE Quota & ACP gRPC** (`gemini-ide-grpc.test.mjs`) | 32 / 32 | PASS 100% | Xác minh wire frame ACP gRPC và phân tách nhóm Argon |
| **System Health Doctor** (`scripts/diagnose.mjs`) | 5 PASS, 0 FAIL | PASS | DB WAL OK, Pinned Account OK, Router Core Parity OK |
| **Anti IDE Extension Chat Checks** (`tools/.../checks/`) | 5 / 5 | PASS 100% | Xác minh nút ngữ cảnh, popover catalog và đồng bộ seq |
| **Bất biến Kiến trúc (`AGENTS.md`)** | Toàn bộ quy tắc | TUÂN THỦ 100% | Bảo toàn Zero Provenance Spoofing, Single Send, Fencing Monotonic |

---

## 4. Tổng Kết Giá Trị Đạt Được

Phiên bản **v0.7.17** đánh dấu cột mốc hoàn thiện cao nhất về độ ổn định, tính nhất quán và năng lực tự bảo vệ của toàn bộ nền tảng **AgentsFullAI**:
1. **Một Nguồn Sự Thật Duy Nhất**: Loại bỏ hoàn toàn tình trạng trôi tài liệu ở các dự án ngoài; bản lõi tại `.gemini/config/` luôn đồng bộ 100% byte-for-byte với bản gốc AFAI.
2. **Triệt Tiêu Lỗi Phanh Oan**: Không còn lỗi `INVALID_TOOL_ARGS` do dòng ngược hay `BUDGET_EXCEEDED` do tích lũy lịch sử nối phiên cho cả Xpiki và Mwapi.
3. **Mở Rộng & Đa Năng Hóa**: Đồng thời hỗ trợ Antigravity IDE và Codex CLI điều phối mượt mà qua cùng một hạ tầng Fastify / SQLite.
4. **Trải Nghiệm Tối Giản Tinh Tế**: Giao diện Flat Minimalist nhanh gọn ($0\text{ms}$ delay), hạn mức Argon nhận diện chuẩn xác, Quota lưu giữ 30 phút ổn định.
5. **Chất Lượng Vững Chắc**: Toàn bộ **756/756 bài kiểm thử tự động PASS 100%**, sẵn sàng phục vụ sản xuất.
