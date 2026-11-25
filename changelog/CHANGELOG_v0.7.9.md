# RedDog • Agents AI Local — Changelog

---

## 🚀 Phiên Bản v0.7.9 • Gemini 16-Hex Cursor Sanitizer, CAS Quarantine Auto-Recovery, Stream Buffer Decode, Thread Divergence Guard & Cross-Account Isolation
**Thời điểm phát hành:** 15/10/2026  
**Trạng thái:** Hoàn Tất & Kiểm Thử Toàn Tuyến 100% (109/109 Tests PASS • Thẩm định độc lập 2 vòng qua SLS Review với Claude Opus 5.5 Step 6 & Live Probes thực tế) — Atomic Cursor Pairing, Full UTF-8 Preservation, In-Depth URL Sanitization & Scoped Session Isolation

---

### 🛡️ 1. Chuẩn Hóa Định Danh, Cặp Con Trỏ Nguyên Tử & Chống URL Injection (`src/providers/gemini/cursor-sanitizer.js`)
- **Khóa Cứng Định Dạng 16-Hexadecimal**:
  - Toàn bộ định danh con trỏ Google Gemini (`response_id: r_[0-9a-f]{16}`, `choice_id: rc_[0-9a-f]{16}`) và định danh phiên hội thoại (`conversation_id: c_[0-9a-f]{16}`) được ép chặt theo chuẩn 16-hex Google.
  - Tự động cắt bỏ hoàn toàn các hậu tố sinh ra từ Angular Component DOM (như `-12`, `-35`).
- **Cơ Chế Cặp Con Trỏ Nguyên Tử (Atomic Pair — `sanitizeGeminiCursorPair`)**:
  - Không bao giờ gửi nửa cặp con trỏ lên Google backend.
  - Nếu một trong hai ID (`response_id` hoặc `choice_id`) bị thiếu hoặc không hợp lệ, hàm lập tức trả về rỗng cả hai vế để tránh bị Google backend trả về lỗi từ chối phiên (`BardErrorInfo`).
- **Xác Thực Tiền Tố Người Dùng (`normalizeGeminiUserPrefix`)**:
  - Xác thực nghiêm ngặt tiền tố `userPrefix` theo regex `/^\/u\/\d{1,4}$/` hoặc chuỗi rỗng `""`.
  - Chặn đứng hoàn toàn nguy cơ URL injection (`@attacker.example`) làm chuyển hướng host và rò rỉ cookie `__Secure-1PSID` ra ngoài.

---

### 🔄 2. Phục Hồi Phiên Bằng CAS & Bảo Tồn Conversation ID (`src/providers/gemini/web-client.js`)
- **Compare-And-Swap (CAS) Quarantine (`GeminiWebClient.quarantineCursor`)**:
  - Khi Google trả về lỗi `BardErrorInfo` (kể cả ở mã phản hồi HTTP non-2xx như 400/500), hệ thống thực hiện thao tác so sánh và cập nhật nguyên tử (CAS):
    + Chỉ xóa `response_id` và `choice_id` bị từ chối.
    + **Bảo tồn nguyên vẹn `conversation_id`** của phiên trò chuyện.
    + Lượt gửi kế tiếp sẽ tự động phục hồi với `[c_X, '', '']` để tiếp tục hội thoại mà không làm mất thread cũ của người dùng.
- **Dọn Sạch Stale Cursor Khi Không Có Con Trỏ Mới**:
  - Khi câu trả lời thành công nhưng không trích xuất được cặp cursor mới, hệ thống tự động làm sạch `ctx.responseId = ''` và `ctx.choiceId = ''` để ngăn ngừa gửi lại con trỏ lỗi thời ở lượt sau.
- **Bảo Vệ Đổi Nhánh Phiên (Thread Divergence Guard — `GEMINI_THREAD_DIVERGED`)**:
  - Bổ sung phanh an toàn: Nếu Google Gemini phản hồi với một thread ID mới khác với phiên đã ghim, hệ thống từ chối ghi đè lên phiên đã ghim, ném lỗi `GEMINI_THREAD_DIVERGED` và chuyển task sang trạng thái `HALTED_NEEDS_USER`, bảo vệ an toàn ngữ cảnh cũ.
- **Trích Xuất Con Trỏ Unescaped (`innerPayloads`)**:
  - Thu thập trực tiếp mảng payload inner đã giải mã để regex 16-hex bắt chính xác ID mà không bị trượt do ký tự escape `\"`.

---

### 🌐 3. Decode Luồng Stream Chuẩn Xác & An Toàn Mạng (`httpRequest`)
- **Bảo Toàn Ký Tự Tiếng Việt Đa Byte (UTF-8 Buffer Concat)**:
  - Thay thế cơ chế cộng chuỗi từng chunk (`data += chunk`) bằng mảng gom buffer `chunks.push(chunk)` và giải mã 1 lần `Buffer.concat(chunks).toString('utf8')`.
  - Triệt tiêu hoàn toàn lỗi vỡ font tiếng Việt (ký tự ) khi stream phản hồi dài.
