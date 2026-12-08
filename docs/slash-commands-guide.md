# 🧭 CẨM NANG TINH GỌN LỆNH SLASH (`/`) TRONG ANTIGRAVITY IDE

> **Mục tiêu**: Tra cứu nhanh trong 30 giây — biết chính xác lệnh nào làm gì, phối hợp ra sao và Prompt mẫu thế nào.

---

## 1. BẢNG TRA CỨU TỪNG LỆNH (DÙNG ĐỂ LÀM GÌ?)

### Nhóm 1: Harness Controls (Điều khiển vòng đời Agent chính — Không tạo AI mới)
| Lệnh | Icon | Dùng để làm gì? (1 câu trọng tâm) |
| :--- | :---: | :--- |
| `/goal` | ⏱️ | **Chạy tự hành tới khi xong**: AI tự sửa, tự chạy test, không dừng hỏi vặt giữa chừng. |
| `/plan` | 📋 | **Lập kế hoạch trước**: Khóa quyền sửa code, ép AI đọc hiểu và lên danh sách các bước trước. |
| `/grill-me` | 💬💬 | **Phỏng vấn ngược**: Khóa quyền code, ép AI đặt câu hỏi vặn lại bạn để chốt chặt thiết kế. |
| `/compact` | ⇥⇤ | **Dọn dẹp Context**: Ép tóm tắt đoạn chat cũ, giải phóng token giúp máy nhẹ và phản hồi nhanh. |
| `/btw` | 💬+ | **Hỏi nhanh bên lề**: Giải đáp thắc mắc tức thì mà không lưu vào lịch sử, không làm bẩn chat. |
| `/schedule`| ⏰ | **Hẹn giờ**: Lên lịch chạy 1 lần sau $N$ phút hoặc chạy lặp lại định kỳ (Cron). |
| `/learn` | 💡 | **Đúc kết bài học**: Tự phân tích lỗi vừa sửa để lưu thành Rule dự án, tránh tái phạm. |

### Nhóm 2: SubAgents & Orchestrators (Khởi tạo tiến trình AI độc lập)
| Lệnh | Icon | Dùng để làm gì? (1 câu trọng tâm) |
| :--- | :---: | :--- |
| `/boost` | ⚡ | **Tư duy cực sâu & Phản biện đối kháng**: Mở max thinking, điều tra có bằng chứng và bắt lỗi chéo. |
| `/teamwork`| 🔀 | **Biệt đội đa tác nhân**: Chia vai tự động (Lead, Coder, 3 vòng Reviewer, Auditor) làm việc khép kín. |
| `/browser` | 🌐 | **Duyệt web tự hành**: Subagent riêng mở Chrome, click web, đọc tài liệu online hoặc test web app. |

### Nhóm 3: Skills On-Demand (Nạp kỹ năng chuyên biệt khi gõ)
| Lệnh | Icon | Dùng để làm gì? (1 câu trọng tâm) |
| :--- | :---: | :--- |
| `/model-router` | `[<>]` | **Ủy quyền Model ngoài**: Chuyển việc khó sang Claude Sonnet/Opus, GPT Codex đang ghim trên Web Local. |
| `/generative_ui`| `[<>]` | **Vẽ UI tương tác**: Dựng widget HTML, bảng tính, biểu đồ thị giác trực tiếp trong khung chat. |
| `/automation` | ⏰ | **Kỹ năng tự động hóa**: Hướng dẫn thiết lập các background task định kỳ. |
| `/antigravity-guide`| `[<>]` | **Cẩm nang IDE**: Tra cứu kiến trúc, luật ưu tiên Rules/Skills của Antigravity. |

---

## 2. CÁC COMBO KẾT HỢP CHUẨN & PROMPT MẪU THỰC CHIẾN

### 🎯 Combo 1: Khởi động tính năng mới / Thiết kế kiến trúc lớn
- **Kết hợp**: `/plan` + `/grill-me` + `@[Tài_liệu]`
- **Tác dụng**: AI không vội code mà hỏi vặn bạn từng góc khuất để chốt chặt thiết kế.
- **Prompt mẫu**:
  ```text
  /plan /grill-me @plans/adr-012.md Hãy phân tích tài liệu và phỏng vấn tôi để làm rõ các ca biên trước khi lên kế hoạch thi công.
  ```

