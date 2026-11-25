# 🚀 Nhật Ký Nâng Cấp v0.7.14 — (Đã Chốt Nội Dung)

> **Trạng thái**: Đã chốt nội dung; các thay đổi tiếp theo ghi tại [v0.7.15](./CHANGELOG_v0.7.15.md).
> **Thời gian bắt đầu**: 21/10/2026  
> **Cập nhật**: 26/10/2026 — bổ sung Claude API/Xpiki và tài liệu bảo trì.  
> **Phiên bản trước**: [v0.7.13](./CHANGELOG_v0.7.13.md)  

---

## 1. Tóm Tắt Mục Tiêu & Trọng Tâm Phát Triển

Phiên bản **v0.7.14** tập trung mở rộng khả năng tương thích của hệ sinh thái **AgentsFullAI** trên các môi trường IDE tiêu chuẩn, hoàn thiện bộ công cụ đính kèm tài liệu AI độc lập và tối ưu hóa trải nghiệm soạn thảo:

1. **Phát triển độc lập Extension `model-router-vscode`**: Xây dựng tiện ích mở rộng cho **Google Antigravity trên VS Code tiêu chuẩn** (`agentsfullai-local.model-router-vscode`), vận hành song song và cách ly tuyệt đối với extension Anti IDE cũ.
2. **Cơ chế đính kèm ngữ cảnh chính thức (`antigravity.addContext`)**: Tích hợp lệnh runtime của Google, kiểm tra capability trước khi thực thi, fail-closed an toàn và bảo tồn nguyên tắc draft-only.
3. **Bộ chuẩn hóa khoảng trắng Lexical tự động (`draft-spacing.cjs`)**: Giải quyết triệt để vấn đề double-space của Google Antigravity v1.9.x, thu gọn 2 dấu cách thừa phát sinh sau mention xuống đúng **1 khoảng trắng duy nhất** (`" model-router "` thay vì `" model-router  "`) để người dùng tiếp tục soạn thảo prompt liền mạch.
4. **Kiểm soát phiên CDP và xác thực cây Frame nghiêm ngặt**: Cổng loopback CDP 9338, khớp window ID và đường dẫn workbench, xác minh phả hệ frame (`Page.getFrameTree`), chống duplicate delivery và heartbeat gia hạn lease tự động.
5. **Claude API/Xpiki**: Tương thích Chat Completions, lưu lịch sử qua nhiều job, quan sát cache và giữ worker sau timeout caller; bảo toàn single-send, scope và lease.

---

## 2. Tiến Trình Triển Khai Theo Mốc (Progress Milestones)

### Mốc 1: Phát Triển Độc Lập Extension `model-router-vscode` & Bộ Chuẩn Hóa Khoảng Trắng Lexical
- **Thiết lập ranh giới song song**:
  - Tách bạch hoàn toàn hai extension: Anti IDE cũ (`tools/antigravity-model-router-chat-button/`, port 9337) và VS Code mới ([tools/vscode-model-router/](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/vscode-model-router/), port 9338).
  - Không sửa đè, không gộp ID, không làm xáo trộn cấu hình hiện có.
- **Tích hợp giao diện Flat Minimalist**:
  - File kiểu dáng [layouts/vscode.css](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/vscode-model-router/layouts/vscode.css) sử dụng toàn bộ token biến CSS native của Google (`--card`, `--secondary`, `--foreground`, `--border`).
  - Triệt tiêu hoàn toàn viền cyan neon và animation, đảm bảo phản hồi 0ms.
