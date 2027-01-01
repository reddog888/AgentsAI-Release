# AgentsFullAI — Universal Multi-AI Model Router & Local Bridge Ecosystem

[![Node Version](https://img.shields.io/badge/node-%3E%3D24.0.0-brightgreen.svg)](https://nodejs.org/)
[![Database](https://img.shields.io/badge/database-SQLite%20WAL-blue.svg)](https://nodejs.org/api/sqlite.html)
[![Fastify](https://img.shields.io/badge/framework-Fastify%205-black.svg)](https://fastify.dev/)
[![MCP](https://img.shields.io/badge/protocol-Model%20Context%20Protocol%20(MCP)-orange.svg)](https://modelcontextprotocol.io/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Nền tảng điều phối đa trí tuệ nhân tạo (OpenAI GPT, Anthropic Claude, Google Gemini) độc lập, quản lý hạn mức Quota thời gian thực và đồng bộ hai chiều giữa Local Gateway và Chrome Extension.

Hỗ trợ hoạt động mượt mà 100% trên **Windows PC/Laptop/Desktop**, **Macbook (macOS Apple Silicon & Intel)** và **Linux**.

---

## ⚡ Bắt Đầu Nhanh (Dành Cho Người Mới & Hỗ Trợ Qua AI)

Nếu bạn không quen thao tác kỹ thuật, bạn chỉ cần mở bất kỳ Trợ lý AI nào (**Antigravity IDE, Cursor, Claude Code, GitHub Copilot, ChatGPT...**) trong dự án này và gửi tin nhắn sau:

> *"Chào AI, tôi vừa tải/clone dự án AgentsFullAI. Bạn hãy đọc file `HUONG_DAN_SU_DUNG.md` và `AGENTS.md`, sau đó giúp tôi kiểm tra môi trường, cài đặt dependencies, khởi động máy chủ và hướng dẫn tôi các bước còn lại (cài extension, thêm tài khoản) để sử dụng hoàn chỉnh."*

📖 **Xem tài liệu hướng dẫn đầy đủ từng bước tại:** [**`HUONG_DAN_SU_DUNG.md`**](file:///HUONG_DAN_SU_DUNG.md)

---

## 🚀 Khởi Chạy Nhanh Bằng Dòng Lệnh

```bash
# 1. Cài đặt toàn bộ thư viện phụ thuộc
npm run install:all

# 2. Khởi chạy máy chủ Web Gateway & MCP Server
npm start

# 3. Kiểm tra & Đóng gói bản phát hành độc lập xuất ra Desktop (AgentsAI-Release)
npm run build:check

# 4. Kiểm tra sức khỏe toàn diện hệ thống (Diagnostic Doctor <1s)
npm run doctor

# 5. Vá thủ công nút Change Account cho Antigravity IDE v2.8+ → v2.10.0+ (thường tự vá qua Dual Auto-Heal)
npm run patch:ide

# 6. Cài Hook Phanh Khẩn Cấp & Plugin có Logo AgentsFullAI Local cho Anti IDE
node agents-ai-local/scripts/install-native-emergency-halt.mjs

# 7. Chạy toàn bộ Test Suite (tất cả script tích hợp + node --test trên DB test cô lập)
npm test
```

---

## 🏗️ Kiến Trúc Hệ Sinh Thái

- **Local Gateway (`agents-ai-local/`)**: Máy chủ Fastify (Port 8787) tích hợp SQLite WAL nội bộ (`node:sqlite`), quản lý tài khoản, đo hạn mức Quota và cung cấp MCP Stdio Server cho mọi AI Agent.
- **In-Tab Chrome Bridge (`chrome-extension/`)**: Tiện ích mở rộng Manifest V3 tự động đồng bộ Quota và thực thi tác vụ In-Tab vào ChatGPT, Claude, Gemini.
- **Web Cockpit Dashboard (`public/dashboard/`)**: Giao diện phẳng tối giản (Flat Minimalist Tri-Layer, `v0.7.26 • Enterprise Core`), 0ms giật lag, thống kê **Tokens Xử Lý + Cache (`đọc / ghi`)**, quản lý tài khoản ghim `1:1` theo hãng (`1 ĐANG DÙNG` + `2 ĐÃ GHIM`), API Gateway Info Modal ("Show List Req"), Prompt Cache 5m/1h và thanh trượt Reasoning Effort 1..6 ticks.
- **Antigravity IDE Extension (`tools/antigravity-model-router-chat-button/`) & Plugin (`plugins/agentsfullai-local/`)**: Tiện ích tích hợp mục **`Orchestrator [Mod]`** trực tiếp trong **`Select Model`** (submenu 2 cấp `[Gemini | GPT | Claude] → Model → Effort`), Nút Tài Liệu AI, Nút chọn Mức Ngữ Cảnh 4 cấp (`Low`, `Medium`, `High`, `Max`), **Change Account Dual Auto-Heal** (tự vá lại xuyên bản cập nhật IDE ở cả Extension lẫn Server khởi động), Hook Phanh Khẩn Cấp báo lý do tức thì và Plugin có Logo chính thức trong Customizations.
- **VSCode / Cursor Extension (`tools/vscode-model-router/`)**: Tiện ích tích hợp Model Router cho VSCode và Cursor.
- **OpenAI Codex CLI Integration (`tools/codex-model-router/`)**: Bộ tích hợp tự động cho Codex Desktop / CLI.
- **Bộ Luật JIT Knowledge (`ai-core/` & `.ai/`)**: Kiến trúc tri thức nạp theo yêu cầu (On-Demand), không làm tràn context của AI.

---

## 📋 Bất Biến Kỹ Thuật Hệ Thống

1. **Global Active Sticky + Per-Provider Sticky (`1:1 = 3`)**: Toàn hệ thống duy trì DUY NHẤT 1 tài khoản đang hoạt động (`ĐANG DÙNG`, khóa `global_sticky`) kèm tối đa `1:1` tài khoản ghim dự phòng (`ĐÃ GHIM`) cho mỗi hãng AI khác; chỉ chuyển đổi qua thao tác người dùng trên Web Local hoặc `Select Model → Orchestrator [Mod]`. Tuyệt đối không auto-rotation hay fallback ngầm.
2. **Zero Native Build Dependencies**: Sử dụng `node:sqlite` thuần tích hợp sẵn trong Node.js (v24+), không cần biên dịch C++ native addons (`node-gyp`).
3. **Automated Build & Active Instance Switching**: Đóng gói 1 chạm Node SEA + VSIX bảo toàn `.git`/`data/`/`.env`, tự động chuyển đổi DB Build <-> Dev cho MCP mà không cần cấu hình tay.
4. **Evidence-First & Speculation Lockout**: Tuân thủ nghiêm ngặt 12 Bất biến hệ thống quy định tại [**`AGENTS.md`**](file:///AGENTS.md).

---

## 📄 Bản Quyền & Giấy Phép

Phát triển bởi đội ngũ Antigravity Bridge. Giấy phép mã nguồn mở MIT.

