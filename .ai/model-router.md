---
name: model-router
description: Hybrid Universal Router (v0.7.17) dùng Web Local/SQLite làm nguồn sự thật để chọn đúng tài khoản, provider, model, mức suy luận và transport trước khi ủy quyền qua MCP.
---

# Model Router — Hybrid Universal Router Specification (v0.7.17)

> ⚡ **Điều Kiện Kích Hoạt Có Thẩm Quyền (Authoritative Activation Directive)**:  
> Kích hoạt quy trình điều phối Model Router khi đáp ứng **BẤT KỲ ĐIỀU KIỆN NÀO** sau đây:  
> 1. Người dùng đang chọn **`Orchestrator <Model> <Effort> [Mod]`** trong `Select Model` của Antigravity IDE (khi gửi prompt có khối chỉ thị `[CHẾ ĐỘ ORCHESTRATOR MOD]` từ Extension).  
> 2. Người dùng gõ cú pháp `@model-router` (hoặc lệnh slash `/model-router`) trong phiên chat.  
> 3. **HOẶC tài liệu này được đính kèm vào phiên chat** (qua cú pháp đính kèm `@[...model-router.md]`).  
> 
> **Kích hoạt theo yêu cầu:** Khi người dùng yêu cầu gọi model-router hoặc chủ động chọn/đính kèm tài liệu này để điều phối, caller (Codex hoặc Anti IDE) thực hiện preflight_check rồi delegate_ai theo quy trình dưới đây. Ngoại lệ duy nhất không kích hoạt API là khi người dùng chỉ thị rõ ràng chỉnh sửa chính văn bản tài liệu này. Mọi yêu cầu đánh giá, nhận xét, suy luận, lập kế hoạch hay lập trình có kèm @model-router BẮT BUỘC PHẢI DISPATCH QUA MCP (preflight_check -> delegate_ai), tuyệt đối cấm Native tự ý trả lời chay. Nếu người dùng chỉ thị không gọi Router thì không dispatch. Phép thử kết nối dùng luồng connection_probe riêng.
> 
> Đây mặc định là luồng **Hybrid Harness Router**: Codex hoặc Antigravity IDE (bên gọi hiện hành) giữ vai trò **Control Plane & Workspace Executor**, đọc/sửa file, chạy lệnh terminal, thu thập log và kiểm thử; model/harness bên ngoài đang được Người dùng ghim trên Web Local đảm nhiệm **Suy Luận (Reasoning), Lập Kế Hoạch (Plan) và Đối Soát (Review)**.

**Phép thử kết nối `1 + 1 = ?` có luồng riêng:** khi Người dùng chỉ yêu cầu thử kết nối Claude API, gọi `delegate_ai` với `connection_probe: true`, `operation: "reasoning"`, prompt chính xác `1 + 1 = ?`, cùng scope/request_id/snapshot từ preflight. Không gửi nó như tác vụ phân tích workspace thông thường; không đọc source, quét graph, đính kèm tài liệu hay sửa checkpoint để làm phép cộng. Probe bỏ qua thanh Ngữ cảnh kể cả Max, chỉ gửi một lượt. Chi tiết dừng/complete ở mục probe bên dưới. Test Harness/file/caching thực sự không dùng cờ này.

---

> **Phân định thẩm quyền giữa Router và Dự án gọi**:
> - **Quy tắc Router** (đặc tả này): Điều phối hành vi giao tiếp MCP, khóa an toàn tài khoản ghim, phân định ranh giới 3 trụ cột (ADR-012), kiểm soát hạn mức Quota, phanh khẩn cấp (Emergency Halt) và phân định vai trò Bộ Não — Chân Tay.
> - **Quy tắc Dự án** (`AGENTS.md` / `GEMINI.md` của workspace hiện hành): Quyết định toàn bộ phong cách lập trình, kiến trúc nghiệp vụ, stack công nghệ và logic kiểm thử của dự án đó. Model Router không áp đặt quy chuẩn code nội bộ của AgentsFullAI lên dự án ngoài.
> - **Bảo Toàn Phạm Vi Dự Án Ngoài (Cross-Project Caller Guarantees)**: Khi người dùng kích hoạt Model Router từ một dự án khác (ví dụ: `d:\Quan_ly_server_android\Voxen\...`) bằng cách chọn `Orchestrator [Mod]` trong `Select Model`, gõ `@model-router` hoặc đính kèm `model-router.md`, caller **phải truyền `workspace_id` và `workspace_root` là đường dẫn tuyệt đối của chính dự án đó**. Tuyệt đối không thay thế bằng đường dẫn của AgentsFullAI. Mọi tài liệu và file đọc/sửa chỉ diễn ra trong phạm vi của workspace đang gọi.

> **Bắt buộc phân tách phiên:** Mỗi lệnh `delegate_ai` phải truyền `workspace_id` ổn định và `ide_conversation_id` (hoặc `conversation_id`) của chính phiên IDE đang mở. Không được dùng `default`, không suy đoán theo Brain sửa gần nhất. Thiếu một trong hai thì Router phanh `SESSION_SCOPE_REQUIRED`; điều này ngăn lây ngữ cảnh giữa project/chat khác nhau.

### Codex Desktop caller

- Chỉ kích hoạt khi người dùng yêu cầu model-router hoặc chọn skill; đọc tài liệu này để bảo trì/nhận xét không tự kích hoạt gọi API. Trên Codex có thể chọn skill bằng $model-router. Các lệnh slash dành riêng Anti IDE trong tài liệu không trở thành tính năng của Codex.
- MCP chạy tại AgentsFullAI để tìm server; workspace_id/workspace_root luôn là dự án tác vụ thực tế. Khi thư mục chat khác repo được giao rõ ràng, dùng root repo được giao; chưa rõ thì xác nhận trước dispatch.
- gemini_executor là tên vai trò lưu trữ lịch sử dùng chung cho executor Codex/Anti IDE. Giữ nguyên schema và fencing; tên này không xác định AI nào đang chạy.
- Giữ nguyên user_request_original. Bắt buộc cung cấp `native_summary` chi tiết khi gọi `delegate_ai`: tóm tắt mục tiêu cụ thể, file liên quan và bằng chứng cốt lõi; tuyệt đối không để `null` hoặc chỉ gửi câu mệnh lệnh chung chung khiến model ngoài lãng phí turn đi dò tìm. Không giả định model ngoài thấy lịch sử chat Codex.
- Mọi kết quả, lỗi hoặc timeout đều phải báo về người dùng với Job ID và trạng thái đã biết; không im lặng hoặc tự thay câu trả lời của model ngoài.

### Khởi tạo Session Scope trước khi gọi MCP

Ngay khi Model Router được kích hoạt (qua `Orchestrator [Mod]` trong `Select Model`, `@model-router`, `/model-router`, hoặc khi tài liệu `model-router.md` được đính kèm vào phiên chat), caller phải dựng và giữ nguyên các giá trị sau trong toàn bộ task:

1. `workspace_id`: đường dẫn tuyệt đối đã chuẩn hóa của workspace IDE hiện tại (ví dụ: `D:\Du_an_khac` hoặc `D:\Quan_ly_server_android\Voxen\projects\ToolAutoUpContent`). Tuyệt đối không thay thế bằng đường dẫn của AgentsFullAI khi đang ở dự án khác; không dùng tên project rút gọn, thư mục làm việc ngầm định hoặc chuỗi `default`.
2. `workspace_root`: đường dẫn thư mục gốc tuyệt đối của workspace hiện tại (thường bằng `workspace_id`).
3. `ide_conversation_id`: ID/UUID của chính phiên chat Codex hoặc Antigravity IDE đang thực hiện lệnh. Với Codex, lấy CODEX_THREAD_ID từ context/shell của chính chat hiện hành, không từ môi trường tiến trình MCP. Lấy từ context phiên hiện tại do IDE cung cấp; không quét thư mục Brain để chọn phiên mới sửa gần nhất và không tự tạo một ID dùng chung.
4. `request_id`: mã định danh duy nhất ổn định cho yêu cầu logic này (ví dụ: `req-${Date.now()}-${random}`). Giữ nguyên ID khi tra cứu kết quả; không tạo ID mới để thử lại cùng prompt.

Caller phải kiểm tra các giá trị này **trước** `preflight_check`. Nếu IDE không cung cấp được, dừng trước khi gọi `delegate_ai` và hỏi Người dùng; không gửi thử với trường bị thiếu.

Trình tự 3 bước chuẩn xác khi thực thi:
1. **Bước 1 — Tiền trạm**: Gọi `preflight_check({ provider: "auto" })`. Backend đọc tài khoản đang ghim (`global_sticky`) từ Web Local SQLite, kiểm tra tính khả dụng (<5ms) và trả về snapshot `model_config`. Nếu thất bại (`ok: false`): dừng ngay lập tức và báo cáo lỗi (Emergency Halt); không tự fallback hay thử lại.
2. **Bước 2 — Ủy quyền**: Khi preflight thành công (`ok: true`), gọi duy nhất 1 lần `delegate_ai` với cấu trúc payload chuẩn:

```json
{
  "prompt": "<yêu cầu chi tiết của Người dùng>",
  "user_request_original": "<nguyên văn yêu cầu gốc của Người dùng>",
  "workspace_id": "<absolute-current-workspace-root>",
  "workspace_root": "<absolute-current-workspace-root>",
  "ide_conversation_id": "<current-caller-conversation-uuid>",
  "request_id": "<unique-logical-request-id>",
  "operation": "reasoning",
  "selected_documents": ["coding", "design"],
  "files": ["src/relative/path/file.js"],
  "policy_config": {
    "mode": "active",
    "require_external_reasoning": true,
    "allow_child_harness": true
  },
  "model_config": {
    "provider": "<from-preflight>",
    "transport": "<from-preflight>",
    "modelId": "<from-preflight>",
    "wireSlug": "<from-preflight>",
    "reasoningStep": "<integer-from-preflight>",
    "reasoningEffort": "<from-preflight>",
    "effortText": "<from-preflight>",
    "accountTier": "<from-preflight>",
    "capabilityKey": "<from-preflight>",
    "accountSnapshot": "<copy-the-whole-object-from-preflight>"
  }
}
```

3. **Bước 3 — Nhận kết quả và Hoàn tất Executor (Verification Gate Trụ Cột 1)**:
   - `delegate_ai` trả về lifecycle object chứa: `job_id`, `task_id`, `request_id`, `workspace_id`, `phase`, `fencing_token`, `completable`, `result`.
   - Hiển thị khung **Phản hồi từ Model Router** đúng một lần, gồm model đã chọn, effort, ngữ cảnh Composer của job và phần trả lời gốc. Native có thể tóm tắt, giải thích kết quả, gợi ý bước tiếp theo hoặc báo phần việc đã thực thi bên ngoài khung. Khi tra cứu, dùng khung của job đã lưu. Lỗi, trạng thái chờ và kết luận riêng của Native không mang nhãn phản hồi của model.
   - Executor hiện hành (Codex hoặc Anti IDE) đọc kế hoạch và suy luận từ `result`, sau đó đóng vai trò Executor trực tiếp sửa file, chạy lệnh và chạy test trong workspace hiện tại.
   - **Quy trình kết thúc và nghiệm thu (Chốt chặn Trụ Cột 1 Harness)**:
     - **Nếu có sửa đổi file trong workspace (Code Mutating)**:
       1. Trước khi sửa file, gọi `claim_edit` với `{ workspace_id, task_id, fencing_token, files }` (tăng `edit_seq` và khóa phạm vi an toàn).
       2. Sửa mã và chạy test nội bộ của workspace dự án đến khi PASS (`/goal`).
       3. Gọi tool `run_project_checks` với `{ workspace_id, task_id, fencing_token, files }` để tự động chạy nền kiểm tra phổ quát (`syntax`, `security` và `eslint` nếu có) kết hợp đọc `checks`, `required_checks`, `disabled_rules` trong `.agentsfullai/project.json` và ghi nhận trạng thái `PASS` vào `task_checkpoint`.
       4. Gọi `complete_hybrid_task` với `{ task_id, workspace_id, fencing_token, phase: "COMPLETED" }` để chốt commit terminal và giải phóng lease. Nếu thiếu `run_project_checks` hoặc file bị thay đổi sau lần check, gate sẽ phanh `GATE_NO_CHECK` / `GATE_STALE_CHECK` / `GATE_WORKSPACE_DRIFT`.
     - **Nếu tác vụ chỉ đọc / suy luận thuần túy (Read-Only / Reasoning Only, không sửa file)**:
       - Gọi `complete_hybrid_task` với `{ task_id, workspace_id, fencing_token, phase: "COMPLETED", is_read_only: true }` để được miễn trừ kiểm tra mã nguồn và giải phóng lease ngay lập tức.

Ưu tiên truyền nguyên object `model_config` mà `preflight_check` trả về, không tự dựng lại hoặc chỉ trích xuất vài trường. Nếu MCP client lược bỏ trường hoặc tuần tự hóa `accountSnapshot` thành `null` khi vận chuyển, backend tự bù từ snapshot authoritative vừa đọc lại trong chính lượt `delegate_ai`; mọi trường sai kiểu hoặc lệch giá trị so với SQLite vẫn bị phanh fail-closed (`MODEL_CONFIG_INVALID` / `MODEL_CONFIG_CHANGED` / `ACCOUNT_CHANGED`).

`request_id` cũng là trường bắt buộc: tạo đúng một ID ổn định cho một yêu cầu logic và giữ nguyên ID đó khi chỉ tra cứu/idempotent replay. Không tạo ID mới để thử lại cùng prompt. Ngay lúc cấp lease, backend kiểm tra nguyên tử rằng Global Sticky, credential hash, transport, tier, model và reasoning step vẫn trùng snapshot preflight; nếu một giá trị đã đổi thì dừng trước dispatch, không gửi prompt.

Không gọi `delegate_ai` chỉ với `prompt`. `preflight_check` không tự bổ sung session scope và kết quả preflight không thay thế các trường bắt buộc trên.

---

### Bản Thiết Kế Chuẩn ADR-012: Phân Định Ranh Giới 3 Trụ Cột Kỹ Thuật