- **Giải Phóng Socket Keep-Alive & Giám Sát Chuyển Hướng An Toàn (RFC 7231 / RFC 7538)**:
  - Gọi `res.resume()` khi nhận redirect 301/302/303/307/308 để trả socket Keep-Alive về pool.
  - Bọc khối `try/catch` bảo vệ parsing header `Location`, chống sập process do malformed URL.
  - Tự động phát hiện chuyển hướng sang `accounts.google.com` và kích hoạt lỗi `GEMINI_AUTH_EXPIRED` rõ ràng thay vì lỗi mạng chung chung.
  - So sánh `origin` (`next.origin === parsedUrl.origin`) để bảo đảm an toàn Cookie tuyệt đối.
  - Khi chuyển hướng sang `GET`, tự động loại bỏ các header liên quan tới body (`content-length`, `content-type`, `transfer-encoding`) để ngăn ngừa treo socket hoặc lỗi HTTP 400.

---

### 🔒 4. Cách Ly Scoped Session Tuyệt Đối & Khóa Rò Phiên Chéo (`src/routes/bridge.js`)
- **Khóa Ranh Giới Tài Khoản Cho Session Key Tinh Gọn**:
  - Tự động gán namespace chuẩn `${provider}:${payload.accountId || 'active'}:` do server kiểm soát.
  - Khử hoàn toàn rủi ro crash do kiểu dữ liệu không phải string và tự động fallback về `${ns}default` nếu client gửi sessionKey nằm ngoài namespace cho phép.
  - Chuẩn hóa và thanh lọc con trỏ Gemini (`sanitizeGeminiCursorPair`) ngay tại biên `/api/bridge/execute`.
- **Bảo Vệ URL & user_prefix Tinh Chỉnh**:
  - Cải tiến `normalizeGeminiUserPrefix()`: Tự động loại bỏ số 0 đệm (`/u/01` ➔ `/u/1`), chấp nhận trailing slash (`/u/0/` ➔ `/u/0`) và loại bỏ hoàn toàn các bước normalize dư thừa trong `bind-session`.
  - **Khóa Cách Ly CAS Quarantine Chuẩn Xác (HTTP 400)**: Giới hạn kích hoạt cách ly con trỏ chỉ khi Google trả về HTTP 400 kèm `BardErrorInfo`, bảo toàn tuyệt đối con trỏ khi gặp sự cố tạm thời (HTTP 429 Rate Limit hoặc 5xx Server Error).

---

### ⚡ 5. Tương Thích XPiki Multi-Protocol & Danh Mục Model Claude API
- **Phân Tích Đa Giao Thức (OpenAI & Anthropic Compatible)**:
  - Xác thực gateway XPiki (`api.xpiki.com`) hỗ trợ đầy đủ cả giao thức Anthropic Messages (`/v1/messages`) và OpenAI Completions (`/v1/chat/completions`).
- **Khớp Danh Mục Model Thực Tế**:
  - Xác nhận danh mục 9 model tùy biến của XPiki: `claude-sonnet-5`, `claude-opus-5-5`, `claude-opus-5`, `claude-opus-4-8`, `claude-opus-4-7`, `claude-opus-4-6`, `claude-sonnet-4-6`, `claude-haiku-4-5`, `claude-fable-5`.
  - Chuẩn hóa cấu hình `claude-opus-5-5`, loại bỏ hoàn toàn lỗi model không tồn tại (`claude-sonnet-5-5`).

---

### ✅ 6. Kiểm Thử Toàn Tuyến & Nghiệm Thu SLS
- **109 / 109 Tests PASS 100%** (`npm test`):
  - `gemini-cursor-quarantine.test.mjs`: 6/6 tests PASS (Sanitizer, scoped key isolation, CAS quarantine, pair atomicity, zero regression, cross-account isolation & thread divergence guard).
  - Toàn bộ các suite GPT Session Persistence, GPT Work Pinning, Claude Binding, Adapter Contracts, Security Boundary Guards: 100% PASS (thời gian ~9.4s).
- **Thử Nghiệm Thực Tế (Live MCP Probe & Thẩm Định Độc Lập)**:
  - Probe Gemini Web (`voxen` / `gemini-4-argon`): Phản hồi thành công `1 + 1 = 2` trên cả phiên mới và phiên cũ, đọc chính xác toàn bộ lịch sử trò chuyện.
  - Thẩm định chuyên sâu 2 vòng qua Claude Opus 5.5 (`api-30m-token` & `api-mwapi-100`): Rà soát từng dòng mã nguồn, loại bỏ mọi điểm over-engineering, xử lý triệt để các edge-case mạng, xác nhận đạt chuẩn 100% Release Approved.
- **Cú pháp JS toàn dự án**: 0 lỗi (`node --check` 100% pass trên toàn bộ files).

