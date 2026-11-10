---
id: recover-chat-history
title: Khôi phục lịch sử chat theo ID
---

# Khôi phục lịch sử chat

Chỉ dùng khi người dùng yêu cầu rõ một phiên hoặc ID cụ thể. Đây là hướng dẫn
điều tra, không cấp quyền đọc hàng loạt lịch sử hay sửa bundle/DB của IDE.

1. Xác định đúng ID; prefix chỉ dùng khi khớp duy nhất. Nếu chưa có ID, hỏi
   người dùng thay vì quét hoặc khôi phục hàng loạt.
2. Trước mọi thay đổi, sao lưu nhất quán dữ liệu cần dùng (bao gồm WAL khi có)
   vào vị trí riêng ngoài Git; không xuất nội dung chat, token hay cookie.
3. Kiểm tra read-only sự tồn tại, integrity và metadata tối thiểu của đúng
   phiên. Bảo toàn ID, message, title, project association và annotation.
4. Chỉ dùng cơ chế native đã kiểm chứng để nạp lại listing; không tạo prompt,
   không gửi API, không đổi account và không sửa trực tiếp UI index sống.
5. Xác minh listing đã xuất hiện, sau đó yêu cầu người dùng đóng IDE bình
   thường và mở lại trước khi tuyên bố persistence. Không tự đóng tiến trình
   hoặc làm mất file chưa lưu.

Không coi một listing biến mất là bằng chứng về nguyên nhân. Ghi facts quan
sát được, ID đã xử lý và trạng thái persistence; báo “chưa xác định” khi thiếu
bằng chứng.