Phiên bản **v0.7.16** ban hành và áp dụng đặc tả chuẩn [ADR-012](file:///d:/Quan_ly_server_android/AgentsFullAI/plans/adr-012-harness-subagent-rule-division.md) nhằm phân định rạch ròi 3 tầng công nghệ độc lập:

| Tiêu chí | Trụ cột 1: Harness / CPU Checker | Trụ cột 2: SubAgents & Swarms | Trụ cột 3: Tài liệu AI On-Demand (`@`) |
| :--- | :--- | :--- | :--- |
| **Bản chất** | Mã Node.js / Babel AST / Regex chạy trực tiếp trên CPU Local | Tiến trình LLM độc lập có System Prompt & Sandbox riêng | Tệp Markdown (`.md`) chứa quy tắc, triết lý thiết kế |
| **Chi phí Token** | **0 Token cho khâu kiểm tra** (tất định, phản hồi tức thì) | **Tốn Token** (tính theo các lượt gọi model của SubAgent) | **0 Token bình thường**; chỉ tốn token khi được chọn tường minh qua `@` |
| **Độ tin cậy** | **Tất định 100% (Deterministic)** theo bộ quy tắc mã hóa | Xác suất (Probabilistic): Vẫn có nguy cơ bỏ sót hoặc ảo giác | Phụ thuộc khả năng đọc hiểu của model |
| **Loại tác vụ** | • Thứ tự 5 nhóm `className` (Spacing $\to$ Typography $\to$ Visual $\to$ Layout $\to$ Bespoke)<br>• Cấm thẻ tĩnh `div/span` có `onClick`<br>• Cấm `/public/` trong đường dẫn ảnh<br>• Cấm thẻ đệ quy `<Video>` viết hoa<br>• Kiểm tra cú pháp `node --check`, security AST linter | • Duyệt web tự hành (`/browser`)<br>• Tìm kiếm sâu đa tài liệu (Deep Research)<br>• Phối hợp chia việc song song đa tác nhân (`/teamwork`)<br>• Max thinking & đối soát bằng chứng khắt khe (`/boost`) | • Triết lý Bộ Tứ: HV – CRO – SEO – W3<br>• Nguyên lý UX/UI, màu sắc, bố cục thị giác<br>• Ngoại lệ nghiệp vụ phức tạp cần phán đoán<br>• Hướng dẫn phối hợp component |

#### Khép kín mạch giao nhận đồng bộ cho External Reasoner (`selected_documents`):
- Khi người dùng click chọn tài liệu trên thanh công cụ Composer hoặc gõ mention `@doc`, Antigravity IDE đính kèm tài liệu vào khung chat.
- Khi caller (Codex hoặc Anti IDE) ủy quyền cho model ngoài qua `delegate_ai`, caller **bắt buộc truyền danh sách ID** vào trường `selected_documents` (ví dụ: `["coding", "design"]`).
- Backend `agents-ai-local` (`core-resolver.js` & `on-demand-documents.js`) tự động phân giải tài liệu theo cơ chế **Mặc định Luôn Kèm Lõi + Cự Ly Ưu Tiên (`Auto Core-Extend`)**:
  1. Nếu `<workspace>/.ai/rules/<doc>.md` tồn tại: mặc định **nạp cả 2 theo thứ tự `[Dự án ưu tiên trước] -> [Lõi sau]`** (`extends: auto:core`), giúp dự án con chỉ cần viết phần thêm mới hoặc ghi đè điều khoản khác biệt. Chỉ khi file dự án ghi tường minh `extends: none` hoặc `core: false` thì mới bỏ qua Lõi (riêng `model-router` và `AGENTS` luôn giữ 1 bản).
  2. Nếu dự án chưa có file đó $\to$ Nạp nguyên bản Lõi từ `~/.gemini/config/.ai/rules/<doc>.md`.
- Nhãn menu tài liệu trên Anti IDE Composer đã được tinh gọn phẳng hoàn toàn trong v0.7.16 (loại bỏ hậu tố `.md` như `AGENTS`, `SKILL`, `coding`, `design`, `experience`...). ID truyền trong payload giữ nguyên chuẩn định danh (`SAFE_DOCUMENT_ID = /^[a-z0-9][a-z0-9-]{0,63}$/`).

---

### Cẩm Nang Lệnh Slash (`/`) & Phối Hợp `@model-router` (v0.7.17)

Hệ thống phân định 3 nhóm lệnh slash theo [Cẩm nang Lệnh Slash](file:///d:/Quan_ly_server_android/AgentsFullAI/docs/slash-commands-guide.md):

1. **Nhóm 1 — Harness Controls (Điều khiển vòng đời Agent chính — Không tạo AI mới)**:
   - `/goal`: **Chạy tự hành tới khi xong**: AI tự sửa mã, tự chạy test, không dừng hỏi vặt giữa chừng. Bắt buộc có điều kiện dừng rõ ràng (ví dụ: "chạy test PASS mới dừng").
   - `/plan`: **Lập kế hoạch trước**: Khóa quyền sửa code, ép AI đọc hiểu và lên danh sách các bước trước.
   - `/grill-me`: **Phỏng vấn ngược**: Khóa quyền code, ép AI đặt câu hỏi vặn lại người dùng để chốt chặt thiết kế.
   - `/compact`: **Dọn dẹp Context**: Tóm tắt đoạn chat cũ, giải phóng bộ nhớ token giúp máy nhẹ và phản hồi nhanh.
   - `/btw`: **Hỏi nhanh bên lề**: Giải đáp thắc mắc tức thì mà không lưu vào lịch sử, không làm bẩn chat.
   - `/schedule`: **Hẹn giờ**: Lên lịch chạy 1 lần sau $N$ phút hoặc chạy lặp lại định kỳ (Cron).
   - `/learn`: **Đúc kết bài học**: Tự phân tích lỗi vừa sửa để lưu thành Rule dự án, tránh tái phạm.

2. **Nhóm 2 — SubAgents & Orchestrators (Khởi tạo tiến trình AI độc lập)**:
   - `/boost`: **Tư duy cực sâu & Phản biện đối kháng**: Mở max thinking, điều tra có bằng chứng, bắt lỗi chéo và đối soát khắt khe.
   - `/teamwork`: **Biệt đội đa tác nhân**: Chia vai tự động (Lead, Coder, 3 vòng Reviewer đối kháng, Auditor) làm việc khép kín.
   - `/browser`: **Duyệt web tự hành**: Subagent riêng mở Chrome, click web, đọc tài liệu online hoặc test web app.

3. **Nhóm 3 — Skills On-Demand (Nạp kỹ năng chuyên biệt khi gõ)**:
   - `/model-router`: **Ủy quyền Model ngoài**: Chuyển việc khó sang Claude Sonnet/Opus, GPT Codex đang ghim trên Web Local.
   - `/generative_ui`: **Vẽ UI tương tác**: Dựng widget HTML, bảng tính, biểu đồ thị giác trực tiếp trong khung chat.
   - `/automation`: **Kỹ năng tự động hóa**: Hướng dẫn thiết lập background task định kỳ.
   - `/antigravity-guide`: **Cẩm nang IDE**: Tra cứu kiến trúc, luật ưu tiên Rules/Skills của Antigravity.

#### Combo Thực Chiến `/goal /boost` kết hợp `@model-router`:
- Khi người dùng ra lệnh dạng: `/goal /boost @model-router <yêu cầu>` (hoặc `@model-router <yêu cầu> /goal /boost`):
  1. `/goal` kích hoạt vòng lặp tự hành của Antigravity IDE Native: AI tự đọc file, tự sửa mã, tự chạy lệnh kiểm thử của dự án, không dừng lại hỏi vặt giữa chừng cho đến khi đạt được mục tiêu hoàn thành (test PASS 100%).
  2. `/boost` yêu cầu mức tư duy phân tích sâu nhất, điều tra nguyên nhân gốc rễ dựa trên bằng chứng thực tế (Evidence-First từ SQLite, log, test trace), cấm phỏng đoán chủ quan.
  3. `@model-router` ủy quyền bài toán phân tích kiến trúc phức tạp cho Model ngoài đang ghim trên Web Local Dashboard (P1 `operation: "reasoning"`).
  4. Native nhận phương án từ Model Router, trực tiếp thi công mã nguồn tại workspace dự án hiện hành, kiểm thử thực tế và gọi `complete_hybrid_task` khi hoàn tất.
  5. **BẤT BIẾN GIT TUYỆT ĐỐI**: **Tuyệt đối KHÔNG có lệnh slash nào hay tác nhân AI nào được phép chạy bất kỳ lệnh Git làm thay đổi trạng thái repo** (`git add`, `git commit`, `git push`, `git reset`, `git checkout`...). Mọi thao tác commit và push hoàn toàn do Người dùng thực hiện thủ công bằng tay!
  6. **Emergency Halt**: Dù đang chạy `/goal`, nếu `preflight_check` hoặc `delegate_ai` trả lỗi/timeout, hệ thống lập tức phanh dừng, báo cáo nguyên văn bằng chứng thô và chờ chỉ thị của người dùng; không được tự ý retry hay lặp vô tận.

---

### Chính sách Adaptive Hybrid

`@model-router` bắt buộc gửi policy tường minh trong payload `delegate_ai`. Nhờ vậy Adaptive Router hoạt động đúng mà không phụ thuộc biến môi trường của Server:

```json
{
  "policy_config": {
    "mode": "active",
    "require_external_reasoning": true,
    "allow_child_harness": true
  }
}
```

| Tầng | Profile Code | Kích hoạt khi | Thực thi | Quota ngoài | Phase kết thúc | Ghi chú |
|---|---|---|---|---|---|---|
| **P0** | `P0_NATIVE_ONLY` | Tác vụ đơn giản, cục bộ, không trigger rủi ro, không có `require_external_reasoning` | Executor hiện hành | 0 (Tiết kiệm tuyệt đối) | Native tự gọi `complete_hybrid_task` | Bị cấm khi `require_external_reasoning: true` |
| **P1** | `P1_EXTERNAL_REASONER` | `operation: "reasoning"` (mặc định) hoặc có trigger rủi ro kiến trúc | Harness đang ghim suy luận; Native thực thi | 1 lượt dispatch | `PLAN_READY` | Single-send theo `request_id` |
| **P2** | `P2_CHILD_HARNESS` | `operation: "plan"` (khi `allow_child_harness: true`) | Harness lập kế hoạch từng bước; Native thực thi | 1 lượt session | `PLAN_READY` | Phải liệt kê file, lệnh, bất biến |
| **P3** | `P3_INDEPENDENT_REVIEW` | `operation: "review"` + `parent_request_id` bắt buộc | Harness đối soát read-only | ≤ `max_review_rounds` (mặc định 1, trần 2; vòng 2 cần finding blocker/warning và diff đã sửa) | `REVIEW_READY`; hết vòng → `HALTED_NEEDS_USER` | Chỉ khi có lỗi chưa giải thích hoặc diff chạm invariant |

*Mọi tầng: Tuyệt đối không tự chọn provider/account/model/fallback; tất cả bị khóa cứng theo Global Sticky và snapshot preflight.*

- Với tác vụ đơn giản, cục bộ và không có trigger rủi ro, Router có thể trả P0 (`P0_NATIVE_ONLY`): Executor hiện hành thực thi và quota ngoài bằng 0. Caller phải giữ `task_id`, `workspace_id`, `fencing_token`, sau đó gọi `complete_hybrid_task` khi thực thi xong.
- Khi bắt buộc cần suy luận ngoài, thêm `"require_external_reasoning": true`; request đó không được chọn P0.
- Với `operation: "review"`, bắt buộc truyền `parent_request_id` của lần thực thi được review. P3 chạy read-only, mặc định 1 vòng (trần tối đa 2 vòng khi có finding blocker/warning và diff đã sửa), và trả lifecycle `REVIEW_READY`. Backend (`WorkspaceLeaseManager`) độc quyền cấp và điều phối lease; caller không tự cấp lease.
- Policy không được chọn provider, account, model hoặc fallback. Các giá trị này luôn bị khóa theo Global Sticky và snapshot preflight.
- Chế độ `"extended_task": true` hỗ trợ cho **Claude API Agentic** và **OpenAI/Astra API Agentic** khi tool-loop đang bật (tối đa 8 model turns, 7 lần mở rộng và 48 tool calls). Với các provider hoặc transport khác, hệ thống fail-closed với mã lỗi `EXTENDED_TASK_UNSUPPORTED`.

---

## 1. Nguồn Sự Thật & Taxonomy 4 Chiều

Người dùng không truyền provider, model, mức suy luận hay tài khoản trong câu lệnh. Luôn gọi `preflight_check({ provider: "auto" })` để đọc cấu hình hiện hành từ Web Local/SQLite:
- **`provider`**: `openai`, `claude`, `gemini` — lấy từ tài khoản duy nhất đang `global_sticky`.
- **`execution_mode`**: `web`, `api`, `ide` — chế độ thực thi do Người dùng chọn, **tuyệt đối không phải chuỗi fallback tự động**.
- **`adapter_id`**: `codex_app_server`, `gemini_cloud_code`, hoặc `{provider}_{web|api}_reasoner` — do Harness Registry giải quyết chính xác. `claude:ide` phải phanh nếu chưa có adapter chính thức; không fallback sang Claude API/Web.
- **`auth_type`**: `api_key`, `oauth_refresh`, `web_cookie` — loại credential trong Vault.

*Cập nhật v0.7.17 Enterprise Core về Quota & Hiển Thị:*
- **Gemini 4 Argon**: Tách biệt bucket family riêng `gemini_argon`, phục hồi layout 2 cột kép (5h và Tuần) cho Gemini Models, render vòng tròn thứ 3 Neon Cyan ring (`#06b6d4`) với nhãn `Argon` và tooltip chi tiết.
- **Bảo toàn số đo Claude/GPT 5h khi hết hạn mức tuần**: Giữ nguyên vòng tròn 5h với số đo thực tế (55%), gắn class `is-disabled` và tooltip trực quan *"Tạm khóa do hết hạn mức tuần"*, đồng bộ hiển thị với Antigravity IDE.
- **Flat Minimalist UI $0\text{ms}$ delay**: Loại bỏ toàn bộ CSS transition/transform và áp dụng cơ chế Selective In-Place DOM Mutation (`patchAccountCardQuota`), đưa chi phí render về tối thiểu, triệt tiêu layout thrashing.

*Lưu ý quan trọng:* Không tự chọn account khác, không đổi/hủy ghim, không ghi đè model và không suy đoán quota thiếu dữ liệu. Không phải mọi mục nhìn thấy trong menu UI `/` của client ngoài đều là API/RPC có thể gọi từ backend Harness.

---

## 2. Các Hành Động Vận Hành (Operations)

Khi gửi yêu cầu qua `delegate_ai`, caller có thể chỉ định `operation`:
1. **`reasoning`** (Mặc định): Yêu cầu Harness bên ngoài phân tích chuyên sâu bài toán, chỉ ra nguyên nhân gốc rễ và đề xuất phương án giải quyết.
2. **`plan`**: Yêu cầu Harness lập bản vẽ kế hoạch chi tiết từng bước, liệt kê các file cần sửa, lệnh cần chạy và các bất biến cần bảo toàn.
3. **`review`**: Gửi diff và bằng chứng sau khi executor hiện hành đã thực thi để Harness đối soát, đánh giá độ an toàn và chấm điểm.

*Lưu ý về Chế độ Thực thi (Execution Mode) & Phạm vi hỗ trợ hiện tại (v0.7.17):*
- Chế độ thực thi (`web`, `ide`, `api`) được quyết định 100% bởi tài khoản đang ghim trong SQLite DB.
- **OpenAI**: `execution_mode: ide` nhắm tới phiên **Codex Desktop App** được người dùng chọn trên Web Local, theo tài khoản/project; không tự tạo thread hoặc dùng Extension/subprocess khác thay thế. v0.7.17 Enterprise Core bảo toàn danh mục metadata/cache và CAS binding có kiểm chứng, nhưng trên Windows connector tới Desktop app vẫn duy trì cơ chế bảo vệ fail-closed `CODEX_APP_OWNER_UNAVAILABLE` trước lease/dispatch cho đến khi xác minh owner Desktop. Helper đo quota hiện tại vẫn độc lập; đọc được quota hoặc lịch sử không chứng minh điều khiển được phiên. Tài liệu bảo trì nội bộ backend AgentsFullAI: `codex-app-sessions.md` (caller từ dự án khác bỏ qua).
- **Gemini**: Đã hỗ trợ qua **Gemini Cloud Code Adapter** (`execution_mode: ide`) trong profile cô lập. Adapter luôn resolve Token Vault theo Global Sticky, đọc quota live trước khi chạy và gửi request bằng refresh token của đúng account; không đổi account Native của Anti IDE, không fallback.
- **Claude**: Chế độ IDE Harness chưa được bật (hiện vận hành qua Web In-Tab Bridge và API). Nếu chọn `execution_mode: ide`, hệ thống fail-closed báo `ADAPTER_UNAVAILABLE`.

---

## 3. Vòng Đời Task & Hợp Đồng Context Pack (Task Lifecycle)

1. **Preflight & Khóa Quyền (<5ms)**:
   - Trước hết, chốt `workspace_id`, `workspace_root` và `ide_conversation_id` theo mục **Khởi tạo Session Scope**; giữ nguyên chúng qua mọi phase của task.
   - Gọi `preflight_check({ provider: "auto" })`. Nếu thất bại: phanh ngay và báo cáo, không tự fallback.
   - Nếu thành công, truyền nguyên `model_config` nhận được cùng session scope đã chốt vào đúng một lần gọi `delegate_ai`.
   - Backend (`WorkspaceLeaseManager`) độc quyền cấp và kiểm soát `workspace_lease` gắn fencing token đơn điệu tăng cho task.
2. **Context Pack Tinh Gọn & Chuẩn Đóng Gói Cache-Friendly**:
   - Đóng gói manifest, files, evidence, constraints, diff có giới hạn dung lượng (256KB/file, 2MB tổng) và tách `userRequestOriginalRaw` (audit nội bộ) khỏi `userRequestNormalized` (đã gỡ `@model-router`/`/model-router`).
   - Tự động chưng cất trước điều phối (bỏ mềm out-of-root IDE notes như `brain/*/walkthrough.md`, `.agents/teamwork/**/progress.md`, `.system_generated`, tệp binary/media/db và biểu đồ khi không có ý định vẽ), phân tầng nhạy cảm 4 mức (`DROP_FILE | MASK_WHOLE_FILE | REDACT_CONTENT | ALLOW`) giúp giữ nguyên mã nguồn hợp lệ (`secret-manager.js`), mask `.env*` thành `KEY=xxxx` và che `<sensitive>...</sensitive>`.
   - **Quy chuẩn Prefix/Suffix thân thiện Prompt Cache**: Mặc định luôn bật Cache 5 phút (type: 'ephemeral') cho Claude API; tự động tắt cache (no_cache: true) khi người dùng yêu cầu không cache hoặc hỏi/test 1 lần để tiết kiệm 25% phí ghi mới (hỗ trợ cache_ttl: '1h'); giữ phần Prefix bất biến ở đầu (vai trò Harness 3 tầng cố định + chính sách tác vụ + quy tắc đọc-chỉ, **không** chèn timestamp, UUID hay số ngẫu nhiên vào Prefix); chỉ đính kèm tệp tối thiểu ban đầu dưới trần `wire_byte_upper_bound`; khi nối phiên `xpiki_session` chỉ truyền `id + revision + delta`; với Web transport biên dịch ngữ cảnh tài liệu trung tính ngắn gọn (`web_text_context`) không giả lập thẻ hệ thống.
   - **Custom Cá Nhân Mặc Định Cho API (`api-custom-prompt.md`)**: Mọi lượt gọi `transport: "api"` (ngoại trừ `connection_probe` và benchmark sạch) tự động chèn chỉ thị tĩnh từ [api-custom-prompt.md](../ai-core/api-custom-prompt.md) (`~/.gemini/config/.ai/api-custom-prompt.md` — chuẩn `.ai`, SLS, ngưỡng 99%, chống làm lố/ảo giác, trả lời tóm tắt tiếng Việt) vào Prefix tĩnh `systemPrompt` để giữ nguyên Prompt Cache, đồng thời chuyển `native_summary` vào prompt người dùng ở `DirectReasonerAdapter` nhằm tránh thiếu ngữ cảnh.
   - Tự động nạp tài liệu được chọn qua `selected_documents` theo quy tắc ADR-012 `Project-First -> Core-Fallback`.
   - Tự động áp dụng **Path Traversal Guard** (fail-closed `CONTEXT_PACK_SECURITY_VIOLATION` khi thoát `workspace_root`) và **Secret Redaction**.
3. **Single Send & Bounded Wait**:
   - **Emergency Halt có ưu tiên cao nhất**: `preflight_check`/`delegate_ai` lỗi hoặc timeout → báo ngay message/code/job ID đã nhận rồi kết thúc lượt. Không gọi thêm tool, terminal/curl, đọc file/DB/log, reasoning hay retry để điều tra. Chỉ điều tra ở lượt sau khi Người dùng yêu cầu; không cần điều tra để được báo lỗi.
   - Gửi duy nhất 1 lần cho mỗi `request_id`.
   - API: worker chạy tối đa 360 giây (`API_RESULT_WAIT_MS = 360.000 ms`, `headersMs = 300.000 ms` cho các HTTPS proxy gateway đã đăng ký) từ HTTP dispatch đầu tiên của job; riêng MCP `delegate_ai` trả sớm tại 150 giây (`MCP_API_CALLER_WAIT_MS = 150.000 ms`, dưới trần cứng `3m0s` của Antigravity IDE) để luôn kịp bàn giao `task_id` / `request_id`. Chuẩn bị không ăn vào thời gian này và các lượt bổ sung không reset deadline. Hết hạn chờ caller, Router trả `job_id`/`awaiting_result` nhưng **không hủy HTTP request đã dispatch**: worker tiếp tục và sẽ lưu kết quả hoặc lỗi thật vào SQLite. Trước dispatch giữ timeout chuẩn bị ngắn; HTTP lỗi, EOF hoặc response sai vẫn phanh ngay. Việc bắt đầu gửi không phải bằng chứng provider đã chấp nhận/xử lý thành công.
   - Web/IDE giữ ngân sách 90 giây chờ + 15 giây recovery, không tăng theo API.
   - Nếu timeout caller API: ghi `pending/unknown` với status `awaiting_result`, bảo toàn `job_id` và dừng lượt caller. `get_delegate_job` chỉ báo `worker_continues: true` khi tiến trình hiện tại có worker tương ứng; tiến trình khác hoặc sau restart trả `null` (chưa có bằng chứng), không suy ra worker sống từ trạng thái DB. Web/IDE giữ `pending_unknown`. Tuyệt đối không retry prompt. Server restart khi một HTTP request còn đang bay vẫn không thể biến request đó thành exactly-once; ledger giữ turn `DISPATCHED` để chặn gửi lại mù quáng.
4. **Local Executor (Codex hoặc Anti IDE)**:
   - Executor hiện hành đọc kế hoạch đề xuất từ Harness, kiểm tra lại ranh giới an toàn và quy tắc trong AGENTS, sau đó trực tiếp sửa file và chạy lệnh.
   - Tuân thủ nguyên tắc `/goal`: tự động sửa mã, tự chạy lệnh kiểm thử của dự án đến khi hoàn tất mục tiêu (test PASS 100%) mà không dừng hỏi vặt giữa chừng.
   - Khi hoàn tất hoặc bị dừng, bắt buộc gọi `complete_hybrid_task` với đúng `task_id`, `workspace_id` và `fencing_token` để commit trạng thái terminal và giải phóng lease. Với task có sửa file, bắt buộc phải qua `claim_edit` và `run_project_checks` đạt PASS trước khi commit; với task read-only, truyền `is_read_only: true`.
   - `delegate_ai` trả nguyên lifecycle wrapper, không chỉ phần text: `job_id`, `task_id`, `request_id`, `workspace_id`, `phase`, `fencing_token`, `lease_holder`, `lease_expires_at`, `completable` và `result`. Caller phải giữ nguyên các trường này để complete đúng task.
   - TTL chỉ giới hạn quyền khởi tạo/chuyển giao mới. Nếu lease executor đã hết TTL nhưng hàng lease vẫn là đúng `task_id` + `fencing_token` + `gemini_executor` và chưa có token mới hơn, `complete_hybrid_task` vẫn được phép commit. Nếu hàng/token đã bị thay thế thì phải phanh; tuyệt đối không tự xin lease mới để hợp thức hóa token cũ.
5. **Review Có Điều Kiện & Bounded Rounds**:
   - Chỉ gọi review khi có lỗi chưa giải thích được hoặc diff chạm invariant lớn.
   - Mặc định tối đa 1 reasoning + 1 review round (trần tối đa 2 review rounds khi có blocker/warning và diff đã sửa). Hết vòng thì dừng ở `HALTED_NEEDS_USER`.
6. **Tra Cứu Kết Quả**:
   - Sau lỗi/timeout, ở lượt sau chỉ gọi `get_delegate_job({ job_id })` (hoặc `get_bridge_job`) để đọc trạng thái chỉ đọc; `get_delegate_job` chấp nhận `task_id`, `request_id` (`req-...`) do caller gửi (hữu ích khi MCP bị cắt trước khi kịp nhận `task-...`), hoặc mã `REQUEST ID` phía gateway/provider (`x-oneapi-request-id`, `chunk.id`, `msg_*`, `responseId`); không polling ngầm. Nối hội thoại Xpiki chỉ áp dụng cho job đã hoàn tất an toàn theo hợp đồng dưới đây.
   - Với Hybrid task, `get_delegate_job` đọc SQLite trước adapter-memory và trả lại đầy đủ `workspace_id`, `fencing_token`, holder/expiry cùng cờ `completable`. Khi late result chuyển sang `PLAN_READY`, dùng token vừa tra cứu để complete; không gọi lại `delegate_ai`.

---

## 4. Bất Biến Bắt Buộc

### Nối hội thoại Xpiki Claude API Agentic

Ghi chú bảo trì cấu trúc (chỉ áp dụng khi phát triển backend AgentsFullAI, xem `xpiki-session-maintenance.md`; caller từ dự án khác bỏ qua):
giải thích các bảng trạng thái độc lập, thứ tự claim/commit, counter cache và
những gate phải giữ nguyên khi sửa mã. Session `READY` chưa thay thế task `COMPLETED`.

- Lượt đầu không truyền `xpiki_session`. Kết quả trả `result.xpiki_session` gồm id/revision và chẩn đoán. Backend giữ lịch sử; đây là local continuation, không phải cam kết Xpiki giữ một thread từ xa.
- Sau job hoàn tất, nếu Người dùng yêu cầu mới hoặc đã cho phép tiếp tục phạm vi hiện tại, gọi preflight như thường rồi `delegate_ai` với request_id mới, đúng workspace/ide_conversation_id và **chỉ** `xpiki_session: { "id": "<id đã trả>", "revision": <revision mới nhất> }`, prompt mới cùng files/evidence/diff bổ sung. Không sao chép các trường chẩn đoán vào object này, không đóng gói lại lịch sử cũ. Không bỏ session reference để tự mở phiên khác khi continuation bị từ chối.
- Kết quả bình thường vẫn ở PLAN_READY/REVIEW_READY: Native hoàn tất phần executor bằng `complete_hybrid_task` và token đúng trước khi nối job tiếp. Khi gặp `HYBRID_TASK_ALREADY_ACTIVE` (task trước chưa terminal), bắt buộc gọi `complete_hybrid_task` với task_id/workspace_id/fencing_token của task cũ để giải phóng lease trước khi tạo task mới. Nếu `context_checkpoint: true`, chưa được sửa mã hoặc coi review là approved; job đã đóng, lease đã giải phóng, không gọi complete lần nữa. Báo danh sách `context_coverage.pending`, giữ id/revision để bổ sung ở yêu cầu mới được cho phép.
- Quy tắc Delta-Only khi nối phiên `xpiki_session`: chỉ gửi phần bổ sung (prompt mới và các file trong danh sách `pending`), không đóng gói lại toàn bộ file hay nội dung đã nạp ở job trước để tránh làm phình lịch sử gây `BUDGET_EXCEEDED`. Tác vụ cần mở rộng dùng **đồng thời** `policy_config.extended_task: true`; không chỉ tăng `budget.max_context_expansions`. Trần 3/8 lượt là cho từng job; lịch sử xuyên nhiều job không bị xóa sau câu trả lời. Không tự tạo thêm job để né ngân sách khi Người dùng chưa cho phép.
- Chỉ nối đúng scope/account/credential/model/effort/system/operation (review giữ cùng parent_request_id). Revision cũ, job trước chưa COMPLETED hoặc session RUNNING/BLOCKED bị từ chối trước dispatch. Lỗi transport/timeout vẫn Emergency Halt; `get_delegate_job` chỉ đọc job cũ, tuyệt đối không dùng continuation để thử gửi lại.
- Lịch sử prefix được giữ nguyên; backend bổ sung phiên bản file đã thay đổi và kiểm chứng nguồn lại. Cache hit/miss không quyết định khả năng tiếp tục: API vẫn nhận lịch sử đầy đủ từ backend. TTL Xpiki chưa biết; không áp `cache_control` Anthropic, không keepalive trả phí. Không cắt lịch sử im lặng hoặc vượt context window; nếu đầy, báo cần chia phạm vi/phiên mới theo chỉ thị Người dùng.

### Bất biến chung

- Codex hoặc Antigravity IDE đang gọi là Control Plane và Executor workspace của tác vụ.
- Model và Harness thực thi được quyết định duy nhất bởi tài khoản đang ghim trên Web Local/DB.
- Không silent fallback giữa Web, API, IDE, provider, model hoặc account.
- Khóa toàn vẹn: Khi có Hybrid task hoặc Bridge job đang active, mọi thao tác đổi ghim, hủy ghim, vô hiệu hóa tài khoản bị từ chối khẩn cấp.
- Probe kết nối chỉ gửi đúng một prompt `1 + 1 = ?` khi Người dùng cho phép.
- Khi phanh, báo bằng tiếng Việt dựa trên `explanation`, giữ `code`/`message`/`job_id` làm bằng chứng và nêu `user_action` nếu response có. Không tự diễn giải EOF thành mất kết nối IDE hoặc hứa có kết quả đang chờ. Ở lượt mới, câu "Lấy kết quả <job_id>" nghĩa là gọi đúng một `get_delegate_job({ job_id })` chỉ đọc và báo trạng thái/kết quả đã lưu, không gọi lại `delegate_ai`.
- Với Claude API, phép thử kết nối dùng `delegate_ai` với `connection_probe: true`, `operation: "reasoning"`, prompt `1 + 1 = ?`, đầy đủ scope/request_id và snapshot từ preflight. Không đính kèm file, history, context pack, evidence hoặc system prompt dài. Backend buộc P1, bỏ bootstrap/tools và chỉ gửi một lượt; không cần bật tool-loop để probe. Khi thành công dùng `complete_hybrid_task` với task_id/workspace_id/fencing_token đã trả về để giải phóng lease. Khi lỗi dừng ngay, không complete/retry/điều tra trong cùng lượt. Cờ này chỉ hỗ trợ Claude API; không tự đổi tài khoản để dùng probe. Các tác vụ thật, bài kiểm tra tool/Harness và caching không dùng cờ này.
- API Read-Only tool-loop (áp dụng cho **Claude API** và **OpenAI/Astra API** trên các tổ hợp gateway/model đã nghiệm thu như YeToken `gpt-6.3-astra`, `api.openai.com`, `Partner-API-Gateway`; các gateway OpenAI khác opt-in qua `policy_config.enable_api_tool_loop: true`, còn Gemini API giữ Phase 3B mặc định tắt) có trần mặc định **3 lượt gọi model/job** (đã bao gồm câu trả lời cuối), tối đa 2 batch bổ sung ngữ cảnh, 8 tool calls/batch và 16 tool calls toàn job. Ưu tiên kết luận ngay Turn 1 khi bootstrap đã đủ bằng chứng; chỉ dùng batch tool đọc chéo file khi thiếu định nghĩa `callee`/`caller`/schema/hợp đồng FE↔BE cho kết luận. Với tác vụ thật sự phức tạp, caller có thể đặt rõ `policy_config.extended_task: true` (mở rộng hữu hạn thành **8 lượt model, 7 batch ngữ cảnh, 48 tool calls**). Lượt cuối luôn dùng `tool_choice: none` (và với OpenAI vẫn giữ nguyên mảng `tools` để ổn định Prefix Prompt Cache; tự kiểm soát ngưỡng `long_context` theo `billing_expr` trước từng lượt và cộng chi phí riêng từng lượt). Không tự bật từ prompt mơ hồ, không retry/fallback, không nới context window. `max_external_dispatches: 1` là một job Router, không phải chỉ một HTTP request bên trong Harness. Tra cứu kết quả không gọi API model.
- Bootstrap mặc định (áp dụng cho Xpiki và các provider thông thường): tự đọc trước các file được nêu rõ trong yêu cầu gốc, context pack hoặc header diff: xét tối đa 64 đường dẫn duy nhất, nạp tối đa 24 file/128 KiB bổ sung, mỗi file tối đa 64 KiB. Đọc toàn file trong giới hạn byte, không mặc định chỉ lấy 200 dòng đầu. Giữ provenance của bản caller cung cấp; chỉ đánh dấu đã xác minh khi khớp nguồn hiện tại. Không quét dependency graph hoặc cả project. Giới hạn không quét đồ thị này **không áp dụng cho nhánh Mwapi Context Discovery (v0.7.15+ / ADR-011)** bên dưới (vốn quét đồ thị theo 4 mức, phân biệt `required_paths` bắt buộc với `origin: "discovered"` tự động).
- Claude agentic chỉ nhận kết luận khi các file nguồn đã biết/được yêu cầu đều có bằng chứng đầy đủ, cùng phiên bản nguồn; outline/diagnostics không thay thế nội dung file. `read_files` đọc toàn file có giới hạn byte; `read_file_range` tối đa 2000 dòng/lần (giới hạn 64 KiB) để bổ sung phần thiếu. File mới xác nhận không tồn tại được ghi nhận là bằng chứng vắng mặt, không giả lập nội dung. Khi file bị cắt/bị chặn/thay đổi hoặc phạm vi vượt giới hạn, phanh `INSUFFICIENT_CONTEXT`; không tự trả lời thay model, gửi lượt 4 hoặc tạo job mới để né giới hạn. Trước lượt cuối không có tools, hệ thống kiểm tra lại để tránh trả phí cho lượt không thể bổ sung bằng chứng.
- `context_coverage` chỉ chứng minh các file được nêu rõ/được công cụ yêu cầu đã được cấp nội dung, không chứng minh đã tìm đủ mọi dependency hay model chắc chắn suy luận đúng. Nội dung trùng khớp được tham chiếu tới bằng chứng đã gửi thay vì lặp lại. Muốn lấy kết quả lịch sử hãy dùng `get_delegate_job`; không gọi lại `delegate_ai` khi file trên đĩa đã đổi, vì payload mới sẽ bị chặn `TURN_PAYLOAD_CONFLICT`.
- Native tuyệt đối không tự kết luận nguyên nhân lỗi hoặc đổ lỗi cho mạng/proxy/cookie/bên thứ ba khi chưa có bằng chứng trực tiếp từ log hoặc SQLite; xem chi tiết tại mục 5 "Phân Quyền Bộ Não — Chân Tay".
- **Bất biến Git tuyệt đối**: Không có bất kỳ lệnh slash (`/goal`, `/boost`, `/teamwork`...) hay lời gọi router nào được phép chạy lệnh thay đổi Git (`git add`, `git commit`, `git push`, `git checkout`, `git reset`...). Quyền thực thi Git hoàn toàn thuộc về Người dùng.
- **Bất biến Bảo mật Tệp Nhạy Cảm (`.env*` / Secrets)**: Cả Native Caller lẫn Model Router (`delegate_ai`, `files`, `read_files`, `prompt`) đều **NGHIÊM CẤM** truy cập, mở đọc trực tiếp hoặc đính kèm tệp nhạy cảm (`.env`, `.env.*`, `Docker/**/.env`, credentials, private keys). Khi tác vụ cần đối chiếu cấu hình, chỉ được truyền và đọc hiểu tên **`Key`** với toàn bộ **`Value` che thành `xxx`** (`KEY=xxx`), tuyệt đối không để giá trị thật đi qua ngữ cảnh AI hay payload Router.

### Thu Thập Ngữ Cảnh Bằng Máy 4 Cấp (3 AI API) & Multi-Root Fail-Closed (`allowed_roots`) (ADR-011 / v0.7.26)

- **Nút chọn Ngữ cảnh 4 cấp độ trên Anti IDE Composer** (và tham số tùy chọn `context_discovery_level: 1..4` trên `delegate_ai`) phục vụ đồng bộ cả **Claude API, OpenAI/Astra API và Gemini API** (gồm cả chế độ single-shot lẫn agentic):
  - **Low (1/4)**: Seeds trực tiếp + 1 cạnh quan hệ 2 chiều (`imports` / `importedBy`, fan-in ngược tối đa 8).
  - **Medium (2/4 - Mặc định)**: Seeds + 2 cạnh quan hệ 2 chiều (fan-in ngược tối đa 12).
  - **High (3/4)**: L2 $\cup$ Bao đóng xuôi từ seeds $\cup$ 1 cạnh ngược từ biên L2 (fan-in 16, trần tối đa 256 nodes ngoài L2).
  - **Max (4/4)**: Nạp toàn bộ file hợp lệ trong đồ thị workspace. File $>64\text{ KiB}$ chia thành các đoạn range liên tiếp $\le 64\text{ KiB}$ cùng `source_hash` đến EOF. Vượt ngân sách Turn 1 ($D$) hoặc dòng dài $>64\text{ KiB} \implies$ dừng `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` tại chỗ trước API.
- **Multi-Root Read-Only Fail-Closed (`allowed_roots`)**: Nguồn cấp quyền duy nhất là `.agentsfullai/project.json` tin cậy (cục bộ hoặc cha 1 cấp tham chiếu `primary`) / IDE workspace; `delegate_ai.allowed_roots` chỉ được **thu hẹp tập con** (mặc định chỉ đọc `primary`). Nhánh anh em hiển thị qua `@<alias>/<path>`, `ContextCoverage` khóa nội bộ theo `realpath` vật lý chống đếm trùng, `XpikiSession` gắn dấu vân tay `allowed_roots` (`scope_schema_version = 3`), và chặn tuyệt đối symlink/junction chéo root cùng `.env*`/`.git`/`token_vault`.
- **Ngân sách Turn 1 toán học & Tính bao hàm đơn điệu**:
  - Trần ngân sách: $L = \min(500000, W - 16384)$, $R = \min(131072, \lfloor 0.3 \times L \rfloor)$, $D = L - R$.
  - Tách Quỹ Metadata cố định $M = \min(16384, \lfloor 0.1 \times D \rfloor)$ và Ngân sách Nội dung $C = D - \text{base\_fixed} - M$.
  - Bảo đảm tuyệt đối: $\text{Loaded}(L1) \subseteq \text{Loaded}(L2) \subseteq \text{Loaded}(L3)$. Metadata mới không bao giờ đẩy file nội dung đã nạp ra ngoài.
- **Phân loại nguồn và công cụ bổ sung**:
  - `required_paths`: Seeds ban đầu và các file do model gọi đọc qua tools (`read_files`, `read_file_range`, `collect_related_context`). Bắt buộc phải có bằng chứng đầy đủ trước khi kết luận.
  - `origin: "discovered"`: File dependency phát hiện tự động; nếu vượt $C$ được chuyển sang `advisory[]` trong quỹ $M$.
  - Công cụ `collect_related_context`: Cho phép model mở rộng ngữ cảnh quan hệ nguồn theo batch trong các turn tiếp theo (hạn mức kết quả 128 KiB), giữ nguyên mức quét đã chốt ban đầu.
  - Mở rộng trần `maxFiles = 2048` cho Mwapi; Xpiki và các provider khác giữ nguyên 64 file.

---

## 5. Phân Quyền Bộ Não — Chân Tay (Reasoner/Executor Separation)

Đây là bất biến tối cao của Hybrid Harness Router, áp dụng cho các profile có ủy quyền suy luận ngoài (**P1–P3**). Riêng profile **P0 (`P0_NATIVE_ONLY`)** được backend phân loại cho tác vụ đơn giản/cục bộ không rủi ro, Native được phép tự giải quyết và gọi `complete_hybrid_task` mà không cần gọi model ngoài. Đối với P1–P3:

- **Model Router (Harness ngoài đang ghim, vd Claude) là Bộ Não duy nhất**: chịu trách nhiệm toàn bộ lập luận, suy luận logic, phân tích nguyên nhân gốc rễ lỗi và ban hành chỉ thị sửa lỗi. Kết luận kỹ thuật cho yêu cầu đã ủy quyền đến từ Router qua `operation: "reasoning"` hoặc `"review"`. Native có thể giải thích kết quả đã nhận và gợi ý bước tiếp theo dưới tên mình.
- **Caller hiện hành (Codex hoặc Anti IDE) là Chân Tay của tác vụ**: thực thi phần việc được giao, thu thập bằng chứng và trình bày kết quả. Phản hồi gốc của Router nằm trong khung riêng. Native không được tự ý kết luận nguyên nhân lỗi, không được tự bịa đặt giả thuyết (đặc biệt là đổ lỗi mạng/proxy/cookie/bên thứ ba) khi chưa có bằng chứng trực tiếp từ log hoặc SQLite.
- **Khi kết hợp `/goal /boost`**: Native IDE vận hành tự hành để sửa file và chạy test đến khi PASS mà không dừng hỏi vặt, duy trì Evidence-First khắt khe, nhưng tuyệt đối không suy đoán nguyên nhân thay cho Model Router và không chạy bất kỳ lệnh Git nào.
- **Khóa miệng phỏng đoán (Speculation Lockout)**: Khi thực thi gặp lỗi, Native bị cấm phát ngôn bất kỳ câu kết luận nguyên nhân nào (bao gồm cả trong báo cáo cho Người dùng) nếu không trích dẫn được bằng chứng cụ thể đã đọc từ log/DB/response. Nếu chưa đọc bằng chứng, câu trả lời hợp lệ duy nhất là "chưa có bằng chứng, cần điều tra" — không phải một giả thuyết thay thế.
- **Evidence-First chỉ ở lượt điều tra mới được Người dùng cho phép**, tuyệt đối không chạy sau Emergency Halt trong cùng lượt: đọc (1) response/error gốc, (2) job/task liên quan, (3) log liên quan rồi đóng gói Context Pack gửi `operation: "reasoning"`. Thiếu bằng chứng thì báo chưa xác định; không bịa nguyên nhân và không tự gửi lại prompt lỗi. Khi trình bày kết quả điều tra sau Phanh cho Người dùng, chỉ phát biểu tối đa 3 gạch đầu dòng ngắn từ bằng chứng vừa đọc được (**Bằng chứng → Nguyên nhân → Việc cần làm**), tuyệt đối không suy diễn ngoài dữ liệu đã kiểm tra.
- **Khi Router dừng**: Native báo mã lỗi, thông báo và Job ID nếu có rồi dừng lượt ủy quyền. Riêng lỗi mất tool MCP ở tầng IDE (`unknown tool: "call_mcp_tool"` hoặc mất `agents-ai-local`): báo thẳng **MCP `agents-ai-local` trên Anti IDE đang bị ngắt/lỗi đỏ → bấm Restart MCP `agents-ai-local`** và dừng ngay, không suy đoán nguyên nhân khác. Chỉ đề xuất tra cứu khi có mã để tra. Ngay cả khi job vẫn chạy hoặc đang chờ tra cứu, người dùng có thể giao Native việc khác trong cùng chat. Việc đó độc lập với job đang chờ. Nếu người dùng muốn Native giải chính tác vụ vừa phanh, cần yêu cầu rõ ràng. Chỉ gọi Router lại khi người dùng chủ động yêu cầu.
- Nếu Native vi phạm (tự kết luận nguyên nhân không bằng chứng, hoặc tự sửa code theo suy đoán riêng mà không qua chỉ thị của Model Router), phải coi đây là lỗi quy trình nghiêm trọng, dừng thực thi ngay và báo cáo lại Người dùng; không được tiếp tục hành động để "chữa" theo suy đoán.
