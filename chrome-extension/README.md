# ⚡ Agents AI — 1-Click Cookie Sync (Chrome Extension v1.3.1)

Tiện ích mở rộng thông minh theo chuẩn thiết kế **Voxen UX & Zero Junk**:
- **Tách Biệt CSS Hoàn Chỉnh (`popup.css`)**: Tách riêng mã CSS giúp DOM tinh gọn, dễ bảo trì và nạp nhanh.
- **Khóa Nút Chống Spam Click 3 Giây (3s Click Debounce Lockout)**: Bấm là nhận lệnh ngay tức thì, nhưng nút sẽ tự động khóa trong 3 giây để ngăn chặn tuyệt đối việc spam nút liên tục.
- **Tự Động Nhận Diện Server Cục Bộ (Auto Discovery)**: Dò song song `127.0.0.1:8787` và `localhost:8787` một lần duy nhất khi khởi động, cache vào RAM $O(1)$ mà không ping lặp lại.
- **Tự Động Nhận Diện Tab AI (Active Tab Detection)**: Nhận diện tức thì Google Gemini, OpenAI ChatGPT hay Anthropic Claude.
- **Rào Chắn Anti-Junk 3 Lớp**: Khóa nút và từ chối xử lý khi người dùng mở các website không thuộc 3 AI trên, ngăn chặn 100% cookie rác.
- **Đồng Bộ Ngầm Chu Kỳ 5 Phút (Background Cooldown 5m)**: Lắng nghe đúng token xoay tua (`__Secure-1PSIDTS`), giãn cách tối thiểu 5 phút, giải phóng 100% CPU.

---

## 🛠️ Hướng Dẫn Cài Đặt / Cập Nhật (Chỉ 1 lần duy nhất):

1. Mở trình duyệt Chrome / Brave / Edge, truy cập:
   ```text
   chrome://extensions
   ```
2. Bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Nếu đã cài, bấm nút **🔄 Cập nhật (Reload)** trên thẻ tiện ích **Agents AI — 1-Click Cookie Sync**.
   *(Nếu chưa cài, bấm nút **Load unpacked** và chọn thư mục `chrome-extension`).*
4. Ghim biểu tượng tiện ích lên thanh công cụ trình duyệt để tiện sử dụng.

---

## 🎯 Cơ Chế Sử Dụng:

1. **Khi bạn đang mở tab AI (Gemini, ChatGPT, Claude):**
   - Mở tiện ích: Thẻ nhận diện hiển thị tên AI và trạng thái `Hỗ trợ`.
   - Nút duy nhất chuyển thành: `Đồng Bộ <Tên AI>`.
   - **Bấm 1-Click**: Lệnh đồng bộ được gửi ngay lập tức. Nút tự động khóa trong **3 giây** để chống spam, sau đó tự khôi phục bình thường.

2. **Khi bạn đang mở trang web khác:**
   - Thẻ nhận diện hiển thị: `Không Hỗ Trợ AI`.
   - Nút bấm tự động bị vô hiệu hóa, không đọc hay gửi bất kỳ dữ liệu nào.

3. **Chế độ Tự Động Ngầm (Sync Ngầm):**
   - Công tắc `Sync ngầm` duy trì trạng thái lưu trong trình duyệt.
   - Khi token thời gian xoay tua, tiện ích tự động cập nhật ngầm với khoảng giãn cách tối thiểu 5 phút.
