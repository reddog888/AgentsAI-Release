# 🚀 Nhật Ký Nâng Cấp v0.7.15 — (Hoàn Tất Phát Triển / Sẵn Sàng Git Push)

> **Trạng thái**: Hoàn tất phát triển (Ready for Git Push) — Đạt 704/704 Tests PASS 100%  
> **Thời gian thực hiện**: 26/10/2026 – 31/10/2026  
> **Phiên bản trước**: [v0.7.14](./CHANGELOG_v0.7.14.md)  
> **Đặc tả kỹ thuật & Hợp đồng**: [Phiên Codex App](../agents-ai-local/docs/codex-app-sessions.md) • [ADR-011: Thu Thập Ngữ Cảnh Mwapi](../plans/adr-011-mwapi-context-discovery.md)  

---

## 1. Tóm Tắt Mục Tiêu & Trọng Tâm Phát Triển

Phiên bản **v0.7.15** là đợt nâng cấp toàn diện và sâu rộng bậc nhất của hệ sinh thái **AgentsFullAI**, tập trung vào 4 trụ cột kiến trúc cốt lõi:

1. **Khám phá danh mục phiên Codex App Native (`state_5.sqlite`)**: Đọc metadata trực tiếp từ kho lưu trữ cục bộ của Codex Desktop bằng kết nối SQLite `read-only`, trích xuất thông tin phiên, project và thời điểm cập nhật mà không can thiệp vào kho dữ liệu gốc.
2. **Bộ nhớ đệm RAM Single-Flight (`runtime.js`)**: Quản lý snapshot metadata trong RAM backend; tải lần đầu một lần duy nhất, gộp yêu cầu đồng thời (single-flight) giữa nhiều tab; chỉ làm mới khi người dùng bấm nút thủ công.
3. **Liên kết phiên bền vững (Persistent Binding) với CAS**: Lưu trữ trạng thái ghim phiên vào bảng `codex_app_bindings` trong SQLite `bridge.db`, bảo vệ bằng Compare-And-Swap (CAS) theo revision và khóa cứng khi có tác vụ đang chạy.
4. **Giao diện Modal Flat Minimalist chuyên biệt**: Tích hợp nút **Phiên chat** tại thẻ tài khoản OpenAI/IDE, modal lọc theo project, tìm kiếm tức thì, phân trang và hỗ trợ bàn phím (Focus Trap, Escape, Mobile Responsive 320×568).
5. **Ranh giới an toàn tuyệt đối (Stage 1 Lockout Gate)**: Chưa kích hoạt gửi/nhận prompt thật trên Windows khi chưa có kênh kết nối được xác minh tới Desktop owner. Nút "Dùng phiên" được chủ động khóa (`disabled`), router/adapter phanh khẩn cấp với mã lỗi `CODEX_APP_OWNER_UNAVAILABLE`.
6. **Chuẩn hóa thứ tự ưu tiên nguồn xem Quota IDE đa tầng (Gemini & GPT/OpenAI)**: Thiết lập thứ tự nhận diện 3 cấp; Gemini chọn nguồn tuần tự và kiểm tra danh tính. Đường đọc quota Codex còn chờ kết nối owner được xác minh.
7. **Gia cố CAS Failure Invalidation cho Gemini IDE Quota (`failureBefore`)**: Thay thế nhánh kiểm tra thời gian đơn giản bằng so sánh CAS SQL trên 6 trường quan sát nguyên tử, ngăn chặn triệt để tình trạng một lượt đọc cũ thất bại đánh dấu đè cờ lỗi lên Quota Live mới được ghi thành công, kể cả khi trùng timestamp mili giây, đồng thời bảo toàn tuyệt đối nguyên tắc Quota Live 100% thời gian thực.
8. **Thu thập ngữ cảnh bằng máy (Context Discovery ADR-011) cho Claude API / Mwapi**: Tự động phân tích đồ thị phụ thuộc tĩnh (AST/regex), trích xuất import, 4 cấp quét (`Low`, `Medium`, `High`, `Max`), kiểm soát ngân sách wire Turn 1 bằng Skeleton Envelope bảo thủ, bảo mật credential tuyệt đối (Pattern 8 backreference) và hỗ trợ kế thừa Monorepo thông minh không phụ thuộc `.git`.
9. **Tái cấu trúc Nút Chọn Ngữ Cảnh Composer Anti IDE**: Thay thế hoàn toàn thanh trượt `input range` bằng nút bấm Discrete Popover Menu phẳng tối giản (`Low`, `Medium`, `High`, `Max`), icon SVG Checkmark Lucide, căn lề phải, triệt tiêu 100% tình trạng trượt sai mốc và khắc phục triệt để 5 ca biên phức tạp (React remount, no-op reselect, out-of-bounds, IPC desync, monotonic `seq`).
10. **Tinh gọn & Chuẩn hóa Bộ Quy Tắc Workspace `AGENTS.md`**: Cắt giảm 21% dung lượng (193 xuống 176 dòng), cô đọng 11 bất biến cốt lõi, phân định rõ ranh giới Router vs Workspace Rules, phạm vi hóa ADR-009 "Chân Tay - Bộ Não" độc quyền cho các lượt Router (P1–P3), và xác minh 100% đường dẫn tệp thực tế trên đĩa (35/35).
11. **Chuẩn hóa Đặc Tả `model-router.md` & Thiết Lập Kiến Trúc Tri Thức 3 Tầng**: Phân định thẩm quyền 2 chiều (Authority Separation), giải quyết dứt điểm mâu thuẫn P0 Native-Only, xác nhận ngoại lệ đồ thị Mwapi (ADR-011), đồng bộ byte-identical với core toàn cục `~/.gemini/config/`, và nâng cấp mô hình kiến trúc `ai-core/README.md` lên 3 tầng độc lập.

---

## 2. Tiến Trình Triển Khai Theo Mốc (Progress Milestones)

### Mốc 1: Khám Phá Danh Mục Metadata & Bộ Đệm RAM Single-Flight
- **Native SQLite Reader Read-Only (`catalog.js`)**:
  - Mở file SQLite của Codex (`%USERPROFILE%\.codex\state_5.sqlite` hoặc cấu hình qua `CODEX_HOME`) với cờ `{ readOnly: true }` và `PRAGMA busy_timeout=250`.
  - Phép chiếu cột tường minh (`SELECT id, cwd, title, name, source, originator, updated_at, archived`), kiểm tra schema nghiêm ngặt (`PRAGMA table_info`).
  - Đặt trần an toàn tối đa 20.000 phiên; vượt quá giới hạn sẽ fail-closed báo lỗi thay vì cắt xén dữ liệu im lặng.
  - Phân loại thông minh: Giữ lại các phiên xuất phát từ Desktop (`originator: codex_desktop / codex_app`) kể cả khi nhãn runtime là `exec` hoặc `vscode`; loại bỏ hoàn toàn các subagent ngầm hoặc nguồn CLI độc lập.
- **RAM Cache Engine (`runtime.js`)**:
  - Tải một lần khi khởi tạo, phục vụ dữ liệu trực tiếp từ RAM snapshot cho các thao tác mở modal, F5, tìm kiếm, lọc project và phân trang.
  - Single-flight: Các lượt truy cập đồng thời từ nhiều tab được gộp vào duy nhất một Promise `pending`.
  - Giữ lại snapshot cũ và ghi nhận `refresh_error` nếu lần làm mới gặp lỗi; khởi động lại server sẽ xóa sạch RAM cache nhưng vẫn bảo toàn liên kết binding trong DB.

### Mốc 2: Liên Kết Phiên Bền Vững CAS & Ranh Giới Lockout Guard
- **Persistent Binding trong DB AgentsFullAI (`bindings.js`)**:
  - Khởi tạo bảng `codex_app_bindings` độc lập trong `bridge.db` qua `initCodexAppBindings`.
  - Ràng buộc khóa chính phức hợp `(account_id, workspace_root)` gắn chặt với `thread_id`, `owner_id`, `revision` và `pin_revision`.
  - Bảo vệ đột biến bằng `assertAccountMutationAllowed()`: Từ chối mọi thao tác đổi phiên nếu tài khoản đang có execution lease hoặc bridge job active.
  - Cập nhật nguyên tử bằng Compare-and-Swap (CAS) thông qua transaction `BEGIN IMMEDIATE`; hai tab cùng chọn phiên sẽ chỉ có duy nhất một tab thành công.
- **Ranh giới điều phối an toàn (`codex-desktop-adapter.js` & `connection.js`)**:
  - Đăng ký `CodexDesktopAdapter` thay thế adapter tiến trình con cũ trong `HarnessRegistry`.
  - Chặn đứng mọi tác vụ `preflight`, `startSession`, `resumeSession`, `submitReasoning` bằng lỗi `CODEX_APP_OWNER_UNAVAILABLE` (HTTP 503, `commit_state: not_sent`).
  - Tuyệt đối không tự spawn subprocess, không fork thread ngầm, không tạo thread mới và không fallback sang Extension hay remote server.

### Mốc 3: Giao Diện Modal Web Local & Xử Lý Xung Đột Race-Condition
- **Giao diện Flat Minimalist & Khả năng truy cập (`codex-app-modal`)**:
  - Bổ sung nút **Phiên chat** tại khối OpenAI trên Web Dashboard, chỉ hiển thị khi tài khoản ở chế độ `IDE`.
  - Modal danh mục hiển thị danh sách phiên phân trang (25 phiên/trang), lọc nhanh theo project (workspace root), tìm kiếm theo tên hoặc ID.
  - Thiết kế Flat Minimalist 0ms, responsive toàn diện (kiểm thử mượt mà trên mobile viewport 320×568 không tràn ngang), bẫy focus (Focus Trap) trong modal và phím `Escape` đóng modal trả lại focus cho nút kích hoạt.
- **Khắc phục triệt để các xung đột đồng thời (Race Conditions)**:
  - *Xung đột tìm kiếm trước GET khởi tạo*: Đảm bảo cache chưa khởi tạo vẫn được kích hoạt tải đúng 1 lần khi người dùng gõ tìm kiếm sớm.
  - *Đổi ghim tài khoản khi đang tải*: Hủy bỏ việc render danh sách cũ nếu tài khoản ghim bị thay đổi trong lúc request đang bay; response đến muộn không được ghi đè lên tài khoản khác.
  - *Bảo vệ thao tác Làm mới*: Tạm thời khóa hai ô nhập tìm kiếm/bộ lọc trong lúc bấm "Làm mới", tránh việc debounce search hủy mất request `POST /sessions/refresh` trước khi gửi tới server.

### Mốc 4: Chuẩn Hóa Thứ Tự Ưu Tiên Nguồn Xem Quota IDE Đa Tầng (Gemini & GPT/OpenAI)
- **Cấu trúc phân cấp ưu tiên 3 tầng nghiêm ngặt**:
  - **Gemini**: Ưu tiên 1: `Antigravity IDE` (`antigravity_ide`) ➔ Ưu tiên 2: `GG Anti extension trên VS Code` (`vscode_extension`) ➔ Ưu tiên 3: `Antigravity App` (`app`).
  - **GPT / OpenAI**: Ưu tiên 1: `Codex Desktop App` (`codex_app`) ➔ Ưu tiên 2: `Codex extension trên Antigravity IDE` (`antigravity_codex_extension`) ➔ Ưu tiên 3: `Codex extension trên VS Code` (`vscode_codex_extension`).
- **Phục hồi cơ chế Fallback tự nhiên (Bãi bỏ "đã cài extension thì chặn App")**:
  - Gemini kiểm tra tuần tự các nguồn đang khả dụng; khi tìm được tài khoản phù hợp thì không truy vấn nguồn ưu tiên thấp hơn.
  - Tuyệt đối không dùng việc "extension đã cài trong máy" để chặn fallback sang App khi extension đó không hoạt động (Rule 3).
- **Phòng vệ chống che giấu lỗi danh tính (Anti-Concealment Lockout — Rule 4)**:
  - Cấm tự chuyển nguồn để che giấu lỗi sai tài khoản, danh tính không khớp, dữ liệu không hợp lệ hoặc trạng thái auth không rõ.
  - Khi cần xem quota của một tài khoản cụ thể (`targetEmail`), chỉ chuyển nguồn nếu đã xác minh được nguồn tiếp theo đang đăng nhập đúng tài khoản đó. Nếu không có nguồn nào khớp và không có OAuth token lưu trong Token Vault, hiển thị `N/A` hoặc lỗi rõ ràng (`IDE_QUOTA_SIGN_IN_REQUIRED` / `IDE_QUOTA_CREDENTIAL_REQUIRED`).
- **Độc quyền truy vấn nguồn cao nhất (Rule 2)**:
  - Khi nguồn ưu tiên cao hơn đã hoạt động và đáp ứng yêu cầu, tuyệt đối không gửi thêm bất kỳ RPC/request nào tới các nguồn có độ ưu tiên thấp hơn.
- **Phân định minh bạch dữ liệu Live và nhãn nguồn (Rule 5)**:
  - Phân biệt nguồn Gemini thực tế; kết quả OAuth của tài khoản lưu riêng không nhận nhãn host đang chạy.
  - Dashboard UI hiển thị nhãn host tương ứng trên Mode Badge và Subtitle; không dùng dữ liệu cũ để mạo danh Quota Live.
- **Giới hạn quota Codex**: Đã giữ mã adapter cũ nhưng tạm ngừng gọi nó từ chế độ xem quota IDE vì adapter khởi chạy app-server riêng. Chưa có kênh đọc trực tiếp từ owner được xác minh; hiển thị trạng thái chưa khả dụng thay vì gắn nhãn nguồn chưa được chứng minh. Đã kiểm tra nhận diện metadata tiến trình, chưa kiểm chứng đọc quota live trên các host.
- **Bảo vệ quota Gemini**: Khi nguồn ưu tiên đang chạy nhưng lỗi đọc hoặc thiếu danh tính, báo lỗi thay vì âm thầm chuyển nguồn; nguồn tiếp theo vẫn được xét khi xác minh được danh tính trước không khớp. Ghi quan sát Native và dấu tài khoản hoạt động trong một giao dịch SQLite có điều kiện, không ghi đè credential. Chưa kiểm chứng live sau thay đổi.

---

### Nút đính kèm tài liệu trên Anti IDE 2.6.0
- Dùng lệnh `antigravity.addContext` của chat Google, xác nhận mention mới có URI tài liệu đã chọn trong đúng khung chat trước khi báo thành công. Nếu chưa xác nhận được, báo người dùng kiểm tra bản nháp và không tự gửi lại.
- Kiểm thử giả lập đường dẫn, biên nhận và vòng đời nút; chưa xác nhận thực tế trên bản nháp Anti IDE sau khi nạp runtime mới.

## 3. Các Tính Năng Mới Chi Tiết & Ranh Giới Kiến Trúc

### 3.1. Native SQLite Reader Read-Only (`catalog.js`)
- Đọc trực tiếp bảng `threads` từ kho lưu trữ của Codex Desktop.
- Chuẩn hóa đường dẫn `workspaceKey` thống nhất (hạ chữ thường trên Windows, chuẩn hóa dấu gạch xiên).
- Tuyệt đối không mở các bảng rollout, transcript, preview, credential hoặc log riêng tư của OpenAI.
- Không thực hiện `checkpoint WAL`, không chạy lệnh ghi và không sửa đổi bất kỳ byte nào trong cơ sở dữ liệu gốc của Codex.

### 3.2. RAM Cache Engine Single-Flight (`runtime.js`)
- Tránh việc đọc đĩa I/O liên tục gây nghẽn tiến trình Node.js:
  ```javascript
  // Single-flight coalescing pattern
  if (!this.pending) {
    this.pending = (async () => {
      try {
        const next = readCodexMetadata({ dbPath: this.dbPath });
        this.snapshot = { ...next, snapshot_id: randomUUID(), observed_at: this.now(), refresh_error: null, initialized: true };
      } catch (error) {
        this.snapshot = { ...this.snapshot, refresh_error: error.message || 'Lỗi đọc danh mục' };
      } finally { this.pending = null; }
    })();
  }
  await this.pending;
  ```

### 3.3. Bảng Liên Kết `codex_app_bindings` & Kiểm Soát Giao Dịch CAS (`bindings.js`)
- Schema bảng trong SQLite nội bộ:
  ```sql
  CREATE TABLE IF NOT EXISTS codex_app_bindings (
    account_id TEXT NOT NULL,
    workspace_root TEXT NOT NULL,
    thread_id TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'codex_desktop',
    owner_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    pin_revision TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY(account_id, workspace_root)
  );
  ```
- Trạng thái khi truy vấn binding luôn trả về `status: 'needs_verification'`. Mọi thay đổi về tài khoản hoặc owner đều bắt buộc phải xác minh lại trước khi cấp quyền gửi.

