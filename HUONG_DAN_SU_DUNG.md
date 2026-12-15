# CẨM NANG HƯỚNG DẪN SỬ DỤNG TOÀN DIỆN AGENTSFULLAI
### Universal Multi-AI Model Router & Local Bridge Ecosystem
*(Hỗ trợ hoàn hảo: Windows PC/Laptop/Desktop, Macbook macOS Apple Silicon M-series/Intel & Linux)*

---

## ⚡ PHẦN 1: DÀNH CHO NGƯỜI DÙNG MUỐN NHỜ AI CÀI ĐẶT HỘ (1-Click Prompt)

Nếu bạn không rành về kỹ thuật hoặc muốn tiết kiệm thời gian, **bạn hoàn toàn có thể nhờ chính trợ lý AI của bạn (Antigravity IDE, Cursor, Claude Code, GitHub Copilot, Roo Code, ChatGPT...) làm hộ từ A-Z!**

👉 **Bạn chỉ cần sao chép đoạn tin nhắn dưới đây và gửi cho AI của bạn:**

> *"Chào AI, tôi vừa tải/clone dự án AgentsFullAI về máy. Bạn hãy đọc kỹ 2 file `HUONG_DAN_SU_DUNG.md` và `AGENTS.md`, sau đó giúp tôi thực hiện: kiểm tra môi trường hệ thống, cài đặt dependencies, khởi động máy chủ Agents AI Local, và hướng dẫn tôi các bước kết nối Chrome Extension và cấu hình MCP cho IDE."*

---

### 🤖 Chỉ dẫn hành động tự động dành cho AI hỗ trợ:
Khi tiếp nhận yêu cầu từ người dùng, AI hỗ trợ vui lòng làm theo các bước chuẩn sau:
1. **Kiểm tra môi trường**: Chạy `node -v` (yêu cầu Node >= 22+, khuyến nghị v24+ ESM khi chạy từ mã nguồn) hoặc dùng file nhị phân `AgentsAI-Server.exe` nếu người dùng ở trên Windows.
2. **Kiểm tra hệ thống**:
   - Nếu chạy từ mã nguồn (Git): chạy `npm run doctor` ở thư mục gốc để xác nhận SQLite WAL và tính nguyên vẹn của DB.
   - Nếu chạy từ gói `AgentsAI-Release`: mở trực tiếp `Start.vbs` / `Start-Console.bat` (Windows) hoặc `./start.sh` (Mac/Linux).
3. **Khởi chạy máy chủ**: 
   - Trên Windows: Chạy `Start.vbs` (hoặc `npm start`).
   - Trên macOS / Linux: Chạy `./start.sh` (hoặc `node agents-ai-local/src/server.js`).
4. **Hướng dẫn người dùng**:
   - Truy cập Web Dashboard tại `http://127.0.0.1:8787/dashboard` để thêm tài khoản (OpenAI, Claude, Gemini) và bấm **Ghim (Sử dụng)** theo mô hình `1:1 = 3` (`1 ĐANG DÙNG` tại `global_sticky` + tối đa `2 ĐÃ GHIM` dự phòng cho 2 hãng còn lại).
   - Nạp thư mục `chrome-extension/` vào Chrome/Brave/Edge qua `chrome://extensions/` (Developer Mode -> Load Unpacked).
   - Cài đặt extension `.vsix` tương ứng trong thư mục `extensions/` hoặc `tools/` vào IDE của người dùng (trên Windows Antigravity IDE `v2.8+` → `v2.10.0+`, cài `agentsfullai-model-router-anti-ide-0.3.1.vsix` kèm khởi động Server sẽ tự động bật **Change Account Dual Auto-Heal**, hoặc chạy tay `npm run patch:ide`).
   - Thêm cấu hình MCP từ file `mcp-config-sample.json` vào file cấu hình của IDE (MCP tự động nối đúng DB của Build hoặc Dev nhờ Active Instance Auto-Switching).
   - Chạy `node scripts/install-native-emergency-halt.mjs` (khi ở `AgentsAI-Release`) hoặc `node agents-ai-local/scripts/install-native-emergency-halt.mjs` (khi ở repo nguồn) để cài **Hook Phanh Khẩn Cấp** (tự động báo rõ lý do khi dừng, chống AI bịa đặt) và **Plugin + Logo `agentsfullai-local`** vào `~/.gemini/config/`. Khi khởi động Server (`Start.vbs` / `npm start`), hệ thống cũng tự đồng bộ `.ai/`, `ai-core/` (bộ tài liệu để máy mới tự tạo quy tắc AI/Harness riêng) và Plugin/Logo về `~/.gemini/config/`.
