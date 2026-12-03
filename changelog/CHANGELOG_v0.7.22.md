# 🚀 Nhật Ký Nâng Cấp v0.7.22 (01/12/2026 – 02/12/2026 – Đã Chốt)

> **Trạng thái**: ✅ Đã Chốt (Finalized — Khởi tạo từ nền tảng `v0.7.21`)  
> **Thời gian thực hiện**: 01/12/2026 – 02/12/2026  
> **Phiên bản tiếp theo**: [v0.7.23](./CHANGELOG_v0.7.23.md)  
> **Phiên bản trước (Đã chốt)**: [v0.7.21](./CHANGELOG_v0.7.21.md)

---

## 1. Trọng Tâm Nâng Cấp Phiên Bản v0.7.22

1. **Siết Chặt & Chống Sai Lệch Thông Điệp Phanh Khẩn Cấp (`emergency-halt.js` / `native-halt.js` / `model-router.md`)**:
   - Phân tách thông điệp chính xác trong `agents-ai-local/src/mcp/emergency-halt.js` cho mã `PROBE_TRANSPORT_UNSUPPORTED`, lỗi gateway `model_not_found` (`503 No available channel`) và HTTP `401`/`403` từ `ROUTER_ERROR` / `bad_response_status_code` (tách riêng `Insufficient account balance` có thể do ví chính hoặc kênh relay upstream dù token ở Local vẫn còn hạn mức).
   - Bổ sung nhận diện lỗi mất tool MCP từ tầng validation IDE (`unknown tool: "call_mcp_tool"`) trong `agents-ai-local/src/guard/native-halt.js` sang mã `MCP_TOOL_UNAVAILABLE` kèm hướng dẫn trực tiếp bấm **Restart MCP `agents-ai-local`**, tránh rơi sang nhãn gây hiểu nhầm `ROUTER_NOT_DISPATCHED`.
   - Bảo toàn `explanation` và `userAction` trong `nativeHaltReport()`, cập nhật `native-halt.js` cho phép Anti IDE xuất đúng 1 phản hồi báo `Mã lỗi + Lý do + Chi tiết + Bước tiếp theo` ngay trong khung chat khi Phanh Dừng (vẫn khóa cứng `PreToolUse: deny` cấm gọi mọi tool khác và giữ `terminationBehavior: 'terminate'` làm chặn chốt nếu lặp invocation thứ hai).
   - Siết `hasRouterDirective()` trong `native-halt.js` bỏ qua các cụm thảo luận giả định (`khi dùng`, `lúc dùng`, `nếu dùng` + `model-router`) để tránh khóa nhầm công cụ khi người dùng chỉ đang hỏi về Router.
   - Siết quy chuẩn trình bày khi Phanh và điều tra sau Phanh trong `.ai/model-router.md` (§5) và đồng bộ về Bản Lõi hệ thống.
2. **Hoàn Thiện Logo & Đóng Gói Tự Chứa Plugin + Hook Phanh Dừng Cho Bản Build (`build.mjs` / `server.js`)**:
   - Đưa gói plugin chuẩn [plugins/agentsfullai-local](file:///d:/Quan_ly_server_android/AgentsFullAI/plugins/agentsfullai-local/plugin.json) (kèm `assets/logo.png`, `displayName`, `description`, `skills/model-router/SKILL.md`, `rules/router-safety.md`) vào repo làm Single Source of Truth.
   - Bổ sung `syncBundledPlugin()`, kích hoạt `syncAiCore()` + `syncBundledPlugin()` tự động trong `src/server.js` khi khởi động server (và hỗ trợ `--hook <Event>` qua `runNativeHaltCli` dùng chung trong `native-halt.js`), để mọi bản Release tự đồng bộ tài liệu `.ai`/`ai-core` và Plugin/Logo khi máy mới chạy lên.
   - Cập nhật `scripts/build.mjs` và `scripts/install-native-emergency-halt.mjs` đóng gói thêm `scripts/native-emergency-halt.cjs` (esbuild tự chứa), `scripts/install-native-emergency-halt.mjs` và `plugins/agentsfullai-local/` vào `AgentsAI-Release`, giúp máy khác chỉ clone bản Build vẫn có đầy đủ cơ chế tự tạo AI/Harness và Hook báo lý do Phanh Dừng mà không chứa API key, DB cá nhân hay Voxen.
3. **Đọc Quota Đa Cửa Sổ Anti IDE Cùng Tài Khoản ([gemini-modern-ide.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/quota/gemini-modern-ide.js))**:
   - Khi mở nhiều cửa sổ/tab Anti IDE cùng đăng nhập một email, `GeminiModernIde.readOnce()` đọc song song tất cả kết nối cùng email và chọn bản đo mới nhất qua `selectFreshestQuotaObservation()` (ưu tiên chu kỳ chưa hết hạn, `reset_time` mới hơn và mức tiêu thụ mới nhất trong cùng chu kỳ), loại bỏ tình trạng kẹt số cũ (`1%`) từ cache Language Server của tab không mở bảng Quota, vẫn giữ nguyên fail-closed `IDE_QUOTA_IDENTITY_AMBIGUOUS` khi khác email và `IDE_QUOTA_IDENTITY_CHANGED` nếu phát hiện đổi tài khoản.