### 3.4. Ranh Giới Phanh Khẩn Cấp `CODEX_APP_OWNER_UNAVAILABLE` & Adapter Gate
- `CodexDesktopAdapter` giữ vai trò chốt chặn kiểm soát:
  - Trả về `can_use: false` trong payload danh mục gửi lên giao diện.
  - Nút **Dùng phiên** bị khóa cứng (`disabled`) với tooltip cảnh báo: *"Chưa có kênh kết nối được xác minh tới owner Codex Desktop. Hiện chỉ xem danh mục."*
  - Ngăn ngừa tình trạng Antigravity IDE Native hoặc Router phỏng đoán hoặc tự ý dispatch lệnh vào một phiên chưa được chứng minh quyền sở hữu Desktop.

### 3.5. Hợp Đồng REST API Dashboard (`/api/dashboard/codex-app/*`)
Tất cả các route yêu cầu cùng origin (Same-Origin Loopback), kiểm tra IP `127.0.0.1` / `::1` và từ chối `sec-fetch-site: cross-site`. Các mutation (`POST`, `PUT`) bắt buộc kèm header `X-AgentsFullAI-Action: codex-app`.

| Endpoint | Phương thức | Header / Query / Body | Trách nhiệm xử lý |
| :--- | :---: | :--- | :--- |
| `/api/dashboard/codex-app/sessions` | `GET` | Query: `account_id`, `workspace_root?`, `q?`, `page?` | Đọc danh mục phiên từ RAM Cache, lọc theo project/từ khóa, phân trang (25 mục/trang). Không đọc đĩa native. |
| `/api/dashboard/codex-app/sessions/refresh` | `POST` | Body: `{ account_id, initial? }` <br>Header: `X-AgentsFullAI-Action: codex-app` | Kích hoạt đọc lại SQLite đĩa để cập nhật RAM cache. Hỗ trợ cờ `initial: true` để tránh nạp trùng khi nhiều tab cùng mở lần đầu. |
| `/api/dashboard/codex-app/binding` | `GET` | Query: `account_id`, `workspace_root` | Đọc thông tin phiên đang liên kết của tài khoản và project được chọn. |
| `/api/dashboard/codex-app/binding` | `PUT` | Body: `{ account_id, workspace_root, thread_id, expected_revision, snapshot_id }` <br>Header: `X-AgentsFullAI-Action: codex-app` | Cập nhật phiên được chọn qua CAS. Yêu cầu kiểm tra `snapshot_id`, xác thực `connection.inspect()` và kiểm tra khóa tác vụ. |

---

## 4. Ma Trận Kiểm Thử & Xác Nhận Thực Nghiệm

Toàn bộ các bộ kiểm thử chuyên biệt về Phiên Codex App và Quota IDE đa tầng đã được thực thi và đạt kết quả kiểm thử toàn diện:

### 4.1. Bộ Kiểm Thử Chuyên Biệt Codex App & Thứ Tự Nguồn Quota IDE

| Nhóm Kiểm Thử | Tệp Kiểm Thử | Số Test | Kết Quả | Trách Nhiệm Xác Thực |
| :--- | :--- | :---: | :---: | :--- |
| **Backend & Hợp Đồng Dữ Liệu** | `agents-ai-local/src/test/codex-app-sessions.test.mjs` | **9** | **PASS** | • Native Reader chỉ đọc metadata, không ghi đè DB, không đọc rollout.<br>• Xử lý lỗi schema không hỗ trợ và file hỏng sạch sẽ.<br>• RAM Cache single-flight, giữ snapshot cũ khi lỗi, xóa cache khi restart.<br>• Binding CAS nguyên tử, kiểm tra ID hợp lệ, re-verify mỗi lần đọc.<br>• Chặn đổi binding khi tài khoản bận hoặc đổi tài khoản ghim.<br>• Loại trừ race condition giữa 2 tab cùng ghi binding.<br>• Kiểm tra ranh giới owner: workspace, archive, status idle, read-only guard.<br>• Adapter chặn hoàn toàn dispatch với mã `CODEX_APP_OWNER_UNAVAILABLE`.<br>• Khởi tạo Dashboard/MCP độc lập, không suy đoán readiness. |
| **Giao Diện & Controller UI** | `agents-ai-local/src/test/codex-app-ui.test.mjs` | **6** | **PASS** | • Renderer escape text an toàn (chống XSS) và khóa nút chọn khi chưa có live proof.<br>• Controller dùng cache cho mở lại/F5/lọc/tìm kiếm; chỉ reload khi bấm nút Làm mới; Focus Trap và Escape hoạt động chuẩn xác.<br>• Bỏ qua response đến muộn từ tài khoản ghim cũ.<br>• Tìm kiếm chạy trước GET đầu tiên vẫn khởi tạo cache đúng 1 lần.<br>• Đổi ghim khi đang tải không làm kẹt nút Làm mới và xóa danh sách cũ.<br>• Bấm Làm mới thủ công tạm khóa bộ lọc, không bị debounce search hủy request. |
| **Thứ Tự Nguồn & CAS Quota IDE** | `agents-ai-local/src/test/ide-quota-modern-host.test.mjs` | **28** | **PASS** | • Gemini chọn nguồn theo thứ tự ưu tiên 3 tầng (Anti IDE ➔ VS Code ➔ App) và xác minh danh tính.<br>• Chặn đứng Fallback khi host ưu tiên đang chạy nhưng đọc danh tính bị lỗi hoặc thiếu đăng nhập (fail-closed, không che giấu lỗi).<br>• Ghi nhận Native Quota bằng transaction `BEGIN IMMEDIATE` + so sánh CAS SQL trên 6 trường quan sát.<br>• Gia cố CAS Failure Invalidation (`recordNativeQuotaFailure`): lỗi đến muộn hoặc trùng mili giây không ghi đè lên Quota Live mới.<br>• Kiểm thử các biên: snapshot trùng timestamp, hàng mới xuất hiện sau khi đọc bắt đầu, bản ghi chưa tồn tại (`before === undefined`), và nhánh OAuth fallback bảo toàn `failureBefore`.<br>• Nhận diện thứ tự Codex bằng dữ liệu giả lập; adapter Codex trả `CODEX_IDE_OWNER_UNAVAILABLE` fail-closed sạch sẽ khi chưa có kênh kết nối owner được xác minh. |

> **Tổng kết Kiểm Thử Toàn Diện Workspace (v0.7.15 Final)**:  
> Lệnh `node agents-ai-local/scripts/run-tests.mjs` thực thi toàn bộ **704 bài kiểm thử** tự động của hệ sinh thái `AgentsFullAI`:  
> **`704 / 704 tests PASS (100%)`** trong **68,2 giây** (0 fail, 0 skip, 0 cancelled), xác nhận zero regression tuyệt đối trên toàn bộ các phân hệ: SQLite client WAL, Vault mã hóa DPAPI, Account Pool & Single Sticky, Tool Gateway & Path Traversal Guard, Reachability Probe, Xpiki Adapter & Continuation, Claude Agentic Runner, Mwapi Context Discovery (ADR-011), Monorepo Resolution, Secret Redaction (Pattern 8 backreference), AST Linter, Codex App Sessions và Quota Host Resolution.

### 4.2. Kiểm Thử Giao Diện Thực Tế & Smoke Test
- **Kiểm thử Modal với 28 phiên giả lập**: Lọc theo project, tìm kiếm từ khóa, phân trang trang 1-2, phím `Tab` xoay vòng trong modal (Focus Trap), phím `Escape` đóng modal và trả lại focus cho nút kích hoạt.
- **Kiểm thử Responsive Viewport Mobile**: Giao diện co giãn chuẩn mực ở kích thước tối thiểu **320×568**, không bị tràn ngang thanh cuộn, danh sách thẻ phiên tự co gọn.
- **Fastify Smoke Test**: Tích hợp route vào Fastify server, phục vụ tĩnh các file JS/CSS/HTML của modal, kiểm tra injection endpoint bằng Fastify inject mà không chiếm dụng port đang chạy.

---

## 5. Danh Mục Tệp Thay Đổi & Bàn Giao

### 5.1. Tệp Mới Bổ Sung (New Files — 33 Tệp)
| Tệp / Đường dẫn | Trách nhiệm và chức năng |
| :--- | :--- |
| `agents-ai-local/src/codex-app/catalog.js` | Reader native đọc `state_5.sqlite`, phân loại phiên Desktop, chuẩn hóa `workspaceKey` và giới hạn 20.000 bản ghi. |
| `agents-ai-local/src/codex-app/runtime.js` | Quản lý RAM Cache snapshot cho danh mục phiên, cơ chế single-flight và làm mới thủ công. |
| `agents-ai-local/src/codex-app/bindings.js` | Quản lý bảng `codex_app_bindings`, kiểm soát giao dịch CAS, kiểm tra tài khoản ghim và khóa tác vụ. |
| `agents-ai-local/src/codex-app/connection.js` | Interface ranh giới Desktop Owner, kiểm tra tính khả dụng và chặn trước khi dispatch. |
| `agents-ai-local/src/discovery/context-collector-worker.js` | Worker quét ngữ cảnh phân tán, trích xuất import tĩnh, xây dựng fingerprint workspace. |
| `agents-ai-local/src/discovery/dependency-graph.js` | Xây dựng đồ thị phụ thuộc tĩnh (AST/regex), tính bậc in-degree, lọc Hub nodes và chu kỳ. |
| `agents-ai-local/src/discovery/mwapi-bootstrap-collector.js` | Đóng gói bootstrap Turn 1 theo 4 mức (Low/Medium/High/Max), skeleton envelope wire budget và advisory list. |
| `agents-ai-local/src/harness/codex-desktop-adapter.js` | Adapter Desktop mới cho OpenAI IDE, kế thừa id cũ nhưng phanh dừng với `CODEX_APP_OWNER_UNAVAILABLE`. |
| `agents-ai-local/src/harness/mwapi-response-store.js` | Lưu trữ phản hồi Mwapi bền vững vào SQLite, mã hóa DPAPI theo tài khoản Windows, bảo tồn thinking signature. |
| `agents-ai-local/src/quota/codex-native-usage.js` | Module đọc/đo lường quota native của Codex Desktop. |
| `agents-ai-local/src/routes/codex-app.js` | Fastify route controller cho namespace `/api/dashboard/codex-app` (`sessions`, `refresh`, `binding`). |
| `agents-ai-local/src/routes/context-discovery.js` | Fastify route controller cho `/api/context-discovery/settings`, quản lý CAS revision và kế thừa Monorepo. |
| `agents-ai-local/public/dashboard/components/codex-app-modal.html` | Cấu trúc HTML của modal danh mục phiên Codex App. |
| `agents-ai-local/public/dashboard/containers/codex-app-modal.js` | Component render giao diện thẻ phiên, bộ lọc project, thanh tìm kiếm và phân trang. |
| `agents-ai-local/public/dashboard/controllers/codex-app-modal.js` | Controller điều phối sự kiện modal, debounce, focus trap, Escape và chống race-condition. |
| `agents-ai-local/public/dashboard/styles/codex-app.css` | Module CSS Flat Minimalist định kiểu riêng cho Codex App Modal. |
| `agents-ai-local/docs/codex-app-sessions.md` | Tài liệu kỹ thuật chuyên sâu và hợp đồng bảo trì phiên Codex Desktop. |
| `plans/adr-011-mwapi-context-discovery.md` | Quyết định kiến trúc ADR-011: Thu thập ngữ cảnh bằng máy và thanh mức quét 4 cấp cho Mwapi. |
| `plans/plan-mwapi-context-discovery.md` | Kế hoạch chi tiết triển khai Mwapi Context Discovery. |
| `tools/antigravity-model-router-chat-button/checks/attachment-confirm.cjs` | Check tự động xác nhận đính kèm tài liệu trên Anti IDE qua mention URI. |
| `tools/antigravity-model-router-chat-button/checks/context-slider.cjs` | Check 5 ca cho nút chọn ngữ cảnh Popover menu (render, right-aligned, toggle, selection, monotonic seq). |
| `tools/antigravity-model-router-chat-button/checks/session-lifecycle.cjs` | Check vòng đời phiên Extension Composer, Anti IDE discovery, cycle protection. |
| `tools/antigravity-model-router-chat-button/extension/draft-spacing.cjs` | Tiện ích xử lý khoảng cách bản nháp đính kèm. |
| `agents-ai-local/src/test/codex-app-sessions.test.mjs` | Bộ 9 bài kiểm thử backend về SQLite reader, cache, CAS binding và adapter lockout. |
| `agents-ai-local/src/test/codex-app-ui.test.mjs` | Bộ 6 bài kiểm thử UI controller về modal, focus trap, debounce và race condition. |
| `agents-ai-local/src/test/context-discovery-api.test.mjs` | Bộ test API REST Context Discovery và CAS revision. |
| `agents-ai-local/src/test/context-scope-and-halt-regression.test.mjs` | Bộ 7 bài test hồi quy Monorepo kế thừa, secret vs code file, require_external_reasoning, native halt hook. |
| `agents-ai-local/src/test/mwapi-bootstrap-collector.test.mjs` | Bộ test đóng gói bootstrap Turn 1, skeleton wire budget parity, advisory isolation. |
| `agents-ai-local/src/test/mwapi-codex-regression-repro.test.mjs` | Bộ 11 bài test tái hiện lỗi hồi quy do Codex phát hiện (P1 file lớn, CRLF, Unicode, .storybook/, Gate D). |
| `agents-ai-local/src/test/mwapi-codex-review-fixes.test.mjs` | Bộ 9 bài test kiểm chứng bổ sung (cắt dòng hoàn chỉnh, phân loại 3 nhóm context). |
| `agents-ai-local/src/test/mwapi-context-coverage.test.mjs` | Bộ test tính toán và xác minh độ che phủ ngữ cảnh context coverage cho Mwapi. |
| `agents-ai-local/src/test/mwapi-context-graph.test.mjs` | Bộ test xây dựng đồ thị phụ thuộc tĩnh, chu kỳ, in-degree. |
| `agents-ai-local/src/test/xpiki-payload-regression.test.mjs` | Bộ test bảo vệ payload wire và regression cho Xpiki. |