### ⚡ Combo 2: Tự làm từ A-Z xuyên suốt / Sửa bug khó (Engine + Brain)
- **Kết hợp**: `/goal` + `/boost` + `@[File_cần_sửa]`
- **Tác dụng**: `/goal` giữ máy chạy liên tục không dừng, `/boost` tư duy sâu và kiểm tra chéo bằng chứng.
- **Prompt mẫu**:
  ```text
  /goal /boost @src/auth.js Sửa triệt để lỗi rò rỉ session token:
  1. Điều tra call chain và trích xuất bằng chứng.
  2. Tự sửa và chạy test 'npm test' đến khi 100% PASS.
  3. Tuyệt đối không chạm vào Git.
  ```

### 👥 Combo 3: Tối ưu hóa Production / Kiểm toán khắt khe
- **Kết hợp**: `/goal` + `/teamwork [skip-interview]` + `@[File_cần_tối_ưu]`
- **Tác dụng**: Bỏ qua phỏng vấn rườm rà, kích hoạt đội Coder + 3 vòng Reviewer đối kháng + Auditor.
- **Prompt mẫu**:
  ```text
  /goal /teamwork [skip-interview] @public/dashboard/ Tối ưu hóa hiệu năng render thẻ tài khoản về 0ms delay, đảm bảo vượt qua 3 vòng reviewer độc lập.
  ```

### 🌐 Combo 4: Nhờ Model ngoài (Claude / GPT) lập luận sâu
- **Kết hợp**: `/model-router` + `@[Ngữ_cảnh]`
- **Tác dụng**: Gọi tài khoản ghim trên Dashboard Web Local để giải quyết bài toán cần lập luận sắc bén.
- **Prompt mẫu**:
  ```text
  /model-router @selected_documents Hãy dùng mô hình đang ghim để phản biện cấu trúc SQLite migration này xem có rủi ro deadlock không.
  ```

### 🧹 Combo 5: Dọn dẹp phiên làm việc khi chat quá dài
- **Cú pháp**: `/compact` (Đứng độc lập)
- **Tác dụng**: Tóm tắt lịch sử cũ, giải phóng bộ nhớ token, giúp máy nhẹ và phản hồi nhanh ngay lập tức.
- **Prompt mẫu**:
  ```text
  /compact
  ```

### ⚙️ Combo 6: Chuẩn Hóa Tài Liệu AI, Harness & Bộ `docs/` 4 Ngăn (Mọi Dự Án)
- **Kết hợp**: `/goal` + `/boost` + `@[~/.gemini/config/.ai/ai-and-harness-setup-guide.md]` + `@[File_quy_tắc_cần_chuyển]`
- **Tác dụng**: Tự hành (`/goal`) + tư duy sâu (`/boost`) đối chiếu codebase thật của bất kỳ dự án nào để phân định đúng **Luật 3 Đích Đến** (`Kho Lõi` $\leftrightarrow$ `main-setup` $\leftrightarrow$ `Dự án con`, giữ **Mặc định luôn kèm Lõi**) và dựng đủ **4 ngăn tài liệu chuẩn** (`AGENTS.md`, `.ai/`, `docs/ARCHITECTURE.md` + `docs/FEATURES.md`, `plans/` + `changelog/`).
- **Prompt mẫu (Copy dùng ở mọi dự án)**:
  ```text
  /goal /boost Hãy đọc [ai-and-harness-setup-guide.md](file;file:///d%3A/Quan_ly_server_android/AgentsFullAI/docs/ai-and-harness-setup-guide.md), đối chiếu toàn bộ mã nguồn thực tế của dự án này rồi thực hiện đúng Luật 3 Đích Đến (Lõi / main-setup / dự án con; mặc định luôn kết hợp Lõi, không sửa chéo repo không liên quan) và chuẩn hóa đủ bộ khung 4 ngăn: AGENTS.md, .ai/, .agentsfullai/project.json, và docs/ARCHITECTURE.md + docs/FEATURES.md (chỉ ghi đúng sự thật đang chạy từ code thật).
  ```

---

## 3. BA NGUYÊN TẮC VÀNG CẦN NHỚ

1. **Đừng dùng dao mổ trâu để giết gà**: Sửa 1 dòng CSS hay đổi tên biến thì chỉ cần chat bình thường, tuyệt đối **không** dùng `/teamwork` hay `/boost` vì sẽ tốn token và thời gian không cần thiết.
2. **Dùng `/goal` phải có điều kiện dừng**: Luôn ghi rõ tiêu chí xong việc (ví dụ: *"chạy test PASS mới dừng"*), nếu không AI sẽ chạy lặp không dứt.
3. **Git luôn thuộc quyền của bạn**: Mọi lệnh `/` chỉ điều khiển AI nội bộ. **Không có lệnh nào được phép tự ý `git commit` hay `git push`**. Bạn luôn là người tự gõ lệnh Git thủ công.
