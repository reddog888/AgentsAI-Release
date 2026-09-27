# HƯỚNG DẪN SỬ DỤNG GÓI PHÂN PHỐI AGENTS AI LOCAL
Phiên bản độc lập (Production Standalone Build) - Bảo vệ mã nguồn 100%

## 1. Cấu Trúc Gói Phát Hành
- `AgentsAI-Server.exe`: File máy chủ nhị phân chạy độc lập (đã nén toàn bộ code, không cần cài đặt dependencies).
- `Start.vbs`: Click đúp để khởi chạy server êm ái dưới nền và tự động mở Web Dashboard.
- `Stop.vbs`: Click đúp để tắt server hoàn toàn.
- `public/`: Giao diện Web Dashboard Quota & Quản trị tài khoản.
- `chrome-extension/`: Tiện ích mở rộng Chrome để đồng bộ Cookie phiên Web Claude, GPT, Gemini.
- `.agents/`: Thư mục kỹ năng mẫu để copy vào các dự án code của bạn.

## 2. Cách Khởi Chạy
1. Bấm đúp vào `Start.vbs` (hoặc chạy `AgentsAI-Server.exe`).
2. Trình duyệt sẽ mở Dashboard tại: http://127.0.0.1:8787/dashboard

## 3. Cài Đặt Chrome Extension
1. Mở Chrome, truy cập `chrome://extensions/`.
2. Bật công tắc "Developer mode" (Chế độ dành cho nhà phát triển).
3. Bấm "Load unpacked" và chọn thư mục `chrome-extension` trong gói này.

## 4. Tích Hợp Vào Antigravity IDE (hoặc Claude Desktop / Cursor)
Thêm cấu hình MCP vào file `~/.gemini/config/mcp_config.json`:
```json
{
  "mcpServers": {
    "agents-ai-local": {
      "command": "đường_dẫn_tới_thư_mục/AgentsAI-Server.exe",
      "args": ["--mcp"],
      "env": {
        "NODE_ENV": "production"
      }
    }
  }
}
```

## 5. Sử Dụng Trong Dự Án Code
- Copy thư mục `.agents` vào thư mục gốc dự án của bạn.
- Trong khung chat IDE, bạn chỉ cần gõ:
  - `@web-claude <yêu cầu>`
  - `@web-gpt <yêu cầu>`
  - `@web-gemini <yêu cầu>`
  - `@ide-gemini <yêu cầu>`