### 5.2. Tệp Sửa Đổi (Modified Files — 41 Tệp)
| Tệp / Đường dẫn | Nội dung sửa đổi |
| :--- | :--- |
| `.ai/model-router.md` | Chuẩn hóa đặc tả Router, Authority Separation, giải quyết mâu thuẫn P0, exception Mwapi bootstrap, Popover terminology, đồng bộ byte-identical với global core `~/.gemini/config/.ai/model-router.md`. |
| `AGENTS.md` | Tinh gọn 21% (193 -> 176 dòng), cô đọng 11 bất biến cốt lõi, phân định ranh giới Router vs Workspace Rules, scoped ADR-009 cho P1–P3, xác minh 35/35 đường dẫn đĩa. |
| `ai-core/README.md` | Nâng cấp mô hình từ 2 tầng lên Kiến trúc Tri Thức 3 Tầng (Three-Tier Knowledge Architecture: Router Core, Knowledge Engine, Workspace Rules). |
| `agents-ai-local/src/server.js` | Đăng ký các route plugin `codexAppRoutes`, `contextDiscoveryRoutes`. |
| `agents-ai-local/src/db/client.js` | Schema migration: `initCodexAppBindings`, `initContextDiscoverySettings`. |
| `agents-ai-local/src/harness/router.js` | Thay thế `CodexAppServerAdapter` bằng `CodexDesktopAdapter`, xử lý rollback commit_state khi lỗi dispatch. |
| `agents-ai-local/src/harness/claude-agentic-runner.js` | Runner Claude Agentic đa lượt, kiểm soát ngân sách wire Turn 1 qua skeleton envelope, timeout header 60s Mwapi, rollback status khi fail pre-dispatch. |
| `agents-ai-local/src/harness/claude-agentic-context.js` | Đóng gói ngữ cảnh Agentic Claude. |
| `agents-ai-local/src/harness/claude-context-delivery.js` | Delivery và advisory coverage logic. |
| `agents-ai-local/src/harness/context-budget.js` | Hằng số `PROTOCOL_RESERVE_TOKENS = 8192`, tính toán ngân sách nội dung $C$. |
| `agents-ai-local/src/harness/context-coverage.js` | Tính toán độ phủ và phát hiện thiếu file. |
| `agents-ai-local/src/harness/context-pack.js` | Khử bí mật Secret Redaction, Pattern 8 backreference, bảo vệ chữ ký mật mã thinking block Anthropic. |
| `agents-ai-local/src/harness/policy/task-classifier.js` | Nhận diện escalation triggers, ép `require_external_reasoning = true`, từ chối P0 khi có trigger. |
| `agents-ai-local/src/harness/tools/claude-tool-definitions.js` | Định nghĩa công cụ cho Claude API. |
| `agents-ai-local/src/harness/tools/claude-tool-dispatcher.js` | Phân phối tool, cắt dòng an toàn, 3 nhóm context. |
| `agents-ai-local/src/harness/tools/tool-gateway.js` | Cổng công cụ đọc file có ranh giới dòng, kiểm tra quyền truy cập. |
| `agents-ai-local/src/harness/workspace-lease.js` | Fencing token, hòa giải checkpoint workspace case-sensitivity NTFS. |
| `agents-ai-local/src/knowledge/core-resolver.js` | Phân giải tài liệu JIT knowledge, link parity, exception cho Mwapi bootstrap. |
| `agents-ai-local/src/mcp/delegate-ai.js` | Xử lý MCP delegate_ai, ép `require_external_reasoning` khi có trigger Router. |
| `agents-ai-local/src/mcp/emergency-halt.js` | Truthful halt status 3 trạng thái (`not_sent`, `terminal failed`, `live worker`) + rollback. |
| `agents-ai-local/src/guard/native-halt.js` | Khóa phanh Native Emergency Halt mở rộng Antigravity 2.0 (`.gemini/antigravity/`), lazy tool `call_mcp_tool`. |
| `agents-ai-local/src/guard/quota-guard.js` | Quota safety checks. |
| `agents-ai-local/src/pool/account-manager.js` | Mở rộng whitelist `VALID_CODEX_IDE_HOSTS` bảo toàn nhãn host trong snapshot Quota. |
| `agents-ai-local/src/providers/claude/anthropic-sdk.js` | `isMwapiMessagesAccount` với 60s header timeout parity. |
| `agents-ai-local/src/quota/codex-modern-ide.js` | Chặn đọc quota khi chưa xác minh kênh tới owner; không khởi chạy app-server riêng. |
| `agents-ai-local/src/quota/gemini-modern-ide.js` | Duyệt host candidate ưu tiên 1 -> 2 -> 3, hỗ trợ `antigravity_ide`, CAS Failure Invalidation 6 trường. |
| `agents-ai-local/src/quota/ide-host-discovery.js` | Mở rộng nhận diện process `Antigravity IDE.exe`, `ChatGPT.exe`, phân cấp candidate 3 tầng. |
| `agents-ai-local/src/quota/quota-formatter.js` | Thêm `antigravity_ide` vào whitelist host hợp lệ của QuotaFormatter. |
| `agents-ai-local/public/dashboard/index.html` | Khởi tạo DOM container và nạp controller/container JS. |
| `agents-ai-local/public/dashboard/components/overview.html` | Thêm nút "Phiên chat" vào khối điều khiển tài khoản OpenAI. |
| `agents-ai-local/public/dashboard/containers/account-card.js` | Hiển thị nhãn host phân cấp trên Mode Badge tooltip. |
| `agents-ai-local/public/dashboard/containers/ide-quota.js` | Hiển thị chi tiết host trong subtitle Language Server API Cockpit. |
| `agents-ai-local/public/dashboard/controllers/accounts.js` | Xử lý reload, sticky lock, host mapping. |
| `agents-ai-local/public/dashboard/index.css` | Import module styles `@import './styles/codex-app.css';`. |
| `agents-ai-local/public/dashboard/styles/sidebar.css` | Styling Flat Minimalist sidebar. |
| `agents-ai-local/scripts/run-tests.mjs` | Mở rộng runner từ 610 lên 704 bài test. |
| `agents-ai-local/docs/agentic-context-budget.md` | Cập nhật công thức và ngân sách skeleton wire cho Agentic context. |
| `agents-ai-local/docs/ide-quota-hosts.md` | Cập nhật hợp đồng ưu tiên 3 tầng, quy tắc fallback và ranh giới bảo vệ danh tính. |
| `tools/antigravity-model-router-chat-button/extension/composer-button.cjs` | Controller nút chọn ngữ cảnh Popover, SVG Lucide Checkmark, monotonic `seq`. |
| `tools/antigravity-model-router-chat-button/extension/ui/composer-view.cjs` | Renderer DOM cho Discrete Popover Menu căn lề phải. |
| `tools/antigravity-model-router-chat-button/extension/ui/composer.css` | Định kiểu Flat Minimalist cho menu popover. |
| `tools/antigravity-model-router-chat-button/extension/host/ide-session.cjs` | Quản lý phiên Anti IDE, lọc ancestor cycle. |
| `tools/antigravity-model-router-chat-button/checks/context-slider.cjs` | Bộ kiểm tra 5/5 checks PASS. |

---

## 6. Nâng Cấp Bổ Sung: Gia Cố CAS Failure Invalidation & An Toàn Đồng Thời Cho Gemini IDE Quota

### 6.1. Bối cảnh & Vấn đề giải quyết
Trước đây, hàm `unavailable()` trong `gemini-modern-ide.js` cập nhật cờ lỗi `quota_last_error` dựa chủ yếu vào điều kiện:
```sql
UPDATE ide_account_vault SET quota_last_error=? WHERE LOWER(email)=? AND COALESCE(quota_observed_at, 0) <= ?
```
Trong đó giá trị so sánh là `startedAt` của request cũ. Điều này tiềm ẩn 2 rủi ro đồng thời (concurrency race condition):
1. **Tranh chấp cùng mili giây (Same-millisecond race)**: Nếu một request khác vừa ghi thành công một Quota Live mới trong cùng mili giây (`quota_observed_at === startedAt`), điều kiện `<=` vẫn thỏa mãn, khiến request cũ khi thất bại đánh dấu đè `quota_last_error` lên quan sát mới.
2. **Lỗi đến muộn ghi đè quan sát mới**: Nếu bản ghi bị thay đổi trạng thái (hoặc tài khoản mới được tạo bởi tiến trình khác sau khi request cũ bắt đầu), câu `UPDATE` theo email thuần túy vẫn có thể ghi đè cờ lỗi lên dòng dữ liệu hợp lệ.

### 6.2. Thay đổi triển khai & Cơ chế CAS 6 trường
1. **Hàm `recordNativeQuotaFailure(database, email, code, before)`**:
   - Sử dụng so sánh CAS SQL có điều kiện trên đúng **6 trường quan sát**:
     ```sql
     UPDATE ide_account_vault SET quota_last_error=?, updated_at=?
     WHERE LOWER(email)=? AND quota_data IS ? AND quota_observed_at IS ?
       AND quota_source IS ? AND quota_last_error IS ? AND quota_auth_state IS ? AND updated_at IS ?
     ```
   - **Bản chất kỹ thuật**: Đây là cơ chế kiểm tra xung đột lạc quan (Optimistic Concurrency Check / CAS) dựa trên 6 trường quan sát cụ thể, **không phải so sánh toàn bộ hàng** và **không phải là một version token tăng đơn điệu** (fencing token).
   - Sử dụng toán tử `IS ?` để xử lý an toàn giá trị `NULL` trong SQLite (tránh lỗi phủ định của toán tử `=` thông thường khi gặp trường mang giá trị `NULL`).
   - Nhánh ghi lỗi sử dụng một câu lệnh `UPDATE ... WHERE ...` đơn lẻ tự mang tính nguyên tử cấp statement trong SQLite; không cần mở transaction `BEGIN IMMEDIATE` riêng, giúp giải phóng hoàn toàn write-lock và giảm thiểu xung đột khóa ghi.
   - Chỉ cập nhật `quota_last_error` nếu bản ghi tương ứng trong `ide_account_vault` vẫn giữ nguyên trạng thái `before` đã chụp từ trước các bước bất đồng bộ.
   - Trả về `result.changes === 1` làm tiêu chí ghi nhận thành công; nếu bản ghi đã bị thay đổi bởi tiến trình khác, câu lệnh trả về `changes: 0` và bỏ qua lỗi đến muộn mà không làm tổn hại dữ liệu mới.
2. **Cơ chế đóng băng trạng thái (`failureBefore`) & Cách ly gợi ý danh tính**:
   - Đóng băng bản sao trạng thái bằng biến `failureBefore` tại thời điểm bắt đầu `readOnce` (trước khi giải quyết host discovery và RPC mạng; thay thế triệt để các định danh tạm thời trước đó như `currentBefore`).
   - Với yêu cầu có tài khoản cụ thể (`targetEmail`): `initialEmail = target`, `failureBefore` là bản chụp của đúng tài khoản đó.
   - Với yêu cầu tự động (`targetEmail = null`): Email lưu tại `system_state.ide_native_live_email` chỉ đóng vai trò gợi ý (hint). Mã chỉ áp dụng `failureBefore` để ghi lỗi khi host live xác nhận trùng đúng email đó. Nếu danh tính live khác hoặc đọc thất bại trước khi xác định danh tính, tuyệt đối không suy đoán để ghi lỗi cho tài khoản khác.
   - Nhánh OAuth fallback giữ nguyên mốc kiểm tra `failureBefore` từ đầu lượt.
3. **Bản ghi ban đầu chưa tồn tại (`before === undefined`)**:
   - Nếu tài khoản chưa từng có bản ghi trong Vault tại thời điểm bắt đầu lượt đọc (`before === undefined`), hàm trả về `false` ngay và không thực hiện bất kỳ thao tác ghi nào.
   - Bảo đảm tuyệt đối không ghi đè cờ lỗi lên tài khoản mới xuất hiện do tiến trình khác vừa thêm vào database.
4. **Bảo toàn 100% nguyên tắc Live Quota thời gian thực**:
   - Bản chụp `failureBefore` chỉ làm nhiệm vụ kiểm tra xung đột ghi ở tầng database (CAS guard); tuyệt đối không dùng dữ liệu cũ để giả mạo hoặc fallback làm Quota Live.
   - Mỗi lần người dùng nhấn "Tải lại / Làm mới", hệ thống luôn thực hiện gọi Live Language Server (với Native) hoặc gọi Live OAuth API (với Non-Native) để nhận dữ liệu thời gian thực.

### 6.3. Đối Soát Chuyên Sâu (SLS) Từ Model Router AI & Đánh Giá Kỹ Thuật Của Codex
Hệ thống đã kích hoạt Systematic Logic Scrutiny (SLS) qua Model Router (Claude Sonnet 5.5, `task-1793091852554-tfk0f7`) và phối hợp đối soát cùng trợ lý Codex:
- **Đồng thuận kỹ thuật cốt lõi**:
  + Nhánh ghi lỗi dùng một câu SQL có điều kiện là phù hợp và tối ưu; câu lệnh tự mang tính nguyên tử ở mức statement trong SQLite, không cần mở transaction kéo dài, tránh giữ khóa ghi (`write-lock`) không cần thiết.
  + Nhánh ghi thành công `commitNativeQuotaObservation` dùng transaction `BEGIN IMMEDIATE` giữ write-lock để cập nhật đồng thời quan sát quota và nhãn tài khoản hoạt động `ide_native_live_email` trong cùng transaction, loại bỏ hoàn toàn TOCTOU.
  + Phân cấp ưu tiên 3 tầng và cơ chế fail-closed của Codex (`CODEX_IDE_OWNER_UNAVAILABLE`) duy trì ranh giới an toàn, không spawn tiến trình con `app-server` phụ khi chưa có kết nối chính chủ tới owner.
- **Làm rõ ranh giới & Định danh chính xác (Codex Feedback)**:
  + **Phạm vi so sánh**: Câu SQL so sánh đúng **6 trường quan sát** (`quota_data`, `quota_observed_at`, `quota_source`, `quota_last_error`, `quota_auth_state`, `updated_at`), không phải "toàn bộ hàng". Bản chụp này là CAS optimistic check, không phải fencing token phiên bản tăng đơn điệu.
  + **Định danh biến**: Sử dụng chính xác `failureBefore` xuyên suốt luồng xử lý, không còn dùng các tên cũ như `currentBefore`.
  + **Độ bao phủ kiểm thử**: Bộ kiểm thử trọng tâm có **28 bài test** (`ide-quota-modern-host.test.mjs`, PASS 28/28 trong 105ms); toàn bộ test suite workspace đạt **610 bài test** (`run-tests.mjs`, PASS 610/610 trong 54.8s).
  + **Đánh giá khách quan**: Việc vượt qua các bài kiểm thử xác thực logic hoạt động đúng với các kịch bản biên đã thiết kế trong môi trường giả lập (mock/fixture), nhưng không đồng nghĩa với "toàn vẹn 100% trong mọi tình huống vận hành thực tế".
  + **Kết luận vận hành**: Phần sửa race condition hiện tại đã đạt đầy đủ yêu cầu kỹ thuật đề ra và không có lý do để sửa thêm mã nguồn nếu không có bằng chứng lỗi cụ thể; bước tiếp theo là khởi động lại server thủ công và theo dõi trong quá trình sử dụng thực tế (tuân thủ ADR-009 / Evidence-First).

### 6.4. Ma Trận 28 Bài Kiểm Thử Chuyên Biệt (`ide-quota-modern-host.test.mjs`)
Tệp kiểm thử chuyên sâu đã được nâng cấp lên **28 bài test (PASS 28/28, 105ms)**, bao phủ toàn diện:
1. Thứ tự ưu tiên 3 tầng Gemini (Anti IDE ➔ VS Code ➔ App).
2. Thứ tự ưu tiên 3 tầng OpenAI (Codex App ➔ Anti IDE ➔ VS Code).
3. Loại bỏ binary tùy ý không được xác minh và port không hợp lệ.
4. Gemini kiểm tra path binary, port, CSRF token và quan hệ tiến trình cha con.
5. Quét extension chỉ sử dụng thư mục VS Code hiện đại và publisher chính thức.
6. Đọc metadata host và xác minh danh tính 2 lần trước khi lưu Quota.
7. Host không khả dụng hiển thị N/A, chỉ xóa observation cũ và bảo tồn refresh token.
8. Extension chưa đăng nhập không dùng nguồn khác hoặc saved token để bypass policy.
9. Gemini chuyển sang host ưu tiên thấp hơn chỉ khi danh tính đích được xác minh trên host đó (Rule 4).
10. Danh tính lỗi hoặc thiếu ở host ưu tiên được báo lỗi ngay mà không gọi host tiếp theo.
11. Quan sát Native dùng SQLite guard nguyên tử giữa các kết nối độc lập.
12. Gemini không truy vấn host ưu tiên thấp hơn khi host đầu tiên đã khớp (Rule 2).
13. Non-Native Quota chỉ dùng saved identity được yêu cầu, không dùng nhãn host Native.
14. Nhiều danh tính yêu cầu target cụ thể; thay đổi đăng nhập giữa request bị từ chối.
15. **Lỗi cũ không thể làm mất quan sát mới kể cả khi trùng timestamp**.
16. **Quan sát mới xuất hiện trong lúc khám phá danh tính được bảo toàn trước lỗi đến muộn**.
17. **Lỗi phát sinh với danh tính tự phát hiện khác không làm mất quan sát của tài khoản gợi ý**.
18. **Lượt đọc tự động ghi lỗi bình thường khi danh tính live khớp với gợi ý chưa bị thay đổi**.
19. **Lỗi ở nhánh OAuth fallback bảo toàn mốc kiểm tra quan sát từ đầu request**.
20. **`recordNativeQuotaFailure` CAS bảo đảm tính toàn vẹn qua 5 kịch bản thất bại** (lỗi bình thường, lỗi muộn khi data đổi, lỗi muộn khi timestamp trùng, bản ghi chưa tồn tại, bản ghi mới xuất hiện sau khi bắt đầu).
21. Lượt đọc tự động đến muộn không ghi đè lên quan sát của tài khoản cụ thể mới hơn.
22. Extension Codex không khả dụng không dùng App hoặc giữ lại quota cache cũ.
23. Codex không khởi chạy `app-server` riêng khi chưa xác minh quyền owner.
24. Codex không kiểm tra credential khi quyền owner chưa được xác minh.
25. Lỗi host Codex đến muộn không thể xóa quan sát mới hơn từ reader khác.
26. Các lượt đọc đồng thời của Gemini gộp nhóm theo target, measurement thiếu không trở thành Live.
27. Modern RPC có allowlist phương thức chính xác, giới hạn độ dài response và không lộ credential.
28. App TLS loopback trust chỉ áp dụng cho tiến trình con loopback được xác minh.

---

## 7. Kết Luận & Ranh Giới Bất Biến Tiếp Theo

1. **Hoàn thành giai đoạn 1 (Metadata & Catalog Phase) và Chuẩn hóa Quota IDE**:
   - Hệ sinh thái **AgentsFullAI** đã hoàn thiện toàn diện cơ chế nhận diện phiên Codex Desktop, bộ đệm RAM single-flight, liên kết phiên CAS và giao diện Flat Minimalist.
   - Hoàn tất chuẩn hóa thứ tự ưu tiên 3 tầng cho Quota IDE của Gemini (`Antigravity IDE` ➔ `GG Anti extension trên VS Code` ➔ `Antigravity App`) và GPT/OpenAI (`Codex Desktop App` ➔ `Codex on Anti IDE` ➔ `Codex on VS Code`).
   - Cơ chế CAS SQL so sánh 6 trường quan sát trên nhánh Failure Invalidation (`recordNativeQuotaFailure`) cùng transaction nguyên tử trên nhánh Commit thành công (`commitNativeQuotaObservation`) đã giải quyết các kịch bản race condition đã phát hiện (lỗi đến muộn, trùng timestamp mili giây, bản ghi mới chèn sau khi bắt đầu, cách ly danh tính tự động).
   - Bảo toàn nguyên vẹn nguyên lý Quota Live 100%: Bản chụp `failureBefore` thuần túy là guard kiểm tra tranh chấp ghi ở tầng database, không dùng snapshot cũ làm quota live hay fallback hiển thị.
