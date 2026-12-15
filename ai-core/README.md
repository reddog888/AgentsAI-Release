# AI Core Documents — On-Demand Shared Knowledge Repository

Kho tài liệu tri thức lõi AI dùng chung (On-Demand Core Repository) cho toàn bộ hệ sinh thái dự án.

---

## 1. Mục đích và Phân tầng Kiến trúc

Tài liệu trong `ai-core/` tuân thủ nguyên tắc **Phân định Kiến Trúc Tri Thức 3 Tầng (Three-Tier Knowledge Architecture)**:

| Tầng | Vị trí | Cơ chế tải | Phạm vi & Trách nhiệm |
| :--- | :--- | :--- | :--- |
| **Router & An Toàn Lõi** | Plugin `agentsfullai-local` (`rules/router-safety.md`, `.ai/model-router.md`) | Opt-In / On-Demand (`@model-router`) | Quy tắc điều phối AI cốt lõi, bảo vệ token, Global Sticky, phanh an toàn và ranh giới quyền hạn. Chỉ nạp khi gọi `@model-router`. |
| **On-Demand Knowledge** | `ai-core/` (hoặc `~/.gemini/config/.ai/rules/`) | Theo lựa chọn (On-Demand) | Chuẩn mực kỹ thuật phổ quát, tư duy lập trình phòng thủ, nguyên tắc UX/UI và an toàn tài nguyên. Chỉ nạp khi được chọn tường minh qua `selected_documents`. |
| **Workspace Rules** | `AGENTS.md` / `GEMINI.md` tại từng project | Always-On cục bộ | Ràng buộc riêng của từng workspace (stack, cấu trúc file, build/test, coding convention của dự án đó). |

> **Nguyên tắc bất biến**: Tài liệu On-Demand **không bao giờ** ghi đè, vô hiệu hóa hoặc nới lỏng các ràng buộc an toàn, quyền hạn đĩa hoặc phanh khẩn cấp của Router.

---

## 2. Danh mục tài liệu (`catalog.json`)

Tệp `ai-core/catalog.json` định nghĩa danh mục các tài liệu lõi phổ quát (stack-agnostic) khả dụng:
- `fullstack`, `frontend`, `backend`: 3 điểm vào điều phối chuẩn `.ai` 1 chạm — tự động định vị `.ai/SKILL.md` + `.ai/rules/*` của nhánh dự án đang mở (kho đơn hoặc tách kho `Frontend*/` + `Backend*/`), ghép nền Lõi `~/.gemini/config/.ai/rules/` và ép chạy CPU Harness cuối lượt.
- `general`: Quy tắc tư duy AI, evidence-first, anti-speculation, kỷ luật sửa code và ranh giới an toàn.
- `coding`: Chuẩn mực kỹ thuật lập trình phổ quát, phòng thủ, xử lý lỗi có kiểu (typed errors), zero secret và giải phóng tài nguyên.
- `design`: Chuẩn mực thiết kế giao diện phổ quát, trải nghiệm phản hồi nhanh, WCAG AA và 4 trạng thái dữ liệu toàn vẹn (không gắn cứng Bootstrap/Tailwind).
- `ai-standards`: Kỷ luật tư duy SLS/PHN, tái sử dụng mã nguồn có sẵn, KISS/YAGNI và chống overengineering.
- `peak-verification`: Vòng lặp tự kiểm tra khép kín, ngưỡng chất lượng `>= 99%` (`9.9/10`) và đối chiếu checker bắt buộc của dự án.
- `experience`: Lớp kinh nghiệm tích lũy bổ sung; khi được chọn qua Router, catalog khai báo rõ dependency `general`, `coding`, `design`.
- `seo`, `docker`, `recover-chat-history`: tài liệu theo yêu cầu cho web công khai, vận hành container và khôi phục lịch sử theo ID.

*(Quy chuẩn đặc thù của từng stack/framework như Next.js, Bootstrap, React-Table nằm tại hệ sinh thái và từng dự án tương ứng — không đặt trong `AgentsFullAI/ai-core/`.)*

---

## 3. Cơ Chế Mặc Định Luôn Kèm Lõi, Ưu Tiên Dự Án & Luật 3 Đích Đến

