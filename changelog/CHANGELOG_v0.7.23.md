# 🚀 Nhật Ký Nâng Cấp v0.7.23 (02/12/2026 – 03/12/2026 – Đã Chốt)

> **Trạng thái**: ✅ Đã Chốt (Finalized — Khởi tạo từ nền tảng `v0.7.22`)  
> **Thời gian thực hiện**: 02/12/2026 – 03/12/2026  
> **Phiên bản tiếp theo**: [v0.7.24](./CHANGELOG_v0.7.24.md)  
> **Phiên bản trước (Đã chốt)**: [v0.7.22](./CHANGELOG_v0.7.22.md)

---

## 1. Trọng Tâm Phiên Bản v0.7.23

### Vá Lỗi Change Account / Token Vault trên Antigravity IDE `v1.13.0` (`agy.exe --hub`) & Rà Soát Lỗi Tiềm Ẩn
- **Khôi phục đồng bộ `refresh_token` qua Windows Credential Manager (`gemini:antigravity`)**:
  - Thêm [windows-credential-auth.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/brain/windows-credential-auth.js) với bộ parse chặt chẽ `parseWindowsCredentialPayload` và `readWindowsNativeCredential` (tái sử dụng `AgyCredHelper_v2.dll` Win32 `CredRead`, tự bỏ qua trong môi trường test và non-Windows).
  - Bổ sung `BrainSyncManager.readWindowsNativeAuth()` và `BrainSyncManager.syncWindowsNativeAuth()` trong [sync-manager.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/brain/sync-manager.js) làm fallback cho `syncLiveNativeAuth()` khi `agy.exe --hub` không có `--extension_server_port` (`NATIVE_AUTH_UNAVAILABLE`) và `state.vscdb` không còn `oauthTokenInfoSentinelKey`. Giữ nghiêm ngặt đối chiếu `GetUserStatus`, xác thực danh tính Google `verifyNativeAuthIdentity` (có fallback refresh `access_token`), chống ghi chéo email khác và tôn trọng khóa chuyển tài khoản 15s `_promotedNative`.
- **Phá vòng lặp kẹt `0` tài khoản & vá các điểm gọi trực tiếp khác**:
  - Cập nhật [dashboard.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/routes/dashboard.js): tự động đồng bộ token hiện hành trong `resolveIdeQuotaWithVault()`, `GET /api/dashboard/ide-quota` và `GET /api/ide/vault-accounts` (kể cả `?stored_only=1` khi `live_email` chưa có `refresh_token`); thêm endpoint `POST /api/ide/vault-accounts/sync-current` (tách helper dùng chung `saveKeyringPayloadToVault`).
  - Cập nhật [gemini-adapter.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/harness/gemini-adapter.js) (`preflight` và `getUsageState`) tự thử đồng bộ từ Windows Credential Manager khi tài khoản Gemini đang ghim chưa có `refresh_token` trong Vault.
- **Khả năng tương thích đa phiên bản IDE & đa máy (Build / Clone Portability)**:
  - Cập nhật [patch-agy-change-account.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/scripts/patch-agy-change-account.mjs): thay đường dẫn dev hardcode `_defVaultDb` bằng phân giải động theo vị trí script (tự phân biệt Dev vs Release kể cả khi `data/bridge.db` chưa khởi tạo), bổ sung fallback `ProgramFiles`, loại bỏ toàn bộ tên biến minified hardcode (`a`/`b`/`c`/`d`/`f`, `c.push` ở Target 1) để tự thích nghi khi Anti IDE nâng cấp bản mới, tự đồng bộ credential hiện hành khi mở QuickPick và thêm tùy chọn **`$(cloud-upload) Save current IDE account to Vault`** (`action: "sync_current"`).
  - Cập nhật [build.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/scripts/build.mjs) & [active-instance.js](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/config/active-instance.js): thay đường dẫn OneDrive Desktop cá nhân cố định bằng dò động `os.homedir()`/`USERPROFILE`, bổ sung `patch:ide` & `install:halt` vào `package.json` bản Release.
  - Cập nhật [diagnose.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/scripts/diagnose.mjs): thêm bước chẩn đoán `Anti IDE Change Account` để phát hiện ngay khi Anti IDE tự cập nhật làm mất marker vá.
- **Kiểm thử hồi quy**: Bổ sung test trong [native-auth-state.test.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/test/native-auth-state.test.mjs) và [change-account-consensus.test.mjs](file:///d:/Quan_ly_server_android/AgentsFullAI/agents-ai-local/src/test/change-account-consensus.test.mjs) (bao gồm kịch bản giả lập Anti IDE tương lai đổi toàn bộ biến minified `Zq`/`Vq`).