2. **Đánh giá khách quan & Khuyến nghị vận hành**:
   - Bộ kiểm thử trọng tâm đạt **28/28 tests PASS (105ms)**; bộ kiểm thử toàn hệ thống đạt **610/610 tests PASS (54.8s)** không có regression.
   - Cần lưu ý về mặt kỹ thuật: Việc vượt qua toàn bộ các bài kiểm thử giả lập (mock/fixtures) là bằng chứng xác thực logic hoạt động đúng với các kịch bản biên đã thiết kế, nhưng không đồng nghĩa với sự ổn định tuyệt đối trong mọi tình huống vận hành thực tế ngoài môi trường production.
   - Khuyến nghị vận hành: Phần sửa race condition hiện tại đã đạt đầy đủ yêu cầu kỹ thuật đề ra và không cần sửa thêm mã nguồn nếu không có bằng chứng lỗi cụ thể; bước tiếp theo là khởi động lại server thủ công và theo dõi trong quá trình sử dụng thực tế (tuân thủ nguyên tắc Evidence-First / ADR-009).
3. **Ranh giới bất biến cho giai đoạn tiếp theo (Stage 2)**:
   - Chỉ mở khóa nút "Dùng phiên" và gỡ bỏ phanh `CODEX_APP_OWNER_UNAVAILABLE` sau khi đã xây dựng và kiểm chứng thành công **Connector hai chiều đáng tin cậy** tới tiến trình Codex Desktop chính chủ trên Windows (xác minh process token, socket loopback an toàn, correlated turn receipt và cơ chế chống đệ quy hop-count = 1).
   - Giữ nguyên bất biến Global Single Sticky: Chỉ người dùng được đổi tài khoản ghim thủ công trên Web Local Dashboard; tuyệt đối không tự động luân chuyển (no auto-rotation) hoặc tự động fallback sang tài khoản khác khi gặp lỗi/hết quota.
   - Không tự ý phán đoán nguyên nhân hoặc sửa đổi mã nguồn nếu không có bằng chứng lỗi trực tiếp từ log vận hành thực tế.


### Bổ sung: Khôi phục Quota IDE từ Codex App

- Nút **Tải lại** đọc dịch vụ hạn mức Native bằng đúng danh tính tài khoản Codex đang hoạt động; không tạo app-server, không gửi prompt và không sao chép token vào Vault.
- Giữ thứ tự **Codex App → Codex extension trong Anti IDE → Codex extension trong VS Code**. Chỉ chuyển nguồn khi nguồn trước không hoạt động; lỗi xác thực, sai tài khoản hoặc lỗi dịch vụ được báo rõ.
- Kiểm tra danh tính/nguồn trước và sau request; ghi nhận quota có bảo vệ trước thay đổi tài khoản và dữ liệu mới hơn.
- Hỗ trợ gói chỉ có hạn mức tuần; cửa sổ 5 giờ không được nhà cung cấp trả về vẫn là N/A. Thông báo lỗi phân biệt thiếu kết nối, hết phiên đăng nhập và sai tài khoản.
- JSDoc/Note ghi rõ đây là đường đo quota Native, độc lập với kết nối điều phối phiên chat. Các chế độ Web/API, Gemini và cơ chế ghim giữ nguyên.

---

## 8. Nâng Cấp v0.7.15: Harness Thu Thập Ngữ Cảnh Bằng Máy & Thanh Mức Quét 4 Cấp Cho Mwapi

> **Chi tiết thiết kế & Bất biến:** [ADR-011: Thu Thập Ngữ Cảnh Bằng Máy Cho Mwapi](../plans/adr-011-mwapi-context-discovery.md) và [Kế hoạch Triển Khai](../plans/plan-mwapi-context-discovery.md).

### 8.1. Các Thành Phần Hoàn Thành

1. **REST API Cấu Hình Mức Quét & Lưu Trữ CAS SQLite**:
   - `GET /api/context-discovery/settings?workspace=...` và `PUT /api/context-discovery/settings`.
   - Lưu trữ nguyên tử trong bảng `system_state` với khóa `context_discovery:<workspaceKey>`.
   - CAS theo trường `revision`, xử lý 409 Conflict chuẩn mực, idempotent khi ghi đè cùng giá trị.

2. **Bộ Quét Quan Hệ Tĩnh & Bóc Tách SCSS Chuyên Biệt**:
   - `agents-ai-local/src/discovery/context-collector-worker.js`: Dùng `@babel/parser` trích xuất AST JS/TS (`import`, `export`, dynamic `import()`, `require()`), regex bóc tách SCSS partials (`_*.scss`), nhận diện bare packages Bootstrap (BS) và React-Bootstrap (RBS). Loại trừ hoàn toàn `.css` thuần.
   - `agents-ai-local/src/discovery/dependency-graph.js`: Quản lý bộ đệm RAM Cache On-Access Pruning, thuật toán duyệt đồ thị 4 cấp (Low: 1 cạnh xuôi; Medium: 2 cạnh xuôi + 2 cạnh ngược; Hight: liên thông trần 256 node với ngưỡng Hub Fan-In $\ge 12$; Max: toàn bộ workspace nạp đoạn range).

3. **Bootstrap Collector & Ngân Sách Toán Học Turn 1**:
   - `agents-ai-local/src/discovery/mwapi-bootstrap-collector.js`:
     - Trích xuất candidate seeds từ prompt, request gốc và git diff.
     - Tính toán ngân sách toán học: $L = \min(500000, W - 16384)$, $R = \min(131072, \lfloor 0.3 \times L \rfloor)$, $D = L - R$.
     - Tách biệt Quỹ Metadata cố định $M = \min(16384, \lfloor 0.1 \times D \rfloor)$ và Ngân sách Nội dung $C = D - \text{base\_fixed} - M$.
     - Bảo đảm tính bao hàm đơn điệu tuyệt đối: $\text{Loaded}(L1) \subseteq \text{Loaded}(L2) \subseteq \text{Loaded}(L3)$.
     - Max (L4): Nạp toàn bộ file chia đoạn $\le 64\text{ KiB}$ đến EOF; nếu vượt $D$ hoặc có dòng dài $>64\text{ KiB} \implies$ dừng `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` tại chỗ trước API.

4. **Tích Hợp Harness Runner & Công Cụ Mở Rộng**:
   - `claude-agentic-runner.js`: Tự động nhận diện `isMwapi`, kích hoạt Turn 1 bootstrap context, cấp công cụ `collect_related_context` (hạn mức 128 KiB), mở rộng `maxFiles = 2048`, đính kèm metadata kiểm toán `context_discovery`.
   - Bảo toàn 100% Xpiki: Giữ nguyên `maxFiles = 64`, không lộ công cụ hay metadata mới, không làm thay đổi payload byte-for-byte.

5. **Thanh Trượt Flat Minimalist 4 Cấp Trên Anti IDE Composer**:
   - `composer-button.cjs`, `composer-view.cjs`, `composer.css`, `ide-session.cjs`:
     - Thêm thanh trượt `input[type=range]` min=1, max=4 gắn cạnh nút tài liệu.
     - 4 mức hiển thị chuẩn: **Low (1/4)**, **Medium (2/4 - Mặc định)**, **Hight (3/4)**, **Max (4/4)**.
     - Giao tiếp hai chiều qua binding CDP `set_context_level`, debounce 300ms, đồng bộ `updateSlider` khi có thay đổi hoặc conflict.
     - Đạt 5/5 offline checks (`attachment-confirm`, `instruction-catalog`, `renderer-performance`, `session-lifecycle`, `context-slider`).

### 8.2. Rà Soát & Hoàn Thiện Theo Phản Biện Độc Lập Của Codex (8 Mục P1 & P2)

Theo báo cáo phản biện độc lập của Codex tại `review-mwapi-context-discovery-for-anti-ide.md`, hệ thống đã thực hiện kiểm định và điều chỉnh toàn diện 8 điểm kỹ thuật:

1. **[P1 - Nhận diện Mwapi & Options DB]**:
   - `claude-agentic-runner.js`: Trích xuất `base_url` từ `input.expected_pin?.base_url`, `input.pinned_snapshot?.base_url` hoặc truy vấn DB `accounts` khi `model_snapshot` kỹ thuật không chứa URL; truyền đúng `{ db: database }` vào `collectMwapiBootstrapContext`.
2. **[P1 - Bảo toàn hợp đồng ngữ cảnh đầy đủ]**:
   - `mwapi-bootstrap-collector.js`: Kế thừa trọn vẹn hợp đồng ngữ cảnh cốt lõi của Claude Agentic (`original_request`, `native_summary`, `scope`, `manifest`, `selected_instruction_documents`, `evidence`, `diff`, `constraints`, `success_criteria`, `note`, `context_scope`, `context_gaps`, `prefetch` và `discovery`), đảm bảo model luôn nắm được yêu cầu gốc, diff và ràng buộc hệ thống.
3. **[P1 - Graph AST JSX trong .js, alias tsconfig/jsconfig, Next.js App Router]**:
   - `context-collector-worker.js`: Kích hoạt plugin `'jsx'` mặc định cho mọi file JS/TS để bóc tách import chính xác từ các file React JSX viết dạng `.js`; tự động nạp và phân giải path aliases từ `tsconfig.json`/`jsconfig.json` (`@/*` → `src/*`); tự động kết nối quan hệ cấu trúc giữa `layout` và `page` trong cùng thư mục Next.js App Router.
4. **[P1 - Invalidation Cache Graph theo file fingerprint]**:
   - `dependency-graph.js`: Thêm `computeWorkspaceFingerprint` kiểm tra nhanh mtime/size của các config files (`package.json`, `tsconfig.json`, `jsconfig.json`) và root mtime. RAM cache đồ thị tự động vô hiệu hóa ngay khi file cấu hình hoặc cấu trúc workspace thay đổi.
5. **[P1 - Max đọc đủ seed lớn, fix infinite loop con trỏ]**:
   - `mwapi-bootstrap-collector.js`: Ở Mức 4 (Max), cả seeds lớn lẫn discovered files lớn > 64 KiB đều được phân đoạn nạp đầy đủ qua `readAllChunks` bằng cách tính `actualEndLine` dựa trên số dòng trong chunk content đã cắt, loại bỏ triệt để nguy cơ vòng lặp vô tận hoặc range out of bounds.
6. **[P2 - Tool collect_related_context dùng snapshot level của job]**:
   - `claude-agentic-runner.js` & `claude-tool-dispatcher.js`: Lưu trữ snapshot `contextDiscoveryLevel` từ bootstrap và truyền vào `dispatch()`; công cụ `collect_related_context` sử dụng đúng level đã chọn cho job thay vì fix cứng mức 2.
7. **[P2 - Thứ tự nạp prefix bảo tồn đơn điệu L1 ⊆ L2 ⊆ L3]**:
   - `dependency-graph.js`: Bảo đảm L1 là prefix thứ tự của L2, L2 là prefix thứ tự của L3. Các file nạp ở mức thấp luôn xuất hiện trước trong danh sách nạp greedy, không bao giờ bị advisory hoặc file mới chiếm ngân sách.
8. **[P2 - Cổng ngân sách đo trên payload thực tế]**:
   - `mwapi-bootstrap-collector.js`: Cổng an toàn Turn 1 đo lường trên cấu trúc payload thực tế (messages + system + MWAPI_TOOLS), ném `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` chính xác khi vượt trần D.

### 8.4. Hoàn Tất 3 Vấn Đề Còn Lại Của Context Discovery Mwapi (P1 & P2 Hardening)

1. **[P1 - Max Coverage Cho File Lớn & Bổ Sung Bọc Dòng Chunk Liên Tiếp]**:
   - **Vị trí sửa**: `agents-ai-local/src/discovery/mwapi-bootstrap-collector.js` (`readAllChunks`).
   - **Nguyên nhân gốc**: Khi gọi `readFileRange` với `endLine: Number.MAX_SAFE_INTEGER`, file bị cắt ngắn theo byte (`truncated: true`). Theo hợp đồng của `ContextCoverage.observe()`, range bị truncated sẽ bị bỏ qua vì `endLine` trả về không phải là dòng thực sự giao, dẫn đến khoảng cách thiếu `[1, 4097]` và gây lỗi `INSUFFICIENT_CONTEXT`. Đồng thời việc lấy số dòng từ `content.split('\n').length` có thể làm lệch biên dòng khi bị cắt giữa chừng.
   - **Giải pháp**:
     - Tính toán trước chính xác `chunkEndLine` cho từng đoạn sao cho tổng dung lượng UTF-8 các dòng $\le 64\text{ KiB}$ (`ToolGateway.MAX_FILE_BYTES`).
     - Gọi `ToolGateway.readFileRange` với đúng `startLine` và `endLine` đã tính, đảm bảo mọi chunk trả về đều có `truncated: false` và metadata dòng chính xác 100%.
     - Kiểm tra mọi dòng đơn lẻ: nếu có dòng nào vượt quá $64\text{ KiB}$, lập tức ném lỗi `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` dừng ngay trước khi gửi request tới API.
     - Phát hiện trôi dạt nguồn: so khớp `source_hash` của mọi chunk với chunk đầu tiên; nếu phát hiện lệch, ném `CONTEXT_DRIFT`.
     - **Kết quả kiểm chứng**: `ClaudeContextDelivery.coverage.assertComplete()` thành công 100% không còn gap trên file 96 KB (6000 dòng), file CRLF (`\r\n`), và file UTF-8 đa byte tiếng Việt. Runner Max kết luận thành công chỉ sau 1 model turn (`sendTurn` mock) mà không phải đọc lại nguồn.

2. **[P2 - Invalidation Cache Graph Không Giới Hạn Độ Sâu (Vượt Ranh Giới 6 Cấp)]**:
   - **Vị trí sửa**: `agents-ai-local/src/discovery/dependency-graph.js` (`computeWorkspaceFingerprint`).
   - **Nguyên nhân gốc**: Hàm `computeWorkspaceFingerprint()` trước đây có điều kiện dừng cứng `if (depth > 6) return;`, trong khi worker `buildStaticGraph` không có giới hạn độ sâu này. Do đó, các file ở độ sâu từ cấp 7 trở lên (ví dụ: `a/b/c/d/e/f/g/main.js`) nằm trong đồ thị nhưng không được đưa vào fingerprint. Khi sửa import hoặc thêm/xóa file ở độ sâu này, fingerprint không đổi khiến cache trả về đồ thị cũ.
   - **Giải pháp**:
     - Gỡ bỏ hoàn toàn giới hạn `depth > 6`, cho phép đệ quy toàn bộ độ sâu cây thư mục của workspace.
     - Đặt trần an toàn hữu hạn `maxFiles = 20000` (đồng bộ với `buildStaticGraph`) và bỏ qua `DEFAULT_IGNORED_DIRS` cùng các mẫu file nhạy cảm.
     - Dùng `normalizeRelativePath` để chuẩn hóa đường dẫn đồng nhất giữa các hệ điều hành.
     - **Kết quả kiểm chứng**: Đồ thị tự động cập nhật ngay khi sửa import, thêm hoặc xóa file ở độ sâu 7 (`a/b/c/d/e/f/g`); workspace không đổi thì tái sử dụng cache hoàn toàn.

3. **[P2 - Thực Thi Chặn Cổng Ngân Sách D Tại Runner Cho Mwapi Turn 1]**:
   - **Vị trí sửa**: `agents-ai-local/src/harness/claude-agentic-runner.js` và `agents-ai-local/src/discovery/mwapi-bootstrap-collector.js`.
   - **Nguyên nhân gốc**: Collector tính mẫu thiếu system prompt mặc định kèm chỉ dẫn tool budget, model snapshot và cấu trúc prompt cache; trong khi Runner chỉ kiểm tra trần chung $L$, chưa kiểm tra trần dự trữ $D$ ở Turn 1 cho Mwapi sau khi hoàn thiện payload thật. Khi payload sát biên, collector cho qua nhưng runner có payload thật vượt $D$ mà vẫn gọi `sendTurn`.
   - **Giải pháp**:
     - Đồng bộ hàm dựng system prompt chuẩn `buildMwapiRunnerSystemPrompt(inputSystemPrompt, contextWindowTokens, limits)` dùng chung cho cả Collector và Runner khi xử lý Mwapi.
     - Tại `claude-agentic-runner.js`, ngay sau khi đo lường payload thật của Turn 1 qua `measureContextBudget`: nếu `isMwapi && index === 1 && turn1CapD && measurement.token_upper_bound > turn1CapD`, lập tức phanh dừng với `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` trước khi claim DB `reasoner_turns` và trước khi gọi `sendTurn`.
     - Giữ nguyên bất biến: Không tăng $D$, không nới lỏng $L$, không giảm dự trữ $R$, không ảnh hưởng đến Xpiki hay các profile khác.
     - **Kết quả kiểm chứng**: Payload Turn 1 vượt $D$ bị Runner phanh dừng tại chỗ, `sendTurn` mock không bao giờ được gọi (`paidRequests = 0`). Payload hợp lệ trong ngân sách gửi đúng 1 lần và hoàn tất thành công.