> Chi tiết hướng dẫn cho mọi loại dự án xem tại [Cẩm nang Chuẩn hóa Tài liệu AI & Harness](../docs/ai-and-harness-setup-guide.md).

### 3.1. Mặc định luôn kèm Lõi (Auto Core-Extend) & Opt-Out tường minh
Khi dự án có tệp `.ai/rules/<doc>.md` trùng ID với Kho Lõi, **hệ thống mặc định tự động nạp cả hai** theo thứ tự **`[Dự án trước] -> [Lõi sau]`** (không cần bắt buộc viết `extends: core:...`):
- Dự án con chỉ cần viết phần **thêm mới** hoặc **ghi đè/bớt** các điều khoản khác biệt so với Lõi.
- Chỉ khi dự án chủ đích **bỏ qua Lõi hoàn toàn** mới khai báo tường minh ở đầu file:
  ```yaml
  ---
  id: coding
  extends: none
  ---
  ```
  *(hoặc `core: false`)*. Vẫn hỗ trợ đầy đủ cú pháp tường minh `extends: core:.ai/rules/coding.md` khi dự án muốn khai báo rõ.

### 3.2. Nguyên tắc Cự Ly Ưu Tiên & Triệt Tiêu Mâu Thuẫn (Proximity Precedence & Conflict Shadowing)

1. **Tài liệu ở gần (Project) luôn được nạp trước và có quyền ưu tiên cao nhất**:
   - Tài liệu tại Project địa phương luôn ở cự ly gần nhất với mã nguồn thực tế, là nguồn sự thật tối cao so với tài liệu lõi dùng chung (Core).
   - AI bắt buộc phải xem xét tài liệu của Project trước tiên để thấu hiểu ngữ cảnh và giới hạn của dự án đó, ngăn ngừa việc áp đặt máy móc từ tài liệu chung.
2. **Quyền áp đặt và triệt tiêu mâu thuẫn (Conflict Shadowing)**:
   - Khi có sự khác biệt hoặc mâu thuẫn giữa quy định của Project và Core (ví dụ: Project bảo "không thêm ABC" nhưng Core lại bảo "phải thêm ABC"):
     - **Chỉ thị của Project ở gần hơn có quyền lực áp đặt tối cao.**
     - **Điều khoản mâu thuẫn tương ứng ở Core sẽ bị triệt tiêu hoàn toàn (shadowed out)** và không được AI kích hoạt.
     - **AI chỉ kích hoạt và áp dụng các chỉ thị của Project kết hợp cùng các nội dung còn lại của Core không bị mâu thuẫn.**
   - Cơ chế này bảo đảm mỗi dự án con hoàn toàn làm chủ kiến trúc và công nghệ của mình mà không bị tài liệu lõi làm xáo trộn hoặc xung đột.

### 3.3. Quy tắc kỹ thuật & Luật 3 Đích Đến:
1. **Alias `core:`**: Đường dẫn runtime tương đối với coreRoot của Extension (ví dụ `core:.ai/rules/coding.md`). Catalog ánh xạ `source: rules/coding.md` trong Git sang `core: .ai/rules/coding.md` khi triển khai. Không dùng kho nguồn Git làm runtime root trực tiếp. Tuyệt đối không dùng đường dẫn tuyệt đối, `..` path traversal, URL mạng hoặc ổ đĩa UNC.
2. **Giới hạn độ sâu (`depth = 1`)**: Project chỉ kế thừa trực tiếp từ Core. Core không kế thừa từ Core khác để ngăn chặn đồ thị phụ thuộc phức tạp.
3. **Thứ tự xác định**: Tài liệu Project đứng trước, tài liệu Core đứng sau (`auto:core` hoặc `extends: core:...`). `buildDocumentDelivery()` chuẩn bị nội dung và chính sách ưu tiên để tầng giao nhận sử dụng. Resolver không tự xóa câu Markdown bằng suy đoán; AI áp dụng chính sách khi nhận đủ payload, giữ các phần core không xung đột.
4. **Dependency tường minh**: Markdown link hoặc tên file trong văn bản không tạo dependency. Trường `dependencies` trong catalog dùng cho gói đã định nghĩa (`experience` → `general`, `coding`, `design`). `children` chỉ phục vụ UI.
5. **Phân định 3 đích đến khi tạo quy chuẩn mới**:
   - **Đích 1 (Phổ quát mọi dự án)**: đặt vào `AgentsFullAI/ai-core/` rồi đồng bộ sang `~/.gemini/config/.ai/`.
   - **Đích 2 (Dùng chung cả dòng stack có `main-setup`)**: đặt tại kho Git `main-setup` của hệ đó (không tạo lẻ ở 1 dự án con và không nhồi vào `AgentsFullAI`).
   - **Đích 3 (Đặc thù 1 dự án con)**: đặt ngay trong dự án con đó (thêm phần riêng hoặc tắt bớt rule Lõi).

