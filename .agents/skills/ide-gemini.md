---
name: ide-gemini
description: Kích hoạt Gemini cho tác vụ lập trình và phân tích trong workspace. Tiêu thụ Quota Antigravity IDE / Cloud Code API của tài khoản có status 'Đang Dùng' trên Web Local (hoặc tài khoản trong Token Vault).
---

# IDE Gemini Skill (Quota Antigravity IDE / Cloud Code API)

Kỹ năng này điều phối tác vụ lập trình, suy luận logic và sinh mã trong workspace bằng việc tiêu thụ **Quota Antigravity IDE / Cloud Code API** của tài khoản được chọn (có trạng thái **"Đang Dùng"** trên Web Local hoặc trong Token Vault), độc lập với phiên đăng nhập của cửa sổ IDE hiện tại.

## 🛠️ Cơ Chế Hoạt Động Chuẩn Xác:
1. **Bắt Buộc Ủy Quyền Qua MCP `delegate_to_ide_gemini`**:
   - Khi Người dùng kích hoạt `@ide-gemini`, Antigravity IDE **BẮT BUỘC ỦY QUYỀN TÁC VỤ** qua công cụ MCP `delegate_to_ide_gemini`.
   - Toàn bộ quá trình tư duy logic và sinh code phải do Google Cloud Code API thực hiện bằng tài khoản đang có status **"Đang Dùng"** (Sticky Account) trên Web Local hoặc trong Token Vault (`ide_account_vault`).
   - Tuyệt đối **CẤM** Antigravity IDE tự ý suy luận và sinh code bằng phiên đăng nhập Native của cửa sổ IDE khi người dùng đã gọi `@ide-gemini`.
2. **Tiêu Thụ Quota Chuẩn Xác & Khóa Cứng Nguồn (Zero Silent Fallback)**:
   - Tác vụ tiêu thụ trực tiếp **Quota Antigravity IDE / Cloud Code** của đúng tài khoản "Đang Dùng" trong Token Vault.
   - Nếu tài khoản "Đang Dùng" chưa có `refresh_token` trong Token Vault: Hệ thống lập tức DỪNG LẠI và thông báo cho người dùng đăng nhập tài khoản đó vào IDE 1 lần để lưu token. Tuyệt đối **CẤM** tự ý silent fallback sang tài khoản Native khác.
3. **Độc Lập Hoàn Toàn Với Cửa Sổ IDE**:
   - Dù cửa sổ Antigravity IDE đang đăng nhập Account A, nhưng Web Local đang ghim "Đang Dùng" Account B, `@ide-gemini` sẽ sử dụng Refresh Token của Account B để gọi API và trừ Quota IDE của Account B.
4. **Kiểm Tra Hạn Mức Chủ Động (Proactive Quota Guard)**:
   - Áp dụng cùng quy chuẩn ngưỡng an toàn: Tài khoản Free/Tiêu chuẩn (5h $\ge 84\%$ / Tuần $\ge 80\%$), Tài khoản Trả phí/Nâng cao (5h $\ge 90\%$ / Tuần $\ge 90\%$). Đổi tài khoản ngay khi chạm ngưỡng để tránh lỗi hoặc suy giảm chất lượng logic.
5. **Lệnh Phanh Khẩn Cấp & Bảo Toàn Hiện Trạng**:
   - Nếu gặp xung đột code phức tạp, lỗi build/test bất thường hoặc rủi ro hỏng logic hiện hữu:
     - 👉 **DỪNG LẠI NGAY LẬP TỨC!**
     - 👉 **BẢO TOÀN THÀNH QUẢ**: Giữ nguyên trạng thái các file/module đã hoàn thành tốt, không tự ý rollback hoặc tự ý sửa bừa mà không có kế hoạch.
     - 👉 **BÁO CÁO & XIN Ý KIẾN**: Liệt kê rõ những gì đã làm được, nguyên nhân lỗi và hỏi ý kiến Người dùng trước khi tiếp tục.

## 🧩 BỘ QUY CHUẨN KIẾN TRÚC & TỐI ƯU TOÀN DIỆN (SYSTEM STANDARDS):
1. **Phân Tách Module Frontend Toàn Diện (Components, Styles & Logics Separation)**:
   - **Components (HTML)**: Tách thành `public/dashboard/components/*.html`.
   - **Styles (CSS)**: Tách thành các module chuyên biệt tại `public/dashboard/styles/*.css` với `index.css` làm Import Hub siêu nhẹ (~15 dòng).
   - **Logics (JavaScript)**: Module hóa tại `public/dashboard/logics/*.js`.
   - `app.js` chỉ là Main Orchestrator siêu nhẹ (~30-50 dòng).
   - Tuyệt đối không gom code thành file đơn khối lớn (>300 dòng) làm cạn kiệt Token/Quota của AI và gây lỗi chéo.
2. **Bộ Quy Chuẩn Tối Ưu Code An Toàn Tuyệt Đối (Zero Regression Standards)**:
   - **Database**: Luôn dùng Composite Index cho các truy vấn lọc kép (`account_id`, `created_at`) để SQLite đạt tốc độ $O(\log N)$.
   - **In-Memory Cache**: Dọn dẹp On-Access (`pruneExpiredSnlm0eTokens`) để tự động thu gom rác, không tạo `setInterval` làm treo tiến trình Node.js.
   - **DRY Stream Consumer**: Gom logic stream lặp lại thành helper nội bộ, bảo đảm 100% hợp đồng API và cơ chế failover.
   - **Kiểm thử bắt buộc**: Luôn chạy kiểm tra cú pháp và toàn bộ test suites trước khi bàn giao.