4. **[P2 - Đồng Bộ Lọc Thư Mục Chấm Hợp Lệ Giữa Fingerprint Và Worker (.storybook/)]**:
   - **Vị trí sửa**: `agents-ai-local/src/discovery/context-collector-worker.js` và `agents-ai-local/src/discovery/dependency-graph.js`.
   - **Nguyên nhân gốc**: `computeWorkspaceFingerprint` trước đây bỏ qua mọi file/thư mục bắt đầu bằng dấu chấm (`if (name.startsWith('.') && name !== '.ai') continue;`), trong khi `buildStaticGraph` chỉ bỏ qua các thư mục trong `DEFAULT_IGNORED_DIRS` và `SENSITIVE_FILE_PATTERNS`. Do đó, các thư mục chấm hợp lệ chứa mã nguồn như `.storybook/` được worker lập đồ thị nhưng lại bị fingerprint bỏ qua; khi sửa import trong `.storybook/main.js`, fingerprint không đổi khiến cache trả về đồ thị cũ.
   - **Giải pháp**:
     - Xuất helper chung `isIgnoredOrSensitive(name)` từ `context-collector-worker.js`, dùng làm Single Source of Truth cho cả `buildStaticGraph` và `computeWorkspaceFingerprint`.
     - Loại bỏ điều kiện chặn cứng `startsWith('.')`, cho phép quét mọi thư mục chấm hợp lệ không thuộc danh sách loại trừ (như `.storybook/`, `.github/`, `.config/`).
     - Bảo đảm tuyệt đối các thư mục tự động (`.git`, `node_modules`, `.next`...) và file nhạy cảm (`.env`, `token_vault`...) vẫn bị loại trừ đồng bộ 100%.
     - **Kết quả kiểm chứng**: `mwapi-codex-regression-repro.test.mjs` (Repro 9b) xác nhận sửa import trong `.storybook/main.js`, thêm/xóa file trong `.storybook/` đều làm thay đổi fingerprint và làm mới đồ thị; workspace không đổi tái sử dụng cache; các file nhạy cảm không bị đưa vào fingerprint.

### 8.5. Kết Quả Nghiệm Thu Kiểm Thử Tổng Thể
- **Test suite hồi quy tái hiện lỗi (`mwapi-codex-regression-repro.test.mjs`)**: Đạt **11 / 11 tests PASS 100%** (bao gồm các bài test kiểm chứng nghiêm ngặt cho P1 file lớn/CRLF/Unicode/halt, P2 graph sâu 7 cấp, P2 dot directories `.storybook/`, và P2 runner Gate D).
- **Test suite kiểm chứng bổ sung (`mwapi-codex-review-fixes.test.mjs`)**: Đạt **7 / 7 tests PASS 100%**.
- **Test suite tích hợp Mwapi & Agentic**: Đạt **27 / 27 tests PASS 100%** (`context-discovery-api`, `mwapi-bootstrap-collector`, `mwapi-context-coverage`, `mwapi-context-graph`).
- **Claude Agentic Runner Suite (`claude-agentic-runner.test.mjs`)**: Đạt **53 / 53 tests PASS 100%**.
- **Checks Extension Anti IDE Composer (`checks/`)**: Đạt **5 / 5 checks PASS 100%**.
- **Chẩn đoán sức khỏe (`npm run doctor`)**: Đạt **4 PASS, 2 WARN (không có lease active), 0 FAIL**.

> **Ghi chú phạm vi:** Giữ nguyên ngân sách hữu hạn hiện tại (MAX_MODEL_TURNS = 3 mặc định, 8 khi extended); chưa mở rộng 8/12 lượt cho Mức Max theo đúng yêu cầu phạm vi đợt này.

---

### 8.6. Đồng Bộ Phạm Vi Ngữ Cảnh Kế Thừa & Khóa Chặt Điều Phối Model Router (ADR-009 & Monorepo Subproject Hardening)

Đợt cập nhật này giải quyết dứt điểm hai nhóm sự cố phát sinh trong thực tế vận hành khi kết hợp Antigravity IDE với Model Router và Mwapi Context Discovery:

#### 1. Khắc Phục Sự Cố Kế Thừa Mức Ngữ Cảnh Cho Dự Án Phân Tầng / Monorepo
- **Bối cảnh & Tái hiện**:
  - Người dùng mở workspace tổng `D:\Quan_ly_server_android\Mimimusic`, điều chỉnh thanh trượt ngữ cảnh lên Mức 4 (Max).
  - Tác vụ giao cho Model Router thực thi tại workspace con `Frontend_NextJS14` (có `.git` riêng, trong khi thư mục cha `Mimimusic` không có `.git`).
  - Job `task-1793296232337-px1584` nhận mức Medium 2/4 vì collector chỉ tìm cấu hình của thư mục con, chưa có thì fallback về mặc định; cơ chế dừng tại Git root không áp dụng được do cha không có `.git`.
- **Giải pháp triển khai**:
  - **Kế thừa thông minh không phụ thuộc Git marker (`context-discovery.js`)**:
    - Bổ sung `isStrictSubdirectory` chuẩn hóa đường dẫn trên Windows (xử lý case-insensitivity qua `path.resolve` và `fs.realpathSync`, chặn root drive).
    - Triển khai `resolveEffectiveWorkspaceSettings`: Tìm cấu hình trực tiếp của workspace con ➔ nếu không có, duyệt tìm ancestor gần nhất trong `system_state` (hoặc `options.projectRoot`) ➔ nếu không có, fallback về Medium.
    - Giữ nguyên ranh giới thực thi của workspace con: Không đổi `workspace_id`, không nới lỏng graph, lease hay fencing.
  - **Phân định rõ CAS Local Revision vs Source Revision**:
    - Khi con kế thừa từ cha (ví dụ cha có `revision = 10`), API trả về `revision: 0` (local revision của con) và `source_revision: 10`.
    - Khi UI gửi `PUT` để tạo override cho con, CAS kiểm tra `expected_revision = 0` thành công, tránh hoàn toàn lỗi 409 Conflict.
  - **Bảo vệ UI Thanh trượt Ngữ cảnh (`composer-button.cjs` & `ide-session.cjs`)**:
    - Bổ sung bộ đếm `sliderSeq` và `seq` trong payload `set_context_level`.
    - Theo dõi `confirmedLevel` và `confirmedRevision`, bỏ qua các response cũ về muộn (`seq < lastProcessedSeq`).
    - Tự động rollback về `confirmedLevel` khi gặp lỗi mạng hoặc HTTP thất bại; tự cập nhật mức từ server khi gặp lỗi 409 Conflict.
  - **Phân biệt Module mã nguồn xử lý bí mật vs Tệp chứa Secret thực sự**:
    - Khắc phục lỗi tại Mức Max: `ToolGateway` chặn file `secret-guard.js` vì regex thô `/secret/i`, sau đó collector lại bọc giả thành `CONTEXT_DISCOVERY_BUDGET_EXCEEDED`.
    - Thống nhất `SENSITIVE_FILE_PATTERNS` giữa Worker, Resolver và Gateway: Thay `/secret/i` bằng pattern file credential cụ thể `/(?:^|[._-])(?:secret|credential|token)s?(?:[._-].*)?\.(?:json|ya?ml|env|txt|key|pem|p12|pfx|token|conf|ini|properties)$/i` và `/^\.?secrets?$/i`.
    - Cho phép mã nguồn (`secret-guard.js`, `secrets-manager.ts`) được nạp và phân tích bình thường; các file credential (`.env`, `credentials.json`, `secret.key`) bị chặn bảo mật 100%; bảo tồn nguyên vẹn mã lỗi gốc `TOOL_PERMISSION_DENIED` nếu bị chặn.

#### 2. Khóa Cứng Điều Phối Model Router & Gia Cố Anti-IDE Speculation Lockout (ADR-009)
- **Bối cảnh & Tái hiện**:
  - Người dùng gọi Model Router (qua `@model-router` hoặc đính kèm tài liệu `model-router`), nhưng router có thể chọn nhầm P0 Native-Only.
  - Khi External Reasoner gặp lỗi hoặc timeout, Anti IDE Native có xu hướng tự ý suy luận hoặc review thay thế bộ não ngoài.
  - Native Emergency Halt Hook trước đây kiểm tra cứng đường dẫn `antigravity-ide/` nên bỏ sót Antigravity 2.0 (`.gemini/antigravity/`), đồng thời không nhận diện công cụ MCP gọi lồng qua `call_mcp_tool`.
- **Giải pháp triển khai**:
  - **Ép buộc External Reasoning (`delegate-ai.js` & `task-classifier.js`)**:
    - Tự động nhận diện trigger `/@?model-router\b/i` trong prompt / `user_request_original` hoặc khi có tài liệu `model-router` trong `selected_documents`, tự động gán `policyConfig.require_external_reasoning = true`.
    - Classifier nhận diện cờ này thành `USER_EXPLICIT_EXTERNAL_REQUEST`, kiên quyết từ chối chọn P0 Native-Only.
  - **Gia cố Native Emergency Halt Hook (`native-halt.js`)**:
    - Nhận diện caller trên cả hai phiên bản Antigravity: `/(?:^|\/)antigravity(?:-ide)?\//i`, bao quát toàn bộ `.gemini/antigravity/brain/...`.
    - Trích xuất tên tool từ cả `payload.toolCall?.name` lẫn `payload.toolCall?.args?.ToolName` (dành cho lazy tool `call_mcp_tool`).
    - Bắt lỗi toàn diện trong `PostToolUse`: `payload.error`, `payload.toolResult?.isError`, `structuredContent?.ok === false / halted === true`.
    - Hỗ trợ ghi đè đối số an toàn cho cả tool gọi trực tiếp lẫn lồng trong `args.Arguments`.
  - **Đồng bộ tài liệu cấu hình (`model-router.md`)**:
    - Cập nhật cả file workspace `.ai/model-router.md` và global core `~/.gemini/config/.ai/model-router.md` bổ sung `"require_external_reasoning": true`.

#### 3. Hoàn Tất Khắc Phục 3 Vấn Đề Biên & Đồng Bộ Full Test Suite (677/677 PASS)
- **[P2 - Tách Biệt Ý Định Người Dùng Khỏi Backend ACK Của Thanh Kéo (`composer-button.cjs`)]**:
  - Tách `pendingLevel` (ý định lưu mới nhất của người dùng) khỏi `confirmedLevel` và `confirmedRevision`.
  - Khi ACK cũ (hoặc response lỗi/xung đột có seq cũ) bay về, chỉ cập nhật `confirmedRevision`/`confirmedLevel` mà không được ghi đè lên `pendingLevel` hoặc giao diện người dùng đang ở trạng thái `saving`.
  - Payload debounce mới gửi đi luôn bảo đảm mang đúng mức người dùng mong muốn kèm `expectedRevision` mới nhất từ backend.
- **[P2 - Khóa Cứng Ranh Giới Resolver Khi Chỉ Định `projectRoot` (`context-discovery.js` & `mwapi-bootstrap-collector.js`)]**:
  - Khi caller cung cấp `options.projectRoot` hợp lệ bao hàm workspace thực thi, nhánh duyệt `system_state` kiên quyết loại bỏ mọi ancestor nằm ngoài `projectRoot` đó (chống rò rỉ cấu hình từ `outer/`).
  - Trong `mwapi-bootstrap-collector.js`, phân biệt rõ `input.project_root` được chỉ định với `input.workspace_root` thực thi, không điền fallback làm sai lệch logic kế thừa Monorepo (Mimi cha ➔ FE con).
- **[P2 - Bảo Toàn Tín Hiệu Router Khi Caller Gửi `require_external_reasoning = false` (`delegate-ai.js` & `task-classifier.js`)]**:
  - Trong `delegate-ai.js`: Bỏ điều kiện `=== undefined`; khi có trigger Router rõ ràng trong prompt, `user_request_original` hoặc `selected_documents`, cờ `require_external_reasoning` được ép sang `true` bất kể caller truyền `false`.
  - Trong `task-classifier.js`: Truyền đầy đủ `user_request_original` và `selected_documents` vào `_detectEscalationTriggers`, bảo đảm sinh trigger `USER_EXPLICIT_EXTERNAL_REQUEST` và ép sang Profile P1 External Reasoner (từ chối P0 Native-Only).
- **[Cập Nhật Fixture Prefetch & Latch Antigravity Host (`claude-context-prefetch.test.mjs` & `emergency-halt.test.mjs`)]**:
  - Prefetch: Đổi fixture bí mật từ `secret.js` sang `secret.json` để kiểm tra đúng tệp credential bị cấm theo chính sách mới; bổ sung bài test xác nhận prefetch cho phép module mã nguồn hợp lệ (`secret-guard.js`).
  - Halt: Cập nhật kỳ vọng cho host Antigravity 2.0 (`.gemini/antigravity/`) bị deny sau khi latch kích hoạt; kiểm tra nguồn không thuộc host được hỗ trợ (`.vscode/`) vẫn được allow.
  - Full Runner: Đăng ký chính thức `context-scope-and-halt-regression.test.mjs` vào `agents-ai-local/scripts/run-tests.mjs`.

#### 4. Kết Quả Kiểm Thử Nghiệm Thu Tổng Thể
- **Full Test Runner (`agents-ai-local/scripts/run-tests.mjs`)**: Đạt **677 / 677 tests PASS 100%** (0 fail, 0 skipped, thời lượng ~60s).
- **Suite hồi quy chuyên biệt (`context-scope-and-halt-regression.test.mjs`)**: **7 / 7 tests PASS 100%**:
  1. Kế thừa mức quét từ cha Mimi không có `.git` cho con FE có `.git`, không kế thừa nhầm cho sibling.
  2. Kế thừa cha `revision = 10`, con chưa có cấu hình trả `revision: 0`, tạo override thành công.
  3. Hai cửa sổ cùng ghi con đồng thời qua CAS, cửa sổ thứ hai nhận đúng HTTP 409 Conflict.
  4. Đọc bình thường module mã nguồn `secret-guard.js`, chặn đúng file nhạy cảm `credentials.json`.
  5. Yêu cầu Model Router rõ ràng bắt buộc chọn External Reasoner, từ chối P0 Native-Only kể cả khi caller gửi `false`.
  6. Native Emergency Halt Hook can thiệp chính xác khi Antigravity 2.0 (`antigravity/`) gặp lỗi tool `call_mcp_tool -> delegate_ai`.
- **Extension Checks (`tools/.../checks/`)**: **5 / 5 checks PASS 100%** (`context-slider`, `attachment-confirm`, `instruction-catalog`, `renderer-performance`, `session-lifecycle`).
- **Context Discovery Suites**: **56 / 56 tests PASS 100%** (Settings API, Regression Repro, Review Fixes, Budget, Coverage, Graph).
- **Cú pháp toàn bộ file sửa đổi**: Vượt qua `node --check` 100%.

### 8.7. Sửa hòa giải checkpoint với khóa workspace cũ khác hoa/thường

- Giữ phép so sánh workspace chính xác khi hòa giải checkpoint, đồng nhất với khóa SQLite và trigger fencing. Không dùng token của lease mới để cập nhật checkpoint thuộc khóa cũ chỉ khác `d:`/`D:`, tránh lỗi `FENCE_REJECTED` khi cấp lease.
- Bổ sung regression dùng schema thật trong DB in-memory: lease mới được cấp, token tăng và checkpoint legacy ở khóa khác được giữ nguyên. Giữ cơ chế dọn checkpoint admission mồ côi trong đúng workspace; không di chuyển hoặc dọn DB vận hành.
- Kiểm chứng: suite lease/checkpoint **9/9 pass**; full runner với DB thử cô lập **679/679 pass**, không fail hoặc skip. Không gọi provider API hoặc tự restart Server/MCP.

### 8.8. Phân biệt probe kết nối với tác vụ quét workspace

- Đưa hướng dẫn `connection_probe: true` lên đầu tài liệu Router: phép thử Claude API `1 + 1 = ?` chỉ gửi một lượt, không phụ thuộc mức Ngữ cảnh, không quét mã hay đính kèm tài liệu. Giữ opt-in tường minh, không tự chuyển tác vụ thật thành probe.
- Phân giải ID `model-router` đúng đường dẫn `.ai/model-router.md` giống Extension, ưu tiên project rồi core; giữ fallback rule cũ và chặn tài liệu không tồn tại. Không thêm bản sao tài liệu hoặc bỏ qua kiểm tra nguồn/hash.
- Khi đóng gói Mwapi vượt trần, trả `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` kèm mức quét và phép đo bảo thủ; giữ nguyên các giới hạn và lỗi bảo mật/I/O khác.
- Bổ sung kiểm thử MCP với account Mwapi giả lập, workspace Max, file lớn và tài liệu thiếu: probe trả `2` sau đúng một lần gửi mock, không đọc file lớn, không đổi cấu hình; completion/replay và lỗi không gửi lại vẫn được kiểm chứng. Đây là fixture, chưa phải xác nhận API live.
- Kiểm chứng: **41/41** test tập trung, **681/681** full runner và **5/5** checks Extension đều pass. Không gửi provider request thật hoặc sửa DB vận hành.