5. **Bảo toàn bất biến**: Tuyệt đối không can thiệp auto-rotate tài khoản, bảo toàn nguyên tắc **Ghim Độc Tôn 1:1 Theo Hãng (Global Active Sticky + Per-Provider Sticky 1:1 = 3)** và 12 Bất biến hệ thống trong `AGENTS.md`.

---

## 🚀 PHẦN 2: DÀNH CHO NGƯỜI DÙNG TỰ THAO TÁC TỪNG BƯỚC

Hệ sinh thái hỗ trợ 2 hình thức sử dụng tùy theo cách bạn nhận được dự án:

### TRƯỜNG HỢP A: Bạn dùng Gói phân phối sẵn `AgentsAI-Release` (Không cần cài Node.js trên Windows)
1. **Khởi chạy Server**:
   - **Trên Windows**: Bấm đúp chuột vào file `Start.vbs`. Server sẽ chạy ngầm êm ái và tự động mở trình duyệt Web Dashboard tại `http://127.0.0.1:8787/dashboard`. (Nếu muốn xem log trực tiếp, bấm đúp `Start-Console.bat`).
   - **Trên Macbook / Linux**: Mở Terminal trong thư mục, chạy `chmod +x start.sh stop.sh && ./start.sh` (hoặc `node server.cjs`).
2. **Tắt Server khi không dùng**:
   - Bấm đúp `Stop.vbs` (trên Windows) hoặc gõ `./stop.sh` (trên Mac/Linux).

---

### TRƯỜNG HỢP B: Bạn Clone mã nguồn trực tiếp từ GitHub / Git
1. **Cài đặt thư viện phụ thuộc (Dependencies)**:
   Mở terminal tại thư mục gốc của dự án và chạy:
   ```bash
   npm run install:all
   ```
2. **Khởi chạy máy chủ**:
   - **Cách 1 (Nhanh nhất)**: Bấm đúp vào `Start.vbs` (Windows) hoặc chạy `./start.sh` (Mac/Linux).
   - **Cách 2 (Dòng lệnh)**: Chạy lệnh `npm start` tại thư mục gốc.
3. **Đóng gói bản phát hành độc lập (Build Release)**:
   Nếu bạn muốn chẩn đoán hệ thống, đóng gói `AgentsAI-Server.exe` (Node SEA), tạo file `.vsix` mới nhất và xuất trọn vẹn ra `Desktop/AgentsAI-Release` (giữ nguyên `.git`, `data/` và `.env`):
   ```bash
   npm run build:check
   ```
   *(Hoặc chạy nhanh `npm run build` để bỏ qua bước chẩn đoán trước build; script tự động đồng bộ luôn Extension cục bộ nếu đã cài trên máy).*

---

## 🌐 PHẦN 3: CÀI ĐẶT TIỆN ÍCH TRÌNH DUYỆT (CHROME EXTENSION)

Tiện ích mở rộng đóng vai trò là Cầu nối In-Tab Bridge, tự động đọc hạn mức Quota thời gian thực và thực thi câu lệnh trên trình duyệt:

1. Mở trình duyệt web của bạn (Google Chrome, Brave, Microsoft Edge, Opera hoặc Cốc Cốc).
2. Nhập vào thanh địa chỉ: `chrome://extensions/`
3. Bật công tắc **"Developer mode"** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. Bấm nút **"Load unpacked"** (Tải tiện ích đã giải nén).
5. Trỏ và chọn thư mục `chrome-extension` (trong thư mục dự án hoặc gói phát hành).
6. Đăng nhập vào các trang web AI bạn muốn sử dụng:
   - ChatGPT: `https://chatgpt.com`
   - Claude: `https://claude.ai`
   - Google Gemini: `https://gemini.google.com`
7. Bấm vào biểu tượng Tiện ích Agents AI trên thanh công cụ và bấm nút **"Đồng bộ Quota"** để thông số hiển thị ngay trên Web Dashboard!

---

## 🧩 PHẦN 4: CÀI ĐẶT TIỆN ÍCH CHO IDE (ANTIGRAVITY IDE & VSCODE / CURSOR)

### 1. Antigravity IDE (Anti IDE Extension):
- **Cài đặt VSIX**:
  1. Trong Antigravity IDE, mở mục **Extensions** (`Ctrl + Shift + X` trên Windows hoặc `Cmd + Shift + X` trên Mac).
  2. Bấm vào menu ba chấm `...` ở góc trên, chọn **"Install from VSIX..."**.
  3. Chọn file `extensions/agentsfullai-model-router-anti-ide-0.3.1.vsix` (hoặc trong `tools/antigravity-model-router-chat-button/`).
