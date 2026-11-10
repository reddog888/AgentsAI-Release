# AgentsFullAI — Project Context Pack

Tập tin tóm lược hiện trạng toàn diện của dự án, thiết kế chuyên biệt để đính kèm vào mục **Project Files** của ChatGPT Project `AgentsFullAI`.

---

## 📌 Tổng Quan Dự Án
- **Tên dự án**: `AgentsFullAI`
- **Mục tiêu**: Nền tảng AI Orchestrator cục bộ hỗ trợ pair-programming giữa IDE và các mô hình AI Web (GPT, Gemini, Claude).
- **Môi trường vận hành**: Windows, Node.js Fastify (Port 8787), Chrome Extension (Manifest V3), Antigravity IDE (MCP Protocol).

---

## 🧩 Cấu Trúc Thư Mục & Module Phân Tầng

```
AgentsFullAI/
├── .ai/                                  # Bộ hồ sơ kiến trúc và tri thức dự án
│   ├── chatgpt-instructions.md          # Custom Instructions cho Project
│   ├── architecture.ai.md               # Đặc tả kiến trúc kỹ thuật
│   ├── decisions.ai.md                  # Quyết định kiến trúc bất biến (ADR)
│   └── context-pack.md                  # Bản tóm tắt hiện trạng này
├── ~/.gemini/config/skills/              # Global Skills của Antigravity IDE
│   ├── model-router/                    # Hybrid Universal Router (`@model-router`) dùng đúng cấu hình Web Local
│   └── account-manager/                 # Quản lý quota; không tự đổi/hủy tài khoản ghim
├── agents-ai-local/                      # Local Node Server & Dashboard
│   ├── src/                             # Backend Fastify, Pool Manager, MCP Server
│   │   ├── mcp/server.js                # Máy chủ MCP kết nối IDE
│   │   ├── pool/account-manager.js      # Global Single Sticky, cooldown và khóa đổi account khi đang chạy
│   │   ├── guard/preflight.js           # Kiểm tra tiền trạm (<5ms)
│   │   ├── providers/gemini/            # Client Gemini Web & cursor-sanitizer (16-hex & CAS)
│   │   ├── routes/                      # Fastify route controllers (accounts, bridge, health...)
│   │   └── types/index.js               # MODEL_CATALOG chuẩn hóa định danh AI
│   └── public/dashboard/                # Tri-Layer Modular Dashboard
│       ├── styles/                      # Flat CSS modules
│       ├── containers/                  # Render UI cards, quota bars
│       └── controllers/                 # Event delegation, actions
├── chrome-extension/                     # Chrome Extension Bridge (MV3)
│   ├── bg/quota/gpt-quota.js            # Live Quota Engine GPT (Promise Mutex)
│   ├── bg/quota/gemini-quota.js         # Live Quota Engine Gemini (Session Index)
│   └── bg/quota/claude-quota.js         # Live Quota Engine Claude
├── data/bridge.db                        # SQLite cơ sở dữ liệu lưu sessions, accounts
└── AGENTS.md                             # Luật điều phối hạn mức và bảo vệ workspace
```

---

## ⚡ Các Điểm Lưu Ý Cho AI Khi Tiếp Nhận Task
1. **Không can thiệp vào server khi không được phép**: Server 8787 do người dùng tự chạy và quản lý.
2. **Tuân thủ quy trình 2 pha**: Mọi lượt gọi model qua MCP đều phải vượt qua `preflight_check` trước khi đóng gói context.
3. **Giữ nguyên vẹn tính cô lập**: Mọi sửa đổi cho OpenAI/GPT tuyệt đối không được làm ảnh hưởng đến pipeline của Gemini hay Claude.
4. **Bảo tồn tính toàn vẹn phiên**: Tuân thủ chuẩn 16-hex, CAS cursor quarantine, khóa chống rẽ nhánh `GEMINI_THREAD_DIVERGED` và kiểm tra cú pháp `node --check` trước mọi commit. Test suite duy trì 109/109 PASS.