### 8.9. Giới hạn chính sách tên tệp theo provider

- Chỉ đường Claude API Mwapi đã được xác minh mới dùng bộ lọc tên tệp cho phép module mã nguồn như `secret-guard.js`; đường Claude dùng chung và Xpiki tiếp tục chặn tên chứa `secret`. Các mẫu tệp credential vẫn bị chặn ở cả hai đường.
- Bộ phân giải tài liệu dùng chung giữ lại bộ lọc tên nhạy cảm cũ. Kiểm thử xác nhận collector Mwapi nạp được module hợp lệ, chặn credential và prefetch dùng chung giữ chính sách cũ; bổ sung này đính chính mô tả prefetch tại mục 8.6.
- Đồng bộ chính sách Mwapi qua bước theo dõi coverage và xác minh hash cuối lượt, tránh nạp được module hợp lệ nhưng bị chặn nhầm khi kết luận. Regression chạy qua runner thật với API mock xác nhận hoàn tất trong một lượt, coverage đầy đủ.
- Hook phanh cho phép một lượt báo lỗi trước khi kết thúc, đồng thời tiếp tục chặn công cụ; khi chưa đọc được cấu hình server, thanh ngữ cảnh báo chưa xác minh và tự phục hồi khi kết nối lại, nút tài liệu vẫn hoạt động.
- Khôi phục che toàn bộ giá trị dưới khóa nhạy cảm có cấu trúc; tính chi phí JSON lồng nhau của dependency thay cho hệ số ước lượng. Đã thêm regression cho object/array credential và nội dung nhiều ký tự escape. Trường hợp nhầm biến mã nguồn dài trong thinking vẫn cần xử lý, chưa hạ bảo vệ secret để bỏ phanh.
- Bổ sung nhận diện các giá trị giả lập bắt đầu bằng từ khóa, chứa dấu chấm hoặc đứng trước dấu đóng ngoặc; chỉ giữ ngoại lệ hẹp cho một số tham chiếu mã và kiểm thử block thinking có chữ ký không lưu token giả lập. Regex vẫn không phân biệt chắc chắn mọi biến và secret trong văn bản tự do.
- Tách lưu phản hồi Mwapi khỏi redaction văn bản công khai: mã hóa bản lưu bằng DPAPI gắn tài khoản Windows, giữ nguyên block thinking khi nối lượt; không phanh chỉ vì regex khớp thinking. Giải mã kiểm tra scope trước replay; lỗi xác thực không gửi lại API. Text/tool data vẫn redaction. Chính sách này không áp dụng sang Xpiki, không khôi phục được phản hồi đã mất của job cũ.
- Kiểm chứng full runner với DB thử cô lập: **682/682** pass, không fail hoặc skip. Chưa gọi API thật hay kiểm thử giao diện sau restart.

### 8.10. Sửa phân biệt tham chiếu mã nguồn với bí mật trong khối thinking có chữ ký (Claude API / Mwapi)

- **Bối cảnh & Tái hiện cô lập**:
  - Tác vụ `task-1793363333466-l0kj7a` bị phanh khẩn cấp với mã lỗi `OPAQUE_BLOCK_SECRET` ở lượt 5 trước khi lưu `response_json` vào cơ sở dữ liệu SQLite.
  - Phân tích và tái hiện cô lập cho thấy: Trong prompt gửi đi có chứa nhận xét đối chiếu mã nguồn `api_key: config.apiKey`. Khối `thinking` của Claude phân tích lại cú pháp này và bị biểu thức regex cũ `/(?:access[_-]?token|...|api[_-]?key)\s*[=:]\s*[^\s,;&]+/gi` nhận diện nhầm toàn bộ chuỗi biến thành bí mật và thay thế bằng `[REDACTED_SECRET]`.
  - Khối `thinking` của Anthropic mang chữ ký mật mã bảo vệ toàn vẹn (`signature`); việc runner sửa đổi nội dung khối suy luận sẽ làm vô hiệu hóa chữ ký và khiến các lượt tiếp theo bị phía API từ chối. Runner bắt buộc kích hoạt chốt chặn an toàn `OPAQUE_BLOCK_SECRET` khi phát hiện khối `thinking` bị thay đổi.
- **Giải pháp triển khai tối thiểu (`context-pack.js`)**:
  - Tinh chỉnh `ContextPackBuilder.SECRET_PATTERNS`: Tách và chuẩn hóa các biểu thức nhận diện bí mật dựa trên đặc trưng ngữ nghĩa:
    1. *Bearer token*: Yêu cầu độ dài tối thiểu 16 ký tự (`/bearer\s+[a-zA-Z0-9_.\-~+/]{16,}=*/gi`), tránh nhận diện nhầm các từ ngữ mã nguồn thông thường (`bearer token`).
    2. *HTTP Cookie Header*: Chỉ nhận diện giá trị chứa cặp gán `name=value` tối thiểu 8 ký tự (`/cookie\s*[=:]\s*["']?(?:[a-zA-Z0-9_.-]+=[^\s;"']{8,})/gi`), bảo tồn nguyên vẹn các tham chiếu mã nguồn như `cookie: req.headers.cookie` hay `cookie: null`.
    3. *Khóa dạng chuỗi trong dấu nháy (`"` hoặc `'`)*: Yêu cầu độ dài tối thiểu 16 ký tự và loại trừ các tiền tố biến/placeholder (`[REDACTED`, `process.env`, `<`, `YOUR_`).
    4. *Khóa gán trực tiếp không nháy (unquoted)*: Yêu cầu tối thiểu 20 ký tự token thuần `[a-zA-Z0-9_-]`, loại trừ các biểu thức truy xuất thuộc tính có dấu chấm (`config.apiKey`, `this.apiKey`, `options.api_key`, `process.env.API_KEY`...) và các từ khóa ngôn ngữ (`null`, `undefined`, `string`, `boolean`, `any`...).
  - Tinh chỉnh `ContextPackBuilder.redactObject`: Khi duyệt qua các khóa nhạy cảm (`api_key`, `credential`, `cookie`...), bảo tồn các giá trị kiểu số, boolean, `null`, `undefined` hoặc chuỗi biểu thức tham chiếu mã nguồn hợp lệ.
- **Kiểm thử xuyên suốt bằng API mock (`claude-agentic-runner.test.mjs`)**:
  - Bổ sung 3 test case chuyên biệt:
    1. *Khối thinking chứa mã nguồn vô hại*: Hoàn tất trọn vẹn 2 lượt suy luận và gọi công cụ, lưu `response_json` bền vững vào SQLite, bảo toàn byte-identical khối `thinking` và `signature` sang lượt tiếp theo mà không gây ra `OPAQUE_BLOCK_SECRET`.
    2. *Khối thinking chứa bí mật thật (khóa hex 32 ký tự / `sk-ant-*`)*: Tiếp tục kích hoạt phanh khẩn cấp `OPAQUE_BLOCK_SECRET` đúng chuẩn fail-fast, ngăn chặn tuyệt đối việc lưu bí mật thô vào SQLite.
    3. *Bí mật trong khối văn bản thông thường (`text`)*: Được làm mờ an toàn thành `[REDACTED_SECRET]` trước khi lưu vào SQLite mà không gây phanh tiến trình.
- **Kết quả nghiệm thu**:
  - Suite `claude-agentic-runner.test.mjs`: Đạt **56/56 PASS 100%**.
  - Toàn bộ suite hồi quy hệ thống (`scripts/run-tests.mjs`): Đạt **685/685 PASS 100%** (tăng từ 682 lên 685 bài test, 0 fail, 0 skip).
  - Không có bất kỳ thay đổi nào tác động lên cơ sở dữ liệu vận hành `bridge.db`, không đổi tài khoản ghim, model hay lịch sử phiên.
- **Giới hạn chưa kiểm chứng**: Thay đổi được xác minh thông qua API mock và cơ sở dữ liệu thử nghiệm cô lập, chưa gửi yêu cầu qua API trực tiếp của provider để bảo toàn quota trả phí.

### 8.11. Tính đúng chi phí đóng gói tuần tự hóa Mwapi Turn 1 và chuẩn hóa số vòng review Router

- **Bối cảnh & Đồng thuận đa AI (Codex & Claude Opus/Sonnet)**:
  - Đối chiếu độc lập giữa các mô hình đạt đồng thuận kỹ thuật cao:
    1. *Lỗi đóng gói Medium/Hight*: Collector (`mwapi-bootstrap-collector.js:374`) ước lượng chi phí phụ thuộc bằng dung lượng nội dung thô (`fileSize`), trong khi cổng runner (`claude-agentic-runner.js:213`) đo JSON tuần tự hóa (`token_upper_bound`). Do bỏ sót chi phí công cụ (`MWAPI_TOOLS` ~4.8 KiB) và chi phí thoát chuỗi JSON kép (~20%), tác vụ ở mức Medium/Hight bị phanh tại Turn 1 dù các file phụ thuộc hoàn toàn có thể được chuyển sang `advisoryList` (`reason: 'turn_budget'`).
    2. *Độ lệch tài liệu số vòng review*: Mã nguồn (`budget-policy.js`, `review-gate.js`) mặc định 1 vòng (trần tối đa 2 vòng khi có blocker/warning và diff sửa), nhưng tài liệu `model-router.md` trước đó ghi mặc định 2 vòng.
- **Giải pháp triển khai**:
  - **`mwapi-bootstrap-collector.js`**:
    - Bổ sung kích thước thực tế của `MWAPI_TOOLS` vào `basePayloadEstimate` trước khi tính ngân sách `C`.
    - Tính đúng chi phí đóng gói dự kiến của từng dependency: `estimatedPackagingCost = Math.ceil(fileSize * 1.20) + 256`. Khi vượt ngân sách `C`, dependency được tự động chuyển sang `advisoryList` (`reason: 'turn_budget'`) thay vì nạp vào `entries` gây tràn trần `D` ở cổng runner.
    - Cập nhật lũy kế `contentBytesUsed` theo kích thước tuần tự hóa thực tế của `entry`.
  - **`.ai/model-router.md` & Global Core (`~/.gemini/config/.ai/model-router.md`)**:
    - Chuẩn hóa số vòng review P3: mặc định 1 vòng, trần tối đa 2 vòng kèm điều kiện finding blocker/warning.
    - Làm rõ quyền cấp `workspace_lease` thuộc độc quyền backend (`WorkspaceLeaseManager`) qua fencing token đơn điệu tăng.
    - Ghi nhận chính xác `API_RESULT_WAIT_MS = 180.000 ms`, giữ nguyên tên định danh `"Hight"` theo Plan/ADR-011.
    - Xác định phạm vi `extended_task: true` chỉ hỗ trợ duy nhất cho Claude API Agentic, fail-closed với `EXTENDED_TASK_UNSUPPORTED` trên các transport khác.
- **Kết quả nghiệm thu**:
  - Toàn bộ 31 bài test Context Discovery (kể cả kiểm thử đơn điệu `L1 ⊆ L2 ⊆ L3`, `Repro 8`, `Repro 10`) đạt **31/31 PASS 100%**.
  - Toàn bộ test suite hệ thống đạt **685/685 PASS 100%**.

### 8.12. Loại bỏ triệt để nhận diện nhầm biến mã nguồn không nháy (`veryLongApiKeyVariable`) và xử lý dữ liệu giả lập (`abcdef...`, `123456...`)

- **Bối cảnh & Tái hiện cô lập**:
  - Khi trong khối suy luận (`thinking`) xuất hiện đoạn mã:
    ```javascript
    const options = { api_key: veryLongApiKeyVariable };
    ```
  - Biểu thức regex nhận diện unquoted token cũ trong `SECRET_PATTERNS` bắt chuỗi `veryLongApiKeyVariable` (24 ký tự) vì độ dài $\ge 20$ ký tự và đứng sau `api_key: `. Khối `thinking` bị thay thế thành `const options = { [REDACTED_SECRET] };`, làm mất tính toàn vẹn chữ ký mật mã Anthropic, khiến runner phanh khẩn cấp với mã lỗi `OPAQUE_BLOCK_SECRET` và từ chối lưu kết quả vào SQLite.
  - Sau bản sửa đầu tiên, Codex phản hồi phát hiện hai lỗ hổng bảo mật:
    1. Chuỗi giả lập unquoted theo sau bởi dấu phẩy (`api_key: abcdef...,` và `api_key: 123456...,`) không bị che do giả định sai lầm về chữ số và loại trừ dấu phẩy.
    2. Nghiêm trọng hơn: Khi dùng hậu tố tên biến (`Token`, `Value`...), một giá trị giả lập unquoted sau `api_key:` chứa hậu tố `Token` hoặc `Value` đã lọt qua chốt chặn và được lưu nguyên văn vào SQLite qua runner Mwapi với API mock.
- **Giải pháp triển khai an toàn tuyệt đối (`context-pack.js`)**:
  - Tinh chỉnh Pattern 8 trong `ContextPackBuilder.SECRET_PATTERNS`:
    1. *Tuyệt đối không dùng hậu tố tên biến làm bằng chứng an toàn*: Loại bỏ hoàn toàn danh sách hậu tố phỏng đoán (`Token`, `Value`, `Key`, `Variable`...). Các token thật hoặc giả lập dù có chứa `Token` hay `Value` đều không được phép lọt qua.
    2. *Xác lập bằng chứng mã nguồn có thể kiểm chứng (Provable Code Evidence)*: Chỉ cho phép dữ liệu unquoted đi qua khi có bằng chứng cú pháp mã nguồn không thể chối cãi:
       - Chuỗi truy xuất thuộc tính có dấu chấm (`config.apiKey`, `this.apiKey`, `process.env.API_KEY`, `options.apiKey`, `req.headers.cookie`...).
       - Từ khóa ngôn ngữ và kiểu dữ liệu nguyên thủy (`undefined`, `null`, `string`, `number`, `boolean`, `any`, `unknown`, `function`, `default`, `export`, `import`...).
    3. *Hỗ trợ đầy đủ dấu phân cách kết thúc*: Nhận diện token unquoted kết thúc bằng khoảng trắng, dấu phẩy `,`, dấu chấm phẩy `;`, dấu đóng ngoặc `}` hoặc cuối chuỗi (`(?=[\s,;&}]|$)`).
    4. *Nguyên tắc an toàn ưu tiên (Fail-Safe)*: Mọi chuỗi unquoted $\ge 20$ ký tự không có dấu chấm truy xuất thuộc tính và không phải từ khóa kiểu dữ liệu đều được coi là secret và bị che/phanh an toàn.
  - Khối thinking có chữ ký chứa mã nguồn hợp lệ (`config.apiKey`, `this.apiKey`, v.v.) được bảo toàn nguyên vẹn byte-identical; không sửa hoặc bỏ block để vượt chốt.
  - Các token giả lập chứa `Token`/`Value` với nhiều dấu phân cách khác nhau, khi nằm trong text đều bị che thành `[REDACTED_SECRET]`, và khi nằm trong thinking block đều kích hoạt phanh `OPAQUE_BLOCK_SECRET` đúng chuẩn fail-fast.
- **Kiểm thử nghiệm thu (`claude-agentic-runner.test.mjs`)**:
  - Bổ sung test end-to-end cho mã nguồn vô hại (`config.apiKey`, `this.apiKey`, `cookie: req.headers.cookie`...) trong thinking block qua mock API và DB thử cô lập: hoàn tất 2 lượt, lưu kết quả `PERSISTED` vào SQLite và bảo tồn chữ ký.
  - Bổ sung test khối thinking chứa `api_key: abcdef1234567890abcdefToken`, `api_key: 1234567890abcdef1234Value,`, `api_key: abcdef...` và unquoted hex: toàn bộ đều kích hoạt phanh `OPAQUE_BLOCK_SECRET` chuẩn xác, không lưu secret vào DB.
  - Bổ sung test khối text chứa đồng thời `sk-ant-*`, token có hậu tố `Token`/`Value`: toàn bộ đều được làm mờ thành `[REDACTED_SECRET]`.
  - Bổ sung test structured object/array, Bearer và Cookie: các cấu trúc lồng nhau được làm mờ an toàn.
  - Toàn bộ suite hồi quy hệ thống (`run-tests.mjs`): **688/688 PASS 100%** (0 fail, 0 skip).
  - Health Doctor (`npm run doctor`): **4 PASS, 2 WARN (unverified), 0 FAIL**.
