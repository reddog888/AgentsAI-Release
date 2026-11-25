# 🚀 Nhật Ký Nâng Cấp v0.7.18 (09/11/2026)

> **Trạng thái**: Đã Hoàn Tất & Nghiệm Thu Toàn Tuyến (Completed & Verified)  
> **Thời gian phát hành**: 09/11/2026  
> **Phiên bản trước**: [v0.7.17](./CHANGELOG_v0.7.17.md)  
> **Mức kiểm thử cơ sở (Baseline)**: **756/756 Tests PASS 100% (Zero Regression)**  
> **Mức kiểm thử hoàn tất (Final)**: **788/788 Tests PASS 100% (Zero Regression, 0 fail, 0 skipped)**  

---

## 1. Tóm Tắt Mục Tiêu & Trọng Tâm Phát Triển

Phiên bản **v0.7.18** tiếp tục hoàn thiện, mở rộng và tối ưu hóa hệ thống điều phối đa AI AgentsFullAI trên nền tảng ổn định của v0.7.17:

1. **Khắc Phục Xung Đột Lease Handoff OpenAI/Gemini**: Đã tách bạch hoàn toàn `last_used_at` khỏi `updated_at` trong `AccountManager.updateLastUsed` (`account-manager.js`), triệt tiêu triệt để lỗi `PIN_CHANGED_BEFORE_DISPATCH` khi bàn giao lease executor.
2. **Chuẩn Hóa Chế Độ CLI (Claude & OpenAI) & IDE Độc Quyền Gemini**: Phân định chính xác bản chất vận hành: chỉ duy nhất Gemini có chế độ `IDE` (Antigravity IDE / Cloud Code gRPC); Claude và OpenAI (Codex) chuẩn hóa thành `CLI`. Bộ lọc Modal tự động hiển thị đúng chế độ theo nhà cung cấp; nút badge trên thẻ tài khoản hiển thị nhãn phẳng ngắn gọn `CLI` hoặc `IDE`.
3. **Tối Ưu Hóa Toàn Diện UI/UX Flat Minimalist (0ms Lag, Triệt Tiêu Nháy & Chập Chờn)**: Khắc phục triệt để hiện tượng click kép/nháy đóng mở bất thường; loại bỏ toàn bộ transition dư thừa; chống DOM rebuilding không cần thiết ở modal Models/Pricing/Codex App; đồng bộ mượt mà $0\text{ms}$ phản hồi trên tất cả dropdown/selection.
4. **Phục Hồi Hoàn Hảo Live Quota Cho GPT (OpenAI) & Claude CLI**: Khắc phục lỗi mất nhãn Live Quota trên thẻ GPT khi chuyển sang CLI; phân luồng thông minh giữa Codex App/Native Quota và Extension In-Tab Quota; nới lỏng TTL freshness Codex thành 10 phút (`LIVE_QUOTA_MAX_AGE_MS`); sửa nút Tải lại trên giao diện nhận diện chuẩn xác chế độ `CLI`.
5. **Chuyển Dịch Toàn Diện Kiến Trúc Full DB-Driven Model Catalog (Zero Hardcode)**: Bảng `provider_models` SQLite là Single Source of Truth duy nhất, chỉ khởi tạo 3 sentinel `auto`, người dùng làm chủ hoàn toàn danh mục; đồng bộ cache RAM đa tiến trình tức thì qua `catalog_revision`; cơ chế CAS `expected_updated_at` chống xung đột ghi đồng thời; chuyển đổi an toàn 3 chiều (Canonical ID, Aliases, Wire Slugs).
6. **Gia Cố 6 Điểm Hardening An Toàn & Nghiệm Thu Sống Toàn Tuyến**: Hoàn tất 15/15 bài kiểm tra hardening chuyên sâu (`model-hardening-6points.test.mjs`), cô lập fixture DB test và DB vận hành `bridge.db`, nâng toàn bộ test suite lên **784/784 Tests PASS 100% (Zero Regression)**. Đã nghiệm thu sống qua Model Router trên cả Claude API (`claude-sonnet-5-5`, `claude-haiku-5-5`), Gemini Web (`gemini-4-argon`, Deep Think) và hội đồng 4 AI (Codex, Sonnet 5.5, Gemini 4 Argon, Opus 5.5) đồng thuận tuyệt đối.
7. **Khóa Cứng Native IDE Khi Dùng Model Router & Lệnh Khóa Miệng Gag Order**: Cưỡng chế dispatch từ `lastUserInput` (`[LỆNH CƯỠNG CHẾ ROUTER]`); mài sắc Template dừng khẩn cấp tước quyền lập trình của Native, ép vào vai trò 'Người báo cáo' (Presenter) đưa ra 3 hướng lựa chọn rõ ràng; tiêm chỉ thị `[ĐÌNH CHỈ TÁC VỤ GỐC]` và ép terminate tại `PostInvocation`; xóa bỏ bẫy từ ngữ trong `model-router.md` và đồng bộ 100% Router Core Parity (nâng tổng bộ test lên **785/785 Tests PASS 100%**).
8. **Quy Chuẩn Tự Động Hóa Build 1 Chạm & Nhận Diện Máy Chủ Động (Active Instance Auto-Switching)**: Đóng gói toàn bộ hệ sinh thái qua Node SEA (`AgentsAI-Server.exe`), VSIX cho Anti IDE & VSCode, bảo toàn tuyệt đối thư mục dữ liệu `data/` (SQLite), file cấu hình `.env` và repo `.git` khi build (Bất biến #12). Xây dựng cơ chế `active-instance.js` tự động nhận diện máy chủ hoạt động độc tôn: khi Build chạy, MCP tự động kết nối vào DB của Build; khi Dev chạy, MCP tự động kết nối vào DB của Dev; Idle Watcher tự thoát nhàn rỗi để nạp DB mới mà không cần reload IDE thủ công. Nâng tổng số bài kiểm thử lên **788/788 Tests PASS 100% (Zero Regression)**.

---

## 2. Các Mốc Triển Khai Cốt Lõi

### Mốc 1: Khắc Phục Xung Đột Lease Handoff OpenAI/Gemini (Zero Regression)
- **Vấn đề**: `AccountManager.updateLastUsed` cập nhật đồng thời cả `updated_at` vào bảng `accounts` trong lúc gọi model, làm sai lệch snapshot `expectedPin.updated_at` và kích hoạt phanh `PIN_CHANGED_BEFORE_DISPATCH` ở bước bàn giao executor lease.
- **Giải pháp**: Tách biệt `updateLastUsed` thành `UPDATE accounts SET last_used_at = ? WHERE id = ?`, bảo toàn tuyệt đối mốc cấu hình `updated_at`.
- **Kiểm chứng**: 756/756 tests PASS; kiểm thử kết nối `1 + 1 = ?` sống trên `gpt-6.1-sol` và `claude-fable-5-1` hoàn tất thành công 100%.

### Mốc 2: Chuẩn Hóa Chế Độ CLI (Claude & OpenAI) & IDE Độc Quyền Gemini
- **Bản chất kỹ thuật**: Gemini là AI duy nhất tích hợp sâu với Antigravity IDE qua gRPC Language Server nên giữ nhãn `IDE`. Claude và OpenAI (Codex) hoạt động qua dòng lệnh/harness local tool nên chuẩn hóa thành `CLI`.
- **Giao diện Modal (`account-modal.html` & `modal.js`)**:
  - Tự động đồng bộ Loại Xác Thực và Chế Độ Thực Thi theo nhà cung cấp được chọn (thay thế chuẩn xác `IDE` $\leftrightarrow$ `CLI`):
    - **Gemini**: Loại xác thực hiển thị `IDE Token` (hoặc Cookie, API Key); Chế độ thực thi hiển thị `Web Browser In-Tab (Mặc định)`, `IDE`, và `API Endpoint Trực Tiếp`.
    - **Claude**: Loại xác thực hiển thị `CLI Token` (hoặc Cookie, API Key); Chế độ thực thi hiển thị `Web Browser In-Tab (Mặc định)`, `CLI`, và `API Endpoint Trực Tiếp`.
    - **OpenAI**: Loại xác thực hiển thị `CLI Token`, `OAuth Refresh Token (Codex CLI)` (hoặc Cookie, API Key); Chế độ thực thi hiển thị `Web Browser In-Tab (Mặc định)`, `CLI`, và `API Endpoint Trực Tiếp`.
  - Gợi ý ngắn gọn (`Chế độ IDE cho Gemini`, `Chế độ CLI cho OpenAI`, `Chế độ CLI cho Claude`).
- **Giao diện Thẻ Tài Khoản (`account-card.js`)**:
  - Tối ưu không gian phẳng Flat Minimalist: Giữ nguyên 100% stylesheet và hiệu ứng tương tác của `.mode-badge-ide`, hiển thị nhãn phẳng ngắn gọn dứt khoát `CLI` cho Claude và OpenAI, và `IDE` cho Gemini (không thêm CSS màu hay hiệu ứng thừa).
  - Hỗ trợ chuyển đổi nhanh `WEB` $\leftrightarrow$ `CLI` cho cả Claude và OpenAI tương tự `WEB` $\leftrightarrow$ `IDE` của Gemini.
- **Backend & Định Tuyến An Toàn**:
  - `routes/accounts.js`: Mở rộng schema `execution_mode: z.enum(['web', 'ide', 'api', 'cli'])` cho cả POST và PATCH `/mode`.
  - Tương thích ngược: Chuẩn hóa `cli` tại tầng harness transport sang local harness (`ide`) để toàn bộ 756 bài test và catalog model giữ vững 100% Zero Regression.

### Mốc 3: Tối Ưu Hóa Toàn Diện UI/UX & Triệt Tiêu Chập Chờn Mở/Đóng Dropdown
- **Khắc phục lỗi đóng nhầm khi click nhanh / double-click**: Bổ sung bộ đệm an toàn 350ms (`modalOpenedAt`) và cơ chế phân tách `mousedown` $\rightarrow$ `click` trên backdrop modal (`modal.js`, `models-modal.js`, `pricing-modal.js`, `codex-app-modal.js`, `brain-titles.js`), loại bỏ 100% hiện tượng "mở thì lại đóng, nháy mở rồi đóng rồi mở" do chuột vô tình kích hoạt backdrop ngay khi vừa mount.
- **Xóa bỏ hiện tượng nhấp nháy trắng (Flicker/Flash)**:
  - Loại bỏ thao tác xóa trắng DOM `innerHTML = ''` vô điều kiện trong `models-modal.js`; chỉ cập nhật khi cấu hình model trên server thực sự thay đổi.
  - Sử dụng thuộc tính `hidden`/`disabled` chuẩn thay vì can thiệp `style.display` trên các thẻ `<option>`, ngăn trình duyệt Chromium trên Windows phải hủy và dựng lại OS popup menu.
- **Bảo toàn nguyên tắc Flat Minimalist $0\text{ms}$ GPU Lag**:
  - Loại bỏ triệt để các thuộc tính `transition` làm trễ hiển thị trong `modal.css`, `base.css` và `codex-app.css`.
  - Khởi tạo đồng bộ tức thì, không trì hoãn bất đồng bộ qua `requestAnimationFrame`.
- **Kiểm chứng toàn diện**: Toàn bộ 756/756 bài test PASS 100%, 0 FAIL. Chẩn đoán sức khỏe hệ thống `doctor` hoàn toàn sạch sẽ.

### Mốc 4: Phục Hồi Hoàn Hảo Live Quota Cho GPT (OpenAI) & Claude CLI
- **Nguyên nhân gốc rễ**:
  1. Khi bổ sung chế độ `CLI`, cờ `isIdeMode = isIdeActive || isCliActive` kích hoạt nhánh xử lý IDE trên toàn bộ tài khoản OpenAI/Claude ở chế độ CLI.
  2. Tại nhánh IDE cũ: các tài khoản OpenAI Web dùng Cookie (`hung_tran_k12`, `binbom`) không có tiến trình Codex App Server chạy ngầm nên bị rơi vào nhánh rỗng và hiển thị nhầm `"Chưa có Quota Live"`, che lấp hoàn toàn Quota Live từ Extension (`chatgpt_wham_api`).
  3. Đối với tài khoản Codex Native (`mduy`), hằng số kiểm tra độ tươi (`freshness`) trong `account-manager.js` bị bó hẹp ở mức $15\text{s}$ (`15_000ms`), khiến trạng thái Live chuyển sang `" • lần cập nhật gần nhất"` (màu cam) quá nhanh sau khi tải trang.
  4. Nút bấm "Tải lại" (`handleReload` trong `controllers/accounts.js`) chỉ kiểm tra `currentMode === 'ide'`, bỏ sót `currentMode === 'cli'`, dẫn tới việc bấm tải lại trên các tài khoản CLI không kích hoạt endpoint đọc quota.
- **Giải pháp xử lý**:
  - `account-card.js`:
    - Tách biệt rành mạch 4 nhánh phân giải quota: Gemini IDE $\rightarrow$ OpenAI CLI $\rightarrow$ Claude CLI $\rightarrow$ Web Browser In-Tab.
    - Với OpenAI CLI: ưu tiên đọc từ Codex App/Native (`acc.ide_quota`). Nếu chưa có tiến trình Codex local, tự động fallback mượt mà sang Quota Live Extension (`chatgpt_wham_api`) thay vì hiển thị `"Chưa có Quota Live"`.
    - Với Claude CLI: hiển thị chính xác quota của Claude kèm nhãn `CLI` (loại bỏ hoàn toàn nhãn `Codex IDE` thừa).
    - Cập nhật tooltip nút Tải lại nhận diện chuẩn xác `IDE Live` $\leftrightarrow$ `CLI Live`.
  - `account-manager.js`:
    - Chuẩn hóa thời gian tươi (`freshness`) của Codex Native thành `LIVE_QUOTA_MAX_AGE_MS` ($10\text{ phút}$), đồng bộ hoàn toàn với thời gian sống của Live Quota toàn hệ thống.
  - `controllers/accounts.js`:
    - Cập nhật `handleReload` tiếp nhận và xử lý chuẩn xác cả `currentMode === 'ide'` và `currentMode === 'cli'`.
- **Kiểm chứng**:
  - `dashboard-quota-on-demand.test.mjs`: 21/21 PASS 100%.
  - Toàn bộ Test Suite: **756/756 Tests PASS 100% (Zero Regression)**.
  - `doctor`: 5 PASS, 0 FAIL. Quota Live của GPT phục hồi nguyên vẹn với đầy đủ thanh phần trăm, đếm ngược và màu xanh Live.

---

### Mốc 5: Chuyển Dịch Toàn Diện Kiến Trúc Full DB-Driven Model Engine (Zero Hardcode)
- **Bối cảnh & Vấn đề**:
  - Trước đây, `model-engine.js` hardcode danh mục model tĩnh và bảng alias thủ công trong mã nguồn JS.
  - Cấu hình model tùy chỉnh lưu ở `localStorage` trình duyệt, không chia sẻ được giữa các tiến trình và không bền vững.
- **Giải pháp Kiến trúc Hiện đại hóa (Đồng thuận qua `/grill-me` và Codex harness feedback)**:
  1. **SQLite SSOT & Phân Tách Cấu Hình Transports (`client.js`)**:
     - Tạo bảng `provider_models` với Primary Key `(provider, id)`.
     - Lưu trữ cấu hình transport riêng biệt (`web`, `api`, `ide`) dạng JSON linh hoạt (`wireSlug`, `reasoningEfforts`, `reasoningType`), bảo toàn sự khác biệt giữa các kênh giao thức.
     - Tự động nạp danh mục model chuẩn và test contracts qua seed file `default-models-manifest.json` trong lần migration đầu tiên.
  2. **In-Memory RAM Cache Tự Động Đồng Bộ Đa Tiến Trình (`model-engine.js`)**:
     - Thêm khóa `catalog_revision` đơn điệu tăng trong `system_state`.
     - Phân giải $O(1)$ tức thì từ RAM cache ($<0.02\text{ms}$), kiểm tra `catalog_revision` để nạp lại nguyên tử khi có thay đổi từ bất kỳ tiến trình nào (Fastify Server, MCP stdio, Test Runner).
     - Áp dụng Lazy Loader `getDb()` bằng `createRequire` để ngăn ngừa ô nhiễm DB khi test runner chạy môi trường tạm (`process.env.DB_PATH`), tích hợp fallback baseline an toàn cho mock tests.
  3. **REST API Đầy Đủ & Fail-Safe Guards (`routes/models.js`)**:
     - Cung cấp: `GET /api/models`, `POST /api/models/:provider`, `PUT /api/models/:provider/:id`, `DELETE /api/models/:provider/:id`.
     - Fail-Safe Guard: Cấm xóa model `auto` và cấm xóa model đang được cấu hình sử dụng trong `system_state`.
  4. **Nâng Cấp Web Local Dashboard (`models-config.js` & `models-modal.js`)**:
     - Chuyển toàn bộ thao tác CRUD sang gọi REST API SQLite.
     - Cơ chế **Migrate on-access** tự động quét các model lưu tạm trong `localStorage` trước đây đẩy lên SQLite và dọn sạch `localStorage`.
  5. **Gia Cố Toàn Diện Kiến Trúc & Xử Lý 4 Điểm Tinh Chỉnh Cuối (Đồng Thuận Codex)**:
     - **Seed An Toàn (Chống Ghi Đè Builtin)**: Đổi seed sang `INSERT OR IGNORE INTO provider_models`, bảo toàn 100% các sửa đổi của người dùng đối với model builtin qua các lần restart server hoặc khởi chạy MCP.
     - **Safe Migration 409 Verification**: Không coi mọi HTTP 409 là thành công; chỉ dọn khỏi `localStorage` khi model thực sự đã tồn tại trên server, bảo toàn dữ liệu model cũ khi gặp xung đột alias/wireSlug.
     - **Độc Lập o3-mini & o3-pro**: Gỡ bỏ ánh xạ sai `o3-mini -> o3-pro`; trả lại định danh độc lập chuẩn xác cho `o3-mini`.
     - **Tích Hợp & Cô Lập Test Suite**: Sửa đường dẫn `model-hardening-6points.test.mjs` thành độc lập hoàn toàn với `cwd`, tự động cô lập `DB_PATH` trong temp directory khi chạy riêng lẻ, và tích hợp trực tiếp vào `run-tests.mjs`.
- **Kiểm định Toàn diện (Zero Regression)**:
  - `node src/test/model-engine.test.js`: PASS 7/7 suites.
  - `node --test src/test/model-hardening-6points.test.mjs`: PASS 15/15 tests chuyên sâu (độc lập `cwd` và DB cô lập).
  - `node src/test/claude-single-turn.test.mjs`: PASS 17/17 tests.
  - `node src/test/bridge-job-recovery.test.mjs`: PASS 25/25 tests.
  - Toàn bộ Test Suite Tổng Thể (`run-tests.mjs`): **771 / 771 Tests PASS 100% (0 fail, 0 skipped, duration ~69.6s)**.
  - Chẩn đoán sức khỏe hệ thống: `npm run doctor` **4 PASS, 3 WARN (chưa kiểm chứng), 0 FAIL**.




### Mốc 6: Hoàn Tất Catalog SQLite & Gia Cố 6 Điểm Hardening An Toàn (2026-11-09)

Mốc này hoàn thiện kiến trúc Full DB-Driven Model Catalog và thay thế cơ chế seed danh mục tĩnh bằng SQLite Single Source of Truth:

- **Bảo Tồn Đúng 10 Model Thực Tế**: Giữ đúng 10 model người dùng xác nhận, loại bỏ hoàn toàn mã tĩnh cũ; chỉ duy nhất 3 mục `auto` được hệ thống bảo vệ. Không làm thay đổi tài khoản ghim hoặc cấu hình `model_config` đang chọn.
- **Tách Biệt Fixture & Vận Hành (Zero DB Pollution)**: Bỏ danh mục/alias dự phòng trong JS, seed vận hành chỉ chứa sentinel `auto`. Fixture model lịch sử (`model-catalog.json`) chỉ được nạp cho DB thử nghiệm (`helpers/catalog-fixture-env.mjs`), bảo vệ 100% cơ sở dữ liệu thật `bridge.db`.
- **Khôi Phục Toàn Diện Sửa/Xóa & Atomic Rename**: Cho phép sửa Mã Model và tên hiển thị. Khi đổi ID, hệ thống tự động cập nhật lựa chọn active model và wire slug suy từ ID trong cùng transaction nguyên tử; bảo toàn tuyệt đối wire slug tùy chỉnh và transport `null`.
- **Đồng Bộ RAM Cache $O(1)$ & Khóa CAS**: Ghi catalog và tăng `catalog_revision` nguyên tử (`BEGIN IMMEDIATE`), Server và MCP đồng bộ cache ngay lập tức qua revision check. Kiểm tra CAS `expected_updated_at` chặn đứng race condition khi sửa đa tab.
- **Chống Nhập Lại LocalStorage (Zero Zombie Migration)**: Cơ chế cờ `catalog_user_owned` sao lưu và dọn sạch `localStorage` cũ, không bao giờ tự động POST lại model cũ mà người dùng đã xóa.
- **Gia Cố 6 Điểm Hardening An Toàn (`model-hardening-6points.test.mjs`)**:
  1. *Validation & Collision*: Chặn regex không hợp lệ, chống xung đột 3 chiều (Canonical ID, Aliases, Wire Slugs).
  2. *Atomic CAS Updates*: Kiểm tra `expected_updated_at`, trả về HTTP 409 khi xung đột phiên bản.
  3. *Active Model Protection*: Chặn xóa model đang được chọn làm active model trong `system_state`.
  4. *Atomic Rename & Wire Slugs*: Đổi ID cập nhật lựa chọn đồng thời chỉ cập nhật wire slug mặc định, giữ nguyên slug tùy chỉnh.
  5. *Multi-process Cache Sync*: Đọc lại DB tức thì khi `catalog_revision` thay đổi.
  6. *Claude Adaptive Constraint*: Chặn cấu hình `effort: none` đối với model Claude chế độ `adaptive`.
- **Nghiệm Thu Sống Toàn Tuyến (Live Probes via @model-router)**:
  - Claude API Probe (`claude-sonnet-5-5` & `claude-haiku-5-5`): Trả lời phép tính `1 + 1 = 2`, fencing token đơn điệu tăng, giải phóng lease sạch sẽ.
  - Gemini Web In-Tab Probe (`gemini-4-argon`, Deep Think): Phiên tab In-Tab hoạt động chuẩn xác, nhận kết quả Deep Think, không phân kỳ thread.
  - Hội đồng 4 AI (OpenAI Codex, Claude Sonnet 5.5, Google Gemini 4 Argon, Claude Opus 5.5): Đạt đồng thuận tuyệt đối 100% về tính tinh gọn, toàn vẹn dữ liệu và độ sẵn sàng đưa vào vận hành.
- **Kiểm Chứng Toàn Diện (Zero Regression)**:
  - `user-model-catalog.test.mjs`: **13/13 tests PASS**.
  - `model-hardening-6points.test.mjs`: **15/15 tests PASS**.
  - `model-engine.test.js`: **7/7 suites PASS**.
  - Toàn bộ Test Suite Tổng Thể (`run-tests.mjs`): **784/784 tests PASS 100% (0 fail, 0 skipped, duration 73.6s)**.
  - Chẩn đoán hệ thống: `npm run doctor` hoàn thành <500ms, DB WAL ổn định, không có xung đột lease.
- **Tài Liệu Vận Hành**: [Hướng dẫn Quản Lý Model Catalog](../agents-ai-local/docs/model-catalog.md). Cần Restart Fastify Server / MCP Server và Reload Dashboard để áp dụng cấu hình mới nhất.

---

### Mốc 7: Khóa Cứng Native IDE Khi Dùng Model Router & Lệnh Khóa Miệng Gag Order (2026-11-09)

Mốc này giải quyết triệt để 2 khoảng trống lớn khi Anti IDE Native làm việc với Model Router: Native tự ý trả lời chay từ đầu, hoặc tự ý phân tích/làm thay bài toán gốc sau khi Router gặp sự cố phanh khẩn cấp.

- **Cưỡng Chế Dispatch Từ `lastUserInput` (Trụ Cột 1)**:
  - Tích hợp hàm `hasRouterDirective` vào `native-halt.js`.
  - Tại sự kiện `PreInvocation`, nếu `lastUserInput` chứa cú pháp `@model-router`, `/model-router` hoặc đính kèm `model-router.md`, Hook tự động tiêm `[LỆNH CƯỠNG CHẾ ROUTER]` vào context: ép buộc Native phải thực thi tiền trạm `preflight_check` và điều phối `delegate_ai` tới Bộ Não ngoài đang ghim, nghiêm cấm tuyệt đối việc Native tự ý sinh văn bản trả lời chay.
- **Lệnh Khóa Miệng Gag Order & Presenter Template (Trụ Cột 2 & 4)**:
  - Nâng cấp chuỗi chỉ thị `STOP` trong `native-halt.js` và nội dung text trong `emergency-halt.js` thành khuôn mẫu (Template) bất biến mang tính mệnh lệnh hệ thống tối cao:
    - Tước bỏ danh xưng "Kỹ sư AI" của Native, ép Native đóng vai "Người báo cáo mù" (Blind Presenter).
    - Xuất trình nguyên văn: Mã lỗi, Diễn giải, Thông báo gốc và Job ID.
    - Nêu rõ 3 hướng lựa chọn hành động tiếp theo: (1) Đổi nguồn/thử lại; (2) Tra cứu trạng thái; (3) Chờ người dùng ra chỉ thị tường minh có cho phép Native tự làm hay không.
    - Cấm tuyệt đối Native tự ý phân tích kiến trúc, suy đoán nguyên nhân hoặc đề xuất code thay thế cho yêu cầu gốc.
  - Tận dụng `lastUserInput` trong `PreInvocation` khi đã phanh để tiêm chỉ thị `[ĐÌNH CHỈ TÁC VỤ GỐC]`, vô hiệu hóa hoàn toàn thói quen "nhiệt tình thái quá" (Helpfulness Bias) của mô hình.
- **Cưỡng Chế Đóng Băng Tiến Trình (Trụ Cột 3)**:
  - Tại `PostInvocation`: Khi cờ `halted` đang bật, ép `terminationBehavior: 'terminate'` ngay sau lượt báo lỗi, đóng băng toàn bộ tiến trình và trả lại quyền quyết định hoàn toàn cho Người dùng.
- **Xóa Bỏ Bẫy Từ Ngữ & Đồng Bộ Toàn Diện**:
  - Sửa đổi dòng 14-16 và Mục 5 trong `.ai/model-router.md`, đồng bộ byte-identical sang `~/.gemini/config/.ai/model-router.md` (giữ 100% SHA256 Router Core Parity).
  - Cập nhật quy tắc an toàn trong `rules/router-safety.md` và `AGENTS.md` Rule 11.
- **Kiểm Định Kỹ Thuật (Zero Regression)**:
  - Bổ sung test case 7 trong `context-scope-and-halt-regression.test.mjs`: xác nhận tiêm `ENFORCE_ROUTER` chuẩn xác và không tiêm nhầm khi prompt không có directive (8/8 tests PASS).
  - Khảo sát và đồng thuận 100% từ cả **Claude Haiku 5.5**, **Claude Opus 5.5**, **Codex** và **Gemini 4 Argon (Deep Think)** qua Model Router.
  - **Tri-Model Consensus (ADR-008 & ADR-012 / Late Result Recovery Invariant)**:
    - *Bối cảnh tranh luận*: Claude Opus 5.5 ban đầu đánh giá "CHƯA ĐẠT" vì coi việc `native-halt.js` cho phép gọi `complete_hybrid_task(is_read_only=true)` trong nhánh tra cứu (`stage='looked_up'`) là vi phạm nguyên tắc chỉ đọc thuần túy.
    - *Lập luận bảo vệ từ Codex (Native Executor)*: Workspace Lease là tài nguyên khóa Mutex độc quyền toàn cục. Khi nhận kết quả muộn (Late Result), nếu cấm Native gọi `complete`, task không bao giờ đạt terminal state, lease bị giam vĩnh viễn và task mới bị chặn bởi `HYBRID_TASK_ALREADY_ACTIVE`. Thao tác này là tín hiệu State ACK & Release Lock bắt buộc. Việc Hook kiểm tra nghiêm ngặt `args.result === undefined && args.error === undefined` tước hoàn toàn quyền sửa kết quả của Native, bảo toàn nguyên vẹn tính bất biến Single Source of Truth của Router.
    - *Đồng thuận từ Claude Opus 5.5*: Rút lại kết luận "CHƯA ĐẠT", phân định rạch ròi giữa *Data Mutation* (bị cấm tuyệt đối) và *Lifecycle State ACK* (bắt buộc phải có để nhả tài nguyên), khuyến nghị giữ nguyên 100% mã nguồn hiện tại.
    - *Phán quyết tối cao từ Gemini 4 Argon (Deep Think)*: Khẳng định lập luận của Codex là thiết kế "by-design bắt buộc", không phải lách luật; rà soát 3 kịch bản phòng thủ hệ thống phân tán (Zombie Lease TTL, Idempotency, Persist before ACK) và xác nhận hệ thống đã có sẵn `DEFAULT_TTL_MS = 60s` cùng lưu bền vững vào `delegation_runs` trước khi ACK.
    - *Quyết định chung*: Đạt đồng thuận tuyệt đối giữa 3 mô hình, giữ nguyên 100% mã nguồn, đóng băng tiến trình và đưa vào vận hành Pilot có giám sát (Production-Ready).

---

### Mốc 8: Quy Chuẩn Tự Động Hóa Build 1 Chạm & Nhận Diện Máy Chủ Động (Active Instance Auto-Switching)
- **Bối cảnh & Vấn đề**:
  - Khi đóng gói bản Release ra Desktop (`AgentsAI-Release`), Web Local đọc/ghi database tại `Desktop/AgentsAI-Release/data/bridge.db`.
  - Trong khi đó, file cấu hình MCP của IDE (`mcp_config.json`) trỏ cố định vào thư mục Dev, dẫn đến tình trạng MCP đọc SQLite của Dev và không nhận diện được các thay đổi về Ghim tài khoản, Đổi Model từ Web Local của bản Build.
- **Giải pháp Kiến trúc Hiện đại hóa (Bất biến #12 & Active Instance Registry)**:
  1. **Quy trình Build 1 Chạm Tự Động (`scripts/build.mjs`)**:
     - Tự động đóng tiến trình cũ (`taskkill /F /IM AgentsAI-Server.exe`) để chống lỗi `EBUSY`.
     - Tích hợp chẩn đoán tiền trạm `diagnose.mjs` (Doctor Preflight Diagnostic).
     - Bundle toàn bộ server qua esbuild, đóng gói Node SEA (`AgentsAI-Server.exe` với `useCodeCache: true`) và tạo file `.vsix` cho cả Antigravity IDE lẫn VSCode/Cursor.
     - Xuất toàn bộ hệ sinh thái ra `Desktop/AgentsAI-Release`.
  2. **Bảo toàn Dữ liệu & Bí mật Tuyệt đối**:
     - Bỏ qua `.git`, `.env` và thư mục `data/` trong vòng lặp dọn dẹp thư mục release.
     - Tự động đồng bộ database ban đầu từ Dev sang Release nếu Release chưa có DB.
     - `.gitignore` trong release loại trừ toàn bộ file database (`.db`, `.db-wal`, `.db-shm`), bảo vệ tuyệt đối bí mật người dùng khi quản lý repo release.
  3. **Cơ chế Nhận diện Máy chủ Hoạt động Độc tôn (`src/config/active-instance.js`)**:
     - Khi Fastify Server chạy (Build hoặc Dev): tự động đăng ký PID và database path vào tệp runtime `~/.gemini/config/agents-ai-active-instance.json`. Khi tắt, tự dọn dẹp sạch sẽ.
     - `src/config/index.js`: MCP Server trong IDE tự động kiểm tra xem máy chủ nào đang hoạt động thực tế (kiểm tra PID sống trong 0.005ms qua `process.kill(pid, 0)` và đường dẫn DB). Nếu Build chạy $\rightarrow$ MCP kết nối DB Build; nếu Dev chạy $\rightarrow$ MCP kết nối DB Dev; nếu cả 2 tắt $\rightarrow$ mặc định Dev DB.
     - `src/mcp/server.js`: Tích hợp bộ giám sát nhàn rỗi (`Idle Watcher` unref timer 2s). Khi người dùng chuyển đổi máy chủ, MCP tự động thoát sạch sẽ (`exit(0)`) để IDE tự khởi động lại tiến trình MCP mới nạp đúng DB mà không cần reload IDE thủ công.
- **Kiểm định Kỹ thuật (Zero Regression)**:
  - Bổ sung `active-instance-switching.test.mjs` với 4 bài test chuyên sâu xác thực tính sống của PID, tính năng tự dọn dẹp file rác khi PID chết và phân giải DB động (4/4 PASS).
  - Nâng toàn bộ bộ kiểm thử tổng thể lên **788/788 Tests PASS 100% (Zero Regression, 0 fail, 0 skipped)**.
  - Nghiệm thu sống qua Model Router từ cả 3 mô hình (**Claude Haiku 5.5**, **Claude Opus 5.5**, **GPT-6.1-Sol**) đều đạt đồng thuận tuyệt đối về tính ổn định, an toàn dữ liệu và tính sẵn sàng vận hành.