- **Khắc phục lỗi khoảng trắng thừa hậu tố (`draft-spacing.cjs`) & Đồng bộ toàn tuyến**:
  - Google Antigravity 1.9.x tự động chèn khoảng trắng ở cả tầng host command và Lexical mention insertion, dẫn đến sinh ra 2 dấu cách sau mention (`" model-router  "`).
  - Nâng cấp [draft-spacing.cjs](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/vscode-model-router/draft-spacing.cjs) với cơ chế `tryNormalizeOnce` và polling bất đồng bộ:
    - Bắt đúng thời điểm mention mới xuất hiện trong Lexical state sau IPC.
    - Tìm chính xác node tail của `newMention` qua liên kết đồ thị node (`_nodeMap`).
    - Cắt đúng 1 dấu cách thừa ở sau cùng (`tail.setTextContent(text.slice(1))`), giữ lại đúng 1 khoảng trắng chuẩn soạn thảo (`" model-router "`).
    - Tự động di chuyển con trỏ về sau khoảng trắng đó (`tail.select(1, 1)`) và focus lại editor.
  - **Đồng bộ hóa đa luồng kích hoạt**: Expose `captureSpacing()` & `normalizeSpacing()` trong `composer-session.cjs`; [extension.cjs](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/vscode-model-router/extension.cjs) tự động kích hoạt chuẩn hóa khoảng trắng cho cả **Composer Button, Command Palette và Phím Tắt**.
- **Cấu hình cổng debug linh hoạt (`agentsfullai.vscode.debugPort`)**:
  - Đọc cổng debug động qua cấu hình VS Code (mặc định: `9338`), cải thiện thông điệp lỗi hướng dẫn cấu hình `~/.vscode/argv.json`.
- **Đóng gói VSIX tự động & dọn dẹp sạch sẽ**:
  - Script [package.ps1](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/vscode-model-router/package.ps1) đóng gói `agentsfullai-model-router-vscode-0.1.0.vsix` trực tiếp bằng PowerShell; bổ sung khối `try ... finally` tự động dọn dẹp thư mục staging và file zip trung gian trong `%TEMP%`.
  - Khai báo script kiểm thử tự động `"test"` trong `package.json`.

### Mốc 2: Tối Ưu Hóa Giao Diện & Logic Quota Thẻ Tài Khoản (Account Card Quota Layout)
- **Chuẩn hóa Single-Line Bar khi vắng mặt hạn mức 5h**:
  - Giống cơ chế của GPT: Khi tài khoản không có hạn mức 5 giờ (`has5h = false` hoặc `pct5h === null`), thanh đo Quota tự động thu gọn về đúng **1 line duy nhất** (`quota-col-full` chiếm trọn 100% chiều rộng lưới), loại bỏ cột 5h N/A thừa thãi.
  - Áp dụng bình đẳng và chính xác cho cả OpenAI Codex và Google Gemini trong chế độ IDE lẫn Web.
- **Tối ưu hóa vòng tròn SVG P3 (Claude & GPT 3P Models)**:
  - Khi không có hạn mức 5 giờ: thẻ tài khoản tự động hiển thị **1 line (thanh đo Tuần của Gemini)** song hành cùng **1 vòng tròn SVG (hạn mức Tuần tương ứng của P3)**.
  - Loại bỏ hoàn toàn vòng tròn 5h hiển thị `N/A` khi nhóm 3P không có dữ liệu 5h.
  - Khi có đầy đủ cả 2 hạn mức (5h và Tuần), hệ thống vẫn tự động mở rộng hiển thị trọn vẹn cả 2 thanh đo và 2 vòng tròn.

---

## 3. Các Tính Năng Mới Chi Tiết (Feature Breakdown)