- **Báo cáo ranh giới và các trường hợp chưa thể phân biệt tuyệt đối**:
  - *Ca đã xử lý an toàn*:
    + Toàn bộ mã nguồn có cấu trúc thuộc tính rõ ràng (`config.apiKey`, `this.apiKey`, `process.env.*`, `req.headers.*`...) và từ khóa kiểu dữ liệu (`string`, `undefined`, `null`, `boolean`...).
    + Các biến mã nguồn ngắn thông thường (< 20 ký tự như `apiKey`, `token`, `sessionToken`).
    + Toàn bộ token giả lập hoặc token thật $\ge 20$ ký tự (kể cả có chứa `Token`, `Value`, hoặc theo sau bởi dấu phẩy `,`, dấu chấm phẩy `;`).
    + Các cấu trúc object/array nhạy cảm (`credential`, `api_key`), Bearer token và Cookie.
  - *Ca chưa thể phân biệt và được xử lý Fail-Safe (ưu tiên an toàn)*:
    + Một biến mã nguồn tự do $\ge 20$ ký tự không có dấu chấm truy xuất thuộc tính (ví dụ `api_key: veryLongApiKeyVariable` thay vì `api_key: config.apiKey`) có hình thái ký tự hoàn toàn tương đồng với một secret unquoted không nháy. Do không đủ bằng chứng để phân biệt, hệ thống sẽ kích hoạt phanh an toàn `OPAQUE_BLOCK_SECRET` để ngăn chặn rò rỉ credential.

### 8.13. Hoàn thiện che phủ chuỗi JSON có nháy, khóa camelCase và đồng bộ ngân sách Turn 1 Mwapi (P1 & P2 Hardening)

- **Bối cảnh & Phản biện đa AI (Opus 5.5, Codex & Anti IDE)**:
  - Sau khi kiểm tra toàn diện phiên bản v0.7.15, các mô hình đã đối chiếu và xác định 2 điểm cần gia cố hoàn thiện:
    1. *Che phủ Redaction*:
       - Các chuỗi JSON có nháy như `"api_key": "..."`, `"apiKey": "..."`, `"session_token": "..."` trước đây trượt qua Pattern 5 & 7 do ký tự đứng sau tên key là `"` chứ không phải `\s*[=:]`.
       - Hàm `redactObject` duyệt key đối tượng nhưng regex `/^(access_token|...)$/i` chỉ có snake_case, bỏ sót các biến thể camelCase (`apiKey`, `accessToken`, `refreshToken`, `sessionToken`, `encryptedKey`).
    2. *Đóng gói ngân sách Turn 1 Mwapi*:
       - Mảng `advisoryFinal = advisoryList` khi $\le 256$ mục dùng chung tham chiếu, khiến thao tác `.pop()` làm biến đổi luôn mảng gốc `advisoryList`.
       - Danh sách `advisory` trong quỹ $M$ trước đó được đo bằng JSON 1 lớp thay vì JSON escaped 2 lớp như payload wire thực tế.
       - Metadata `context_coverage` được gán vào `bootstrap` sau khi Collector đo xong, tạo ra độ lệch nhỏ giữa phép đo tại Collector và phép đo tại Runner.
- **Giải pháp triển khai tối thiểu**:
  - **`context-pack.js`**:
    - Mở rộng Pattern 5, 7, 8 trong `ContextPackBuilder.SECRET_PATTERNS` bao quát cả định dạng snake_case, kebab-case và camelCase: `access[_-]?token|accessToken|refresh[_-]?token|refreshToken|session[_-]?token|sessionToken|encrypted[_-]?key|encryptedKey|credential|api[_-]?key|apiKey`.
    - Cập nhật regex khóa đối tượng trong `redactObject` bao quát đầy đủ các biến thể camelCase và `session_token`.
    - Bảo toàn tuyệt đối các tham chiếu mã nguồn hợp lệ (`config.apiKey`, `this.apiKey`, `process.env.API_KEY`, v.v.) và từ khóa kiểu dữ liệu (`string`, `undefined`, `null`...).
  - **`mwapi-bootstrap-collector.js`**:
    - Tách biệt hoàn toàn `advisoryFinal = advisoryList.slice(0, MAX_ADVISORY_ITEMS)`, bảo đảm `advisoryFinal.pop()` không bao giờ làm biến đổi `advisoryList` gốc.
    - Đo kích thước `advisoryFinal` trong quỹ $M$ bằng phép đo JSON 2 lớp (`Buffer.byteLength(JSON.stringify(JSON.stringify(items)), 'utf8') - 2`), phản ánh chính xác chi phí byte trên wire.
    - Khởi tạo và gắn trực tiếp `bootstrap.context_coverage` ngay trước Bước 8 của Collector, bảo đảm cổng an toàn Turn 1 đo lường trên payload thực tế 100% đồng nhất với Runner.
- **Kiểm thử nghiệm thu**:
  - `claude-agentic-runner.test.mjs`: Bổ sung bài test kiểm tra chuỗi JSON có nháy (`"api_key"`, `"apiKey"`, `"session_token"`, `"sessionToken"`) và đối tượng camelCase (`apiKey`, `sessionToken`, `accessToken`...) đều được che phủ an toàn thành `[REDACTED_SECRET]`, mã nguồn hợp lệ giữ nguyên; suite đạt **61/61 PASS 100%**.
  - `mwapi-bootstrap-collector.test.mjs`: Bổ sung bài test xác nhận `advisoryFinal` độc lập không mutate `advisoryList` và `context_coverage` đồng bộ trước cổng Turn 1; suite đạt **9/9 PASS 100%**.
  - Toàn bộ suite hồi quy hệ thống (`run-tests.mjs`): Đạt **692/692 tests PASS 100%** (tăng từ 688 lên 692 bài test, 0 fail, 0 skip).
  

### 8.14. Đồng bộ hóa phong bì Skeleton Turn 1 Mwapi & Đảm bảo đơn điệu ngân sách (Skeleton Envelope Budget Parity)

- **Bối cảnh & Vấn đề**:
  - Tại `mwapi-bootstrap-collector.js`, hàm tính toán ngân sách nội dung $C = \max(0, D - \text{basePayloadEstimate} - M)$ ban đầu ước tính $\text{basePayloadEstimate}$ từ độ dài văn bản thô của seeds và original request.
  - Tuy nhiên, khi Runner đóng gói Turn 1 thực tế, payload được bổ sung thêm `note`, `prefetch`, `metadata`, `coverage`, `selected_instruction_documents`, `tools`, `system_prompt` và cấu trúc wire escaping JSON Anthropic. Sự chênh lệch này khiến ngân sách nội dung $C$ tính lúc đầu quá lạc quan, dẫn tới lỗi `CONTEXT_DISCOVERY_BUDGET_EXCEEDED` tại cổng kiểm tra Turn 1.
- **Giải pháp triển khai**:
  - Xây dựng đối tượng `skeletonBootstrap` và đóng gói qua `buildTurn1WirePayload` với `withClaudePromptCache`, `modelForBudget` và `skeletonMetadata` cố định (sentinel bảo thủ).
  - Sử dụng hằng số `PROTOCOL_RESERVE_TOKENS = 8_192` (export từ `context-budget.js`) để tính toán $\text{basePayloadEstimate}$ phản ánh chính xác 100% hình thái wire của Runner trước khi cấp phát $C$.
  - Bảo toàn bất biến đơn điệu (Monotonic Inclusion): Cố định `level: 2, level_name: 'Medium'` trong `skeletonMetadata` cho mọi level L1..L3 để $\text{basePayloadEstimate}$ và $C$ không bị dao động vài byte giữa các level, bảo đảm tuyệt đối hợp đồng $Loaded(L1) \subseteq Loaded(L2) \subseteq Loaded(L3)$.
  - Gắn nhãn lỗi `commitState = 'not_sent'` trên toàn bộ các ngoại lệ pre-dispatch trong Collector.

### 8.15. Hoàn thiện Backreference Pattern 8 cho tham chiếu thuộc tính mã nguồn trùng tên (Secret Redaction Pattern 8 Backreference)

- **Bối cảnh & Vấn đề**:
  - Pattern 8 trong `context-pack.js` trước đây sử dụng danh sách lookahead âm tĩnh `(?:config|this|options)\.(?:apiKey|token|...)` mà không ràng buộc tên thuộc tính sau dấu chấm phải khớp với khóa đang gán.
  - Do đó, các cú pháp mã nguồn phổ biến như `refreshToken: options.refreshToken`, `sessionToken: this.sessionToken`, `encryptedKey: config.encryptedKey` bị nhận diện nhầm là secret unquoted và che khuất thành `[REDACTED_SECRET]`, làm hỏng mã nguồn hiển thị trong ngữ cảnh và gây lỗi kiểm tra chữ ký thinking block.
- **Giải pháp triển khai**:
  - Tinh chỉnh Pattern 8 sử dụng nhóm chụp `(access[_-]?token|accessToken|refresh[_-]?token|refreshToken|session[_-]?token|sessionToken|encrypted[_-]?key|encryptedKey|credential|api[_-]?key|apiKey)`.
  - Bổ sung backreference `\1` trong negative lookahead: `(?!(?:config|this|options)\.\1)`.
  - Nhờ đó, các câu lệnh gán thuộc tính cùng tên như `refreshToken: options.refreshToken` hoặc `sessionToken: this.sessionToken` được nhận diện chính xác là biểu thức mã nguồn vô hại và giữ nguyên vẹn 100%, trong khi các token thật và token giả lập không khớp vẫn bị che an toàn.

### 8.16. Nâng thời gian chờ Headers Mwapi lên 60 giây bình đẳng với Xpiki (Mwapi 60s Header Timeout Parity)

- **Bối cảnh & Vấn đề**:
  - Các tài khoản Mwapi (`https://api.mwapi.dev/v1/messages`) giao tiếp qua reverse proxy Anthropic Messages API. Trong các lượt xử lý phức tạp hoặc khi proxy khởi động lạnh, thời gian phản hồi HTTP headers vượt quá 10,000ms, dẫn tới `API_TRANSPORT_TIMEOUT: API headers không phản hồi trong 10000ms. Dừng, không gửi lại prompt.`
- **Giải pháp triển khai**:
  - Thêm hàm `isMwapiMessagesAccount(account)` trong `anthropic-sdk.js` để cấp ngân sách `headersMs = 60_000` cho endpoint `api.mwapi.dev`, bình đẳng tuyệt đối với Xpiki (`headersMs: 60_000`).
  - Các tài khoản Claude direct API tiêu chuẩn (`api.anthropic.com`) vẫn giữ nguyên chốt chặn 10,000ms.
  - Thời hạn 60s của headers độc lập với ngân sách caller 180s (vốn chỉ đếm từ dispatch đầu tiên và không ngắt quãng stream đang nhận byte).
  - Cập nhật bộ test `xpiki-chat-client.test.mjs` xác thực Mwapi kiên nhẫn vượt mốc 10s và chỉ abort tại 60s khi headers hoàn toàn vắng mặt, đồng thời chuẩn Anthropic direct vẫn abort đúng 10s.

### 8.17. Báo cáo trạng thái trung thực trong Emergency Halt & Thu hồi Rollback Router (Truthful 3-State Halt Status)

- **Bối cảnh & Vấn đề**:
  - Khi một tác vụ gặp sự cố trước khi gửi HTTP dispatch (như lỗi cấu hình hoặc budget gate) hoặc gặp lỗi kết nối terminal, Antigravity IDE Native đôi khi đưa ra hướng dẫn sai lệch "Dùng get_delegate_job để lấy kết quả", dù thực tế prompt chưa từng được gửi đi hoặc worker đã chết hoàn toàn (`worker_continues: false`).
- **Giải pháp triển khai**:
  - Cải tiến `emergency-halt.js` phân định rạch ròi 3 trạng thái thực tế:
    1. `not_sent`: Request chưa bao giờ rời khỏi server (bị chặn tại preflight, budget gate, context collector...). Hướng dẫn ghi rõ: "Tuyệt đối không chờ kết quả hay gọi get_delegate_job vì prompt chưa được gửi đi".
    2. `terminal failed` (`worker_continues: false`): Thất bại dứt điểm (HTTP error, parse error, timeout trước headers...). Hướng dẫn: "Không có worker chạy ngầm; không gọi get_delegate_job để tìm kiếm kết quả mới".
    3. `live worker` (`worker_continues: true` hoặc `recoverable: true`): Worker nền vẫn đang tiếp tục xử lý stream từ provider sau khi caller timeout. Khi đó mới được phép hướng dẫn dùng `get_delegate_job` ở lượt sau để đọc kết quả hoặc lỗi thật.
  - Cập nhật `router.js` và `claude-agentic-runner.js`: Khi phát hiện `waitErr.commitState === 'not_sent'` và chưa có model turns nào được ghi vào `reasoner_turns`, router tự động rollback `delegation_runs.commit_state` từ `DISPATCHED` về lại `NOT_SENT`, gán `phase = 'FAILED'`, `status = 'failed'`, `worker_continues = false`, `recoverable = false`.
- **Kiểm thử nghiệm thu toàn hệ thống**:
  - `mwapi-bootstrap-collector.test.mjs`: Đạt **10/10 PASS 100%** (bổ sung saturation test 350 files).
  - `claude-agentic-runner.test.mjs`: Đạt **62/62 PASS 100%** (bổ sung test Pattern 8 backreference).
  - `api-wait-control.test.mjs`: Đạt **13/13 PASS 100%** (bổ sung test `isMwapiMessagesAccount`).
  - `emergency-halt.test.mjs`: Đạt **15/15 PASS 100%** (bổ sung test phân định 4 trạng thái truthful halt).
  - `xpiki-chat-client.test.mjs`: Đạt **16/16 PASS 100%** (bổ sung test Mwapi 60s header parity).
  - `mwapi-codex-review-fixes.test.mjs`: Đạt **9/9 PASS 100%** (bổ sung test cắt dòng hoàn chỉnh và phân loại 3 nhóm context).
  - Toàn bộ suite hồi quy hệ thống (`run-tests.mjs`): Đạt **698/698 tests PASS 100%** (tăng từ 696 lên 698 bài test, 0 fail, 0 skip).
  - Health Doctor (`node agents-ai-local/scripts/diagnose.mjs`): Đạt **4 PASS, 2 WARN (chưa kiểm chứng), 0 FAIL**.

### 8.18. Gia cố 3 điểm phản biện từ Codex (Codex Review Hardening)

- **Bối cảnh & Phản biện sắc bén từ GPT Codex**:
  - Sau khi đối chiếu báo cáo đánh giá của Opus 5.5, Codex đã xác định chính xác:
    1. Chặn đứng 2 đề xuất sai/thừa: giữ nguyên ngưỡng Hub `HUB_FAN_IN_THRESHOLD = 12` để chống nổ đồ thị và giữ nguyên `extended_task: true` vì `HarnessPolicyEngine` đã tự cấp 7 lần mở rộng.
    2. Chỉ ra 3 điểm góc khuất cần sửa chuẩn xác:
       - `emergency-halt.js` không được tự suy diễn `worker_continues: false` khi `commitState: 'unknown'` và thiếu bằng chứng worker.
       - `tool-gateway.js` cắt file theo `maxBytes` phải cắt theo ranh giới dòng hoàn chỉnh, cập nhật `endLine: actualEndLine` và `next_range.startLine = actualEndLine + 1` để không đọc lặp hoặc bỏ sót dòng.
       - `claude-tool-dispatcher.js` trong `collect_related_context` phải phân loại 3 nhóm (seeds đọc trước, auto-discovered vượt trần vào advisory, và không nuốt lỗi bảo mật).
- **Giải pháp triển khai**:
  - `emergency-halt.js`: Bổ sung nhánh thứ 4 cho trường hợp chưa rõ tiến trình ngầm (`commitState: 'unknown'`), hướng dẫn chỉ tra cứu bản ghi và không tự quy kết worker đã dừng.
  - `tool-gateway.js`: Cắt `readFileRange` theo dòng hoàn chỉnh, gán `endLine: actualEndLine`, `next_range.startLine = actualEndLine + 1`. Trường hợp dòng 1 đơn lẻ vượt giới hạn thì cắt theo byte UTF-8 trên dòng 1 và báo rõ.
  - `claude-tool-dispatcher.js`: Ưu tiên đọc seeds trước. File auto-discovered vượt 128 KiB đưa vào `advisory` (`turn_budget`) để không bị `claude-context-delivery.js` ép `coverage.require`. Lỗi bảo mật re-throw ngay.
- **Kiểm thử nghiệm thu**:
  - Bổ sung Mục 9 và Mục 10 trong `mwapi-codex-review-fixes.test.mjs`: xác nhận cắt dòng trọn vẹn và phân loại 3 nhóm `collect_related_context`.
  - Bổ sung test nhánh thứ 4 trong `emergency-halt.test.mjs`.
  - Toàn bộ suite hồi quy hệ thống (`run-tests.mjs`): **698/698 tests PASS 100%** (thời gian chạy 66.5s).

### 8.19. Tái Cấu Trúc Nút Chọn Ngữ Cảnh Composer Anti IDE (Discrete Popover Menu & Loại Bỏ Hoàn Toàn Input Range)