- **Kích hoạt cờ CDP & nút Change Account IDE**:
  - Mở file `~/.antigravity-ide/argv.json` và thêm:
    ```json
    {
      "remote-debugging-port": "9337"
    }
    ```
  - Khởi động lại hoàn toàn Antigravity IDE. Thanh Composer sẽ có mục **`Orchestrator <Model> <Effort> [Mod]`** ngay trong menu **`Select Model`** (submenu 2 cấp `[Gemini | GPT | Claude] → Model → Effort`), cùng **Nút Tài Liệu AI** và **Nút Ngữ Cảnh (`Low`, `Medium`, `High`, `Max`)**.
  - Nút **Change Account** trong trang *Settings -> Account* và Status Bar của Antigravity IDE `v2.8+` → `v2.10.0+` (đổi tài khoản Native tức thì từ Token Vault trên Web Local mà không ghi đè ghim `global_sticky`) nay được tự động kiểm tra và khôi phục bởi **Dual Auto-Heal** mỗi khi bật Server hoặc mở Antigravity IDE đã cài extension `0.3.1` (nếu vừa update IDE, bấm **"Reload Window"** theo thông báo là hiện lại). Khi cần chạy tay cưỡng bức:
    ```bash
    node scripts/patch-agy-change-account.mjs
    ```
    *(Hoặc `npm run patch:ide` khi ở thư mục gốc mã nguồn).*
  - Để cài **Hook Phanh Khẩn Cấp** (báo đúng lý do ngay khi Router dừng) kèm **Plugin có Logo `agentsfullai-local`** cho Antigravity IDE trên máy mới:
    ```bash
    node scripts/install-native-emergency-halt.mjs
    ```
    *(Hoặc `node agents-ai-local/scripts/install-native-emergency-halt.mjs` khi ở repo mã nguồn).*

### 2. VSCode / Cursor IDE Extension:
- Mở VSCode / Cursor -> Extensions (`Ctrl + Shift + X` / `Cmd + Shift + X`).
- Bấm menu ba chấm `...` chọn **"Install from VSIX..."**.
- Chọn file `extensions/agentsfullai-model-router-vscode-0.1.0.vsix`.

### 3. OpenAI Codex CLI / Desktop:
- Mở terminal trong thư mục `tools/codex-model-router/`.
- Chạy lệnh: `node install.mjs`.
- Installer sẽ tự động đăng ký MCP Stdio và skill `model-router` vào `~/.codex/config.toml`.
- Trong Codex CLI, bạn chỉ cần gõ: `$model-router <yêu cầu code>`.

---

## 🔌 PHẦN 5: CẤU HÌNH MCP SERVER CHO MỌI IDE & CODING AGENT

Để Antigravity IDE, Claude Desktop, Cursor hoặc các Agent khác tương tác với các công cụ điều phối (`delegate_ai`, `preflight_check`...), hãy thêm cấu hình sau:

### Cho Antigravity IDE (`~/.gemini/config/mcp_config.json`):
```json
{
  "mcpServers": {
    "agents-ai-local": {
      "command": "C:/Đường_dẫn_tới/AgentsAI-Release/AgentsAI-Server.exe",
      "args": ["--mcp"],
      "env": {
        "NODE_ENV": "production"
      }
    }
  }
}
```
*(Nếu dùng trên Macbook hoặc chạy từ source, thay `command` bằng `"node"` và `args` bằng `["/duong-dan/server.cjs", "--mcp"]` hoặc `["/duong-dan/agents-ai-local/src/server.js", "--mcp"]`).*

### Cho Claude Desktop (`claude_desktop_config.json`):
```json
{
  "mcpServers": {
    "agents-ai-local": {
      "command": "C:/Đường_dẫn_tới/AgentsAI-Release/AgentsAI-Server.exe",
      "args": ["--mcp"]
    }
  }
}
```

---

## 💡 PHẦN 6: CÁCH DÙNG MODEL ROUTER TRONG DỰ ÁN CODE BẤT KỲ

1. Bản lõi chuẩn `~/.gemini/config/.ai/model-router.md` được đồng bộ tự động khi khởi chạy Server/MCP, và kỹ năng `@model-router` hoạt động xuyên mọi workspace (có thể sao chép thêm `.agents/skills/model-router/SKILL.md` vào dự án mới nếu cần; **không** sao chép `AGENTS.md` của AgentsFullAI sang dự án khác vì đó là luật riêng của repo AgentsFullAI).
2. Trong khung chat IDE (Antigravity IDE, Cursor, Claude Code...):
   - **Chọn trên Antigravity IDE**: Mở **`Select Model`** trên thanh Composer và chọn **`Orchestrator <Model> <Effort> [Mod]`** (hover `>` để chuyển nhanh `[Gemini | GPT | Claude] → Model → Effort`).
   - **Hoặc gõ lệnh**: `@model-router <nội dung yêu cầu lập trình>` (hoặc đính kèm `@[.ai/model-router.md]`).