### 3.1. Phân Giải Tài Liệu Project-First & Khóa Chặt Scoped Workspace
- Khi người dùng click dropdown trong composer, [extension.cjs](file:///d:/Quan_ly_server_android/AgentsFullAI/tools/vscode-model-router/extension.cjs) kiểm tra `vscode.workspace.isTrusted` và đối chiếu `workspaceUri` của frame chat với project hiện hành.
- Ngăn ngừa tình trạng nhầm lẫn project trong môi trường multi-root workspace.
- Ưu tiên tài liệu nội bộ trong thư mục project trước (`.ai/rules/` hoặc `.ai/`), chỉ tìm kiếm ở thư mục Core dùng chung khi project không có.

### 3.2. Quản Lý Phiên CDP Loopback Bền Vững (`composer-session.cjs`)
- Kết nối tới cổng debug cục bộ `127.0.0.1:9338`.
- Bốn tầng xác thực nghiêm ngặt:
  1. `isWorkbench`: Đối chiếu đường dẫn workbench HTML với `vscode.env.appRoot`.
  2. `windowId`: Khớp mã định danh cửa sổ giữa log context và `globalThis.vscodeWindowId`.
  3. `chatWorkspace`: Kiểm tra URL iframe chat Google Antigravity (`extensionVariant=vs-code`, `extensionView=true`).
  4. `belongsTo`: Truy vết quan hệ cha-con từ root frame xuống chat frame, chỉ chấp nhận khi phát hiện duy nhất 1 khung chat hợp lệ.
- Heartbeat nhỏ mỗi 4 giây gia hạn lease 16 giây, cơ chế retry backoff tối đa 30 giây khi mất kết nối, dọn dẹp sạch sẽ DOM/listeners/sockets khi deactive.

### 3.3. Thu Gọn Khoảng Trắng Phẫu Thuật Lexical (`draft-spacing.cjs`)
- Hoạt động trực tiếp trên đối tượng `__lexicalEditor` thông qua `api.update({ discrete: true, tag: 'history-merge' })`.
- Kiểm tra tính toàn vẹn: Chỉ thực hiện khi con trỏ ở đúng vị trí sau 2 khoảng trắng phát sinh do chèn mention.
- Tuyệt đối không can thiệp vào các mention cũ, không trim toàn bộ văn bản và bảo tồn 100% nội dung người dùng tự gõ.

### 3.4. Claude API/Xpiki: hội thoại bền vững và thực thi hữu hạn

- **Wire adapter riêng** cho endpoint exact `https://api.xpiki.com/v1/chat/completions`: Bearer auth, SSE, tool/result round-trip và `reasoning_effort`; không đổi adapter native của Mwapi. Sáu mức effort giữ ánh xạ `low, low, medium, high, xhigh, max`.
- **Kiểm tra protocol**: Chỉ chuẩn hóa terminal `stop` chứa tool calls khi ID/tên/JSON đều hợp lệ. Phân biệt lỗi index, type và vượt trần cục bộ; không bỏ call dư, retry hoặc tự đổi nguồn.
- **Lưu session SQLite** qua `xpiki_session: { id, revision }`: history/result commit bằng CAS, scope ràng buộc workspace/chat/account/model/effort/system; replay đúng run không gửi lại API. Job nối dùng request ID mới và chỉ thêm prompt/nguồn bổ sung sau khi job trước `COMPLETED`.
- **Giới hạn từng job**: Mặc định 3 lượt model / 2 lần bổ sung / 16 tools. `extended_task: true` cho phép 8 / 7 / 48, vẫn tối đa 8 tool calls/phản hồi. Không nới context window hoặc cắt history im lặng.
- **Nguồn và checkpoint**: Tái sử dụng nội dung trùng bằng `content_ref`, kiểm chứng hash/range hiện tại. Xpiki có thể trả bằng chứng vắng mặt cho file mới không tồn tại trong batch; source drift, path bị cấm và lỗi I/O vẫn được giữ. Checkpoint thiếu nguồn đóng job/thả lease nhưng không cấp quyền sửa mã hay duyệt review.
- **Caller/worker**: Caller chờ tối đa 180 giây từ dispatch đầu, không reset qua lượt bổ sung. Worker đã dispatch tiếp tục lưu kết quả/lỗi thật. Headers Xpiki có hạn 60 giây; stream thành công có control không bị cắt chỉ vì im lặng 30 giây.
- **Cache và chẩn đoán**: Giữ độc lập read/creation counters; thiếu số liệu là unknown. Tách input thường với cache đọc, không tính trùng total và không suy ra tiền tiết kiệm. TTL chưa xác nhận để null; không chuyển cache control Anthropic hay thêm keepalive trả phí. Telemetry chỉ lưu trường đã lọc, không chứa prompt, credential hoặc địa chỉ mạng.
- **Dashboard và kiểm thử**: Vô hiệu hóa/chặn “Chat mới” cho API bằng `API_SESSION_RESET_UNSUPPORTED`; reset Web vẫn được hỗ trợ. Test recovery dùng đồng hồ giả lập, không tăng timeout nghiệp vụ.

Hợp đồng chi tiết nằm trong [hướng dẫn tích hợp Xpiki](../agents-ai-local/docs/xpiki-chat-completions.md)
và [ghi chú bảo trì](../agents-ai-local/docs/xpiki-session-maintenance.md). JSDoc giữ hợp đồng hàm và các ranh giới dễ sửa nhầm; nội dung lặp được gom vào tài liệu.

---

## 4. Ma Trận Kiểm Thử & Xác Nhận Thực Nghiệm

Toàn bộ các bộ kiểm thử của `tools/vscode-model-router/` đều đạt kết quả tuyệt đối:

| Nhóm Kiểm Thử | Tệp Kiểm Thử | Kết Quả | Trách Nhiệm Xác Thực |
| :--- | :--- | :---: | :--- |
| **An toàn đính kèm** | `test.cjs` | **PASS** | Kiểm tra manifest, logo binary hash, QuickPick, addContext, mock file resolution, workspace trust, group handling. |
| **Phiên & Vòng đời** | `session-test.cjs` | **PASS** | Kiểm tra workbench URL, window ID, frame ancestry, dedup, busy guard, cleanup sockets/timers. |
| **Khoảng trắng Lexical** | `spacing-test.cjs` | **PASS** | Kiểm tra thu gọn 2 space thành 1 space, bảo toàn caret và text liền kề, xử lý selection null và edge cases. |
| **Hiệu năng Renderer** | `renderer-performance.cjs` | **PASS** | 50 chu kỳ mở/đóng menu cấp phát 0 DOM mới, 1000 mutation text tốn 0 scan thừa. |
| **Danh mục quy chuẩn** | `instruction-catalog.cjs` | **PASS** | Nhóm 'Khác' không thể đính kèm, 5 tài liệu con phân giải chính xác Project-first -> Core-fallback. |

**Bổ sung Claude API/Xpiki (26/10/2026):**

| Phạm vi | Bằng chứng đã ghi nhận |
| :--- | :--- |
| Backend cục bộ, trước đợt tài liệu | `node scripts/run-tests.mjs`: **586/586 PASS**; gồm reset API/Web và recovery với clock giả lập. |
| Hợp đồng Xpiki/nguồn, đợt tài liệu | **57/57 test tập trung PASS**; 18 tệp JS giữ nguyên AST/token thực thi và đạt kiểm tra cú pháp. |
| Sử dụng API thật | Nối phiên qua hai job; job mở rộng hoàn tất với **7 lượt model / 26 tool calls**, có **143.872 cache-read tokens** được báo qua hai lượt; worker lưu được kết quả sau caller timeout. |

Các mốc trên không chứng minh mọi request đều cache hit, TTL cụ thể hoặc độ ổn định dài hạn.
Lượt 503 upstream trước đó vẫn được lưu là lỗi; session không tự unlock/retry. Review hiện còn hai điểm chờ xử lý ở mục 7.

---

## 5. Danh Mục Tệp Thay Đổi & Bàn Giao

### 5.1. Tệp Mới Bổ Sung (New Files)
| Tệp / Thư mục | Mô tả chức năng |
| :--- | :--- |
| `tools/vscode-model-router/package.json` | Khai báo metadata extension `model-router-vscode` (v0.1.0), icon chính thức và commands. |
| `tools/vscode-model-router/extension.cjs` | Host extension controller, xử lý workspace trust, project scoping và gọi `antigravity.addContext`. |
| `tools/vscode-model-router/composer-session.cjs` | Bộ quản lý phiên CDP 9338, xác thực frame ancestry và điều phối chèn button. |
| `tools/vscode-model-router/draft-spacing.cjs` | Adapter chuẩn hóa khoảng trắng Lexical, thu gọn double-space xuống 1 khoảng trắng duy nhất. |
| `tools/vscode-model-router/layouts/vscode.css` | Tệp định kiểu Flat Minimalist sử dụng CSS variables native của Google Antigravity. |
| `tools/vscode-model-router/package.ps1` | Script PowerShell tự động đóng gói file `.vsix` chuẩn mực. |
| `tools/vscode-model-router/README.md` & `MAINTENANCE.md` | Tài liệu kỹ thuật, ranh giới kiến trúc và hướng dẫn bàn giao chi tiết. |
| `tools/vscode-model-router/test.cjs` | Unit test an toàn đính kèm và kiểm tra manifest. |
| `tools/vscode-model-router/session-test.cjs` | Unit test xác minh window ID, frame ancestry và socket cleanup. |
| `tools/vscode-model-router/spacing-test.cjs` | Unit test kiểm tra thuật toán chuẩn hóa khoảng trắng Lexical. |
| `tools/vscode-model-router/verify-live.cjs` & `verify-spacing-live.cjs` | Script kiểm chứng trực tiếp trên môi trường live. |
| `tools/vscode-model-router/assets/agentsfullai-logo.png` | Biểu tượng thương hiệu chính thức 368 KiB. |
| `tools/vscode-model-router/extension.vsixmanifest` & `[Content_Types].xml` | Metadata đóng gói VSIX tiêu chuẩn. |
| `changelog/CHANGELOG_v0.7.14.md` | Nhật ký nâng cấp phiên bản v0.7.14. |
| `agents-ai-local/src/providers/claude/xpiki-chat-client.js`, `xpiki-protocol-evidence.js` | Wire adapter Xpiki và telemetry protocol đã lọc. |
| `agents-ai-local/src/harness/xpiki-session.js` | Lịch sử SQLite, scope/revision, CAS và replay cùng run. |
| `agents-ai-local/src/test/xpiki-chat-client.test.mjs`, `xpiki-session.test.mjs` | Hồi quy wire/cache, continuation, checkpoint, timeout và chống gửi trùng. |
| `agents-ai-local/docs/xpiki-chat-completions.md`, `xpiki-session-maintenance.md` | Hướng dẫn tích hợp và hợp đồng bảo trì. |

### 5.2. Tệp Sửa Đổi (Modified Files)
| Tệp | Mô tả thay đổi |
| :--- | :--- |
| `changelog/README.md` | Thêm mục lục phiên bản v0.7.14 vào đầu danh sách. |
| `AGENTS.md`, `.ai/model-router.md` | Bổ sung hợp đồng continuation và liên kết tài liệu bảo trì. |
| `agents-ai-local/public/dashboard/containers/account-card.js`, `controllers/accounts.js`, `src/routes/accounts.js` | Hiển thị quota theo phạm vi đã mô tả và chặn reset API gây hiểu nhầm. |
| `agents-ai-local/src/db/client.js`, `src/harness/router.js`, `src/mcp/` | Schema session và admission/lifecycle/continuation giữa Router với MCP. |
| `agents-ai-local/src/harness/claude-agentic-runner.js`, `claude-context-delivery.js`, `context-coverage.js`, `tools/` | Ngân sách, ledger, nguồn hiện tại, absence và checkpoint. |
| `agents-ai-local/src/providers/api-wait-control.js`, `bounded-api-fetch.js`, `claude/prompt-cache.js` | Tách caller/worker, timeout transport và ngữ nghĩa cache usage. |
| `agents-ai-local/src/test/claude-agentic-tools.test.mjs`, `context-coverage.test.mjs`, `api-usage-policy.test.mjs`, `system-harness-regression.test.mjs` | Hồi quy nguồn/file vắng mặt, reset API/Web và timer ổn định. |

---

## 6. Kết Luận & Đánh Giá
- Tiện ích mở rộng `model-router-vscode` đã vận hành độc lập, ổn định và an toàn trên môi trường Google Antigravity VS Code.
- Vấn đề khoảng trắng thừa ở hậu tố đã được giải quyết triệt để thông qua cơ chế polling bắt mention và thu gọn phẫu thuật tại Lexical editor, bảo đảm văn bản luôn có đúng **1 khoảng trắng** chuẩn mực để người dùng soạn thảo prompt.

## 7. Điểm review còn chờ xử lý

Review chỉ đọc so với `origin/main` phát hiện hai lỗi P2, chưa sửa trong đợt tài liệu:

- `agents-ai-local/src/harness/claude-context-prefetch.js`: bỏ sót đường dẫn có ngoặc bao ngoài như `(src/module.js)` hoặc `[src/module.js]`.
- `agents-ai-local/src/routes/accounts.js`: khi sửa tài khoản exact mà request bỏ `api_endpoint_exact`, nhánh legacy có thể cắt slash cuối nhưng DB vẫn giữ cờ exact.