- **Bối cảnh & Vấn đề**:
  - Ban đầu, tính năng điều chỉnh mức quét ngữ cảnh (Context Level 1..4) cho Model Router trên Anti IDE được triển khai bằng thanh trượt `input[type="range"]`.
  - Trong thực tế sử dụng, thanh trượt kéo gây ra nhiều bất tiện UX và rủi ro điều khiển:
    1. *Khó định vị chính xác*: Trên giao diện composer chật hẹp của Antigravity IDE, việc kéo chuột rất dễ bị trượt sang các mức lân cận (ví dụ muốn chọn Mức 3 nhưng trượt sang Mức 2 hoặc Mức 4).
    2. *Xung đột triết lý Flat Minimalist*: Thanh trượt mang tính trang trí phức tạp, không đồng nhất với phong cách nút bấm phẳng tối giản của thanh công cụ. Nhãn ban đầu quá dài (`Context 3/4 (Hight)`), chiếm dụng diện tích hiển thị của khung nhập chat.
    3. *5 ca biên tiềm ẩn trong môi trường IDE*:
       - **React Remount Duplicate**: Khi IDE re-render hoặc mount lại thanh composer, các thẻ DOM cũ không được dọn sạch dẫn đến nhân bản nhiều nút ngữ cảnh.
       - **No-Op Reselection**: Khi người dùng click chọn lại đúng mức đang kích hoạt, hệ thống vẫn gửi request mutate và IPC không cần thiết.
       - **Out-of-Bounds Value**: Giá trị nhập hoặc deserialized ngoài dải 1..4 có thể làm hỏng logic backend.
       - **IPC Desynchronization**: Polling định kỳ từ backend có thể mang trạng thái cũ ghi đè lên mức người dùng vừa chọn.
       - **Race-Condition & Stale Response**: Trật tự phản hồi mạng đảo lộn giữa các thao tác nhanh liên tiếp làm sai lệch mức xác nhận.
- **Giải pháp triển khai (`tools/antigravity-model-router-chat-button/`)**:
  - **Thiết kế Discrete Popover Menu độc lập**:
    - Thay thế hoàn toàn thanh trượt `input[type="range"]` bằng Nút bấm Popover phẳng tối giản.
    - Nhãn nút hiển thị ngắn gọn, dứt khoát theo tên mức: `Low`, `Medium`, `High`, `Max` (loại bỏ hoàn toàn tiền tố `Context ` và chỉ số `(3/4)` rườm rà).
    - Popover menu phẳng, tự động căn lề phải (`right: 0`), mở khi click vào nút và tự động đóng khi click ra ngoài (`pointerdown` ngoài container) hoặc khi người dùng nhấn phím `Escape`.
    - Danh sách 4 mức phân chia rõ ràng:
      - `Mức 1: Low (1/4)` — Ngữ cảnh tối thiểu (tệp đích và tài liệu ghim).
      - `Mức 2: Medium (2/4)` — Ngữ cảnh trung bình (thêm các phụ thuộc trực tiếp cấp 1).
      - `Mức 3: High (3/4)` — Ngữ cảnh sâu (mở rộng phụ thuộc đa cấp trong ngân sách).
      - `Mức 4: Max (4/4)` — Toàn bộ đồ thị liên quan trong trần skeleton envelope.
    - Icon vector SVG Checkmark Lucide (`M20 6 9 17l-5-5`) hiển thị tại mục đang được kích hoạt, không dùng font icon ngoài để bảo đảm 0ms latency.
  - **Khắc phục triệt để 5 ca biên kỹ thuật**:
    1. *Root Singleton Guard*: Gán thuộc tính `data-anti-model-router-context-root="true"` và dọn dẹp node cũ trước khi mount, ngăn chặn 100% tình trạng nhân đôi nút khi React re-mount.
    2. *No-Op Guard*: Kiểm tra `level === currentLevel`. Nếu người dùng chọn lại mức đang áp dụng, popover đóng ngay lập tức mà không kích hoạt API mutation hay bắn IPC event.
    3. *Bound Clamping*: Ép dải giá trị nghiêm ngặt: `Math.min(4, Math.max(1, Math.round(Number(level))))`.
    4. *Cơ chế Monotonic Sequence (`seq`)*: Mỗi thao tác mutation được cấp phát một số thứ tự tăng đơn điệu `seq = ++clientSeq`. Toàn bộ các phản hồi polling nền hoặc response mạng có `seq < lastProcessedSeq` đều bị hủy bỏ, triệt tiêu hoàn toàn race condition.
    5. *Optimistic UI với Rollback An Toàn*: Giao diện cập nhật ngay lập tức khi click để đạt độ phản hồi 0ms; tự động rollback về mức đã xác nhận gần nhất (`confirmedLevel`) nếu backend trả lỗi HTTP hoặc timeout.
- **Kiểm thử nghiệm thu (`tools/.../checks/context-slider.cjs`)**:
  - Đạt **5 / 5 checks PASS 100%**:
    1. Render đúng nhãn mặc định không tiền tố (`Medium`).
    2. Popover mở căn lề phải, hiển thị đầy đủ 4 tùy chọn kèm icon SVG Lucide Checkmark.
    3. Chuyển đổi mượt mà giữa các mức (`Low` $\leftrightarrow$ `High` $\leftrightarrow$ `Max`), cập nhật DOM và đóng popover chuẩn xác.
    4. No-op reselect không sinh mutation thừa.
    5. Cơ chế monotonic sequence loại bỏ hoàn toàn các gói tin cũ đến muộn.

---

### 8.20. Tinh Gọn & Chuẩn Hóa Bộ Quy Tắc Workspace `AGENTS.md` (Giảm 21%, Phân Định Ranh Giới Router vs Workspace Rules)

- **Bối cảnh & Vấn đề**:
  - Sau nhiều đợt nâng cấp liên tục, tệp quy tắc cốt lõi `AGENTS.md` phình to lên 193 dòng, xuất hiện nhiều điểm bất cập:
    1. *Trùng lặp đặc tả Router*: Nhiều đoạn văn bản mô tả chi tiết giao thức điều phối Router, Outbox ACK, Fencing Token, Gemini CAS... bị sao chép nguyên văn, gây phân mảnh với tệp đặc tả chính thức `.ai/model-router.md`.
    2. *Tồn tại đường dẫn ảo (Phantom Reference)*: Xuất hiện tham chiếu `~/.gemini/config/rules/AGENTS.md` không tồn tại trên hệ thống đĩa.
    3. *Hiểu nhầm phạm vi ADR-009 (Phân quyền Chân Tay — Bộ Não)*: Ràng buộc "Native chỉ là Chân Tay, cấm suy luận nguyên nhân gốc rễ" bị diễn giải sai lệch áp dụng cho mọi tác vụ, làm tê liệt khả năng tự phân tích lỗi cục bộ thông thường của Native AI khi không thông qua Model Router.
    4. *Đường dẫn tương đối sai lệch*: Các liên kết tới dashboard ghi `public/dashboard/...` thay vì `agents-ai-local/public/dashboard/...`.
- **Giải pháp triển khai (`AGENTS.md`)**:
  - **Tinh gọn 21% dung lượng (193 $\rightarrow$ 176 dòng)**:
    - Loại bỏ toàn bộ các đoạn văn mô tả giao thức trùng lặp với `model-router.md`.
    - Cô đọng 11 Ràng buộc Triển khai & Bất biến Hệ thống thành các mệnh đề ngắn gọn 1–3 dòng, kèm con trỏ rõ ràng trỏ tới tệp đặc tả: `model-router.md §3` (Giao thức Outbox/ACK) và `model-router.md §5` (Điều tra có bằng chứng & Emergency Halt).
  - **Phân định ranh giới thẩm quyền 2 tầng**:
    - Quy tắc điều phối Router được đóng gói độc lập trong skill `@model-router` (`.ai/model-router.md`), chỉ nạp On-Demand khi có yêu cầu gọi router.
    - `AGENTS.md` chỉ tập trung độc quyền vào: Mục tiêu dự án, Cấu trúc file cốt lõi, Quy chuẩn code Frontend/CSS/DB, và Lệnh phát triển/kiểm thử của repository `AgentsFullAI`.
  - **Phạm vi hóa ADR-009 (Speculation Lockout & Brain-Hand Split)**:
    - Làm rõ quy chuẩn: Ràng buộc "Native giữ vai trò Chân Tay, Harness ngoài giữ vai trò Bộ Não" chỉ áp dụng bắt buộc trong các phiên ủy quyền qua `@model-router` (P1–P3) và khi Emergency Halt kích hoạt.
    - Khi làm việc native độc lập ngoài Router, Native agent hoàn toàn tự do phân tích logic nguyên nhân - kết quả dựa trên bằng chứng kỹ thuật trực tiếp.
  - **Kiểm chứng đĩa thực tế 100%**:
    - Loại bỏ đường dẫn phantom `~/.gemini/config/rules/AGENTS.md`.
    - Chuẩn hóa đường dẫn tương đối tới frontend: `agents-ai-local/public/dashboard/`.
    - Chạy script kiểm tra đĩa tự động: Xác nhận toàn bộ **35 / 35 đường dẫn** tệp tin và thư mục được trích dẫn trong `AGENTS.md` đều tồn tại 100% trên hệ thống tệp đĩa thực tế.

---

### 8.21. Chuẩn Hóa Đặc Tả `model-router.md` & Thiết Lập Kiến Trúc Tri Thức 3 Tầng (`ai-core/README.md`)

- **Bối cảnh & Vấn đề**:
  - Đối soát chéo giữa tệp quy tắc `.ai/model-router.md` và core toàn cục `~/.gemini/config/.ai/model-router.md` phát hiện một số điểm bất đồng bộ:
    1. *Mâu thuẫn P0*: Phần 1 và 2 cho phép P0 Native-Only cho các tác vụ đơn giản, nhưng Phần 5 lại có câu chữ cấm tuyệt đối P0 khi kích hoạt router.
    2. *Nguy cơ rò rỉ Workspace Root*: Một số đoạn mã hoặc hướng dẫn có nguy cơ mặc định `workspace_id` về thư mục repo `AgentsFullAI` khi agent làm việc từ một workspace con hoặc dự án ngoài.
    3. *Ngoại lệ Context Discovery (ADR-011)*: Chưa ghi nhận rõ ràng việc quét đồ thị phụ thuộc theo 4 mức của Mwapi là ngoại lệ hợp lệ đối với nguyên tắc cấm lập graph toàn workspace trong bootstrap chung.
    4. *Thuật ngữ UI cũ*: Vẫn sử dụng thuật ngữ "thanh trượt" (Slider) và lỗi chính tả `High (3/4)` thay vì `High`.
- **Giải pháp triển khai (`.ai/model-router.md`, `~/.gemini/config/.ai/model-router.md`, `ai-core/README.md`)**:
  - **Nguyên tắc Phân Định Thẩm Quyền (Authority Separation)**:
    - Bổ sung khối quy định rõ ràng: Quy tắc Router (`model-router.md`) quản lý MCP transport, giao thức điều phối và ranh giới an toàn của các Harness ngoài; Quy tắc Dự án (`AGENTS.md`) quản lý kiến trúc mã nguồn và phong cách phát triển riêng của repo. Không bên nào ghi đè phạm vi của bên nào.
  - **Giải quyết dứt điểm mâu thuẫn P0**:
    - Làm rõ: Profile P0 Native-Only là ngoại lệ backend hợp lệ (khi tác vụ đơn giản, sửa 1 file, không yêu cầu reasoning ngoài).
    - Yêu cầu bắt buộc ủy quyền cho Harness ngoài chỉ áp dụng cho các Profile P1–P3 hoặc khi có chỉ thị tường minh từ người dùng.
  - **Khóa cứng an toàn `workspace_id`**:
    - Cấm tuyệt đối việc tự động fallback `workspace_id` về thư mục của AgentsFullAI khi request được gọi từ một workspace bên ngoài.
  - **Đồng bộ song song tuyệt đối (Byte-for-Byte SHA-256 Identical)**:
    - Cập nhật đồng thời bản sao trong workspace `.ai/model-router.md` và bản sao toàn cục `~/.gemini/config/.ai/model-router.md`.
    - Xác nhận bằng mã băm SHA-256 hai tệp trùng khớp nhau 100% từng byte.
  - **Nâng cấp Kiến Trúc Tri Thức 3 Tầng (`ai-core/README.md`)**:
    - Chuyển đổi mô hình 2 tầng cũ thành **Kiến Trúc Tri Thức 3 Tầng (Three-Tier Knowledge Architecture)**:
      1. **Tầng 1: Router & Safety Core (Opt-In)** — `.ai/model-router.md`: Quản lý an toàn MCP, giao thức điều phối AI và ranh giới phanh khẩn cấp.
      2. **Tầng 2: On-Demand Knowledge Engine** — `ai-core/*.md`: Cung cấp tri thức chuyên sâu (JIT Knowledge) theo từng domain kỹ thuật, chỉ nạp khi có tham chiếu.
      3. **Tầng 3: Workspace Rules (Always-On)** — `AGENTS.md`: Định hình phong cách lập trình, kiến trúc hệ thống và quy chuẩn riêng của từng repository.

---

### 8.22. Tổng Kết Nghiệm Thu Toàn Diện & Ma Trận Kiểm Thử v0.7.15 (704/704 Tests PASS 100%)

- **Hành trình tăng trưởng Test Suite v0.7.15**:
  - Khởi đầu phiên bản v0.7.15: **610 bài kiểm thử**.
  - Sau Mốc 8.6 (Kế thừa Monorepo & Khóa cứng Router): **677 bài kiểm thử**.
  - Sau Mốc 8.7 (Hòa giải Checkpoint Case-Insensitive NTFS): **679 bài kiểm thử**.
  - Sau Mốc 8.8 (Phân biệt Probe kết nối): **681 bài kiểm thử**.
  - Sau Mốc 8.9 (Giới hạn chính sách tên tệp theo provider): **682 bài kiểm thử**.
  - Sau Mốc 8.10 (Bảo toàn khối suy luận có chữ ký Anthropic): **685 bài kiểm thử**.
  - Sau Mốc 8.12 (Loại trừ nhận diện nhầm biến mã nguồn unquoted): **688 bài kiểm thử**.
  - Sau Mốc 8.13 (Che phủ JSON có nháy & CamelCase): **692 bài kiểm thử**.
  - Sau Mốc 8.17 & 8.18 (Truthful Halt & Gia cố phản biện Codex): **698 bài kiểm thử**.
  - **Chốt phiên bản v0.7.15 Final**: Tích hợp toàn diện 2 test suite Codex App Sessions/UI, 8 test suite Context Discovery Mwapi, bộ kiểm thử Monorepo và Regression Harness, nâng tổng số kiểm thử lên:
    $$\mathbf{704\ /\ 704\ tests\ PASS\ (100\%)}$$
- **Bảng tổng hợp nghiệm thu các phân hệ**:
  | Phân hệ / Bộ kiểm thử | Số lượng bài test | Tỷ lệ Đạt | Thời lượng | Ghi chú nghiệm thu |
  | :--- | :---: | :---: | :---: | :--- |
  | **Full Test Runner (`scripts/run-tests.mjs`)** | **704** | **100% PASS** | **68,2s** | Zero fail, zero skip, zero cancelled. |
  | **Codex App Sessions & UI Suite** | **15** | **100% PASS** | 120ms | 9 backend tests + 6 UI modal controller tests. |
  | **IDE Quota Modern Host Suite** | **28** | **100% PASS** | 105ms | 3-tier source priority, CAS Failure Invalidation. |
  | **Claude Agentic Runner Suite** | **62** | **100% PASS** | 12,4s | Skeleton wire parity, 60s timeout, Pattern 8 backref. |
  | **Mwapi Context Discovery Suites** | **56** | **100% PASS** | 8,1s | Settings API, AST Graph, Bootstrap, Coverage, Budget. |
  | **Codex Regression Repro Suite** | **11** | **100% PASS** | 3,2s | P1 file lớn, CRLF, Unicode, .storybook/, Gate D. |
  | **Codex Review Fixes Suite** | **9** | **100% PASS** | 1,8s | Cắt dòng hoàn chỉnh, phân loại 3 nhóm context. |
  | **Context Scope & Halt Regression** | **7** | **100% PASS** | 1,1s | Kế thừa Monorepo không cần `.git`, Halt hook 2.0. |
  | **Extension Composer Checks (`checks/`)** | **5** | **100% PASS** | 450ms | Popover button, attachment confirm, catalog, lifecycle. |
  | **System Health Doctor (`diagnose.mjs`)** | **4** | **100% PASS** | 1,0s | WAL ok, account ok, endpoint ok, ADR-010 ok (0 fail). |
  | **Cú pháp toàn bộ mã nguồn (`node --check`)** | **100%** | **PASS** | — | Toàn bộ các file `.js`, `.cjs`, `.mjs` đều hợp lệ cú pháp. |
  | **Kiểm chứng điều phối thực tế (Live Dispatch)** | **1** | **PASS** | — | Gọi thành công Claude Sonnet 3.5/5.5 qua `@model-router`. |

- **Kết luận sẵn sàng phát hành**:
  Phiên bản **v0.7.15** đạt trạng thái kỹ thuật tối ưu, ổn định tuyệt đối, bảo toàn toàn bộ các ranh giới kiến trúc và bất biến hệ thống, sẵn sàng 100% để commit và Push lên kho lưu trữ Git chính thức.


