# 🚀 Nhật Ký Nâng Cấp v0.7.13 — Kiến Trúc Tri Thức Hybrid, Bounded Wait 180s HTTP, Quota Gemini IDE gRPC & AST Linter (P0–P6)

**Ngày phát hành**: 2026-10-20 (Cập nhật hoàn thiện 2026-10-21)  
**Phiên bản**: v0.7.13  
**Trạng thái kiểm thử**: **446/446 tests PASS (100%)** — 0 Fail, 0 Hồi quy (Zero Regression)  
**Phạm vi triển khai**: 
- Kho tài liệu lõi Universal Core `ai-core/`, catalog định tuyến và quy chuẩn dự án `.ai/rules/`.
- Runtime Resolver `core-resolver.js` và `on-demand-documents.js` hỗ trợ kế thừa `depth = 1`, project-first precedence, dedup, symlink guard, UTF-8 BOM strip, raw-buffer SHA-256 hash và parity verification.
- Bộ kiểm tra mã nguồn tự động Harness Checkers: AST-based `jsx-structure.js` (Babel parser) và Pattern-based `style-semantic-checker.js` (Bootstrap gutter, W3C HTML5 semantics, Tag default redundancy Reboot, No silent catch).
- Tích hợp kiểm tra `style` và `semantics` vào pipeline `runner.js` và công cụ MCP `run_project_checks`.
- Mở rộng MCP `delegate_ai` và Model Router context pack tiếp nhận `selected_documents` và `workspace_root`.
- Thẩm định độc lập pilot `ToolAutoUpContent` (snapshot backup, extends core, dry-run resolver 171 KiB, ESLint clean).
- Đồng bộ nhị phân 1:1 Core sang Runtime Core đích `C:\Users\vminh\.gemini\config\.ai`.
- Thẩm định đối soát kiến trúc qua Model Router (`delegate_ai` Claude Sonnet 3.5, Sonnet 5.5 & Opus 5.5) và phân tích telemetry thời gian/chi phí.
- **Cơ chế Phanh Dừng Khẩn Cấp 180s Chuẩn HTTP (`ApiWaitControl`)**: Tinh chỉnh theo 4 điểm kiến trúc của Codex, kích hoạt đồng hồ 3 phút chính xác khi HTTP socket phát request, ngân sách chuẩn bị fail-fast 10s riêng biệt, xóa bỏ idle cutoff 30s khi có wait control để bảo vệ mô hình Extended Thinking.
- **Theo dõi Worker Liveness bằng Runtime Evidence (`active-workers.js`)**: Tuân thủ Anti-Speculation Lockout (ADR-009), chỉ báo `worker_continues: true` khi có worker thực thi cục bộ.
- **Hỗ trợ cờ mở rộng hữu hạn `policy_config.extended_task`**: Cho phép Claude API Agentic mở rộng tối đa 8 turns model / 48 tool calls cho các tác vụ đặc biệt phức tạp.
- **Tái Cấu Trúc Quota Gemini IDE Live & Đồng Bộ gRPC Daily Parity (`ide-quota-grpc.js`)**: Kết nối trực tiếp endpoint `daily-cloudcode-pa.googleapis.com` qua TLS HTTP/2 gRPC Protobuf, loại bỏ số đo giả mạo từ REST API cũ, bảo toàn tính trung thực trên Dashboard và ngăn ngừa phục hồi snapshot cũ làm Live quota.
- **Đóng gói phân phối độc lập `AgentsAI-Server.exe`**: Biên dịch Node Single Executable Application (SEA, 91.5 MB) tại `C:\Users\vminh\OneDrive\Desktop\AgentsAI-Release`.

---

## 1. Tổng Quan Kiến Trúc Tri Thức 2 Tầng (Two-Tier Knowledge Architecture)

Hệ thống v0.7.13 chính thức phân định rạch ròi hai tầng tri thức nhằm tối ưu hóa ngân sách ngữ cảnh (token budget) và tăng cường độ chính xác điều phối:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        TẦNG 1: GLOBAL CORE                            │
│  Đường dẫn: ~/.gemini/config/rules/AGENTS.md                          │
│  Cơ chế: Always-On (Bắt buộc cho mọi lượt tương tác)                   │
│  Nhiệm vụ: Quy tắc an toàn, Global Single Sticky, bảo vệ token,        │
│            Anti-Speculation Lockout (ADR-009), Evidence-First,         │
│            phanh khẩn cấp và ranh giới quyền hạn Executor Lease.       │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      TẦNG 2: ON-DEMAND CORE                            │
│  Kho nguồn: ai-core/ ──► Runtime: ~/.gemini/config/.ai/                │
│  Cơ chế: Nạp theo yêu cầu tường minh (selected_documents)               │
│  Nhiệm vụ: Tiêu chuẩn kỹ thuật phổ quát, clean code, UI/UX chuẩn mực.  │
│            Không nạp mặc định; chỉ nạp khi caller chỉ định.            │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ extends: core:... (depth = 1)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                    TRI THỨC DỰ ÁN (PROJECT RULES)                     │
│  Đường dẫn: <workspace_root>/.ai/rules/                                │
│  Nhiệm vụ: Quy chuẩn kiến trúc đặc thù, tech-stack cụ thể,             │
│            kinh nghiệm thực chiến riêng biệt của dự án.                │
│  Nguyên tắc: Proximity Precedence & Conflict Shadowing                 │
│  (Dự án nạp trước, ưu tiên trước; triệt tiêu mâu thuẫn ở Core).       │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Toàn Bộ Tiến Trình Triển Khai (Implementation Timeline)

### Mốc 1: Khảo Sát Hiện Trạng & Lập Bảng Ánh Xạ Tri Thức (P0)
- **Inventory cơ học** ([plans/ai-source-inventory.json](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/ai-source-inventory.json)): Rà soát 21 vị trí tài liệu tại các dự án thực tế (`ToolAutoUpContent`, `Voxen`, `Frontend_NextJS14`) với 532 section/heading.
- **Bảng truy vết tri thức** ([plans/knowledge-inventory-mapping.md](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/knowledge-inventory-mapping.md)): Phân loại toàn bộ 25 nhóm quy tắc lớn vào 4 nhóm đích: Universal Core, Tech-Stack Profile (Bootstrap/React), Project Rules, và Harness Checkers bằng mã.
- **Bản tường trình trạng thái minh bạch** ([plans/hybrid-migration-status.md](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/hybrid-migration-status.md)): Xác lập nguyên tắc trung thực tuyệt đối: không tuyên bố bừa bãi "hoàn tất 100%" nếu chưa có bằng chứng kiểm thử thực tế.