3. Hệ thống sẽ:
   - Tự động kiểm tra tiền trạm (<5ms) qua `preflight_check`.
   - Điều phối tác vụ đến **đúng Provider (Gemini / Claude / OpenAI)**, đúng model và Reasoning Effort đang được Ghim trên Web Dashboard!
   - Tự động giải phóng Workspace Lease khi hoàn thành, bảo đảm 0% xung đột dữ liệu.

---

## 📊 PHẦN 7: QUẢN LÝ QUOTA & THAO TÁC TRÊN WEB DASHBOARD (v0.7.25)

- Địa chỉ truy cập: `http://127.0.0.1:8787/dashboard`
- **Ghim Độc Tôn 1:1 Theo Hãng (`1 ĐANG DÙNG` + `2 ĐÃ GHIM`)**: Bấm vào thẻ tài khoản bất kỳ để đưa vào trạng thái `"ĐANG DÙNG"` (`global_sticky`) đồng thời giữ tối đa `1:1` tài khoản ghim dự phòng (`sticky_<provider>`) cho mỗi hãng AI khác — đồng bộ hai chiều với `Select Model → Orchestrator [Mod]` trên Antigravity IDE và loại trừ hoàn toàn rủi ro auto-rotation ngầm.
- **Thao Tác Thẻ Tài Khoản & API Gateway Info Modal**:
  - `Làm mới`: Làm mới trạng thái kết nối và đồng bộ Quota thời gian thực.
  - `Chat mới`: Đặt lại phiên làm việc sạch sẽ, bắt đầu ngữ cảnh mới mà không bị dính lịch sử cũ.
  - `Show List Req` (API Gateway Modal): Xem thống kê chi phí, token nạp/còn lại và nhật ký request trực tiếp cho YeToken, LinksAPI, Mwapi, Xpiki, Boxying, UU API; hỗ trợ hiển thị chuẩn xác **Prompt Cache 5m** (`📝 X`) và **1h** (`📝 Y 1h`).
  - `Sửa` / `Xóa`: Chỉnh sửa tên, model, token limit, API Key hoặc gỡ tài khoản khỏi hệ thống.
- **Thống Kê Tokens Xử Lý & Cache**: Hiển thị tổng lượng token xử lý (`in + out + cache đọc + cache ghi`, tách riêng `cached_tokens` của OpenAI không cộng trùng) cùng dòng `Cache: X đọc / Y ghi`.
- **Đổi Tài Khoản IDE Native & Token Vault**: Theo dõi Quota Google (ưu tiên **Anti IDE $\rightarrow$ GG Anti VS Code $\rightarrow$ Anti thường**, tự đọc song song mọi cửa sổ Anti IDE cùng email để lấy mốc mới nhất, tự ẩn GPT/Claude khi tài khoản không có dữ liệu) và chuyển đổi tài khoản Native kèm cửa sổ bảo vệ 15s chống lây nhiễm Quota.
- **Thanh trượt Mức Suy Luận (Reasoning Effort 1..6)**: Chọn độ sâu phân tích thuật toán từ 1 đến 6 mốc ticks phẳng tối giản.

---

## 🛠️ PHẦN 8: XỬ LÝ SỰ CỐ NHANH (TROUBLESHOOTING)

- **Lỗi cổng 8787 bị chiếm (EADDRINUSE)**: Bấm đúp `Stop.vbs` (trên Windows) hoặc chạy `./stop.sh` (trên Mac/Linux) để giải phóng cổng.
- **Không thấy Nút Ngữ Cảnh trên Composer Anti IDE**: Đảm bảo bạn đã thêm `"remote-debugging-port": "9337"` vào file `~/.antigravity-ide/argv.json` và khởi động lại toàn bộ cửa sổ Anti IDE.
- **Quota chưa nhảy số trên Dashboard**: Mở tab ChatGPT/Claude/Gemini trên trình duyệt, bấm icon Extension và nhấn nút **"Đồng bộ Quota"**.
- **Mất nút Change Account sau khi Antigravity IDE tự cập nhật (`v2.9.0+` / `v2.10.0+`)**: Extension `0.3.1` và Server đều có sẵn **Auto-Heal** — chỉ cần mở lại/khởi động Server hoặc bấm **"Reload Window"** khi thông báo khôi phục hiện lên; nếu cần ép vá tay, chạy `npm run patch:ide` (hoặc `node scripts/patch-agy-change-account.mjs`) rồi **`Developer: Reload Window`**.
- **Chạy kiểm tra sức khỏe hệ thống**: Mở terminal chạy `npm run doctor` để kiểm tra toàn diện database WAL, account ghim, MCP probe và hash bản lõi trong 1 giây.