---

## 4. Xác thực Tính Nhất Quán (Parity)

Router P3 hiện đóng gói `selected_documents` tường minh cho Reasoner qua Context Pack; không có selection thì không nạp tài liệu tùy chọn. Gemini Web và Cloud Code dừng trước admission khi selection tồn tại, do chưa có test giao nhận đầu-cuối. Claude agentic nhận nội dung trong bootstrap; Direct API và GPT/Claude Web nhận qua system guidance; Codex IDE nhận trong `turn/start`. Chưa thể tuyên bố parity giữa **Native Executor** và **External Reasoner**:
- `source_sha256`: Hash SHA-256 tính trực tiếp từ byte nhị phân gốc của file trên đĩa.
- `delivered_sha256`: Hash SHA-256 của nội dung thực sự được chuyển giao tới model/panel.
- `verifyDocumentParity()` bắt buộc có trusted roots, kiểm tra source drift và tự băm trường `content` trong payload; chỉ khai báo hash không đủ để verified. BOM được loại khỏi nội dung giao nhận, nhưng vẫn tính trong hash nguồn.
- `verified` của helper chỉ chứng minh payload được cung cấp khớp tài liệu đã resolve; không chứng minh Native đã nhận/đọc. Parity giữa hai bên phải có bằng chứng giao nhận tại P2b/P3.

## 5. Cấu hình Runtime và ranh giới triển khai

Nguồn Git tại `ai-core/` không phải runtime root. Server chỉ đọc core runtime từ
`AI_CORE_ROOT` (mặc định `~/.gemini/config`, cấu hình máy, không nhận từ MCP
caller). Để đồng bộ byte-for-byte cả `model-router.md` lẫn toàn bộ `ai-core/` sang
runtime `~/.gemini/config/.ai/`, chạy:

```bash
node agents-ai-local/scripts/sync-router-core.mjs
```

Lệnh chẩn đoán `npm --prefix agents-ai-local run doctor` cũng tự động kiểm tra và
xác nhận độ khớp SHA-256 (`Router Core Parity` & `AI Core Docs Parity`). Khi runtime chưa được deploy, fallback/kế thừa core dừng rõ ràng thay vì tự đọc một đường dẫn caller cung cấp.

Ngân sách hiện tại: tối đa 16 tài liệu đã resolve, 256 KiB mỗi file, **256 KiB
tổng nội dung tài liệu**, đồng thời phải nằm trong budget Context Pack của job.
Nâng trần mỗi file cho phép đọc nguyên bản experience hiện có, không tự cắt
phần đuôi hoặc gửi thêm một lượt API để bù tài liệu.

## 6. Ranh giới giữa Lõi Phổ Quát và Dự Án / Harness

Các entrypoint lõi trong `ai-core/` chỉ cung cấp chuẩn mực kỹ thuật và tư duy phổ quát dùng chung; quy chuẩn đặc thù theo framework/UI/nghiệp vụ luôn nằm ở dự án gần nhất và được Resolver ưu tiên khi được chọn.

Harness `agents-ai-local` xử lý có điều kiện path/budget/hash, fencing, single-send, kiểm tra cú pháp/bảo mật (`syntax`, `security`), và chỉ kích hoạt các checker chuyên sâu bổ sung khi dự án tương ứng có cấu hình hoặc cấu trúc phù hợp.