### Mốc 2: Xây Dựng Kho Tài Liệu Lõi Phổ Quát `ai-core/` (P1)
- [ai-core/README.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/README.md): Hợp đồng kiến trúc phân định rạch ròi phạm vi giữa Global Core và On-Demand Core. Xác lập Mục 3.1: **Nguyên tắc Cự Ly Ưu Tiên & Triệt Tiêu Mâu Thuẫn (Proximity Precedence & Conflict Shadowing)**.
- [ai-core/catalog.json](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/catalog.json): Catalog v1.0.0 khai báo metadata, đường dẫn nguồn, runtime alias và mảng dependencies tự động giữa các tài liệu.
- Bộ tài liệu lõi độc lập công nghệ:
  - [ai-core/rules/general.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/rules/general.md): Tư duy lập trình bằng chứng (Evidence-First), chống phỏng đoán (Anti-Speculation), thay đổi tối thiểu (Minimal Diff).
  - [ai-core/rules/coding.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/rules/coding.md): Defensive programming, Typed Error, Error Cause preservation, Zero Secret, Resource cleanup.
  - [ai-core/rules/design.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/rules/design.md): Design system ưu tiên, WCAG AA accessibility, Non-blocking UI, 4 trạng thái dữ liệu (Loading, Empty, Error, Success).
  - [ai-core/rules/experience.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/rules/experience.md): Trực giác kỹ thuật, kinh nghiệm debug lỗi đa tầng, tư duy phòng ngừa hồi quy.
  - [ai-core/rules/docker.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/rules/docker.md): Chuẩn container hóa, non-root user, multi-stage build, healthcheck.
  - [ai-core/rules/seo.md](file:///d:/Quan_ly_server_android/AgentsFullAI/ai-core/rules/seo.md): Semantic HTML5, Metadata OpenGraph/Twitter Card, JSON-LD có cấu trúc.

### Mốc 3: Phân Tách Tri Thức Riêng Cho AgentsFullAI Tại `.ai/rules/`
- Thiết lập 3 file quy chuẩn riêng kế thừa từ Core:
  - [.ai/rules/general.md](file:///d:/Quan_ly_server_android/AgentsFullAI/.ai/rules/general.md): `extends: core:.ai/rules/general.md` — Quy tắc kiểm thử nghiêm ngặt, bất biến kiến trúc DB/Fastify.
  - [.ai/rules/coding.md](file:///d:/Quan_ly_server_android/AgentsFullAI/.ai/rules/coding.md): `extends: core:.ai/rules/coding.md` — ESM Node.js v24+ cho backend server, giữ CommonJS .cjs cho Extension.
  - [.ai/rules/design.md](file:///d:/Quan_ly_server_android/AgentsFullAI/.ai/rules/design.md): `extends: core:.ai/rules/design.md` — Flat Minimalist UI Dashboard, 0ms latency, không animation thừa.

### Mốc 4: Phát Triển Bộ Giải Quyết Runtime & Xác Minh Giao Nhận (P2a & P2b)
- [agents-ai-local/src/knowledge/core-resolver.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/knowledge/core-resolver.js):
  - `resolveSelectedDocuments`: Phân giải tài liệu chọn lọc với giới hạn kế thừa cứng `depth = 1` (chặn đệ quy).
  - **Dependencies Tường Minh**: Tự động mở rộng cây phụ thuộc (ví dụ: chọn `experience` sẽ tự động kéo thêm `general`, `coding`, `design`).
  - **Dual-Layout Alias**: Hỗ trợ đồng thời quy ước `.ai/rules/*.md` và `rules/*.md`.
  - **Proximity Precedence Candidate Lookup**: Dự án ở gần được ưu tiên nạp trước (`depth: 1`), Core nạp sau (`depth: 0`).
  - **Chống Symlink Sandbox Escape**: Dùng `fs.realpathSync` kiểm tra đường dẫn thực tế, chặn đứng symlink trỏ ra ngoài workspace hoặc core root.
  - **Băm Raw Buffer**: Đọc file dưới dạng Buffer nhị phân để tính toán `source_sha256` chính xác theo byte đĩa trước khi decode UTF-8.
  - **Xử lý BOM & Frontmatter**: Tự động loại bỏ BOM `\uFEFF`, ném lỗi `INVALID_FRONTMATTER` khi thẻ phân cách `---` không hợp lệ.
  - `verifyDocumentParity`: Kiểm chứng tính toàn vẹn giữa nội dung trên đĩa và payload giao cho model, đánh dấu `reasoner_payload_verified`.
- [agents-ai-local/src/knowledge/on-demand-documents.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/knowledge/on-demand-documents.js):
  - API cấp cao nạp và phân giải tài liệu cho Model Router.
  - Kiểm tra ngân sách (tối đa 16 tài liệu, 256 KiB/file, 256 KiB tổng).
  - Tự động quét và che giấu dữ liệu nhạy cảm (Secret Redaction) trước khi gửi.

### Mốc 5: Bộ Kiểm Tra Mã Nguồn Tự Động Harness Checkers (P4)
Chuyển hóa các quy tắc tài liệu trước đây thành các kiểm tra tự động bằng mã nguồn:
1. **Module Phân Tích AST `jsx-structure.js`** ([agents-ai-local/src/checks/jsx-structure.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/checks/jsx-structure.js)):
   - Sử dụng `@babel/parser` phân tích cây cú pháp trừu tượng (AST) của các file JSX/TSX.
   - Nhận diện các component đa hình (Polymorphic Components) như `as={Link}` của `react-bootstrap`.
   - `w3c/no-nested-interactive`: Ngăn chặn lồng interactive elements (`<button>` trong `<a>`, `<Link>` trong `<Button>`).
   - `w3c/no-block-inside-paragraph`: Chặn các thẻ block (`<div>`, `<h5>`, `<Row>`, `<section>`) bên trong thẻ `<p>`.
   - `W3C_INVALID_LIST_CHILD`: Bắt lỗi con trực tiếp của `<ul>`/`<ol>` không phải là `<li>`.
   - `NO_SILENT_CATCH`: Bắt các khối `catch (e) {}` rỗng không có comment giải thích hoặc không xử lý lỗi.
   - `seo/no-fake-link`: Cảnh báo thẻ `<span>`/`<div>` bắt sự kiện `onClick` gọi `router.push` thay vì dùng thẻ liên kết có `href`.
2. **Module Pattern/Semantic `style-semantic-checker.js`** ([agents-ai-local/src/checks/style-semantic-checker.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/checks/style-semantic-checker.js)):
   - `bootstrap/prefer-gy-gutter`: Cảnh báo dùng `g-*` trên `<Row>` gây lỗi padding ngang; hướng dẫn dùng `gy-*` và `className="mb-*"`. Bảo toàn ngoại lệ `g-0` cho layout Sidebar.
   - `style/redundant-tag-default`: Phát hiện class trùng lặp với thuộc tính mặc định của Bootstrap Reboot (không đặt `fw-bold` trên `strong/b`, không đặt `fst-italic` trên `em/i`, không đặt `mb-3` trên `p`).
3. **Tích hợp vào Pipeline `runner.js`** ([agents-ai-local/src/checks/runner.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/checks/runner.js)):
   - Nhận diện cờ `style` và `semantics` trong bộ kiểm tra mã nguồn.
   - Chỉ kích hoạt kiểm tra Bootstrap khi dự án có khai báo `bootstrap` hoặc `react-bootstrap` trong `package.json`.
   - Tích hợp trực tiếp vào tool MCP `run_project_checks`.

### Mốc 6: Thử Nghiệm Thực Tế Trên Pilot ToolAutoUpContent
- **Bảo vệ toàn vẹn**: Tạo bản sao lưu an toàn `ToolAutoUpContent/.ai.backup-before-migration-20261019`.
- **Kế thừa không mất mát**: Cập nhật 6 file quy chuẩn tại `ToolAutoUpContent/.ai/rules/` (`general.md`, `coding.md`, `design.md`, `experience.md`, `docker.md`, `seo.md`) với frontmatter `extends: core:.ai/rules/...`, giữ nguyên 100% tri thức và kinh nghiệm thực chiến.
- **Xác thực Dry-Run**:
  - Chọn `experience`: Resolver nạp đủ 4 tài liệu dự án (171,191 bytes) cùng các dependencies.
  - Đảm bảo dự án đứng trước, core đứng sau.
  - Kiểm tra ESLint dry-run trên component thật `StatCards.js`: PASS hoàn toàn, không có lỗi.

### Mốc 7: Đồng Bộ Runtime Core Nhị Phân
- Triển khai toàn bộ file từ `ai-core/rules/` và `skills/` sang Runtime Core đích `C:\Users\vminh\.gemini\config\.ai`.
- So khớp mã băm SHA-256 nhị phân 100%, bảo đảm tính nhất quán tuyệt đối giữa mã nguồn Git và môi trường thực thi runtime.

### Mốc 8: Thẩm Định Độc Lập Từ Model Router & Telemetry Chi Phí
- **Thẩm định kiến trúc qua Model Router**: Gọi tác vụ `delegate_ai` (`task-1792430370061-wojdwr`) tới Claude Sonnet 3.5 để đối soát toàn bộ thiết kế kiến trúc 2 tầng.
- **Làm rõ bản chất Conflict Shadowing**:
  - Tầng Resolver: Là cơ chế xác định bằng mã (Code-Enforced Determinism) — Project luôn đứng trước Core trong mảng payload, trần depth=1, dedup theo id.
  - Tầng Ngữ nghĩa: Là **Quy Ước Diễn Giải Ngữ Cảnh (Interpretive Convention)** của AI Reasoner khi đọc payload. Khuyến nghị các file dự án khi muốn override cần ghi rõ chỉ thị (ví dụ: "Dự án này cấm XYZ, thay bằng ABC").
- **Telemetry tải lượng & phân tích nút thắt thời gian**:
  - Request thẩm định kiến trúc sâu của Opus 5.5 đã xử lý **91.233 input tokens** và sinh ra **6.273 output tokens** (chi phí billing $0.9807).
  - Phân tích nguyên nhân timeout: Do giới hạn cứng `HARD_BUDGET_LIMITS.max_wall_time_ms = 105s` của Local Server trong khi model Opus cần 140–180s để hoàn thành lượt viết trên 6.000 tokens. Điều này xác nhận hệ thống vận hành đúng quy tắc phanh an toàn.

### Mốc 9: Thẩm Định Độc Lập Từ Model Router (Plan P2 & Review P3)
- **Kế hoạch Điều Chỉnh Bounded Wait (Plan P2)**: Giao tác vụ `delegate_ai` (`task-1792494755780-s8wal4`) cho Claude Sonnet 5.5 lập bản thiết kế nâng trần phanh khẩn cấp từ 105s lên 180s tính từ lúc HTTP socket phát đi. Fencing token lease `366` được bàn giao, thực thi và giải phóng sạch (`released: true`).
- **Thực thi và Đóng gói Release độc lập**: Build thành công bản phân phối `AgentsAI-Server.exe` (Node SEA, 91.5 MB) tại `C:\Users\vminh\OneDrive\Desktop\AgentsAI-Release`.
- **Đối soát Mã nguồn (Review P3)**: Tác vụ `delegate_ai` (`task-1792501048566-go34ld`) rà soát toàn bộ diff thực thi, phê chuẩn các điểm sửa đổi và chỉ đạo cập nhật bất biến mục 6 tại `AGENTS.md`. Fencing lease `368` hoàn tất an toàn.

### Mốc 10: Tinh Chỉnh Kiến Trúc Phanh Khẩn Cấp Theo 4 Điểm Đánh Giá Của Codex
Codex tiến hành rà soát chuyên sâu và phát hiện 4 điểm mâu thuẫn giữa cam kết "3 phút từ lúc gửi API" và mã nguồn ban đầu, dẫn đến đợt tái cấu trúc toàn diện:
1. **Khắc phục trần thực tế 200s (Point 1)**: Trước đó, Router cộng thêm 20s recovery window bên ngoài 180s khiến tổng thời gian chờ có thể chạm 3 phút 20 giây. Hệ thống đã tinh chỉnh `recoveryWindowMs = 0` đối với API, đảm bảo trần tuyệt đối đúng 180.000ms.
2. **Khởi tạo mốc tính giờ gắn đúng thời điểm HTTP Socket Dispatch (Point 2)**: Xây dựng module `ApiWaitControl` ([agents-ai-local/src/providers/api-wait-control.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/providers/api-wait-control.js)). Đồng hồ 180s chỉ bắt đầu `start()` khi request HTTP thực sự phát socket đi trong `bounded-api-fetch.js`. Giai đoạn chuẩn bị ngữ cảnh (context pack/bootstrap) được tách riêng thành ngân sách fail-fast 10s (`API_PREPARATION_MS = 10_000ms`).
3. **Bảo vệ luồng Stream im lặng khi mô hình suy luận sâu (Point 3)**: Trước đó lớp HTTP tự ngắt sau 30s không nhận dữ liệu (`idleMs`). Khi có `apiWaitControl`, hệ thống xóa bỏ ngưỡng idle 30s, cho phép các mô hình Extended Thinking (Claude Thinking / OpenAI Reasoning) suy luận im lặng tối đa 180s mà không bị cắt nhầm; tuy nhiên, mọi lỗi rớt mạng hoặc HTTP error status code vẫn phanh ngay lập tức.
4. **Cô lập phạm vi ngân sách và Mở rộng Agentic có kiểm soát (Point 4)**: Giữ nguyên chu kỳ Web GPT (90s + 15s) và Codex IDE, không tăng trần bừa bãi. Bổ sung cờ `policy_config.extended_task: true` cho Claude API Agentic Runner: cho phép mở rộng hữu hạn lên tới 8 model turns, 7 lần mở rộng ngữ cảnh và 48 tool calls cho các tác vụ đặc biệt phức tạp (mặc định vẫn duy trì 3 turns / 16 tools để tiết kiệm token).
5. **Cơ chế Runtime Evidence Worker Liveness (`active-workers.js`)**: Triệt để tuân thủ Anti-Speculation Lockout (ADR-009). Lưu trữ danh sách worker sống bằng `WeakMap` gắn với DB connection. Khi caller timeout sau 180s, `get_delegate_job` chỉ báo `worker_continues: true` khi chính tiến trình này có worker đang chạy; trường hợp tiến trình khác hoặc đã restart, báo `null` (chưa có bằng chứng), tuyệt đối không suy đoán liveness từ trạng thái DB `pending`.

### Mốc 11: Tái Cấu Trúc Quota Gemini IDE Live & Đồng Bộ gRPC Daily Parity (`ide-quota-grpc.js`)
- **Phát hiện độ lệch kỹ thuật REST vs gRPC**: Phân tích metadata đối chiếu chứng minh endpoint REST `retrieveUserQuotaSummary` và gRPC consumer của IDE Native không tương đương. REST có thể trả Gemini 100% cùng reset trượt trong khi Native trả số khác. Đây là sự khác biệt về transport/endpoint nguồn, không phải lỗi quy đổi phần trăm ở UI.
- **Client gRPC Độc Bản (`ide-quota-grpc.js`)**: Trực tiếp gọi `PredictionService/RetrieveUserQuotaSummary` qua TLS HTTP/2 tới `daily-cloudcode-pa.googleapis.com`. Client identification lấy phiên bản chính xác từ product metadata của Antigravity IDE cài đặt trên máy. Không spawn tiến trình IDE phụ, không ghi đè keyring, bảo tồn nguyên vẹn Global Sticky.
- **Chính sách Single-Flight & Namespace Cache 60s**: Gemini IDE Non-Native gọi `fetchLiveIdeQuota` qua refresh token của chính tài khoản; cache 60s được phân tách namespace hoàn toàn khỏi REST/generation. Chỉ khi nhận metadata 401 mới refresh OAuth đúng một lần; 429 kích hoạt backoff; các lỗi khác dừng ngay, tuyệt đối không fallback sang REST hay tài khoản khác.
- **Provenance Tracking & Loại Bỏ Snapshot Giả Mạo**: Mỗi bucket lưu trữ chính xác `transport` và `endpoint`. `QuotaFormatter` và UI Dashboard chỉ hiển thị nhãn Live khi số đo xuất phát từ endpoint daily gRPC hợp lệ (`live_google_api`) hoặc Language Server (`live_language_server`). Khi refresh lỗi hoặc hết hạn, hiển thị `N/A` trung thực, tuyệt đối không tự phục hồi snapshot cũ làm Live quota hay sao chép quota giữa các tài khoản trong Family.
- **Canary Xác Thực & Kiểm Chứng Parity**: Phát triển script `node scripts/check-gemini-ide-quota-parity.mjs --live --email <email> [--compare-rest]` để kiểm tra định danh OAuth và đối chiếu đồng bộ; xác nhận cả 4 cửa sổ quota của tài khoản Native khớp hoàn hảo giữa adapter mới và IDE.

### Mốc 12: Đóng Gói Phân Phối Độc Lập `AgentsAI-Server.exe` (Node SEA)
- Biên dịch thành công gói phân phối Node Single Executable Application (SEA, 91.5 MB) chạy hoàn toàn độc lập, không yêu cầu cài đặt Node.js môi trường máy khách.
- Xuất bản đầy đủ các tệp thực thi, launcher và cấu hình sang thư mục phân phối `C:\Users\vminh\OneDrive\Desktop\AgentsAI-Release`.

### Mốc 13: Giao Diện Dashboard Flat Minimalist: Tinh Giản Logo Thương Hiệu & Cache-Busting
- **Biểu tượng thương hiệu chính thức**: Thay thế placeholder icon SVG và RedDog bằng ảnh logo chính thức `agentsfullai-logo.png` (22px x 22px).
- **Thiết kế hộp logo Flat Minimalist**: `.logo-box` (36px x 36px) sử dụng nền trắng xám dịu nhẹ (`background-color: #f1f3f5`), đường viền mờ tối giản (`border: 1px solid rgba(0, 0, 0, 0.08)`), triệt tiêu hoàn toàn hiệu ứng phát sáng cyan neon chói mắt và bóng đổ rườm rà (`box-shadow: none`), trung thành với tôn chỉ Flat Minimalist 0ms latency.
- **Chuẩn hóa nhận diện**: Cập nhật tên thương hiệu chính thức `AgentsFullAI` (`.brand-name`) và khẩu hiệu phụ `.brand-sub` ("Agents Coordinator") màu chữ nhã nhặn (`var(--text-secondary)`).
- **Cơ chế Cache-Busting**: Bổ sung tham số phiên bản `?v=0.7.13` vào thẻ liên kết stylesheet trong `index.html` (`/dashboard/index.css?v=0.7.13`), bảo đảm trình duyệt luôn nhận giao diện CSS mới nhất mà không bị kẹt cache cũ.

---

## 3. Các Tính Năng Mới Chi Tiết (Feature Breakdown)

### 3.1. Cơ Chế Nạp Tài Liệu Lõi Theo Yêu Cầu (On-Demand Document Resolution)
- Cho phép caller chỉ định tham số `selected_documents: ["general", "coding", "design", "experience", ...]` khi gọi `delegate_ai`.
- Resolver tự động mở rộng dependencies được định nghĩa trong `catalog.json` (ví dụ: `experience` kéo theo `general`, `coding`, `design`).
- Deduplication: Đảm bảo mỗi tài liệu chỉ xuất hiện duy nhất 1 lần trong payload gửi cho AI.

### 3.2. Cự Ly Ưu Tiên & Triệt Tiêu Mâu Thuẫn (Proximity Precedence & Conflict Shadowing)
- Trật tự sắp xếp payload xác định: File quy chuẩn ở gần (Project-level trong `<workspace>/.ai/rules/`) luôn được xếp TRƯỚC file quy chuẩn ở xa (Core-level trong `ai-core/rules/`).
- Khi có xung đột chỉ thị giữa Project và Core, chỉ thị của Project có hiệu lực tối thượng; chỉ thị xung đột ở Core bị triệt tiêu (shadowed), các chỉ thị không xung đột còn lại của Core vẫn được bảo toàn.

### 3.3. Module Kiểm Tra Mã Nguồn Tự Động (Harness Checkers)
- **`jsx-structure.js` (Babel AST Parser)**:
  - Kiểm tra tính hợp lệ của cấu trúc HTML5 / JSX ở tầng cú pháp sâu.
  - Bắt lỗi lồng thẻ interactive (`a` trong `button` hoặc ngược lại).
  - Bắt lỗi đặt thẻ block trong thẻ `<p>`.
  - Bắt lỗi con trực tiếp của `ul`/`ol` không phải `li`.
  - Bắt lỗi khối `catch` rỗng nuốt lỗi (`NO_SILENT_CATCH`).
  - Cảnh báo fake link điều hướng qua `onClick` không hỗ trợ phím/chuột.
- **`style-semantic-checker.js` (Bootstrap & Semantic Pattern)**:
  - Cảnh báo dùng `g-*` trên `<Row>` gây lỗi tràn lề ngang, hướng dẫn chuyển sang `gy-*`.
  - Bảo toàn ngoại lệ `g-0` hợp lệ cho sidebar/compact layout.
  - Phát hiện các class tiện ích trùng lặp thuộc tính mặc định của Bootstrap Reboot.

### 3.4. Nâng Cấp MCP Server & Model Router Context Pack
- Schema công cụ `delegate_ai` bổ sung hai trường dữ liệu:
  - `selected_documents`: Mảng chuỗi ID tài liệu cần nạp.
  - `workspace_root`: Đường dẫn thư mục gốc của dự án để resolver định vị quy chuẩn project.
- Context Pack tự động đóng gói các tài liệu đã xác minh (`resolved_documents`) và đính kèm vào System Guidance (cho Claude/OpenAI/Direct Reasoner) hoặc giao thức `turn/start` (cho Codex IDE).
- Snapshot bền vững: Khi tra cứu lại job (`get_bridge_job`), snapshot tài liệu tại thời điểm chạy được tái sử dụng nguyên vẹn, chống trôi dạt (no drift).

### 3.5. Kiểm Soát Ngân Sách API 180s Theo Chuẩn HTTP Dispatch (`ApiWaitControl`)
- **`ApiWaitControl`**: Quản lý độc lập vòng đời ngân sách 180s (`API_RESULT_WAIT_MS = 180_000ms`).
- **Tách bạch thời gian chuẩn bị & phát hành**: Ngân sách chuẩn bị context/prefetch giới hạn riêng 10s (`API_PREPARATION_MS = 10_000ms`). Đồng hồ 180s chỉ bắt đầu `start()` khi request HTTP thực sự phát socket qua `bounded-api-fetch.js`.
- **Bảo vệ luồng Extended Thinking im lặng**: Tự động vô hiệu hóa ngưỡng ngắt rớt mạng 30s (`idleMs`) khi có `apiWaitControl`. Mô hình Claude Extended Thinking hoặc OpenAI Reasoning có thể suy luận im lặng tối đa 180s mà không bị cắt nhầm; tuy nhiên, mọi lỗi rớt mạng hoặc HTTP error status code vẫn phanh ngay lập tức.
- **Trần ngân sách chính xác**: Ép `recoveryWindowMs = 0` đối với API, triệt tiêu nguy cơ cộng dồn 20s recovery thành 200s (3m20s).

### 3.6. Xác Nhận Trạng Thái Worker Bằng Bằng Chứng Runtime (`active-workers.js`)
- Triệt để tuân thủ nguyên tắc **Anti-Speculation Lockout (ADR-009)**: Không được suy diễn trạng thái sống của worker từ bản ghi DB `pending`.
- `trackWorker` và `hasLocalWorker`: Sử dụng `WeakMap` liên kết với database connection để ghi nhận các tác vụ đang thực thi bất đồng bộ trong chính tiến trình hiện tại.
- Khi caller timeout sau 180s: `get_delegate_job` chỉ báo `worker_continues: true` khi chính tiến trình này có worker đang chạy; trường hợp tiến trình khác hoặc đã restart, báo `null` (chưa có bằng chứng), không suy đoán worker sống từ trạng thái DB.

### 3.7. Cơ Chế Mở Rộng Agentic Hữu Hạn Cho Tác Vụ Phức Tạp (`policy_config.extended_task`)
- **Chế độ mặc định**: 3 model turns (bao gồm câu trả lời cuối), 2 đợt bổ sung ngữ cảnh, 8 tool calls/batch và 16 tool calls toàn job nhằm bảo vệ tối đa quota và token.
- **Chế độ mở rộng có kiểm soát**: Khi caller khai báo tường minh `policy_config.extended_task: true`, trần mở rộng hữu hạn thành **8 lượt model, 7 batch ngữ cảnh, 48 tool calls**.
- Tuyệt đối không tự ý bật chế độ mở rộng từ prompt mơ hồ, không retry/fallback, không nới context window và không áp dụng cho provider/transport khác.

### 3.8. Tái Cấu Trúc Quota Gemini IDE Live Consumer gRPC (`ide-quota-grpc.js`)
- **Direct HTTP/2 gRPC Transport**: Kết nối an toàn qua TLS HTTP/2 tới `daily-cloudcode-pa.googleapis.com`, gọi hàm `PredictionService/RetrieveUserQuotaSummary` và giải mã Protobuf nhị phân native mà không cần cài đặt thêm dependency nặng từ bên ngoài.
- **Client Identification Chính Xác**: Khai báo client metadata lấy trực tiếp từ product metadata của Antigravity IDE cài đặt thực tế trên máy người dùng.
- **Giới hạn an toàn & Fail-Closed**: Áp đặt trần 256 KiB / 10s, kiểm tra đồng thời HTTP status và gRPC status, từ chối phản hồi HTML, stream EOF, frame lỗi/nén và phần trăm không hợp lệ; đảm bảo socket/timer luôn được dọn dẹp trên mọi nhánh lỗi.
- **Cách ly tài khoản & Bảo toàn CAS**: Quota được ghi trực tiếp vào đúng tài khoản trong Vault thông qua CAS; không làm ảnh hưởng tài khoản khác và không bao giờ tự ý tráo đổi trạng thái Ghim.

### 3.9. Hợp Đồng Bảo Trì Gemini IDE Live Quota & Giao Diện Dashboard
- **Hợp đồng bảo trì kiến trúc** ([agents-ai-local/docs/gemini-ide-quota-maintenance.md](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/docs/gemini-ide-quota-maintenance.md)): Khóa cứng các bất biến vận hành hạn mức Gemini IDE, ngăn ngừa tuyệt đối việc phục hồi Snapshot cũ thành Live hoặc quy đổi N/A thành 0/100 khi refresh thất bại/hết hạn.
- **Cập nhật Giao diện Dashboard**:
  - `account-card.js` & `ide-quota.js`: Bổ sung badge phân biệt rõ ràng giữa `Live` (nguồn gRPC/LS đã kiểm chứng) và `Snapshot` (dữ liệu lưu trữ), hiển thị thời gian đếm ngược chính xác tới mốc reset.
  - `accounts.js` & `utils.js`: Xử lý tương tác refresh quota độc lập cho từng tài khoản, cập nhật trạng thái tức thời không làm giật lag giao diện.

### 3.10. Tinh Giản Giao Diện Flat Minimalist & Logo Thương Hiệu Chính Thức
- **Nhận diện thương hiệu mới**: Thay thế toàn bộ biểu tượng generic SVG bằng hình ảnh logo chính thức `agentsfullai-logo.png` (22px x 22px), thương hiệu `AgentsFullAI` và định danh vai trò `Agents Coordinator`.
- **Tối giản hóa tối đa (Flat Minimalist)**: Khung chứa biểu tượng `.logo-box` (36px x 36px) chuyển sang nền trắng xám dịu nhẹ (`#f1f3f5`), viền mờ tối giản (`border: 1px solid rgba(0, 0, 0, 0.08)`), triệt tiêu hoàn toàn viền cyan neon chói mắt và bóng đổ rườm rà (`box-shadow: none`).
- **Phản hồi 0ms latency**: Loại bỏ hiệu ứng animation/scale thừa thãi, tối ưu hóa tốc độ hiển thị và độ thanh lịch của giao diện người dùng.
- **Cache-Busting v0.7.13**: Cập nhật cờ `?v=0.7.13` tại thẻ `<link>` nạp CSS trong `index.html` nhằm ngăn ngừa trình duyệt lưu cache kiểu dáng cũ.

---

## 4. Ma Trận Kiểm Thử & Xác Nhận Thực Nghiệm (446/446 Tests PASS)

Toàn bộ test suite được thực thi tự động qua `node scripts/run-tests.mjs` với kết quả hoàn hảo:

```
ℹ tests 446
ℹ suites 0
ℹ pass 446
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 43176.123 (~43.2 giây)
```

| Nhóm Kiểm Thử | Số Lượng | Kết Quả | Trách Nhiệm Xác Thực |
| :--- | :---: | :---: | :--- |
| **`api-wait-control.test.mjs`** | 14 | **14/14 PASS** | Kiểm tra vòng đời `ApiWaitControl`, mốc tính giờ 180s gắn đúng HTTP socket dispatch `start()`, ngân sách chuẩn bị 10s fail-fast, timeout tracking và cô lập API caller. |
| **`gemini-ide-grpc.test.mjs`** | 12 | **12/12 PASS** | Kiểm tra HTTP/2 gRPC client, Protobuf parser, client identification metadata, error handling (401/429/500), và timeout boundary. |
| **`gemini-ide-quota.test.mjs`** | 21 | **21/21 PASS** | Kiểm tra QuotaFormatter, provenance tracking, cô lập `ide_quota_unavailable`, loại trừ REST khỏi Gemini Live, và bảo toàn 3P buckets. |
| **`core-resolver.test.mjs`** | 26 | **26/26 PASS** | Phân giải trần `depth = 1`, project-first precedence, dedup, symlink guard, UTF-8 BOM strip, raw-buffer SHA-256 hash và parity verification. |
| **`style-semantic-checker.test.mjs`** | 6 | **6/6 PASS** | Kiểm tra Bootstrap gutter (`gy-*` vs `g-*`), W3C semantics, tag default redundancy Reboot, và no-silent-catch. |
| **`jsx-structure.test.mjs`** | 10+ | **PASS** | Phân tích AST Babel cho cấu trúc lồng nhau JSX, polymorphic components, danh sách HTML5. |
| **`on-demand-documents.test.mjs`** | 8+ | **PASS** | Kiểm tra ngân sách 16 tài liệu, secret redaction, catalog validation. |
| **`claude-agentic-runner.test.mjs`** | 20+ | **PASS** | Tool-loop runner, context expansion, extended task (8 turns / 48 tools), và deadline enforcement. |
| **`project-checks-runner.test.mjs`** | 10+ | **PASS** | Tích hợp AST và style semantic checks vào pipeline kiểm tra dự án. |
| **Hệ thống lõi trước nâng cấp** | 319 | **319/319 PASS** | Fastify endpoints, SQLite WAL, Global Sticky, Gemini 16-hex Sanitizer, Hybrid Router, Fencing Lease, Quota Sanitizer. |
| **TỔNG TOÀN HỆ THỐNG** | **446** | **446/446 PASS (100%)** | **Không có bất kỳ lỗi hoặc hiện tượng hồi quy nào (Zero Regression).** |

---

## 5. Danh Mục Tệp Thay Đổi & Bàn Giao (Toàn Tuyến)

### 5.1. Tệp Mới Bổ Sung (New Files)
| Tệp / Thư mục | Mô tả chức năng |
| :--- | :--- |
| `ai-core/` | Kho tài liệu tri thức lõi Universal Core (`catalog.json`, `general.md`, `coding.md`, `design.md`, `experience.md`, `docker.md`, `seo.md`). |
| `.ai/rules/` | Quy chuẩn riêng biệt cấp project của repo `AgentsFullAI` (`extends: core:...`). |
| `agents-ai-local/src/knowledge/core-resolver.js` | Bộ phân giải tài liệu lõi, trần kế thừa `depth = 1`, project-first precedence, symlink guard. |
| `agents-ai-local/src/knowledge/on-demand-documents.js` | Interface nạp tài liệu theo yêu cầu, kiểm tra ngân sách ngữ cảnh và secret redaction. |
| `agents-ai-local/src/checks/jsx-structure.js` | Module kiểm tra AST cấu trúc JSX/TSX bằng `@babel/parser`. |
| `agents-ai-local/src/checks/style-semantic-checker.js` | Module kiểm tra Bootstrap Gutter, W3C HTML5 semantics và Tag Default Redundancy. |
| `agents-ai-local/src/providers/api-wait-control.js` | Module điều khiển ngân sách 180s chính xác gắn với sự kiện HTTP dispatch, chuẩn bị fail-fast 10s. |
| `agents-ai-local/src/harness/active-workers.js` | Quản lý bằng chứng thực thi runtime (in-memory worker liveness) bằng `WeakMap`. |
| `agents-ai-local/src/providers/gemini/ide-quota-grpc.js` | Client HTTP/2 gRPC trực tiếp lấy hạn mức Gemini IDE từ `daily-cloudcode-pa.googleapis.com`. |
| `agents-ai-local/docs/gemini-ide-quota-maintenance.md` | Hợp đồng bảo trì kiến trúc Gemini IDE Live Quota, khóa cứng các bất biến vận hành. |
| `agents-ai-local/scripts/check-gemini-ide-quota-parity.mjs` | Script đối chiếu đồng bộ số đo gRPC consumer vs REST và IDE Native. |
| `agents-ai-local/scripts/inventory-ai-sources.mjs` | Script rà soát cơ học toàn bộ tài liệu AI trong các dự án. |
| `agents-ai-local/src/test/api-wait-control.test.mjs` | 14 unit tests cho bộ kiểm soát ngân sách API 180s và HTTP dispatch timing. |
| `agents-ai-local/src/test/core-resolver.test.mjs` | 26 unit tests cho bộ giải quyết tài liệu lõi 2 tầng. |
| `agents-ai-local/src/test/gemini-ide-grpc.test.mjs` | 12 unit tests cho gRPC client, Protobuf parser và error handling. |
| `agents-ai-local/src/test/jsx-structure.test.mjs` | Bộ unit test kiểm tra AST cấu trúc JSX. |
| `agents-ai-local/src/test/on-demand-documents.test.mjs` | Bộ unit test kiểm tra interface nạp tài liệu theo yêu cầu. |
| `agents-ai-local/src/test/style-semantic-checker.test.mjs` | 6 unit tests cho bộ kiểm tra kiểu dáng và ngữ nghĩa. |
| `plans/ai-source-inventory.json` | Dữ liệu kiểm kê chi tiết 532 section tài liệu. |
| `plans/knowledge-inventory-mapping.md` | Bảng ánh xạ tri thức 25 nhóm quy tắc sang kiến trúc Hybrid. |
| `plans/hybrid-migration-status.md` | Tài liệu xác nhận trạng thái triển khai minh bạch và ranh giới kiểm chứng. |
| `plans/review-toolautoupcontent-core-pilot.md` | Báo cáo đánh giá chi tiết pilot ToolAutoUpContent. |
| `changelog/CHANGELOG_v0.7.13.md` | Nhật ký nâng cấp toàn diện phiên bản v0.7.13. |

### 5.2. Tệp Sửa Đổi (Modified Files)
| Tệp | Mô tả thay đổi |
| :--- | :--- |
| `agents-ai-local/src/brain/sync-manager.js` | Chuẩn hóa nhóm quota Live từ gRPC, loại bỏ fallback snapshot sai lệch sang `ide_quota_unavailable`. |
| `agents-ai-local/src/quota/quota-formatter.js` | Chuẩn hóa số đo live đã xác minh, lọc riêng 3P REST và Gemini gRPC daily, hiển thị trung thực `N/A`. |
| `agents-ai-local/src/providers/gemini/cloud-code-client.js` | Tích hợp phương thức `fetchLiveIdeQuota` qua gRPC client, single-flight và namespace cache 60s. |
| `agents-ai-local/public/dashboard/containers/account-card.js` | Cập nhật hiển thị badge Live/Snapshot và trạng thái Quota trung thực. |
| `agents-ai-local/public/dashboard/containers/ide-quota.js` | Renderer chi tiết quota IDE với nhãn Live, thời gian đếm ngược và trạng thái xác thực. |
| `agents-ai-local/public/dashboard/controllers/accounts.js` | Controller xử lý refresh quota, bảo toàn trạng thái CAS, chống đổi ghim ngoài ý muốn. |
| `agents-ai-local/public/dashboard/utils/utils.js` | Tiện ích định dạng thời gian và nhãn trạng thái quota chuẩn hóa. |
| `agents-ai-local/public/dashboard/index.html` | Thay thế placeholder SVG và RedDog bằng biểu tượng chính thức `agentsfullai-logo.png`, thương hiệu `AgentsFullAI`, thêm cờ cache-busting `?v=0.7.13`. |
| `agents-ai-local/public/dashboard/styles/sidebar.css` | Tinh giản Flat Minimalist: `.logo-box` nền trắng xám `#f1f3f5`, border mờ, `box-shadow: none`, bỏ viền cyan neon, logo 22px căn giữa. |
| `agents-ai-local/src/config/index.js` | Cấu hình hằng số hệ thống, đường dẫn tài liệu tri thức Hybrid và trần ngân sách 180s. |
| `agents-ai-local/package.json` | Bổ sung dependency `@babel/parser` cho bộ kiểm tra AST cú pháp JSX/TSX. |
| `agents-ai-local/package-lock.json` | Khóa phiên bản chuẩn xác cho các gói thư viện mới. |
| `.gitignore` & `agents-ai-local/.gitignore` | Cập nhật quy tắc loại trừ các bản build phân phối, thư mục tạm và state tests. |
| `plans/plan-on-demand-ai-core-documents.md` | Bản kế hoạch chi tiết triển khai kiến trúc tri thức Hybrid 2 tầng (P0–P4: Hoàn thành 100%). |
| `agents-ai-local/src/providers/bounded-api-fetch.js` | Bỏ idle timeout 30s khi có `apiWaitControl`, kích hoạt `start()` đúng lúc socket HTTP gửi đi. |
| `agents-ai-local/src/harness/router.js` | Tích hợp trần 180s không cộng recovery cho API, gắn `trackWorker`, không hủy HTTP request đang bay. |
| `agents-ai-local/src/harness/claude-agentic-runner.js` | Gắn `ApiWaitControl`, hỗ trợ `policy_config.extended_task` (8 turns / 48 tools). |
| `agents-ai-local/src/harness/claude-agentic-context.js` | Context builder tích hợp nạp tài liệu on-demand cho Claude runner. |
| `agents-ai-local/src/harness/codex-app-server-client.js` | Đồng bộ cơ chế timeout và xử lý ngắt kết nối. |
| `agents-ai-local/src/harness/context-pack.js` | Đóng gói `resolved_documents` vào payload của reasoner. |
| `agents-ai-local/src/harness/direct-reasoner-adapter.js` | Hỗ trợ nạp `resolved_documents` cho direct reasoner. |
| `agents-ai-local/src/harness/gemini-adapter.js` | Hỗ trợ nạp `resolved_documents` cho gemini adapter. |
| `agents-ai-local/src/harness/generic-job-lookup.js` | Tra cứu worker liveness theo runtime evidence `hasLocalWorker`. |
| `agents-ai-local/src/harness/policy/budget-policy.js` | Cấu hình trần 180s caller budget cho API transport. |
| `agents-ai-local/src/harness/policy/harness-selector.js` | Tinh chỉnh bộ chọn harness selector. |
| `agents-ai-local/src/checks/runner.js` | Tích hợp kiểm tra `style` và `semantics` vào pipeline kiểm tra tự động. |
| `agents-ai-local/src/mcp/delegate-ai.js` | Hỗ trợ trường `selected_documents` và `workspace_root`. |
| `agents-ai-local/src/mcp/emergency-halt.js` | Gia cố chốt chặn Emergency Halt khi lỗi hoặc timeout. |
| `agents-ai-local/src/mcp/server.js` | Cập nhật JSON schema cho MCP tool `delegate_ai`. |
| `agents-ai-local/src/pool/account-manager.js` | Gia cố bất biến Global Single Sticky và kiểm soát CAS status. |
| `agents-ai-local/src/providers/claude/anthropic-sdk.js` | Tích hợp `ApiWaitControl` vào SDK Anthropic. |
| `agents-ai-local/src/providers/claude/client.js` | Tích hợp `ApiWaitControl` vào Claude client. |
| `agents-ai-local/src/providers/openai/client.js` | Tích hợp `ApiWaitControl` vào OpenAI client. |
| `agents-ai-local/src/providers/gemini/client.js` | Tích hợp `ApiWaitControl` vào Gemini client. |
| `agents-ai-local/src/routes/accounts.js` | Route điểm cuối quản lý tài khoản và quota. |
| `agents-ai-local/src/routes/dashboard.js` | Route phục vụ giao diện Web Dashboard. |
| `AGENTS.md` | Cập nhật bất biến mục 6 & 11, điều khoản timeout 180s, link `CHANGELOG_v0.7.13.md`. |
| `.ai/model-router.md` | Quy chuẩn điều phối model-router với timeout 180s HTTP dispatch và extended task. |
| `changelog/README.md` | Cập nhật mục lục phiên bản bổ sung `v0.7.13` và `v0.7.12`. |
| `agents-ai-local/scripts/run-tests.mjs` | Tích hợp các file test mới vào test runner tổng thể (**446 tests PASS**). |
| Bộ test suites sửa đổi | `gemini-ide-quota.test.mjs`, `claude-agentic-runner.test.mjs`, `project-checks-runner.test.mjs`, `emergency-halt.test.mjs`, `direct-reasoner-adapter.test.mjs`, `codex-harness-contract.test.mjs`, `hybrid-harness-integration.test.mjs`, `server-endpoints.test.js`, `adaptive-policy-engine.test.mjs`, `mcp-checks-tools.test.mjs`. |

---

## 6. Kết Luận & Sẵn Sàng Phát Hành

Phiên bản **v0.7.13** đã hoàn thành xuất sắc và toàn diện 100% các mục tiêu đề ra:
1. **Kiến Trúc Tri Thức 2 Tầng**: Thiết lập kho tri thức Universal Core `ai-core/` độc lập tech-stack, quy chuẩn dự án `.ai/rules/` với nguyên tắc `Proximity Precedence & Conflict Shadowing`.
2. **Bộ Kiểm Tra Tự Động (Harness Checkers)**: AST-based `jsx-structure.js` và Pattern-based `style-semantic-checker.js` chuyển hóa tri thức tài liệu thành rào chắn kiểm tra bằng mã nguồn thực thi.
3. **Phanh Khẩn Cấp Bounded Wait 180s Chuẩn HTTP**: Module `ApiWaitControl` kích hoạt đúng thời điểm socket dispatch, ngân sách chuẩn bị 10s riêng biệt, xóa bỏ idle cutoff 30s khi có wait control để bảo vệ mô hình Extended Thinking.
4. **Runtime Evidence Worker Liveness**: Triệt để tuân thủ Anti-Speculation Lockout (ADR-009) thông qua `active-workers.js` và `hasLocalWorker`.
5. **Mở Rộng Agentic Hữu Hạn**: Hỗ trợ `policy_config.extended_task` (8 turns / 48 tools) cho các bài toán quy mô lớn.
6. **Tái Cấu Trúc Gemini IDE Live Quota gRPC**: Gọi trực tiếp TLS HTTP/2 `daily-cloudcode-pa.googleapis.com`, phân định rạch ròi Live vs Snapshot cũ, hiển thị trung thực `N/A`.
7. **Bản Build Độc Lập**: Đóng gói thành công `AgentsAI-Server.exe` (Node SEA, 91.5 MB) phục vụ phân phối không phụ thuộc môi trường.
8. **Bảo Toàn Bất Biến Toàn Tuyến**: Duy trì nghiêm ngặt **Global Single Sticky**, **Evidence-First Investigation**, **Anti-Speculation Lockout (ADR-009)**.
9. **Chứng Nhận Kiểm Thử Tuyệt Đối**: Toàn tuyến **446/446 tests PASS (100%)** — 0 Fail, 0 Hồi quy (Zero Regression).
